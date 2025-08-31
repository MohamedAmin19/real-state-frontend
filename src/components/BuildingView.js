// src/components/BuildingView.js
import React, { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// 🔑 Your floor files live directly in /public
const floorModelMap = {
  Floor_01: "/floor.glb",
  Floor_02: "/basic_house_map.glb",
};

const BuildingView = () => {
  const mountRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const modelRef = useRef(null);
  const navigate = useNavigate();

  const { state } = useLocation();
  const modelUrl = state?.modelUrl || "/modern_building.glb";

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    console.log("🧱 BuildingView loading model:", modelUrl);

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

    // Load the building glb
    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        console.log("✅ Building GLB loaded:", modelUrl);
        const model = gltf.scene;
        scene.add(model);
        modelRef.current = model;

        // Frame
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        model.position.sub(center);
        const dist = (size / (2 * Math.tan((Math.PI * camera.fov) / 360))) * 1.5;
        camera.position.copy(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(dist));
        camera.near = size / 100;
        camera.far = size * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();
      },
      undefined,
      (err) => console.error("❌ Building GLB load error:", err)
    );

    // ----- Picking (Door_Floor_01, Door_Floor_02, allow suffixes/children)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const setPointer = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    // Looser pattern to allow suffixes like .001, _Mesh, etc.
    const doorRegex = /^Door[_\-\s]?Floor[_\-\s]?(\d+)(?:[._\-\s].*)?$/i;

    const extractFloorId = (name) => {
      const m = (name || "").match(doorRegex);
      return m ? `Floor_${m[1].padStart(2, "0")}` : null;
    };

    // Walk up parents to find the clickable door (in case the hit is on a child)
    const resolveFloorFromHit = (obj) => {
      let cur = obj;
      while (cur && cur !== modelRef.current) {
        const id = extractFloorId(cur.name);
        if (id) return id;
        cur = cur.parent;
      }
      return null;
    };

    const onPointerMove = (e) => {
      if (!modelRef.current) return;
      setPointer(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      const overDoor = hits.some((h) => !!resolveFloorFromHit(h.object));
      renderer.domElement.style.cursor = overDoor ? "pointer" : "default";
    };

    const onPointerDown = (e) => {
      if (!modelRef.current) return;
      setPointer(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      if (!hits.length) return;

      for (const h of hits) {
        console.log("🖱️ hit object:", h.object.name);
        const floorId = resolveFloorFromHit(h.object);
        console.log("↳ resolved floorId:", floorId);
        if (floorId) {
          const floorUrl = floorModelMap[floorId];
          console.log("↳ floorUrl:", floorUrl);
          if (floorUrl) {
            console.log("➡️ navigating to /floor with:", { modelUrl: floorUrl, name: floorId });
            navigate("/floor", { state: { modelUrl: floorUrl, name: floorId } });
          } else {
            console.warn("⚠️ No floorModelMap entry for", floorId);
          }
          break;
        }
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    // animate
    let raf;
    const tick = () => { raf = requestAnimationFrame(tick); controls.update(); renderer.render(scene, camera); };
    tick();

    const onResize = () => {
      const w = container.clientWidth, h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
      renderer.domElement?.remove();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats?.forEach((m) => m?.dispose?.());
      });
      modelRef.current = null;
    };
  }, [modelUrl, navigate]);

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
    </div>
  );
};

export default BuildingView;
