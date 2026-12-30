import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useTheme } from '../../theme/ThemeContext';

const SlicerViewport3D = forwardRef(function SlicerViewport3D({
  data,
  renderStyle = 'slices', // 'slices' | 'hybrid' | 'mesh'
  explode = 0,            // 0..100
  visibleLayerCount = 999,
  materialMode = 'birch', // 'birch' | 'walnut' | 'acrylic'
}, ref) {
  const { isLight } = useTheme();
  const mountRef = useRef(null);
  const stateRef = useRef({ explode, visibleLayerCount });
  const threeRef = useRef({ renderer: null, scene: null, camera: null, controls: null, group: null, gridGroup: null, sliceGroups: [] });

  useEffect(() => {
    stateRef.current.explode = explode;
    stateRef.current.visibleLayerCount = visibleLayerCount;
  }, [explode, visibleLayerCount]);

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

    const camera = new THREE.PerspectiveCamera(40, w / h, 1, 3000);
    camera.position.set(145, 115, 165);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 40, 0);

    scene.add(new THREE.HemisphereLight('#e0f2fe', '#1e293b', 0.9));
    const key = new THREE.DirectionalLight('#fff8ec', 1.55);
    key.position.set(180, 260, 180);
    key.castShadow = true;
    scene.add(key);

    const fill = new THREE.DirectionalLight('#38bdf8', 0.5);
    fill.position.set(-180, 100, -160);
    scene.add(fill);

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    const group = new THREE.Group();
    scene.add(group);

    threeRef.current = { renderer, scene, camera, controls, group, gridGroup, sliceGroups: [] };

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
      const { explode: ex, visibleLayerCount: vMax } = stateRef.current;
      const gap = (ex / 100) * 6.5;

      for (const sg of threeRef.current.sliceGroups) {
        sg.obj.visible = sg.index < vMax;
        sg.obj.position.y = sg.baseY + sg.index * gap;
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
    gridGroup.add(new THREE.GridHelper(320, 16, isLight ? '#cbd5e1' : '#2c2f36', isLight ? '#dde3ec' : '#1c1e23'));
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

    const sliceGroups = [];

    // 1. Optional Original 3D Mesh (in 'mesh' or 'hybrid' modes)
    if (renderStyle === 'mesh' || renderStyle === 'hybrid') {
      const posArr = new Float32Array(data.orientedTris.length * 9);
      let ptr = 0;
      for (const tri of data.orientedTris) {
        for (const [x, y, z] of tri) {
          // Convert Z-up slicer space -> Y-up Three.js space
          posArr[ptr++] = x;
          posArr[ptr++] = z - data.minZ;
          posArr[ptr++] = -y;
        }
      }
      const meshGeom = new THREE.BufferGeometry();
      meshGeom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      meshGeom.computeVertexNormals();

      const meshMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.4,
        metalness: 0.15,
        transparent: renderStyle === 'hybrid',
        opacity: renderStyle === 'hybrid' ? 0.25 : 0.92,
        side: THREE.DoubleSide,
      });
      const stlMesh = new THREE.Mesh(meshGeom, meshMat);
      group.add(stlMesh);
    }

    // 2. Extruded Real Laser-Cut Slices (in 'slices' or 'hybrid' modes)
    if (renderStyle === 'slices' || renderStyle === 'hybrid') {
      const isAcrylic = materialMode === 'acrylic';
      const faceMat = new THREE.MeshStandardMaterial({
        color: materialMode === 'walnut' ? '#6d4528' : isAcrylic ? '#7dd3fc' : '#d8ba8e',
        roughness: isAcrylic ? 0.12 : 0.78,
        transparent: isAcrylic,
        opacity: isAcrylic ? 0.45 : 1.0,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: isAcrylic ? '#38bdf8' : '#4a2e16', // Charred laser edge
        roughness: isAcrylic ? 0.2 : 0.94,
      });

      for (const sl of data.slices) {
        const slGroup = new THREE.Group();
        const baseY = sl.zMm;

        for (const outer of sl.outers) {
          if (outer.length < 3) continue;
          const shape = new THREE.Shape();
          outer.forEach(([x, y], idx) => {
            if (idx === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
          });
          shape.closePath();

          // Punch inner holes & dowel pin holes
          for (const hole of sl.holes) {
            if (hole.length < 3) continue;
            const hp = new THREE.Path();
            hole.forEach(([x, y], idx) => {
              if (idx === 0) hp.moveTo(x, y);
              else hp.lineTo(x, y);
            });
            hp.closePath();
            shape.holes.push(hp);
          }

          const geom = new THREE.ExtrudeGeometry(shape, { depth: data.thicknessMm, bevelEnabled: false });
          geom.rotateX(-Math.PI / 2); // Map 2D XY + extrude Z -> XZ plane + extrude +Y
          geom.computeVertexNormals();

          const mesh = new THREE.Mesh(geom, [faceMat, edgeMat]);
          mesh.castShadow = !isAcrylic;
          mesh.receiveShadow = true;
          slGroup.add(mesh);
        }

        slGroup.position.y = baseY;
        group.add(slGroup);
        sliceGroups.push({ index: sl.index, baseY, obj: slGroup });
      }
    }

    threeRef.current.sliceGroups = sliceGroups;
  }, [data, renderStyle, materialMode]);

  return <div ref={mountRef} className="w-full h-full select-none bg-[#080d14]" />;
});

export default SlicerViewport3D;
