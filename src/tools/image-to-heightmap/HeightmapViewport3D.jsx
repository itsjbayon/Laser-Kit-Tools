import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RELIEF_MATERIALS } from './heightmapLogic';
import { useTheme } from '../../theme/ThemeContext';

const HeightmapViewport3D = forwardRef(function HeightmapViewport3D({
  result,
  materialId = 'maple',
  lightAngleDeg = 42,
  wireframe = false,
  autoRotate = false,
}, ref) {
  const { isLight } = useTheme();
  const mountRef = useRef(null);
  const stateRef = useRef({ autoRotate });
  const threeRef = useRef({ renderer: null, scene: null, camera: null, controls: null, group: null, gridGroup: null, keyLight: null });

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (threeRef.current.keyLight) {
      const rad = (lightAngleDeg * Math.PI) / 180;
      threeRef.current.keyLight.position.set(Math.sin(rad) * 260, 145, Math.cos(rad) * 220);
    }
  }, [lightAngleDeg]);

  useImperativeHandle(ref, () => ({
    capturePng: () => {
      const { renderer, scene, camera } = threeRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101113');

    const camera = new THREE.PerspectiveCamera(38, w / h, 1, 3000);
    camera.position.set(0, 145, 195);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 50;
    controls.maxDistance = 900;

    scene.add(new THREE.HemisphereLight('#d8ecff', '#1b2230', 0.52));

    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.9);
    keyLight.position.set(170, 145, 160);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.4);
    rimLight.position.set(-200, 90, -180);
    scene.add(rimLight);

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    const group = new THREE.Group();
    scene.add(group);

    threeRef.current = { renderer, scene, camera, controls, group, gridGroup, keyLight };

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const nw = Math.max(100, e.contentRect.width);
        const nh = Math.max(100, e.contentRect.height);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.autoRotate = stateRef.current.autoRotate;
      controls.autoRotateSpeed = 1.1;
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const { scene, gridGroup } = threeRef.current;
    if (!scene || !gridGroup) return;
    scene.background = new THREE.Color(isLight ? '#f1f4f8' : '#101113');
    while (gridGroup.children.length > 0) {
      const c = gridGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
      gridGroup.remove(c);
    }
    const grid = new THREE.GridHelper(360, 18, isLight ? '#cbd5e1' : '#2c2f36', isLight ? '#dde3ec' : '#1c1e23');
    grid.position.y = -0.2;
    gridGroup.add(grid);
  }, [isLight]);

  // Rebuild displaced 3D relief mesh + solid CNC base block
  useEffect(() => {
    const { group } = threeRef.current;
    if (!group || !result) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      c.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      group.remove(c);
    }

    const { w, h, heightData, widthMm, heightMm, reliefHeightMm, baseThicknessMm } = result;
    const matCfg = RELIEF_MATERIALS.find((m) => m.id === materialId) || RELIEF_MATERIALS[0];

    // Displaced top relief plane (lying flat on XZ, relief rises along +Y)
    const planeGeom = new THREE.PlaneGeometry(widthMm, heightMm, w - 1, h - 1);
    const pos = planeGeom.attributes.position;
    const colors = matCfg.isHeatmap ? new Float32Array(pos.count * 3) : null;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const val = heightData[idx];
        pos.setZ(idx, val * reliefHeightMm);
        if (colors) {
          const r = Math.max(0, Math.min(1, 1.8 * val - 0.55));
          const g = Math.sin(val * Math.PI * 0.92);
          const b = Math.max(0, Math.min(1, 0.75 - 0.9 * val + 0.35 * Math.sin(val * Math.PI)));
          colors[idx * 3] = r;
          colors[idx * 3 + 1] = g;
          colors[idx * 3 + 2] = b;
        }
      }
    }
    if (colors) {
      planeGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    planeGeom.rotateX(-Math.PI / 2);
    planeGeom.computeVertexNormals();

    const reliefMat = new THREE.MeshStandardMaterial({
      color: matCfg.isHeatmap ? '#ffffff' : matCfg.color,
      vertexColors: Boolean(matCfg.isHeatmap),
      roughness: matCfg.roughness,
      metalness: matCfg.metalness,
      wireframe,
      side: THREE.DoubleSide,
    });

    const reliefMesh = new THREE.Mesh(planeGeom, reliefMat);
    reliefMesh.position.y = baseThicknessMm;
    reliefMesh.castShadow = true;
    reliefMesh.receiveShadow = true;
    group.add(reliefMesh);

    // Solid CNC base slab beneath relief
    if (!wireframe) {
      const baseGeom = new THREE.BoxGeometry(widthMm, baseThicknessMm, heightMm);
      const baseMat = new THREE.MeshStandardMaterial({
        color: matCfg.isHeatmap ? '#1e293b' : matCfg.color,
        roughness: Math.min(0.92, matCfg.roughness + 0.12),
        metalness: matCfg.metalness * 0.7,
      });
      const baseMesh = new THREE.Mesh(baseGeom, baseMat);
      baseMesh.position.y = baseThicknessMm / 2;
      baseMesh.receiveShadow = true;
      group.add(baseMesh);
    }
  }, [result, materialId, wireframe]);

  return <div ref={mountRef} className="w-full h-full select-none bg-[#080d14]" />;
});

export default HeightmapViewport3D;
