import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WALL_FINISHES } from './wallArtLogic';
import { useTheme } from '../../theme/ThemeContext';

const WallArtViewport3D = forwardRef(function WallArtViewport3D({
  data,
  finishId = 'birch',
  explode = 0,
  lightAngleDeg = 35,
  showWallBackdrop = true,
}, ref) {
  const { isLight } = useTheme();
  const mountRef = useRef(null);
  const stateRef = useRef({ explode, lightAngleDeg });
  const threeRef = useRef({
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    group: null,
    keyLight: null,
    backdropMesh: null,
    entries: [],
  });

  useEffect(() => {
    stateRef.current.explode = explode;
    stateRef.current.lightAngleDeg = lightAngleDeg;
    if (threeRef.current.keyLight) {
      const rad = (lightAngleDeg * Math.PI) / 180;
      threeRef.current.keyLight.position.set(Math.sin(rad) * 420, 260, Math.cos(rad) * 320);
    }
  }, [explode, lightAngleDeg]);

  useEffect(() => {
    if (threeRef.current.backdropMesh) {
      threeRef.current.backdropMesh.visible = showWallBackdrop;
    }
  }, [showWallBackdrop]);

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

    const camera = new THREE.PerspectiveCamera(38, w / h, 1, 4000);
    camera.position.set(220, 120, 520);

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
    controls.minDistance = 120;
    controls.maxDistance = 1600;

    scene.add(new THREE.HemisphereLight('#dceeff', '#141c28', 0.65));

    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.85);
    keyLight.position.set(240, 260, 260);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 50;
    keyLight.shadow.camera.far = 1400;
    keyLight.shadow.camera.left = -400;
    keyLight.shadow.camera.right = 400;
    keyLight.shadow.camera.top = 350;
    keyLight.shadow.camera.bottom = -350;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fill = new THREE.DirectionalLight('#60a5fa', 0.35);
    fill.position.set(-300, -100, 180);
    scene.add(fill);

    // Subtle matte gallery wall behind sculpture
    const backdropMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 900),
      new THREE.MeshStandardMaterial({ color: '#111824', roughness: 0.95 })
    );
    backdropMesh.position.z = -3;
    backdropMesh.receiveShadow = true;
    scene.add(backdropMesh);

    const group = new THREE.Group();
    scene.add(group);

    threeRef.current = { renderer, scene, camera, controls, group, keyLight, backdropMesh, entries: [] };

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
      const k = stateRef.current.explode / 100;
      for (const item of threeRef.current.entries) {
        const { part, mesh } = item;
        mesh.position.set(
          part.pos[0] + part.explode[0] * k,
          part.pos[1] + part.explode[1] * k,
          part.pos[2] + part.explode[2] * k
        );
        mesh.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
      }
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
    const { scene, backdropMesh } = threeRef.current;
    if (!scene) return;
    scene.background = new THREE.Color(isLight ? '#f1f4f8' : '#101113');
    if (backdropMesh?.material) {
      backdropMesh.material.color.set(isLight ? '#e8ecf2' : '#17191d');
    }
  }, [isLight]);

  useEffect(() => {
    const { group } = threeRef.current;
    if (!group || !data) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      c.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      group.remove(c);
    }

    const fin = WALL_FINISHES.find((f) => f.id === finishId) || WALL_FINISHES[0];
    const edgeMat = new THREE.MeshStandardMaterial({ color: fin.edge, roughness: 0.94 });
    const baseFaceMat = new THREE.MeshStandardMaterial({ color: fin.face, roughness: 0.78 });

    const entries = [];
    const totalRibs = Math.max(1, data.stats.ribCount);

    for (const part of data.parts) {
      const shape = new THREE.Shape();
      part.outer.forEach(([x, y], idx) => {
        if (idx === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, { depth: data.thicknessMm, bevelEnabled: false });
      geom.computeVertexNormals();

      let faceMat = baseFaceMat;
      if (fin.isGradient && part.type === 'rib') {
        const c = new THREE.Color('#0284c7').lerp(new THREE.Color('#34d399'), part.index / totalRibs);
        faceMat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 });
      }

      const mesh = new THREE.Mesh(geom, [faceMat, edgeMat]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      group.add(mesh);
      entries.push({ part, mesh });
    }

    threeRef.current.entries = entries;
  }, [data, finishId]);

  return <div ref={mountRef} className="w-full h-full select-none bg-[#090d14]" />;
});

export default WallArtViewport3D;
