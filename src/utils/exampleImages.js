/**
 * Shared real example images for all image-based tools in Laser Kit
 * (Stencil Maker, Image to ASCII / Raster Art, PNG to SVG Vectorizer).
 * Files live in public/examples/ so they work seamlessly in both Vite dev and Electron file:// builds.
 */

export const EXAMPLE_IMAGES = [
  {
    id: 'banksy-style',
    name: 'Banksy Style',
    shortName: 'Banksy',
    shortNameEn: 'Banksy',
    src: './examples/banksy-style.jpg',
    description: 'Silueta estilo stencil de alto contraste ideal para corte y plantillas.',
    descriptionEn: 'High-contrast stencil silhouette ideal for cutting and multi-layer templates.',
  },
  {
    id: 'abstract-japan',
    name: 'Abstract Japan',
    shortName: 'Japón',
    shortNameEn: 'Japan',
    src: './examples/abstract-japan.jpg',
    description: 'Ilustración japonesa con tinta y medios tonos ideal para 2-3 capas y raster.',
    descriptionEn: 'Japanese ink illustration with halftones, ideal for 2-3 layers and raster art.',
  },
  {
    id: 'steve-jobs',
    name: 'Steve Jobs',
    shortName: 'Retrato',
    shortNameEn: 'Portrait',
    src: './examples/steve-jobs.png',
    description: 'Retrato fotográfico recortado ideal para grabado ASCII, halftone y stencil.',
    descriptionEn: 'Cutout photo portrait ideal for ASCII engraving, halftone, and stencils.',
  },
];
