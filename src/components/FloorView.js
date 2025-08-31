// src/components/FloorView.js
import React, { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export default function FloorView() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);

  const { state } = useLocation();
  const modelUrl = state?.modelUrl || "/floor.glb";

  useEffect(() => {
    console.log("🏢 FloorView loading model:", modelUrl);

    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 2000);
    camera.position.set(4, 3, 6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    scene.add(new THREE.AmbientLight(0xffffff, 1));
    const dir = new THREE.DirectionalLight(0xffffff, 1);
    dir.position.set(6, 12, 8);
    scene.add(dir);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        console.log("✅ Floor GLB loaded:", modelUrl);
        const model = gltf.scene;
        scene.add(model);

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
      (err) => console.error("❌ floor GLB load error:", err)
    );

    let raf;
    const tick = () => { raf = requestAnimationFrame(tick); controls.update(); renderer.render(scene, camera); };
    tick();

    const onResize = () => {
      if (!rendererRef.current || !cameraRef.current) return;
      const w = el.clientWidth, h = el.clientHeight;
      rendererRef.current.setSize(w, h);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      if (raf) cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
      renderer.domElement?.remove();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats?.forEach((m) => m?.dispose?.());
      });
      sceneRef.current = cameraRef.current = rendererRef.current = null;
    };
  }, [modelUrl]);

  return <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />;
}
