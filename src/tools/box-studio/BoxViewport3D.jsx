import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MATERIAL_PRESETS } from './boxStudioEngine';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';

// ============================================================================
// PROCEDURAL WOOD / MDF / ACRYLIC TEXTURE CACHE
// ============================================================================

const textureCache = new Map();

function getMaterialTextures(matPreset) {
  if (textureCache.has(matPreset.id)) {
    return textureCache.get(matPreset.id);
  }

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base fill
  ctx.fillStyle = matPreset.faceColor;
  ctx.fillRect(0, 0, size, size);

  if (matPreset.id === 'birch' || matPreset.id === 'walnut' || matPreset.id === 'bamboo') {
    // Organic wood grain fibers
    const lineCount = matPreset.id === 'bamboo' ? 95 : 140;
    for (let i = 0; i < lineCount; i++) {
      const y = (i / lineCount) * size;
      ctx.strokeStyle = matPreset.grainColor;
      ctx.globalAlpha = matPreset.id === 'bamboo' ? 0.22 : (0.12 + (i % 5) * 0.035);
      ctx.lineWidth = matPreset.id === 'bamboo' ? 1.5 : (1 + (i % 4) * 1.1);
      ctx.beginPath();
      const waveAmp = matPreset.id === 'bamboo' ? 1.5 : (3 + (i % 7) * 1.4);
      const waveFreq = 0.008 + (i % 5) * 0.002;
      const phase = i * 1.3;
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Subtle wood knots/bands
    if (matPreset.id === 'birch' || matPreset.id === 'walnut') {
      for (let k = 0; k < 4; k++) {
        const kx = (k * 137 + 80) % size;
        const ky = (k * 193 + 60) % size;
        ctx.strokeStyle = matPreset.grainColor;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 45, 10, 0.06 * k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (matPreset.id === 'mdf' || matPreset.id === 'cardboard') {
    // Speckled fiber noise
    for (let i = 0; i < 4500; i++) {
      const x = (i * 73.13) % size;
      const y = (i * 191.77) % size;
      ctx.fillStyle = i % 2 === 0 ? matPreset.grainColor : '#ffffff';
      ctx.globalAlpha = i % 2 === 0 ? 0.24 : 0.05;
      ctx.fillRect(x, y, matPreset.id === 'cardboard' ? 6 : 2, 2);
    }
  } else if (matPreset.id === 'matte-blk') {
    for (let i = 0; i < 2000; i++) {
      const x = (i * 97.3) % size;
      const y = (i * 151.1) % size;
      ctx.fillStyle = '#334155';
      ctx.globalAlpha = 0.08;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.008, 0.008);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  textureCache.set(matPreset.id, tex);
  return tex;
}

// ============================================================================
// BUILD EXTRUDED PANEL MESH FROM 2D POLYGON + HOLES
// ============================================================================

function buildPanelGeometry(panel, thickness) {
  if (!panel.perimeter || panel.perimeter.length < 3) return null;

  const shape = new THREE.Shape();
  panel.perimeter.forEach(([u, v], idx) => {
    if (idx === 0) shape.moveTo(u, v);
    else shape.lineTo(u, v);
  });
  shape.closePath();

  // Punch inner cutouts (mortise slots, handles, pivot holes)
  for (const holePts of panel.holes || []) {
    if (!holePts || holePts.length < 3) continue;
    const hole = new THREE.Path();
    holePts.forEach(([u, v], idx) => {
      if (idx === 0) hole.moveTo(u, v);
      else hole.lineTo(u, v);
    });
    hole.closePath();
    shape.holes.push(hole);
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geom.computeVertexNormals();
  return geom;
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

// ============================================================================
// MAIN THREE.JS VIEWPORT COMPONENT
// ============================================================================

const BoxViewport3D = forwardRef(function BoxViewport3D({
  boxData,
  materialId = 'birch',
  assembly = 100,        // 0 (Flat) .. 50 (Exploded) .. 100 (Assembled)
  lidOpen = false,
  showGrid = true,
  showDividers = true,
  showDimensions = true,
  blueprintMode = false,
  autoRotate = false,
  cameraPreset = 'perspective',
  cameraTrigger = 0,
  hiddenPartIds = [],
  unit = 'mm',
  onHidePart,
  onToggleLid,
}, ref) {
  const { t } = useI18n();
  const { isLight } = useTheme();
  const mountRef = useRef(null);
  const [hoveredPart, setHoveredPart] = useState(null);
  const [dimLabels, setDimLabels] = useState([]);

  // Mutable animation & scene state refs
  const stateRef = useRef({
    assembly,
    lidOpen,
    lidProgress: lidOpen ? 1 : 0,
    blueprintMode,
    showDividers,
    showDimensions,
    hiddenPartIds,
    autoRotate,
    unit,
    onHidePart,
    onToggleLid,
  });

  useEffect(() => {
    stateRef.current.assembly = assembly;
    stateRef.current.lidOpen = lidOpen;
    stateRef.current.blueprintMode = blueprintMode;
    stateRef.current.showDividers = showDividers;
    stateRef.current.showDimensions = showDimensions;
    stateRef.current.hiddenPartIds = hiddenPartIds;
    stateRef.current.autoRotate = autoRotate;
    stateRef.current.unit = unit;
    stateRef.current.onHidePart = onHidePart;
    stateRef.current.onToggleLid = onToggleLid;
  }, [assembly, lidOpen, blueprintMode, showDividers, showDimensions, hiddenPartIds, autoRotate, unit, onHidePart, onToggleLid]);

  const threeRef = useRef({
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    hemiLight: null,
    fillLight: null,
    rimLight: null,
    floorMat: null,
    boxGroup: null,
    gridGroup: null,
    dimGroup: null,
    panelEntries: [], // { panel, pivot, mesh, wire, boxDims }
    targetCamPos: null,
    targetLookAt: null,
  });

  // Expose PNG snapshot method to parent
  useImperativeHandle(ref, () => ({
    capturePng: () => {
      const { renderer, scene, camera } = threeRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
  }));

  // --------------------------------------------------------------------------
  // 1. INITIALIZE SCENE, CAMERA, LIGHTS, FLOOR GRID, & RENDER LOOP ONCE
  // --------------------------------------------------------------------------
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101113');
    scene.fog = new THREE.FogExp2('#101113', 0.0007);

    // Camera
    const camera = new THREE.PerspectiveCamera(40, width / height, 1, 5000);
    camera.position.set(220, 175, 240);

    // Renderer (preserveDrawingBuffer for PNG export)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 40;
    controls.maxDistance = 1600;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 35, 0);

    // Lighting — Studio 3-point setup
    const hemiLight = new THREE.HemisphereLight('#e2f1ff', '#1e293b', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.45);
    keyLight.position.set(220, 360, 200);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 1200;
    const d = 320;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#93c5fd', 0.5);
    fillLight.position.set(-240, 140, -180);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#34d399', 0.28);
    rimLight.position.set(0, 100, -280);
    scene.add(rimLight);

    // Shadow-receiving floor
    const floorGeom = new THREE.PlaneGeometry(2400, 2400);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.42 });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.15;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Reference Grid + Subtle Concentric Rings (theme-synced in effect)
    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    // Main Box Group & 3D Dimensions Group
    const boxGroup = new THREE.Group();
    scene.add(boxGroup);

    const dimGroup = new THREE.Group();
    scene.add(dimGroup);

    threeRef.current = {
      renderer,
      scene,
      camera,
      controls,
      hemiLight,
      fillLight,
      rimLight,
      floorMat,
      boxGroup,
      gridGroup,
      dimGroup,
      panelEntries: [],
      targetCamPos: null,
      targetLookAt: null,
    };

    // Raycaster for hover & click-to-hide / click-lid
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = null;
    let lastHoverId = null;

    const getHitPanel = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const visibleMeshes = threeRef.current.panelEntries
        .filter((e) => e.pivot.visible)
        .map((e) => e.mesh);
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      return hits.length > 0 ? hits[0].object.userData.panel : null;
    };

    const onPointerDown = (e) => {
      if (e.button === 0) {
        pointerDownPos = { x: e.clientX, y: e.clientY };
        // Cancel smooth camera lerp when user manually drags
        threeRef.current.targetCamPos = null;
        threeRef.current.targetLookAt = null;
      }
    };

    const onPointerMove = (e) => {
      const hit = getHitPanel(e.clientX, e.clientY);
      const nextId = hit ? hit.id : null;
      if (nextId !== lastHoverId) {
        lastHoverId = nextId;
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
        setHoveredPart(hit || null);
      }
    };

    const onPointerUp = (e) => {
      if (e.button !== 0 || !pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 5) return; // Was an orbit drag, not a click

      const hit = getHitPanel(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.category === 'lid') {
        if (stateRef.current.onToggleLid) stateRef.current.onToggleLid();
      } else {
        if (stateRef.current.onHidePart) stateRef.current.onHidePart(hit.id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp responsive viewport
    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObs.observe(container);

    // Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let labelFrameCounter = 0;

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const st = stateRef.current;

      // Smooth lid open/close interpolation
      const targetLid = st.lidOpen ? 1 : 0;
      st.lidProgress += (targetLid - st.lidProgress) * Math.min(1, dt * 8);
      if (Math.abs(targetLid - st.lidProgress) < 0.001) st.lidProgress = targetLid;

      // Camera smooth transition to presets
      if (threeRef.current.targetCamPos && threeRef.current.targetLookAt) {
        camera.position.lerp(threeRef.current.targetCamPos, Math.min(1, dt * 7));
        controls.target.lerp(threeRef.current.targetLookAt, Math.min(1, dt * 7));
        if (
          camera.position.distanceTo(threeRef.current.targetCamPos) < 0.5 &&
          controls.target.distanceTo(threeRef.current.targetLookAt) < 0.5
        ) {
          threeRef.current.targetCamPos = null;
          threeRef.current.targetLookAt = null;
        }
      }

      controls.autoRotate = st.autoRotate;
      controls.autoRotateSpeed = 1.4;
      controls.update();

      // Update every panel's pose based on `assembly` (0..100) + `lidProgress` (0..1)
      const asm = st.assembly / 100; // 0 = flat, 0.5 = exploded, 1 = assembled
      const hiddenSet = new Set(st.hiddenPartIds);

      for (const entry of threeRef.current.panelEntries) {
        const { panel, pivot, boxDims } = entry;
        const isDividerHidden = panel.category === 'divider' && !st.showDividers;
        pivot.visible = !isDividerHidden && !hiddenSet.has(panel.id);

        const cx = boxDims.W / 2;
        const cz = boxDims.D / 2;

        // Compute pose at assembled, exploded, and flat
        const aPos = [panel.pos[0] - cx, panel.pos[1], panel.pos[2] - cz];
        const aRot = panel.rot;

        const ePos = [
          aPos[0] + panel.explode[0],
          aPos[1] + panel.explode[1],
          aPos[2] + panel.explode[2],
        ];
        const eRot = aRot;

        const fPos = [panel.flatPos[0] - cx, panel.flatPos[1], panel.flatPos[2] - cz];
        const fRot = panel.flatRot;

        let px, py, pz, rx, ry, rz;

        if (asm >= 0.5) {
          // 0.5 (Exploded) -> 1.0 (Assembled)
          const k = smoothstep((asm - 0.5) * 2);
          px = ePos[0] + (aPos[0] - ePos[0]) * k;
          py = ePos[1] + (aPos[1] - ePos[1]) * k;
          pz = ePos[2] + (aPos[2] - ePos[2]) * k;
          rx = aRot[0];
          ry = aRot[1];
          rz = aRot[2];
        } else {
          // 0.0 (Flat) -> 0.5 (Exploded)
          const k = smoothstep(asm * 2);
          px = fPos[0] + (ePos[0] - fPos[0]) * k;
          py = fPos[1] + (ePos[1] - fPos[1]) * k;
          pz = fPos[2] + (ePos[2] - fPos[2]) * k;
          rx = fRot[0] + (eRot[0] - fRot[0]) * k;
          ry = fRot[1] + (eRot[1] - fRot[1]) * k;
          rz = fRot[2] + (eRot[2] - fRot[2]) * k;
        }

        // Apply Lid Open/Close Animation when mostly assembled (asm > 0.7)
        const lidAnimWeight = smoothstep((asm - 0.65) / 0.35) * st.lidProgress;
        if (panel.category === 'lid' && lidAnimWeight > 0.001) {
          if (panel.lidAnim === 'lift') {
            py += Math.max(42, boxDims.H * 0.85) * lidAnimWeight;
          } else if (panel.lidAnim === 'slide') {
            pz += (panel.slideDist || boxDims.D * 0.7) * lidAnimWeight;
          } else if (panel.lidAnim === 'hinge-back' && panel.hingeAxis) {
            // Rotate around horizontal rear axis at (0, hy, hz)
            const hy = panel.hingeAxis[1];
            const hz = panel.hingeAxis[2] - cz;
            const angle = -Math.PI * 0.58 * lidAnimWeight; // Opens upward & backward ~105°
            const dy = py - hy;
            const dz = pz - hz;
            py = hy + dy * Math.cos(angle) - dz * Math.sin(angle);
            pz = hz + dy * Math.sin(angle) + dz * Math.cos(angle);
            rx += angle;
          } else if (panel.lidAnim === 'door-left' && panel.hingeAxis) {
            const hx = panel.hingeAxis[0] - cx;
            const hy = panel.hingeAxis[1];
            const angle = Math.PI * 0.64 * lidAnimWeight; // Swings open left
            const dx = px - hx;
            const dy = py - hy;
            px = hx + dx * Math.cos(angle) - dy * Math.sin(angle);
            py = hy + dx * Math.sin(angle) + dy * Math.cos(angle);
            rz += angle;
          } else if (panel.lidAnim === 'door-right' && panel.hingeAxis) {
            const hx = panel.hingeAxis[0] - cx;
            const hy = panel.hingeAxis[1];
            const angle = -Math.PI * 0.64 * lidAnimWeight; // Swings open right
            const dx = px - hx;
            const dy = py - hy;
            px = hx + dx * Math.cos(angle) - dy * Math.sin(angle);
            py = hy + dx * Math.sin(angle) + dy * Math.cos(angle);
            rz += angle;
          }
        }

        pivot.position.set(px, py, pz);
        pivot.rotation.set(rx, ry, rz);
      }

      // Project 3D Dimension Labels to 2D Screen Space (throttled smoothly every 2 frames)
      labelFrameCounter++;
      if (st.showDimensions && threeRef.current.dimAnchors && labelFrameCounter % 2 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const projected = threeRef.current.dimAnchors.map((anc) => {
          const v = anc.pos.clone().project(camera);
          const x = (v.x * 0.5 + 0.5) * w;
          const y = (-v.y * 0.5 + 0.5) * h;
          const visible = v.z < 1.0 && x > -40 && x < w + 40 && y > -20 && y < h + 20;
          const roundedMm = Math.abs(anc.mm - Math.round(anc.mm)) < 0.05
            ? `${Math.round(anc.mm)} mm`
            : `${anc.mm.toFixed(1)} mm`;
          const valStr = st.unit === 'in'
            ? `${(anc.mm / 25.4).toFixed(2)} in`
            : roundedMm;
          return { id: anc.id, label: anc.label, text: valStr, x, y, visible };
        });
        setDimLabels(projected);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // --------------------------------------------------------------------------
  // 2. SYNC SCENE THEME (INDUSTRIAL CARBON DARK vs DAYLIGHT STUDIO LIGHT)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const { scene, hemiLight, fillLight, rimLight, floorMat, gridGroup } = threeRef.current;
    if (!scene || !gridGroup) return;

    const bgHex = isLight ? '#f1f4f8' : '#101113';
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.00042 : 0.0007);

    if (hemiLight) {
      hemiLight.color.set(isLight ? '#ffffff' : '#f3eee8');
      hemiLight.groundColor.set(isLight ? '#cbd5e1' : '#18191c');
      hemiLight.intensity = isLight ? 1.25 : 0.9;
    }
    if (fillLight) {
      fillLight.color.set(isLight ? '#e2e8f0' : '#cfd4df');
      fillLight.intensity = isLight ? 0.55 : 0.45;
    }
    if (rimLight) {
      rimLight.color.set(isLight ? '#fff7ed' : '#ff8a4c');
      rimLight.intensity = isLight ? 0.35 : 0.24;
    }
    if (floorMat) {
      floorMat.opacity = isLight ? 0.16 : 0.44;
    }

    // Rebuild reference grid for active theme
    while (gridGroup.children.length > 0) {
      const c = gridGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
      gridGroup.remove(c);
    }

    const gridHelper = new THREE.GridHelper(
      900,
      45,
      isLight ? '#cbd5e1' : '#2c2f36',
      isLight ? '#dde3ec' : '#1c1e23'
    );
    gridHelper.position.y = -0.05;
    gridGroup.add(gridHelper);

    const ringMat = new THREE.LineBasicMaterial({
      color: isLight ? '#cbd5e1' : '#30333b',
      transparent: true,
      opacity: isLight ? 0.45 : 0.35,
    });
    [90, 160, 230, 310].forEach((radius) => {
      const ringPts = [];
      const segs = 96;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(a) * radius, 0.05, Math.sin(a) * radius));
      }
      const ringGeom = new THREE.BufferGeometry().setFromPoints(ringPts);
      gridGroup.add(new THREE.Line(ringGeom, ringMat));
    });
    gridGroup.visible = showGrid;
  }, [isLight]);

  // --------------------------------------------------------------------------
  // 2B. TOGGLE GRID & DIMENSIONS VISIBILITY
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (threeRef.current.gridGroup) {
      threeRef.current.gridGroup.visible = showGrid;
    }
  }, [showGrid]);

  useEffect(() => {
    if (threeRef.current.dimGroup) {
      threeRef.current.dimGroup.visible = showDimensions;
    }
    if (!showDimensions) {
      setDimLabels([]);
    }
  }, [showDimensions]);

  // --------------------------------------------------------------------------
  // 3. REBUILD 3D PANEL MESHES WHEN GEOMETRY / MATERIAL / BLUEPRINT CHANGES
  // --------------------------------------------------------------------------
  useEffect(() => {
    const { boxGroup, dimGroup } = threeRef.current;
    if (!boxGroup || !boxData) return;

    // Dispose old meshes cleanly
    while (boxGroup.children.length > 0) {
      const child = boxGroup.children[0];
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      boxGroup.remove(child);
    }

    const matPreset = MATERIAL_PRESETS.find((m) => m.id === materialId) || MATERIAL_PRESETS[0];
    const isAcrylic = matPreset.id === 'acrylic';

    let panelMaterials;
    if (blueprintMode) {
      const bpMat = new THREE.MeshBasicMaterial({
        color: '#06b6d4',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      panelMaterials = [bpMat, bpMat];
    } else {
      const faceTex = getMaterialTextures(matPreset);
      const faceMat = new THREE.MeshStandardMaterial({
        map: isAcrylic ? null : faceTex,
        color: isAcrylic ? matPreset.faceColor : '#ffffff',
        roughness: matPreset.roughness,
        metalness: matPreset.metalness,
        transparent: isAcrylic,
        opacity: matPreset.opacity,
        side: isAcrylic ? THREE.DoubleSide : THREE.FrontSide,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: matPreset.edgeColor,
        roughness: isAcrylic ? 0.15 : 0.94,
        metalness: isAcrylic ? 0.15 : 0.0,
        transparent: isAcrylic,
        opacity: isAcrylic ? 0.72 : 1.0,
      });
      panelMaterials = [faceMat, edgeMat];
    }

    const edgeLineMat = new THREE.LineBasicMaterial({
      color: blueprintMode ? '#22d3ee' : (isAcrylic ? '#38bdf8' : '#26170b'),
      transparent: true,
      opacity: blueprintMode ? 0.88 : (isAcrylic ? 0.55 : 0.28),
    });

    const entries = [];
    for (const panel of boxData.panels) {
      const geom = buildPanelGeometry(panel, boxData.dims.t);
      if (!geom) continue;

      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(geom, panelMaterials);
      mesh.castShadow = !blueprintMode && !isAcrylic;
      mesh.receiveShadow = !blueprintMode;
      mesh.userData.panel = panel;
      pivot.add(mesh);

      // Crisp CAD edge outlines (stronger in Blueprint mode, subtle laser line in solid mode)
      const edgesGeom = new THREE.EdgesGeometry(geom, 22);
      const wire = new THREE.LineSegments(edgesGeom, edgeLineMat);
      pivot.add(wire);

      boxGroup.add(pivot);
      entries.push({ panel, pivot, mesh, wire, boxDims: boxData.dims });
    }

    threeRef.current.panelEntries = entries;

    // Rebuild 3D Dimension Callouts (Architectural CAD Style with Arrowheads & Dashed Extensions)
    if (dimGroup) {
      while (dimGroup.children.length > 0) {
        const c = dimGroup.children[0];
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
        dimGroup.remove(c);
      }

      const { extW, extD, extH } = boxData.dims;
      const hw = extW / 2;
      const hd = extD / 2;
      const pad = Math.max(18, Math.min(26, Math.max(extW, extD) * 0.14));
      const arrowLen = Math.max(4.5, Math.min(7.5, Math.max(extW, extD) * 0.038));
      const arrowRad = arrowLen * 0.32;

      const mainColor = isLight ? '#475569' : '#ff7e38';
      const extColor = isLight ? '#94a3b8' : '#ff7e38';

      const lineMat = new THREE.LineBasicMaterial({
        color: mainColor,
        transparent: true,
        opacity: isLight ? 0.85 : 0.9,
      });
      const extMat = new THREE.LineDashedMaterial({
        color: extColor,
        dashSize: 3.5,
        gapSize: 2.5,
        transparent: true,
        opacity: isLight ? 0.72 : 0.45,
      });
      const arrowMat = new THREE.MeshBasicMaterial({
        color: mainColor,
        transparent: true,
        opacity: isLight ? 0.9 : 0.95,
      });

      const addArrow = (tip, dirVec) => {
        const coneGeom = new THREE.ConeGeometry(arrowRad, arrowLen, 10);
        const cone = new THREE.Mesh(coneGeom, arrowMat);
        const dir = dirVec.clone().normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        cone.quaternion.copy(quat);
        cone.position.copy(tip).addScaledVector(dir, -arrowLen * 0.5);
        dimGroup.add(cone);
      };

      const addDimLine = (p1, p2, ext1a, ext1b, ext2a, ext2b) => {
        dimGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), lineMat));

        const ext1 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([ext1a, ext1b]), extMat);
        ext1.computeLineDistances();
        dimGroup.add(ext1);

        const ext2 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([ext2a, ext2b]), extMat);
        ext2.computeLineDistances();
        dimGroup.add(ext2);

        const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
        addArrow(p2, dir);
        addArrow(p1, dir.clone().negate());
      };

      // Width callout (Top-back edge, floating cleanly above box like Option 2)
      const topY = extH + 0.5;
      addDimLine(
        new THREE.Vector3(-hw, topY, -hd - pad),
        new THREE.Vector3(hw, topY, -hd - pad),
        new THREE.Vector3(-hw, topY, -hd - 3),
        new THREE.Vector3(-hw, topY, -hd - pad - 4),
        new THREE.Vector3(hw, topY, -hd - 3),
        new THREE.Vector3(hw, topY, -hd - pad - 4)
      );

      // Depth callout (Top-right edge, along Z)
      addDimLine(
        new THREE.Vector3(hw + pad, topY, -hd),
        new THREE.Vector3(hw + pad, topY, hd),
        new THREE.Vector3(hw + 3, topY, -hd),
        new THREE.Vector3(hw + pad + 4, topY, -hd),
        new THREE.Vector3(hw + 3, topY, hd),
        new THREE.Vector3(hw + pad + 4, topY, hd)
      );

      // Height callout (Front-right vertical edge, along Y)
      addDimLine(
        new THREE.Vector3(hw + pad, 0, hd),
        new THREE.Vector3(hw + pad, extH, hd),
        new THREE.Vector3(hw + 3, 0, hd),
        new THREE.Vector3(hw + pad + 4, 0, hd),
        new THREE.Vector3(hw + 3, extH, hd),
        new THREE.Vector3(hw + pad + 4, extH, hd)
      );

      threeRef.current.dimAnchors = [
        { id: 'w', label: t('ANCHO', 'WIDTH'), mm: extW, pos: new THREE.Vector3(0, topY + 2, -hd - pad - 6) },
        { id: 'd', label: t('FONDO', 'DEPTH'), mm: extD, pos: new THREE.Vector3(hw + pad + 7, topY + 2, 0) },
        { id: 'h', label: t('ALTO', 'HEIGHT'), mm: extH, pos: new THREE.Vector3(hw + pad + 9, extH / 2, hd) },
      ];
      dimGroup.visible = showDimensions;
    }
  }, [boxData, materialId, blueprintMode, isLight, showDimensions, t]);

  // --------------------------------------------------------------------------
  // 4. CAMERA PRESET TRANSITIONS
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!boxData) return;
    const { extW, extD, extH } = boxData.dims;
    const maxDim = Math.max(extW, extD, extH, 90);
    const dist = maxDim * 2.15;
    const midY = extH * 0.45;

    let pos;
    let look = new THREE.Vector3(0, midY, 0);

    if (cameraPreset === 'front') {
      pos = new THREE.Vector3(0, midY, dist);
    } else if (cameraPreset === 'top') {
      pos = new THREE.Vector3(0, dist * 1.15, 0.01);
      look = new THREE.Vector3(0, 0, 0);
    } else if (cameraPreset === 'side') {
      pos = new THREE.Vector3(dist, midY, 0);
    } else {
      // 'perspective'
      pos = new THREE.Vector3(dist * 0.72, dist * 0.58, dist * 0.78);
    }

    threeRef.current.targetCamPos = pos;
    threeRef.current.targetLookAt = look;
  }, [cameraPreset, cameraTrigger]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-[var(--lk-viewport)]">
      {/* WebGL Canvas Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected 3D CAD Dimension Badges (Option 2 Architectural Style, Dark & Light Adaptive) */}
      {showDimensions && dimLabels.map((dl) =>
        dl.visible ? (
          <div
            key={dl.id}
            style={{
              transform: `translate(-50%, -50%) translate(${dl.x}px, ${dl.y}px)`,
            }}
            className={`pointer-events-none absolute top-0 left-0 z-10 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tracking-tight whitespace-nowrap backdrop-blur-sm ${
              isLight
                ? 'bg-white/95 border border-slate-300/90 text-slate-900 shadow-sm'
                : 'bg-[#141518]/92 border border-[#ff6a1a]/55 text-[#ffa066] shadow-lg'
            }`}
          >
            {dl.text}
          </div>
        ) : null
      )}

      {/* Subtle Hover Interaction Hint */}
      {hoveredPart && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[var(--lk-hud-bg)] border border-[var(--lk-border-strong)] text-xs text-[var(--lk-text-secondary)] backdrop-blur-md shadow-xl flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--lk-accent)]" />
          <span className="font-mono font-semibold text-[var(--lk-text)]">{hoveredPart.name}</span>
          <span className="text-[var(--lk-text-muted)]">
            ({Math.round(hoveredPart.width)} × {Math.round(hoveredPart.height)} mm)
          </span>
          <span className="text-[var(--lk-accent)] text-[11px] font-medium">
            · {hoveredPart.category === 'lid'
              ? t('Clic: abrir/cerrar tapa', 'Click: open/close lid')
              : t('Clic: ocultar pieza', 'Click: hide part')}
          </span>
        </div>
      )}
    </div>
  );
});

export default BoxViewport3D;
