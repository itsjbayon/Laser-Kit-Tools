import KerfGaugeGenerator from './kerf-gauge';
import LivingHingeGenerator from './living-hinge';
import ImageAsciiGenerator from './image-ascii';
import BoxStudio3D from './box-studio';
import PuzzleGenerator from './puzzle-generator';
import PngToSvgGenerator from './png-to-svg';
import StencilMaker from './stencil-maker';
import ParametricWallArt from './parametric-wall-art';
import LayeredSlicer from './layered-slicer';
import ImageToHeightmap from './image-to-heightmap';
import NestingMakerPro from './nesting-maker-pro';

import { 
  Gauge, 
  Activity, 
  Terminal, 
  Puzzle, 
  Image, 
  Box, 
  Scissors, 
  Waves, 
  Layers, 
  Boxes,
  Mountain,
} from 'lucide-react';

export const TOOLS_REGISTRY = [
  // --- FASE 1: BÁSICOS ---
  {
    id: 'kerf-gauge',
    title: 'Kerf & Tolerance Gauge',
    shortDesc: 'Calibre de holguras y ajuste de encaje',
    description: 'Generador de peines y calibradores físicos de tolerancia con ranuras graduadas en pasos de 0.02 a 0.10 mm. Permite medir el grosor real de tableros y calcular el Kerf exacto del láser para encajes a presión perfectos.',
    category: 'Fase 1: Básicos',
    icon: Gauge,
    status: 'ready',
    phase: 'Fase 1',
    component: KerfGaugeGenerator,
  },
  {
    id: 'living-hinge',
    title: 'Living Hinge Generator',
    shortDesc: 'Bisagras y curvaturas flexibles',
    description: 'Generador de patrones de corte flexible paramétricos (recto, nido de abeja, onda, diamante). Calcula automáticamente el radio de curvatura y exporta el perímetro exterior y cortes a DXF y SVG.',
    category: 'Fase 1: Básicos',
    icon: Activity,
    status: 'ready',
    phase: 'Fase 1',
    component: LivingHingeGenerator,
  },
  {
    id: 'image-ascii',
    title: 'Image to ASCII / Raster Art',
    shortDesc: 'Grabado raster a caracteres y matriz de puntos',
    description: 'Conversor de fotografías a arte ASCII vectorial, tramas halftone y matriz de puntos (stippling) para grabado láser de alta velocidad y contraste.',
    category: 'Fase 1: Básicos',
    icon: Terminal,
    status: 'ready',
    phase: 'Fase 1',
    component: ImageAsciiGenerator,
  },

  // --- FASE 2: PARAMÉTRICOS 2D ---
  {
    id: 'puzzle-generator',
    title: 'Puzzle Generator',
    shortDesc: 'Rompecabezas con encajes',
    description: 'Generador de puzzles clásicos e irregulares con compensación de kerf para encaje perfecto en madera o metacrilato.',
    category: 'Fase 2: Paramétricos 2D',
    icon: Puzzle,
    status: 'ready',
    phase: 'Fase 2',
    component: PuzzleGenerator,
  },
  {
    id: 'png-to-svg',
    title: 'PNG to SVG (Vectorizador)',
    shortDesc: 'Vectorización limpia para corte',
    description: 'Vectorizador automático de siluetas e imágenes de mapa de bits a curvas Bézier y polilíneas para corte y grabado láser.',
    category: 'Fase 2: Paramétricos 2D',
    icon: Image,
    status: 'ready',
    phase: 'Fase 2',
    component: PngToSvgGenerator,
  },
  {
    id: 'box-studio',
    title: 'Box Studio 3D',
    shortDesc: 'Cajas paramétricas 3D con tapas y divisores',
    description: 'Estudio 3D interactivo para diseñar cajas láser con finger joints, 8 tipos de tapa animados, divisores encajables, vista explotada/blueprint, cotas 3D y plano de corte CAM (DXF/SVG).',
    category: 'Fase 2: Paramétricos 2D',
    icon: Box,
    status: 'ready',
    phase: 'Fase 2',
    component: BoxStudio3D,
  },

  // --- FASE 3: VECTORIALES ---
  {
    id: 'stencil-maker',
    title: 'Stencil Maker',
    shortDesc: 'Plantillas de imagen/texto con puentes',
    description: 'Creador profesional de plantillas y stencils desde imágenes o tipografías con detección de islas, puentes automáticos/manuales y exportación CAM.',
    category: 'Fase 3: Vectoriales',
    icon: Scissors,
    status: 'ready',
    phase: 'Fase 3',
    component: StencilMaker,
  },

  // --- FASE 4: AVANZADOS / 3D ---
  {
    id: 'parametric-wall-art',
    title: 'Parametric Wall Art',
    shortDesc: 'Cuadros de relieve en capas 3D',
    description: 'Generador de curvas de nivel y cuadros decorativos paramétricos formados por superposición de láminas de madera cortadas.',
    category: 'Fase 4: Avanzados / 3D',
    icon: Waves,
    status: 'ready',
    phase: 'Fase 4',
    component: ParametricWallArt,
  },
  {
    id: 'layered-slicer',
    title: 'Layered Slicer (STL)',
    shortDesc: 'Slicer de modelos 3D a láminas 2D',
    description: 'Rebana modelos 3D (STL/OBJ) en capas planas de espesor de material determinado con pasadores de alineación para ensamblaje.',
    category: 'Fase 4: Avanzados / 3D',
    icon: Layers,
    status: 'ready',
    phase: 'Fase 4',
    component: LayeredSlicer,
  },

  // --- EXTRA: FOR CNC ---
  {
    id: 'image-to-heightmap',
    title: 'Image to Heightmap',
    shortDesc: 'Relieves 3D CNC (PNG 16-bit + STL)',
    description: 'Convierte fotografías e ilustraciones en mapas de altura reales de 16 bits (65.536 niveles) y mallas 3D STL estancas para fresado CNC y grabado láser 3D.',
    category: 'Extra: For CNC',
    icon: Mountain,
    status: 'ready',
    phase: 'CNC',
    component: ImageToHeightmap,
  },

  // --- FASE 5: NESTING PRO ---
  {
    id: 'nesting-maker-pro',
    title: 'Nesting Maker Pro',
    shortDesc: 'Optimización True-Shape FFT + Hole-Packing',
    description: 'Motor Raster True-Shape v2.0.1 con convolución FFT 2D, topología automática de huecos, Hole-Packing inteligente, soporte multi-plancha y exportación SVG/DXF 1:1.',
    category: 'Fase 5: Nesting Pro',
    icon: Boxes,
    status: 'ready',
    phase: 'Fase 5',
    component: NestingMakerPro,
  },
];
