import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';

const PASTEL_COLORS = ['#93c5fd', '#86efac', '#fde047', '#fca5a5', '#c4b5fd', '#fdba74', '#67e8f9', '#f9a8d4'];

function makeWoodTexture(baseHex, grainHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const y = (i / 120) * 512;
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.14 + (i % 4) * 0.03;
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const wy = y + Math.sin(x * 0.012 + i * 0.8) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PuzzleViewport3D = forwardRef(function PuzzleViewport3D({
  puzzleData,
  thicknessMm = 3.0,
  explode = 15,         // 0..100
  finishId = 'birch',   // 'birch' | 'walnut' | 'pastel' | 'acrylic' | 'photo'
  photoUrl = null,
  autoRotate = false,
}, ref) {
  const { t, lang } = useI18n();
  const { isLight } = useTheme();
  void lang;
  const mountRef = useRef(null);
  const [liftedIds, setLiftedIds] = useState([]);
  const [hoveredPiece, setHoveredPiece] = useState(null);

  const stateRef = useRef({ explode, autoRotate, liftedIds });
  const threeRef = useRef({
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    group: null,
    pieceEntries: [],
    trayGroup: null,
  });

  useEffect(() => {
    stateRef.current.explode = explode;
    stateRef.current.autoRotate = autoRotate;
    stateRef.current.liftedIds = liftedIds;
  }, [explode, autoRotate, liftedIds]);

  // Clear lifted pieces if puzzle dimensions change
  useEffect(() => {
    setLiftedIds([]);
  }, [puzzleData?.dimensions?.pieceCount]);

  useImperativeHandle(ref, () => ({
    capturePng: () => {
      const { renderer, scene, camera } = threeRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
  }));

  // 1. Setup Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101113');

    const camera = new THREE.PerspectiveCamera(40, w / h, 1, 3000);
    camera.position.set(160, 175, 195);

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
    controls.maxPolarAngle = Math.PI * 0.49;

    scene.add(new THREE.HemisphereLight('#e2f1ff', '#1e293b', 0.9));
    const key = new THREE.DirectionalLight('#fff7eb', 1.45);
    key.position.set(180, 320, 160);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.left = -260;
    key.shadow.camera.right = 260;
    key.shadow.camera.top = 260;
    key.shadow.camera.bottom = -260;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const fill = new THREE.DirectionalLight('#60a5fa', 0.42);
    fill.position.set(-200, 120, -160);
    scene.add(fill);

    // Shadow floor & subtle CAD grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.ShadowMaterial({ opacity: 0.4 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    scene.add(floor);

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    const group = new THREE.Group();
    scene.add(group);

    threeRef.current = { renderer, scene, camera, controls, group, gridGroup, floorMat: floor.material, pieceEntries: [], trayGroup: null };

    // Raycaster for click-to-lift individual pieces
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = null;

    const getHitPiece = (cx, cy) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meshes = threeRef.current.pieceEntries.map((e) => e.mesh);
      const hits = raycaster.intersectObjects(meshes, false);
      return hits.length > 0 ? hits[0].object.userData : null;
    };

    const onDown = (e) => { if (e.button === 0) downPos = { x: e.clientX, y: e.clientY }; };
    const onMove = (e) => {
      const hit = getHitPiece(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredPiece(hit ? { index: hit.index, row: hit.row, col: hit.col } : null);
    };
    const onUp = (e) => {
      if (e.button !== 0 || !downPos) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      if (dist > 5) return;
      const hit = getHitPiece(e.clientX, e.clientY);
      if (!hit) return;
      setLiftedIds((prev) =>
        prev.includes(hit.pieceId) ? prev.filter((id) => id !== hit.pieceId) : [...prev, hit.pieceId]
      );
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);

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
      const { explode: ex, autoRotate: ar, liftedIds: lifted } = stateRef.current;
      const k = ex / 100;
      const liftedSet = new Set(lifted);

      for (const entry of threeRef.current.pieceEntries) {
        const isLifted = liftedSet.has(entry.pieceId);
        const targetX = entry.spreadX * k;
        const targetZ = entry.spreadZ * k;
        const targetY = entry.baseY + (isLifted ? 22 : 0) + (k > 0.05 ? entry.waveY * k : 0);

        entry.pivot.position.x += (targetX - entry.pivot.position.x) * 0.14;
        entry.pivot.position.y += (targetY - entry.pivot.position.y) * 0.14;
        entry.pivot.position.z += (targetZ - entry.pivot.position.z) * 0.14;
      }

      controls.autoRotate = ar;
      controls.autoRotateSpeed = 1.2;
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Sync Three.js scene background and grid with active theme
  useEffect(() => {
    const { scene, gridGroup, floorMat } = threeRef.current;
    if (!scene || !gridGroup) return;
    scene.background = new THREE.Color(isLight ? '#f1f4f8' : '#101113');
    if (floorMat) floorMat.opacity = isLight ? 0.16 : 0.4;
    while (gridGroup.children.length > 0) {
      const c = gridGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
      gridGroup.remove(c);
    }
    const grid = new THREE.GridHelper(
      600,
      30,
      isLight ? '#cbd5e1' : '#2c2f36',
      isLight ? '#dde3ec' : '#1c1e23'
    );
    grid.position.y = -0.1;
    gridGroup.add(grid);
  }, [isLight]);

  // 2. Rebuild extruded 3D puzzle pieces & optional tray frame
  useEffect(() => {
    const { group } = threeRef.current;
    if (!group || !puzzleData || !puzzleData.pieces) return;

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

    const W = puzzleData.dimensions.puzzleWidthMm;
    const H = puzzleData.dimensions.puzzleHeightMm;
    const t = Math.max(1.5, thicknessMm);
    const hasFrame = puzzleData.frame?.enabled;
    const pieceBaseY = hasFrame ? t : 0;

    // Materials
    const isAcrylic = finishId === 'acrylic';
    const isPhoto = finishId === 'photo' && photoUrl;
    const woodTex =
      finishId === 'walnut'
        ? makeWoodTexture('#6f472a', '#4d2d16')
        : makeWoodTexture('#dbbe94', '#c19f70');

    let photoTex = null;
    if (isPhoto) {
      photoTex = new THREE.TextureLoader().load(photoUrl);
      photoTex.colorSpace = THREE.SRGBColorSpace;
      photoTex.wrapS = THREE.ClampToEdgeWrapping;
      photoTex.wrapT = THREE.ClampToEdgeWrapping;
    }

    const edgeMat = new THREE.MeshStandardMaterial({
      color: isAcrylic ? '#38bdf8' : '#3e2511', // Realistic dark charred laser cut kerf edge!
      roughness: isAcrylic ? 0.15 : 0.94,
      transparent: isAcrylic,
      opacity: isAcrylic ? 0.72 : 1.0,
    });

    const entries = [];
    const cols = puzzleData.dimensions.colCount;
    const rows = puzzleData.dimensions.rowCount;

    puzzleData.pieces.forEach((piece, idx) => {
      const pts = piece.nominalPoints;
      if (!pts || pts.length < 3) return;

      // Build 2D Shape centered on puzzle origin (-W/2..+W/2, -H/2..+H/2)
      const shape = new THREE.Shape();
      pts.forEach(([x, y], pIdx) => {
        const lx = x - W / 2;
        const ly = -(y - H / 2); // Flip SVG top-down Y -> right-handed
        if (pIdx === 0) shape.moveTo(lx, ly);
        else shape.lineTo(lx, ly);
      });
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });

      // Fix UVs so photo or wood grain maps seamlessly across the entire puzzle!
      const posAttr = geom.attributes.position;
      const uvAttr = geom.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const u = (vx + W / 2) / Math.max(1, W);
        const v = (vy + H / 2) / Math.max(1, H);
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;

      // Rotate flat onto XZ table (extrude +z becomes +Y)
      geom.rotateX(-Math.PI / 2);
      geom.computeVertexNormals();

      let faceMat;
      if (isPhoto && photoTex) {
        faceMat = new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.65 });
      } else if (finishId === 'pastel') {
        const col = PASTEL_COLORS[(piece.row * 3 + piece.col) % PASTEL_COLORS.length];
        faceMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
      } else if (isAcrylic) {
        faceMat = new THREE.MeshStandardMaterial({
          color: '#7dd3fc',
          roughness: 0.12,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        });
      } else {
        faceMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.76 });
      }

      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(geom, [faceMat, edgeMat]);
      mesh.castShadow = !isAcrylic;
      mesh.receiveShadow = true;
      mesh.userData = {
        pieceId: `${piece.row}-${piece.col}`,
        index: idx + 1,
        row: piece.row + 1,
        col: piece.col + 1,
      };
      pivot.add(mesh);

      // Subtle charred outline edge
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geom, 24),
        new THREE.LineBasicMaterial({ color: '#1c1006', transparent: true, opacity: 0.25 })
      );
      pivot.add(edges);

      group.add(pivot);

      const spreadX = (piece.col - (cols - 1) / 2) * 14;
      const spreadZ = (piece.row - (rows - 1) / 2) * 14;
      const waveY = ((piece.row + piece.col) % 2 === 0 ? 4.5 : 0);

      entries.push({
        pieceId: `${piece.row}-${piece.col}`,
        pivot,
        mesh,
        baseY: pieceBaseY,
        spreadX,
        spreadZ,
        waveY,
      });
    });

    // 3. Optional Container Tray Frame (Backing Plate + Hollow Perimeter Rim)
    if (hasFrame) {
      const fW = puzzleData.frame.outerWidth;
      const fH = puzzleData.frame.outerHeight;
      const inW = puzzleData.frame.innerWidth;
      const inH = puzzleData.frame.innerHeight;
      const trayMat = new THREE.MeshStandardMaterial({ color: '#78502e', roughness: 0.85 });

      // Solid backing plate (Y: 0..t)
      const baseGeom = new THREE.BoxGeometry(fW, t, fH);
      const baseMesh = new THREE.Mesh(baseGeom, [edgeMat, edgeMat, trayMat, trayMat, edgeMat, edgeMat]);
      baseMesh.position.y = t / 2;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      group.add(baseMesh);

      // Perimeter rim wall with rectangular cutout (Y: t..2t)
      const rimShape = new THREE.Shape();
      rimShape.moveTo(-fW / 2, -fH / 2);
      rimShape.lineTo(fW / 2, -fH / 2);
      rimShape.lineTo(fW / 2, fH / 2);
      rimShape.lineTo(-fW / 2, fH / 2);
      rimShape.closePath();

      const rimHole = new THREE.Path();
      rimHole.moveTo(-inW / 2, -inH / 2);
      rimHole.lineTo(inW / 2, -inH / 2);
      rimHole.lineTo(inW / 2, inH / 2);
      rimHole.lineTo(-inW / 2, inH / 2);
      rimHole.closePath();
      rimShape.holes.push(rimHole);

      const rimGeom = new THREE.ExtrudeGeometry(rimShape, { depth: t, bevelEnabled: false });
      rimGeom.rotateX(-Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeom, [trayMat, edgeMat]);
      rimMesh.position.y = t;
      rimMesh.castShadow = true;
      rimMesh.receiveShadow = true;
      group.add(rimMesh);
    }

    threeRef.current.pieceEntries = entries;
  }, [puzzleData, thicknessMm, finishId, photoUrl]);

  return (
    <div className="relative w-full h-full select-none bg-[#080d14]">
      <div ref={mountRef} className="w-full h-full" />
      {hoveredPiece && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-slate-950/90 border border-slate-700 text-xs text-slate-200 font-mono shadow-xl flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>
            {t(
              `Pieza #${hoveredPiece.index} (F${hoveredPiece.row}·C${hoveredPiece.col})`,
              `Piece #${hoveredPiece.index} (R${hoveredPiece.row}·C${hoveredPiece.col})`
            )}
          </span>
          <span className="text-emerald-400 text-[10px]">
            · {t('Clic para levantar / bajar', 'Click to lift / lower')}
          </span>
        </div>
      )}
    </div>
  );
});

export default PuzzleViewport3D;
