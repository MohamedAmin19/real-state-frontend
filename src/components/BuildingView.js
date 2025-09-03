// src/components/BuildingView.js
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import TooltipLabel, { TooltipLayer } from "./TooltipLabel";

// 🔐 Firebase Auth context (you already use this in LoginPage.js)
import { useAuth } from "../context/AuthContext";

// ===== Backend API helper (inline for simplicity) =====
const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:8080/api";

async function getIdTokenOrThrow(user) {
  if (!user) throw new Error("Not signed in");
  return user.getIdToken();
}

async function authFetch(user, path, options = {}) {
  const token = await getIdTokenOrThrow(user);
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const ct = res.headers.get("content-type") || "";
    let code = "HTTP_ERROR";
    let message = `HTTP ${res.status}`;
    try {
      if (ct.includes("application/json")) {
        const data = await res.json();
        if (typeof data?.message === "string") message = data.message;
        if (typeof data?.code === "string") code = data.code;
      } else {
        const txt = await res.text();
        if (txt) message = txt;
      }
    } catch {}
    const err = new Error(message);
    err.status = res.status;
    err.code = code;
    throw err;
  }

  return res;
}

async function apiListFloors(user, buildingId) {
  const res = await authFetch(user, `/reservations/${buildingId}/floors`);
  return res.json(); // expected: { Floor_01: {...}, Floor_02: {...} }
}

async function apiReserveFloor(user, buildingId, floorId, holdMinutes = 15) {
  await authFetch(
    user,
    `/reservations/${buildingId}/floors/${floorId}/reserve?holdMinutes=${holdMinutes}`,
    { method: "PUT" }
  );
}

async function apiReleaseFloor(user, buildingId, floorId) {
  await authFetch(
    user,
    `/reservations/${buildingId}/floors/${floorId}/release`,
    { method: "PUT" }
  );
}

// Map floor id -> GLB (for FloorView routing)
const floorModelMap = {
  Floor_01: "/floor.glb",
  Floor_02: "/basic_house_map.glb",
};

const colors = {
  bg: "#F3F0E3",
  text: "#1F3A1F",
  green: "#2F6137",
  border: "#D5D2C8",
  inputBg: "#ffffff",
};

const BuildingView = () => {
  const { user } = useAuth();

  const mountRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const modelRef = useRef(null);

  // live reservation state (from backend)
  const reservedFloorsRef = useRef(new Set());
  const floorDocsRef = useRef({}); // id -> { status, reservedBy, reservedByEmail, ... }
  const originalMatsRef = useRef(new Map());
  const helpersRef = useRef({}); // { paintReservedState, _lastPaintSig }

  // tiny pieces of state to force React re-render
  const [reservedSig, setReservedSig] = useState("");
  const [floorsTick, setFloorsTick] = useState(0); // re-render panel text when docs update

  // tooltip labels
  const labelItemsRef = useRef([]); // [{ id, floorId, anchorWorld, ref }]
  const [labelItems, setLabelItems] = useState([]);

  // UI
  const [panelOpen, setPanelOpen] = useState(true);
  const [selectedFloor, setSelectedFloor] = useState("");

  const floorOptions = useMemo(
    () =>
      Object.keys(floorModelMap).map((id) => ({
        id,
        label: id.replace("_", " "),
      })),
    []
  );

  const navigate = useNavigate();
  const { state } = useLocation();
  const modelUrl = state?.modelUrl || "/modern_building.glb";

  // Compute a stable buildingId
  const buildingId = useMemo(() => {
    if (state?.name) return String(state.name);
    const file = (modelUrl.split("/").pop() || "").replace(/\.(glb|gltf)$/i, "");
    return (file || "building").toLowerCase();
  }, [state, modelUrl]);

  // label helpers
  function shortUid(uid) {
    if (!uid) return "unknown";
    return uid.length > 10 ? `${uid.slice(0, 6)}…` : uid;
  }
  function whoLabel(doc) {
    if (!doc) return "";
    if (doc.reservedByEmail) return doc.reservedByEmail;
    if (doc.reservedBy && user?.uid && doc.reservedBy === user.uid && user.email)
      return user.email;
    return doc.reservedBy ? shortUid(doc.reservedBy) : "unknown";
  }

  // unify how we apply reservation set (and force repaint/rerender)
  function applyReservedSet(nextSet) {
    reservedFloorsRef.current = new Set(nextSet);
    helpersRef.current._lastPaintSig = undefined; // force Three repaint
    setReservedSig(Array.from(nextSet).sort().join("|")); // trigger React re-render for dropdown marks
  }

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);

    // Camera
    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      2000
    );
    camera.position.set(4, 3, 6);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 1));
    const dir = new THREE.DirectionalLight(0xffffff, 1);
    dir.position.set(6, 12, 8);
    scene.add(dir);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    // Load building
    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        const model = gltf.scene;
        scene.add(model);
        modelRef.current = model;

        // Frame nicely
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        model.position.sub(center);
        const dist =
          (size / (2 * Math.tan((Math.PI * camera.fov) / 360))) * 1.5;
        camera.position
          .copy(new THREE.Vector3(1, 1, 1).normalize())
          .multiplyScalar(dist);
        camera.near = size / 100;
        camera.far = size * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();

        // ===== Build floor tooltips (world-space anchors) =====
        const doorRegexForLabel = /^Door[_\-\s]?Floor[_\-\s]?(\d+)/i;
        const floorFromAnyName = (name) => {
          if (!name) return null;
          let m = name.match(/^Floor[_\-\s]?(\d+)/i);
          if (m) return `Floor_${m[1].padStart(2, "0")}`;
          m = name.match(doorRegexForLabel);
          if (m) return `Floor_${m[1].padStart(2, "0")}`;
          return null;
        };

        const boundsPerFloor = new Map(); // floorId -> Box3 (world)
        model.updateWorldMatrix(true, true);
        model.traverse((o) => {
          if (!o.isMesh) return;
          let id = null;

          // climb to door parent first, else own name
          let cur = o;
          while (cur && cur !== model) {
            const m = (cur.name || "").match(doorRegexForLabel);
            if (m) {
              id = `Floor_${m[1].padStart(2, "0")}`;
              break;
            }
            cur = cur.parent;
          }
          if (!id) id = floorFromAnyName(o.name);
          if (!id) return;

          const bb = new THREE.Box3().setFromObject(o);
          const ex = boundsPerFloor.get(id);
          ex ? ex.expandByBox3(bb) : boundsPerFloor.set(id, bb);
        });

        const labels = [];
        boundsPerFloor.forEach((bb, floorId) => {
          const anchorWorld = new THREE.Vector3(
            (bb.min.x + bb.max.x) / 2,
            bb.max.y + 0.06 * (bb.max.y - bb.min.y),
            (bb.min.z + bb.max.z) / 2
          );
          labels.push({
            id: floorId,
            floorId,
            anchorWorld,
            ref: React.createRef(),
          });
        });

        labelItemsRef.current = labels;
        setLabelItems(labels);

        // ----- Reservation helpers (tinting) -----
        const doorRegex = /^Door[_\-\s]?Floor[_\-\s]?(\d+)(?:[._\-\s].*)?$/i;
        const extractFloorId = (name) => {
          const m = (name || "").match(doorRegex);
          return m ? `Floor_${m[1].padStart(2, "0")}` : null;
        };
        const floorFromNameLoose = (name) => {
          const m = (name || "").match(/^Floor[_\-\s]?(\d+)/i);
          return m ? `Floor_${m[1].padStart(2, "0")}` : null;
        };

        function nodesForFloor(floorId) {
          const out = [];
          if (!modelRef.current) return out;
          modelRef.current.traverse((o) => {
            if (!o.isMesh) return;
            let cur = o;
            while (cur && cur !== modelRef.current) {
              const id = extractFloorId(cur.name) || floorFromNameLoose(cur.name);
              if (id === floorId) {
                out.push(o);
                break;
              }
              cur = cur.parent;
            }
          });
          return out;
        }

        function paintReservedState() {
          const reserved = reservedFloorsRef.current;
          const sig = Array.from(reserved).sort().join("|");
          if (helpersRef.current._lastPaintSig === sig) return; // no changes

          // restore previous tints
          originalMatsRef.current.forEach((mat, mesh) => {
            if (mesh) mesh.material = mat;
          });
          originalMatsRef.current.clear();

          // apply new tints
          reserved.forEach((floorId) => {
            const targets = nodesForFloor(floorId);
            targets.forEach((mesh) => {
              if (!originalMatsRef.current.has(mesh)) {
                originalMatsRef.current.set(mesh, mesh.material);
              }
              const base = Array.isArray(mesh.material)
                ? mesh.material[0]
                : mesh.material;
              const mat = base.clone();
              if ("emissive" in mat) mat.emissive = new THREE.Color("#2ecc71");
              mat.color = new THREE.Color("#6ee7b7");
              mat.transparent = true;
              mat.opacity = 0.8;
              mesh.material = mat;
              mesh.renderOrder = 2;
            });
          });

          helpersRef.current._lastPaintSig = sig;
        }

        helpersRef.current.paintReservedState = paintReservedState;

        // ----- Click a floor -> route to FloorView -----
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const setPointer = (e) => {
          const rect = renderer.domElement.getBoundingClientRect();
          pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        };

        const onPointerDown = (e) => {
          if (!modelRef.current) return;
          setPointer(e);
          raycaster.setFromCamera(pointer, cameraRef.current);
          const hits = raycaster.intersectObject(modelRef.current, true);
          if (!hits.length) return;

          for (const h of hits) {
            let cur = h.object;
            let floorId = null;
            while (cur && cur !== modelRef.current) {
              floorId = extractFloorId(cur.name) || floorFromNameLoose(cur.name);
              if (floorId) break;
              cur = cur.parent;
            }
            if (floorId) {
              const url = floorModelMap[floorId];
              if (url)
                navigate("/floor", { state: { modelUrl: url, name: floorId } });
              break;
            }
          }
        };

        renderer.domElement.addEventListener("pointerdown", onPointerDown);

        // ----- Animate + update tooltip positions -----
        let raf;
        const tmp = new THREE.Vector3();
        const tick = () => {
          raf = requestAnimationFrame(tick);
          controls.update();
          renderer.render(scene, camera);

          const w = renderer.domElement.clientWidth;
          const h = renderer.domElement.clientHeight;

          labelItemsRef.current.forEach((lbl) => {
            const ref = lbl.ref?.current;
            if (!ref) return;
            tmp.copy(lbl.anchorWorld).project(camera);
            const x = (tmp.x * 0.5 + 0.5) * w;
            const y = (-tmp.y * 0.5 + 0.5) * h;
            const visible = tmp.z < 1 && tmp.z > -1;
            ref.setScreenPosition(x, y, visible);
          });

          // paint reserved floors if changed
          helpersRef.current.paintReservedState?.();
        };
        tick();

        // Resize
        const onResize = () => {
          const w = container.clientWidth;
          const h = container.clientHeight;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        window.addEventListener("resize", onResize);

        // Cleanup
        return () => {
          window.removeEventListener("resize", onResize);
          renderer.domElement.removeEventListener("pointerdown", onPointerDown);
          cancelAnimationFrame(raf);
          controls.dispose();
          renderer.dispose();
          renderer.domElement?.remove();
          // restore any materials
          originalMatsRef.current.forEach((mat, mesh) => {
            if (mesh) mesh.material = mat;
          });
          originalMatsRef.current.clear();
          reservedFloorsRef.current.clear();
          floorDocsRef.current = {};
          helpersRef.current = {};
          labelItemsRef.current = [];
          setLabelItems([]);
          modelRef.current = null;
        };
      },
      undefined,
      (err) => console.error("Building GLB load error:", err)
    );
  }, [modelUrl, navigate]);

  // ===== Poll backend for live reservation state =====
  useEffect(() => {
    let cancelled = false;
    let timer = null;

    async function pollOnce() {
      try {
        if (!user) return; // not signed in → skip
        const data = await apiListFloors(user, buildingId);

        // store full docs for UI
        floorDocsRef.current = data || {};
        setFloorsTick((t) => t + 1); // ensure panel text updates

        // compute reserved set (ignore expiration handling here if backend cleans up)
        const next = new Set();
        Object.entries(data || {}).forEach(([id, doc]) => {
          if (doc?.status === "reserved") next.add(id);
        });

        // repaint + rerender dropdown
        applyReservedSet(next);
      } catch (e) {
        console.error("listFloors failed:", e.message || e);
      } finally {
        if (!cancelled) {
          timer = setTimeout(pollOnce, 3000); // poll every 3s
        }
      }
    }

    pollOnce();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingId, user]);

  // ===== UI handlers =====
  const handleSelectFloor = (e) => setSelectedFloor(e.target.value);

  const handleReserve = async () => {
    if (!selectedFloor || !user) return;
    try {
      await apiReserveFloor(user, buildingId, selectedFloor, 15);

      // Optimistic: update floor doc + reserved set (include email)
      const doc = floorDocsRef.current[selectedFloor] || {};
      floorDocsRef.current[selectedFloor] = {
        ...doc,
        status: "reserved",
        reservedBy: user.uid,
        reservedByEmail: user.email || doc.reservedByEmail || null,
        reservedAt: new Date().toISOString(),
      };
      setFloorsTick((t) => t + 1);

      const next = new Set(reservedFloorsRef.current);
      next.add(selectedFloor);
      applyReservedSet(next);
    } catch (e) {
      let msg = e?.message || "Failed to reserve.";
      if (e?.status === 409 || e?.code === "ALREADY_RESERVED" || /already reserved/i.test(msg)) {
        msg = "Someone just reserved this floor before you.";
      } else if (e?.status === 401) {
        msg = "Your session expired. Please sign in and try again.";
      } else if (e?.status === 403) {
        msg = "You are not allowed to reserve this floor.";
      }
      alert(msg);
    }
  };

  const handleUnreserve = async () => {
    if (!selectedFloor || !user) return;
    try {
      await apiReleaseFloor(user, buildingId, selectedFloor);

      // Optimistic: update floor doc + reserved set
      floorDocsRef.current[selectedFloor] = {
        status: "free",
        reservedBy: null,
        reservedByEmail: null,
        reservedAt: null,
        expiresAt: null,
      };
      setFloorsTick((t) => t + 1);

      const next = new Set(reservedFloorsRef.current);
      next.delete(selectedFloor);
      applyReservedSet(next);
    } catch (e) {
      let msg = e?.message || "Failed to unreserve.";
      if (e?.status === 403 || e?.code === "NOT_OWNER" || /Only the reserver/i.test(msg)) {
        msg = "You can’t unreserve this floor—it’s held by another user.";
      } else if (e?.status === 401) {
        msg = "Your session expired. Please sign in and try again.";
      }
      alert(msg);
    }
  };

  // Using reservedSig/floorsTick only to cause rerender; we still read from refs
  const isSelectedReserved =
    !!selectedFloor && reservedFloorsRef.current.has(selectedFloor);

  // Pull current doc for the selected floor to display "Reserved by <email>"
  const selectedDoc = selectedFloor ? floorDocsRef.current[selectedFloor] : null;
  const showReservedInfo =
    selectedDoc && selectedDoc.status === "reserved";

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden" }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

      {/* Tooltip overlay with generic eye toggle */}
      <TooltipLayer>
        {labelItems.map((lbl) => (
          <TooltipLabel
            key={lbl.id}
            ref={lbl.ref}
            text={lbl.floorId.replace("_", " ")}
            subtext="Click to view"
          />
        ))}
      </TooltipLayer>

      {/* Unit Filter / Reservation panel */}
      <div
        style={{
          position: "absolute",
          top: 20,
          left: panelOpen ? 20 : -320,
          width: 360,
          maxWidth: "90vw",
          background: colors.bg,
          color: colors.text,
          borderRadius: 12,
          boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          border: `1px solid ${colors.border}`,
          transition: "left 220ms ease",
          overflow: "hidden",
          zIndex: 10,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 16px",
            background: "#F7F4E9",
            borderBottom: `1px solid ${colors.border}`,
            fontWeight: 600,
          }}
        >
          <span>Unit Filter</span>
          <button
            onClick={() => setPanelOpen(false)}
            title="Hide"
            style={{
              border: "none",
              background: colors.inputBg,
              borderRadius: 8,
              padding: "6px 8px",
              cursor: "pointer",
            }}
          >
            ←
          </button>
        </div>

        <div style={{ padding: 16 }}>
          <div style={{ marginBottom: 10, fontSize: 14, fontWeight: 600 }}>
            Property Type
          </div>

          {/* Add reservedSig/floorsTick to make React re-render when reservations change */}
          <div
            style={{ position: "relative", marginBottom: 8 }}
            data-reserved-sig={reservedSig}
            data-floors-tick={floorsTick}
          >
            <select
              value={selectedFloor}
              onChange={handleSelectFloor}
              style={{
                width: "100%",
                background: colors.inputBg,
                color: colors.text,
                border: `1px solid ${colors.border}`,
                borderRadius: 8,
                padding: "12px 40px 12px 12px",
                fontSize: 14,
                appearance: "none",
                outline: "none",
              }}
            >
              <option value="">View All</option>
              {floorOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} {reservedFloorsRef.current.has(o.id) ? "(Reserved)" : ""}
                </option>
              ))}
            </select>
            <div
              style={{
                position: "absolute",
                right: 10,
                top: 0,
                height: "100%",
                display: "flex",
                alignItems: "center",
                pointerEvents: "none",
                opacity: 0.7,
              }}
            >
              ▾
            </div>
          </div>

          {/* Reserved-by info (only when selected & reserved) */}
          {selectedFloor && showReservedInfo && (
            <div style={{ marginBottom: 12, fontSize: 13, color: "#374151" }}>
              Reserved by <strong>{whoLabel(selectedDoc)}</strong>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleReserve}
              disabled={!user || !selectedFloor || isSelectedReserved}
              style={{
                flex: 1,
                background: !user || isSelectedReserved ? "#9CA3AF" : colors.green,
                color: "white",
                border: "none",
                padding: "10px 12px",
                borderRadius: 8,
                fontWeight: 600,
                cursor:
                  !user || !selectedFloor || isSelectedReserved ? "not-allowed" : "pointer",
                opacity: !user || !selectedFloor || isSelectedReserved ? 0.7 : 1,
              }}
              title={!user ? "Login required" : ""}
            >
              Reserve
            </button>
            <button
              onClick={handleUnreserve}
              disabled={!user || !selectedFloor || !isSelectedReserved}
              style={{
                flex: 1,
                background: !isSelectedReserved ? "#9CA3AF" : "#b91c1c",
                color: "white",
                border: "none",
                padding: "10px 12px",
                borderRadius: 8,
                fontWeight: 600,
                cursor:
                  !user || !selectedFloor || !isSelectedReserved ? "not-allowed" : "pointer",
                opacity: !user || !selectedFloor || !isSelectedReserved ? 0.7 : 1,
              }}
              title={!user ? "Login required" : ""}
            >
              Unreserve
            </button>
          </div>
        </div>
      </div>

      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          title="Show filters"
          style={{
            position: "absolute",
            top: 24,
            left: 16,
            zIndex: 11,
            border: "none",
            background: colors.green,
            color: "white",
            borderRadius: 10,
            padding: "10px 12px",
            cursor: "pointer",
            boxShadow: "0 6px 18px rgba(0,0,0,.2)",
          }}
        >
          → Filters
        </button>
      )}
    </div>
  );
};

export default BuildingView;
