import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import TooltipLabel, { TooltipLayer } from "./TooltipLabel";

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
  const mountRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const modelRef = useRef(null);

  // reserving
  const reservedFloorsRef = useRef(new Set());
  const originalMatsRef = useRef(new Map());
  const helpersRef = useRef({});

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
        const doorRegex = /^Door[_\-\s]?Floor[_\-\s]?(\d+)/i;
        const floorFromAnyName = (name) => {
          if (!name) return null;
          let m = name.match(/^Floor[_\-\s]?(\d+)/i);
          if (m) return `Floor_${m[1].padStart(2, "0")}`;
          m = name.match(doorRegex);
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
            const m = (cur.name || "").match(doorRegex);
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
      },
      undefined,
      (err) => console.error("Building GLB load error:", err)
    );

    // ----- Reservation helpers -----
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
          const id =
            extractFloorId(cur.name) || floorFromNameLoose(cur.name);
          if (id === floorId) {
            out.push(o);
            break;
          }
          cur = cur.parent;
        }
      });
      return out;
    }

    function reserveFloor(floorId, on = true) {
      const reserved = reservedFloorsRef.current;
      if (on) {
        if (reserved.has(floorId)) return;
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
        reserved.add(floorId);
      } else {
        if (!reserved.has(floorId)) return;
        nodesForFloor(floorId).forEach((mesh) => {
          const orig = originalMatsRef.current.get(mesh);
          if (orig) {
            mesh.material = orig;
            originalMatsRef.current.delete(mesh);
          }
        });
        reserved.delete(floorId);
      }
    }
    helpersRef.current.reserveFloor = reserveFloor;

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
          floorId =
            extractFloorId(cur.name) || floorFromNameLoose(cur.name);
          if (floorId) break;
          cur = cur.parent;
        }
        if (floorId) {
          const url = floorModelMap[floorId];
          if (url) navigate("/floor", { state: { modelUrl: url, name: floorId } });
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
      helpersRef.current = {};
      labelItemsRef.current = [];
      setLabelItems([]);
      modelRef.current = null;
    };
  }, [modelUrl, navigate]);

  // ===== UI handlers =====
  const handleSelectFloor = (e) => setSelectedFloor(e.target.value);
  const handleReserve = () => {
    if (!selectedFloor) return;
    helpersRef.current.reserveFloor?.(selectedFloor, true);
  };
  const handleUnreserve = () => {
    if (!selectedFloor) return;
    helpersRef.current.reserveFloor?.(selectedFloor, false);
  };
  const isSelectedReserved =
    selectedFloor && reservedFloorsRef.current.has(selectedFloor);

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
          <div style={{ position: "relative", marginBottom: 12 }}>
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
                  {o.label}{" "}
                  {reservedFloorsRef.current.has(o.id) ? "(Reserved)" : ""}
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

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleReserve}
              disabled={!selectedFloor || isSelectedReserved}
              style={{
                flex: 1,
                background: isSelectedReserved ? "#9CA3AF" : colors.green,
                color: "white",
                border: "none",
                padding: "10px 12px",
                borderRadius: 8,
                fontWeight: 600,
                cursor:
                  !selectedFloor || isSelectedReserved ? "not-allowed" : "pointer",
                opacity: !selectedFloor || isSelectedReserved ? 0.7 : 1,
              }}
            >
              Reserve
            </button>
            <button
              onClick={handleUnreserve}
              disabled={!selectedFloor || !isSelectedReserved}
              style={{
                flex: 1,
                background: !isSelectedReserved ? "#9CA3AF" : "#b91c1c",
                color: "white",
                border: "none",
                padding: "10px 12px",
                borderRadius: 8,
                fontWeight: 600,
                cursor:
                  !selectedFloor || !isSelectedReserved ? "not-allowed" : "pointer",
                opacity: !selectedFloor || !isSelectedReserved ? 0.7 : 1,
              }}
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
