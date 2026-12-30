import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

const I18nContext = createContext({
  lang: 'es',
  setLang: () => {},
  t: (es, en) => es,
});

export const CATEGORY_TRANSLATIONS = {
  'Fase 1: Básicos': { es: 'Fase 1: Básicos', en: 'Phase 1: Basics' },
  'Fase 2: Paramétricos 2D': { es: 'Fase 2: Paramétricos 2D', en: 'Phase 2: 2D Parametric' },
  'Fase 3: Vectoriales': { es: 'Fase 3: Vectoriales', en: 'Phase 3: Vector Tools' },
  'Fase 4: Avanzados / 3D': { es: 'Fase 4: Avanzados / 3D', en: 'Phase 4: Advanced / 3D' },
  'Extra: For CNC': { es: 'Extra: For CNC', en: 'Extra: For CNC' },
  'Fase 5: Nesting Pro': { es: 'Fase 5: Nesting Pro', en: 'Phase 5: Nesting Pro' },
};

export const PHASE_TRANSLATIONS = {
  'Fase 1': { es: 'Fase 1', en: 'Phase 1' },
  'Fase 2': { es: 'Fase 2', en: 'Phase 2' },
  'Fase 3': { es: 'Fase 3', en: 'Phase 3' },
  'Fase 4': { es: 'Fase 4', en: 'Phase 4' },
  'Fase 5': { es: 'Fase 5', en: 'Phase 5' },
  'CNC': { es: 'CNC', en: 'CNC' },
};

export const TOOL_TRANSLATIONS = {
  'kerf-gauge': {
    title: { es: 'Kerf & Tolerance Gauge', en: 'Kerf & Tolerance Gauge' },
    shortDesc: { es: 'Calibre de holguras y ajuste de encaje', en: 'Tolerance comb & press-fit kerf gauge' },
    description: {
      es: 'Generador de peines y calibradores físicos de tolerancia con ranuras graduadas en pasos de 0.02 a 0.10 mm. Permite medir el grosor real de tableros y calcular el Kerf exacto del láser para encajes a presión perfectos.',
      en: 'Physical tolerance comb and caliper generator with graduated slots in 0.02 to 0.10 mm steps. Measures real sheet thickness and exact laser kerf for tight press-fit joints.',
    },
  },
  'living-hinge': {
    title: { es: 'Living Hinge Generator', en: 'Living Hinge Generator' },
    shortDesc: { es: 'Bisagras y curvaturas flexibles', en: 'Parametric flexible kerf-bending hinges' },
    description: {
      es: 'Generador de patrones de corte flexible paramétricos (recto, nido de abeja, onda, diamante). Calcula automáticamente el radio de curvatura y exporta el perímetro exterior y cortes a DXF y SVG.',
      en: 'Parametric kerf-bending pattern generator (straight, honeycomb, wave, diamond). Automatically calculates bend radius and exports outer perimeter and cuts to DXF and SVG.',
    },
  },
  'image-ascii': {
    title: { es: 'Image to ASCII / Raster Art', en: 'Image to ASCII / Raster Art' },
    shortDesc: { es: 'Grabado raster a caracteres y matriz de puntos', en: 'ASCII characters, halftone & dot matrix engraving' },
    description: {
      es: 'Conversor de fotografías a arte ASCII vectorial, tramas halftone y matriz de puntos (stippling) para grabado láser de alta velocidad y contraste.',
      en: 'Converts photographs into vector ASCII art, halftone patterns, and dot-matrix stippling for high-speed, high-contrast laser engraving.',
    },
  },
  'puzzle-generator': {
    title: { es: 'Puzzle Generator', en: 'Puzzle Generator' },
    shortDesc: { es: 'Rompecabezas 2D/3D con encajes', en: 'Parametric 2D/3D interlocking jigsaw puzzles' },
    description: {
      es: 'Generador de puzzles clásicos e irregulares con compensación de kerf para encaje perfecto en madera o metacrilato.',
      en: 'Classic and irregular jigsaw puzzle generator with kerf compensation for a snug fit in wood or acrylic.',
    },
  },
  'png-to-svg': {
    title: { es: 'PNG to SVG (Vectorizador)', en: 'PNG to SVG (Potrace Vectorizer)' },
    shortDesc: { es: 'Vectorización Potrace estilo Inkscape', en: 'Inkscape-grade Potrace tracing (Red fill + 0.125mm Blue)' },
    description: {
      es: 'Vectorizador automático de siluetas e imágenes de mapa de bits a curvas Bézier y polilíneas para corte y grabado láser.',
      en: 'Automatic bitmap-to-vector tracer converting silhouettes and images into Bézier curves and polylines for laser cutting and engraving.',
    },
  },
  'box-studio': {
    title: { es: 'Box Studio 3D', en: 'Box Studio 3D' },
    shortDesc: { es: 'Cajas paramétricas 3D con tapas y divisores', en: 'Interactive 3D parametric laser boxes, lids & dividers' },
    description: {
      es: 'Estudio 3D interactivo para diseñar cajas láser con finger joints, 8 tipos de tapa animados, divisores encajables, vista explotada/blueprint, cotas 3D y plano de corte CAM (DXF/SVG).',
      en: 'Interactive 3D studio for designing laser-cut boxes with finger joints, 8 animated lid types, interlocking dividers, exploded/blueprint views, 3D dimensions, and CAM cut sheets (DXF/SVG).',
    },
  },
  'stencil-maker': {
    title: { es: 'Stencil Maker', en: 'Stencil Maker' },
    shortDesc: { es: 'Plantillas de imagen con puentes automáticos', en: 'Multi-layer photo stencils with auto-bridges' },
    description: {
      es: 'Creador profesional de plantillas y stencils desde imágenes o tipografías con detección de islas, puentes automáticos/manuales y exportación CAM.',
      en: 'Professional stencil maker from images with island detection, automatic and manual bridges, and CAM export.',
    },
  },
  'parametric-wall-art': {
    title: { es: 'Parametric Wall Art', en: 'Parametric Wall Art' },
    shortDesc: { es: 'Cuadros de relieve en capas 3D', en: 'Architectural 3D sliced wave wall sculptures' },
    description: {
      es: 'Generador de curvas de nivel y cuadros decorativos paramétricos formados por superposición de láminas de madera cortadas.',
      en: 'Parametric contour and decorative 3D relief wall sculpture generator built from stacked laser-cut wood ribs.',
    },
  },
  'layered-slicer': {
    title: { es: 'Layered Slicer (STL)', en: 'Layered Slicer (STL / OBJ)' },
    shortDesc: { es: 'Slicer de modelos 3D a láminas 2D', en: 'Slice 3D STL/OBJ meshes into flat laser layers' },
    description: {
      es: 'Rebana modelos 3D (STL/OBJ) en capas planas de espesor de material determinado con pasadores de alineación para ensamblaje.',
      en: 'Slices 3D models (STL/OBJ) into flat layers matching exact material thickness, with alignment dowel holes for assembly.',
    },
  },
  'image-to-heightmap': {
    title: { es: 'Image to Heightmap', en: 'Image to Heightmap' },
    shortDesc: { es: 'Relieves 3D CNC (PNG 16-bit + STL)', en: '16-bit PNG heightmaps & watertight 3D STL reliefs' },
    description: {
      es: 'Convierte fotografías e ilustraciones en mapas de altura reales de 16 bits (65.536 niveles) y mallas 3D STL estancas para fresado CNC y grabado láser 3D.',
      en: 'Converts photos and artwork into true 16-bit heightmaps (65,536 levels) and watertight 3D STL meshes for CNC routing and 3D laser engraving.',
    },
  },
  'nesting-maker-pro': {
    title: { es: 'Nesting Maker Pro', en: 'Nesting Maker Pro' },
    shortDesc: { es: 'Optimización True-Shape FFT + Hole-Packing', en: 'True-Shape FFT Nesting + Hole-Packing' },
    description: {
      es: 'Motor Raster True-Shape v2.0.1 con convolución FFT 2D, topología automática de huecos, Hole-Packing inteligente, soporte multi-plancha y exportación SVG/DXF 1:1.',
      en: 'True-Shape Raster Engine v2.0.1 with 2D FFT cross-correlation, automatic hole topology, smart hole-packing, multi-sheet overflow, and 1:1 SVG/DXF export.',
    },
  },
};

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('laserkit_lang');
      return saved === 'en' ? 'en' : 'es';
    } catch {
      return 'es';
    }
  });

  const setLang = useCallback((next) => {
    const valid = next === 'en' ? 'en' : 'es';
    setLangState(valid);
    try {
      localStorage.setItem('laserkit_lang', valid);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'es-ES';
    document.title =
      lang === 'en'
        ? 'Laser Kit | Laser & CNC CAM Suite'
        : 'Laser Kit | Suite de Taller Láser y CNC';
  }, [lang]);

  const t = useCallback(
    (es, en) => (lang === 'en' ? (en ?? es) : es),
    [lang]
  );

  const getCategoryName = useCallback(
    (cat) => CATEGORY_TRANSLATIONS[cat]?.[lang] || cat,
    [lang]
  );

  const getPhaseName = useCallback(
    (phase) => PHASE_TRANSLATIONS[phase]?.[lang] || phase,
    [lang]
  );

  const getToolMeta = useCallback(
    (tool) => {
      if (!tool) return { title: '', shortDesc: '', description: '', phase: '' };
      const tr = TOOL_TRANSLATIONS[tool.id];
      return {
        title: tr?.title?.[lang] || tool.title,
        shortDesc: tr?.shortDesc?.[lang] || tool.shortDesc,
        description: tr?.description?.[lang] || tool.description || '',
        phase: PHASE_TRANSLATIONS[tool.phase]?.[lang] || tool.phase || '',
      };
    },
    [lang]
  );

  return (
    <I18nContext.Provider
      value={{ lang, setLang, t, getCategoryName, getPhaseName, getToolMeta }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
