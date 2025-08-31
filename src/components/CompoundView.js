// src/components/CompoundView.js
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";


  // 🔑 Map each building name (as it appears in Blender/GLB) to its detail GLB
  const buildingModelMap = {
    Building_A:  "/buildingtest.glb",
    Building_B:  "/glass_curved_building.glb"
  };

const CompoundView = () => {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const modelRef = useRef(null);
  const navigate = useNavigate();

  const { state } = useLocation();
  const modelUrl = state?.modelUrl || "/new_buildings.glb";

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Scene / Camera / Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3f4f6);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 2000);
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
        const dist = (size / (2 * Math.tan((Math.PI * camera.fov) / 360))) * 1.4;
        camera.position.copy(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(dist));
        camera.near = size / 100;
        camera.far = size * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();
      },
      undefined,
      (err) => console.error("GLB load error:", err)
    );

    // Raycasting with regex fallback to derive building id from child names
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const setPointerFromEvent = (event) => {
      const rect = rendererRef.current.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getBuildingFromHit = (obj) => {
      if (!obj) return null;
      // Prefer a true building parent if you created one in Blender:
      let cur = obj;
      const isBuildingGroup = (name) => !!name && /^Building([_\-\s][A-Za-z0-9]+)?$/i.test(name);
      while (cur && cur.parent && cur.parent !== modelRef.current) {
        if (isBuildingGroup(cur.name)) return cur;
        cur = cur.parent;
      }
      if (isBuildingGroup(cur?.name)) return cur;

      // Fallback: parse from mesh name (e.g., "Building_05_Roof_tiles_0" -> "Building_05")
      const m = (obj.name || "").match(/^(Building[_\-\s]?[A-Za-z0-9]+)/i);
      if (m) return { name: m[1], userData: {} };
      return null;
    };

    const onPointerMove = (e) => {
      if (!modelRef.current) return;
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      const over = hits.some((h) => !!getBuildingFromHit(h.object));
      rendererRef.current.domElement.style.cursor = over ? "pointer" : "default";
    };

    const onPointerDown = (e) => {
      if (!modelRef.current) return;
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObject(modelRef.current, true);
      if (!hits.length) return;

      for (const h of hits) {
        const building = getBuildingFromHit(h.object);
        if (building) {
          const buildingKey = building.name; // e.g., "Building_05"
          const detailUrl = buildingModelMap[buildingKey];

          if (detailUrl) {
            // Navigate to BuildingView and pass the specific GLB url + name
            navigate("/building", { state: { modelUrl: detailUrl, name: buildingKey } });
          } else {
            console.log("Clicked building (no mapping found):", buildingKey);
          }
          break;
        }
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    // Animate
    let rafId;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      controls.update();
      renderer.render(scene, camera);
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
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.());
      });
      sceneRef.current = cameraRef.current = rendererRef.current = controlsRef.current = modelRef.current = null;
    };
  }, [modelUrl, navigate]);

  return <div ref={mountRef} style={{ width: "100vw", height: "100vh" }} />;
};

export default CompoundView;
