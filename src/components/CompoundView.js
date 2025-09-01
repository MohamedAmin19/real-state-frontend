import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import TooltipLabel, { TooltipLayer } from "./TooltipLabel";

// Map building name (as in GLB) → detail GLB
const buildingModelMap = {
  Building_A: "/buildingtest.glb",
  Building_B: "/glass_curved_building.glb",
};

const isBuildingGroup = (name) =>
  !!name && /^Building([_\-\s][A-Za-z0-9]+)?$/i.test(name);

const CompoundView = () => {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const modelRef = useRef(null);
  const navigate = useNavigate();

  const labelItemsRef = useRef([]); // [{id,name,subtext,anchorWorld,ref}]
  const [labelItems, setLabelItems] = useState([]);

  const { state } = useLocation();
  const modelUrl = state?.modelUrl || "/new_buildings.glb";

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Scene / Camera / Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3f4f6);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      2000
    );
    camera.position.set(3, 2, 5);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 1));
    const dir = new THREE.DirectionalLight(0xffffff, 1);
    dir.position.set(5, 10, 7);
    scene.add(dir);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    // Load compound GLB
    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        scene.add(model);
        modelRef.current = model;

        const size = box.getSize(new THREE.Vector3()).length() || 1;
        const dist =
          (size / (2 * Math.tan((Math.PI * camera.fov) / 360))) * 1.4;
        camera.position
          .copy(new THREE.Vector3(1, 1, 1).normalize())
          .multiplyScalar(dist);
        camera.near = size / 100;
        camera.far = size * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();

        // —— Create labels (WORLD SPACE anchors) ——
        const found = [];
        model.updateWorldMatrix(true, true);

        model.traverse((o) => {
          if (isBuildingGroup(o.name)) {
            const bb = new THREE.Box3().setFromObject(o);
            const anchorWorld = new THREE.Vector3(
              (bb.min.x + bb.max.x) / 2,
              bb.max.y + 0.08 * (bb.max.y - bb.min.y),
              (bb.min.z + bb.max.z) / 2
            );
            found.push({
              id: o.uuid,
              name: o.name.replaceAll("_", " "),
              subtext: "24 units",
              anchorWorld,
              ref: React.createRef(),
            });
          }
        });

        if (!found.length) {
          const seen = new Set();
          model.traverse((o) => {
            if (!o.isMesh) return;
            const m = (o.name || "").match(/^(Building[_\-\s]?[A-Za-z0-9]+)/i);
            if (m && !seen.has(m[1])) {
              seen.add(m[1]);
              const bb = new THREE.Box3().setFromObject(o);
              const anchorWorld = new THREE.Vector3(
                (bb.min.x + bb.max.x) / 2,
                bb.max.y + 0.08 * (bb.max.y - bb.min.y),
                (bb.min.z + bb.max.z) / 2
              );
              found.push({
                id: `${o.uuid}-fallback`,
                name: m[1].replaceAll("_", " "),
                subtext: "24 units",
                anchorWorld,
                ref: React.createRef(),
              });
            }
          });
        }

        labelItemsRef.current = found;
        setLabelItems(found);
      },
      undefined,
      (err) => console.error("GLB load error:", err)
    );

    // Raycasting (click building → navigate)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const setPointer = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e) => {
      if (!modelRef.current) return;
      setPointer(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      renderer.domElement.style.cursor = hits.length ? "pointer" : "default";
    };

    const onPointerDown = (e) => {
      if (!modelRef.current) return;
      setPointer(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      if (!hits.length) return;

      const isGroup = (name) => !!name && /^Building([_\-\s][A-Za-z0-9]+)?$/i.test(name);
      for (const h of hits) {
        let cur = h.object;
        let buildingName = null;
        while (cur && cur !== modelRef.current) {
          if (isGroup(cur.name)) { buildingName = cur.name; break; }
          cur = cur.parent;
        }
        if (!buildingName) {
          const m = (h.object.name || "").match(/^(Building[_\-\s]?[A-Za-z0-9]+)/i);
          if (m) buildingName = m[1];
        }
        if (buildingName) {
          const detailUrl = buildingModelMap[buildingName];
          if (detailUrl) {
            navigate("/building", { state: { modelUrl: detailUrl, name: buildingName } });
          } else {
            console.log("Clicked building (no mapping):", buildingName);
          }
          break;
        }
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    // Animate + update label positions
    let rafId;
    const tmp = new THREE.Vector3();
    const tick = () => {
      rafId = requestAnimationFrame(tick);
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
      const w = container.clientWidth, h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    // Cleanup
    return () => {
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      if (rafId) cancelAnimationFrame(rafId);
      controls.dispose();
      renderer.dispose();
      renderer.domElement?.parentNode?.removeChild(renderer.domElement);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats?.forEach((m) => m?.dispose?.());
      });
      sceneRef.current = cameraRef.current = rendererRef.current = controlsRef.current = modelRef.current = null;
      labelItemsRef.current = [];
      setLabelItems([]);
    };
  }, [modelUrl, navigate]);

  return (
    <div ref={mountRef} style={{ width: "100vw", height: "100vh", position: "relative" }}>
      {/* Tooltip overlay WITH generic eye toggle */}
      <TooltipLayer>
        {labelItems.map((lbl) => (
          <TooltipLabel key={lbl.id} ref={lbl.ref} text={lbl.name} subtext={lbl.subtext} />
        ))}
      </TooltipLayer>
    </div>
  );
};

export default CompoundView;
