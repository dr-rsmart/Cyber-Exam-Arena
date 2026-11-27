import * as THREE from 'three';
import { drawMathExpressionToCanvas } from './canvasMathRenderer';
import type { NodeStatus } from './types';

/**
 * Procedural 2D CanvasTexture builders for The Quadratic City.
 * Guarantees zero external texture URLs and crisp anisotropic filtering.
 */

function configureHdTexture(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  srgb: boolean,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createNeonGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // High-resolution rain-dampened dark basalt & urban stone plaza
  ctx.fillStyle = '#070a0f';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(180, 205, 235, 0.026)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  for (let x = 0; x < size; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  for (let i = 0; i < 9000; i++) {
    const x = (i * 73 + (i % 13) * 19) % size;
    const y = (i * 139 + (i % 7) * 29) % size;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(180, 205, 235, 0.036)'
        : i % 3 === 0
          ? 'rgba(61, 197, 189, 0.020)'
          : 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }

  for (let i = 0; i < 56; i++) {
    const sx = (i * 53 + 17) % size;
    const sw = 8 + (i % 5) * 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(148, 175, 210, 0.020)';
    ctx.fillRect(sx, 0, sw, size);
  }

  const texture = configureHdTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
  texture.repeat.set(22, 22);
  return texture;
}

export function createRainyAsphaltTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#06090e';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#363636';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 4) {
    const wave =
      Math.sin((x / size) * Math.PI * 4) * 0.5 +
      Math.cos((x / size) * Math.PI * 10 + 0.9) * 0.35;
    const rVal = Math.round(50 + wave * 24);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(x, 0, 4, size);

    const cAlpha = Math.max(0, wave * 0.045);
    cCtx.fillStyle = `rgba(18, 28, 42, ${cAlpha.toFixed(3)})`;
    cCtx.fillRect(x, 0, 4, size);
  }

  for (let y = 0; y < size; y += 2) {
    const ripple = ((y * 37 + (y % 7) * 13) % 28) - 14;
    const bVal = 124 + ripple;
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 18000; i++) {
    const x = (i * 97 + (i % 19) * 29) % size;
    const y = (i * 151 + (i % 13) * 37) % size;
    const bright = i % 6 === 0;
    cCtx.fillStyle = bright ? 'rgba(170, 194, 222, 0.06)' : 'rgba(2, 4, 8, 0.40)';
    cCtx.fillRect(x, y, 2, 1);

    rCtx.fillStyle = bright ? '#5a5a5a' : '#222222';
    rCtx.fillRect(x, y, 2, 2);

    bCtx.fillStyle = bright ? '#c4c4c4' : '#464646';
    bCtx.fillRect(x, y, 2, 1);
  }

  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = configureHdTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, srgb);
    tex.repeat.set(2, 22);
    return tex;
  };

  return {
    map: wrap(colorCanvas, true),
    roughnessMap: wrap(roughCanvas, false),
    bumpMap: wrap(bumpCanvas, false),
  };
}

export function createCobblestoneMedianTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 512;
  const height = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#03060a';
  cCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = '#dadada';
  rCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#121212';
  bCtx.fillRect(0, 0, width, height);

  const cols = 8;
  const rows = 36;
  const cellW = width / cols;
  const cellH = height / rows;
  const stonePalette = ['#111924', '#16202e', '#0e1520', '#1a2433', '#131b26'];

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (cellW * 0.48);
    for (let c = -1; c <= cols; c++) {
      const seed = Math.abs(r * 31 + c * 17);
      const sx = c * cellW + stagger + 4;
      const sy = r * cellH + 3.5;
      const sw = cellW - 8;
      const sh = cellH - 7;

      // Chiseled granite cobblestone face with subtle bevel gradient
      const sGrad = cCtx.createLinearGradient(sx, sy, sx, sy + sh);
      sGrad.addColorStop(0, '#222f42');
      sGrad.addColorStop(0.28, stonePalette[seed % stonePalette.length]);
      sGrad.addColorStop(1, '#0a1018');
      cCtx.fillStyle = sGrad;
      cCtx.fillRect(sx, sy, sw, sh);

      // Crisp specular wet stone crown highlight
      cCtx.fillStyle = 'rgba(200, 224, 248, 0.14)';
      cCtx.fillRect(sx + 4, sy + 2, sw - 8, 3);

      rCtx.fillStyle = seed % 3 === 0 ? '#1b1b1b' : '#282828';
      rCtx.fillRect(sx + 2, sy + 2, sw - 4, sh - 4);

      bCtx.fillStyle = '#888888';
      bCtx.fillRect(sx, sy, sw, sh);
      bCtx.fillStyle = '#c8c8c8';
      bCtx.fillRect(sx + 3, sy + 2, sw - 6, sh - 4);
      bCtx.fillStyle = '#f4f4f4';
      bCtx.fillRect(sx + 6, sy + 4, sw - 12, sh - 8);
    }
  }

  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = configureHdTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, srgb);
    tex.repeat.set(1, 24);
    return tex;
  };

  return {
    map: wrap(colorCanvas, true),
    roughnessMap: wrap(roughCanvas, false),
    bumpMap: wrap(bumpCanvas, false),
  };
}

export function createBrickBrownstoneFacadeTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  // 16x higher pixel density (1024x2048) for razor-sharp ashlar masonry, mullions & interior rooms
  const width = 1024;
  const height = 2048;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#0a1728';
  cCtx.fillRect(0, 0, width, height);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#a2a2a2';
  bCtx.fillRect(0, 0, width, height);

  // Crisp cut-stone ashlar courses & staggered vertical joints
  const courseH = 16;
  const blockW = 48;
  for (let y = 0; y < height; y += courseH) {
    const rowIdx = Math.floor(y / courseH);
    const stagger = (rowIdx % 2) * (blockW / 2);

    cCtx.fillStyle = 'rgba(2, 7, 15, 0.42)';
    cCtx.fillRect(0, y, width, 2);
    cCtx.fillStyle = 'rgba(148, 196, 228, 0.035)';
    cCtx.fillRect(0, y + 2, width, 1);

    bCtx.fillStyle = '#686868';
    bCtx.fillRect(0, y, width, 2);

    for (let x = -stagger; x < width; x += blockW) {
      const bSeed = (rowIdx * 37 + Math.floor(x / blockW) * 19) % 10;
      if (bSeed < 4) {
        cCtx.fillStyle = bSeed % 2 === 0 ? 'rgba(22, 48, 78, 0.24)' : 'rgba(5, 11, 20, 0.22)';
        cCtx.fillRect(x + 2, y + 2, blockW - 3, courseH - 3);
        rCtx.fillStyle = bSeed % 2 === 0 ? '#949494' : '#dcdcdc';
        rCtx.fillRect(x + 2, y + 2, blockW - 3, courseH - 3);
      }
      cCtx.fillStyle = 'rgba(2, 7, 15, 0.34)';
      cCtx.fillRect(x, y, 2, courseH);
      bCtx.fillStyle = '#707070';
      bCtx.fillRect(x, y, 2, courseH);
    }
  }

  // Fluted vertical PPS slate-navy pilasters between window bays
  for (let x = 0; x < width; x += 256) {
    cCtx.fillStyle = '#112540';
    cCtx.fillRect(x, 0, 34, height);
    cCtx.fillStyle = '#193354';
    cCtx.fillRect(x + 6, 0, 6, height);
    cCtx.fillRect(x + 22, 0, 6, height);

    bCtx.fillStyle = '#e0e0e0';
    bCtx.fillRect(x, 0, 34, height);
    bCtx.fillStyle = '#f6f6f6';
    bCtx.fillRect(x + 6, 0, 6, height);
    bCtx.fillRect(x + 22, 0, 6, height);
  }

  const cols = 4;
  const rows = 10;
  const cellW = width / cols;
  const cellH = height / rows;

  for (let r = 0; r < rows; r++) {
    const fy = r * cellH;
    // Carved cool-limestone cornice / stringcourse ledge every 2 storeys
    if (r % 2 === 0) {
      cCtx.fillStyle = '#1b3554';
      cCtx.fillRect(0, fy, width, 18);
      cCtx.fillStyle = '#28496e';
      cCtx.fillRect(0, fy + 2, width, 4);
      cCtx.fillStyle = '#050c16';
      cCtx.fillRect(0, fy + 18, width, 5);
      bCtx.fillStyle = '#f5f5f5';
      bCtx.fillRect(0, fy, width, 18);
    }

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 54;
      const wy = fy + 38;
      const ww = cellW - 96;
      const wh = cellH - 66;

      // Stepped stone architrave surround, keystone lintel & projecting sill
      cCtx.fillStyle = '#1e3959';
      cCtx.fillRect(wx - 8, wy - 16, ww + 16, 16);
      cCtx.fillStyle = '#294b70';
      cCtx.fillRect(wx - 10, wy - 18, ww + 20, 4);
      cCtx.fillStyle = '#244366';
      cCtx.fillRect(wx - 10, wy + wh, ww + 20, 12);
      cCtx.fillStyle = '#040912';
      cCtx.fillRect(wx - 8, wy + wh + 12, ww + 16, 6);

      bCtx.fillStyle = '#f4f4f4';
      bCtx.fillRect(wx - 10, wy - 18, ww + 20, 18);
      bCtx.fillRect(wx - 10, wy + wh, ww + 20, 12);

      // Deep recessed anodized window casing
      cCtx.fillStyle = '#050c16';
      cCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillStyle = '#222222';
      rCtx.fillRect(wx, wy, ww, wh);
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(wx, wy, ww, wh);

      const hash = ((r * 37 + c * 23 + r * c * 13) % 100) / 100;
      if (hash > 0.68) {
        const litColor =
          hash > 0.88 ? '#5fd4cd' : hash > 0.78 ? '#dceaf5' : '#9ec0db';
        const grad = cCtx.createLinearGradient(0, wy + 6, 0, wy + wh - 6);
        grad.addColorStop(0, litColor);
        grad.addColorStop(0.55, '#2b5273');
        grad.addColorStop(1, '#0c2036');
        cCtx.fillStyle = grad;
        cCtx.fillRect(wx + 6, wy + 6, ww - 12, wh - 12);

        eCtx.fillStyle = litColor;
        eCtx.fillRect(wx + 6, wy + 8, ww - 12, Math.floor(wh * 0.68));
        eCtx.fillStyle = '#2e5878';
        eCtx.fillRect(wx + 6, wy + Math.floor(wh * 0.68), ww - 12, Math.floor(wh * 0.26));

        // Crisp interior linear ceiling LED fixtures & Venetian blind slats on upper sash
        cCtx.fillStyle = '#f0f9ff';
        eCtx.fillStyle = '#e6f7f6';
        cCtx.fillRect(wx + 18, wy + 14, ww - 36, 4);
        eCtx.fillRect(wx + 18, wy + 14, ww - 36, 4);

        if (hash > 0.82) {
          cCtx.fillStyle = 'rgba(8, 20, 36, 0.36)';
          eCtx.fillStyle = 'rgba(8, 20, 36, 0.45)';
          for (let by = wy + 8; by < wy + wh * 0.44; by += 7) {
            cCtx.fillRect(wx + 6, by, ww - 12, 2);
            eCtx.fillRect(wx + 6, by, ww - 12, 2);
          }
        }
      } else {
        // Subtle diagonal sky reflection on dark unlit glass panes
        const darkGrad = cCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        darkGrad.addColorStop(0, '#0f2238');
        darkGrad.addColorStop(0.5, '#060d18');
        darkGrad.addColorStop(1, '#0c1a2c');
        cCtx.fillStyle = darkGrad;
        cCtx.fillRect(wx + 5, wy + 5, ww - 10, wh - 10);
      }

      // Razor-sharp inner metallic window frame, central meeting rail & vertical muntin
      cCtx.strokeStyle = '#162d47';
      cCtx.lineWidth = 4;
      cCtx.strokeRect(wx + 3, wy + 3, ww - 6, wh - 6);

      cCtx.fillStyle = '#081322';
      cCtx.fillRect(wx, wy + Math.floor(wh * 0.48), ww, 7);
      cCtx.fillRect(wx + Math.floor(ww / 2) - 3, wy, 6, wh);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(wx, wy + Math.floor(wh * 0.48), ww, 7);
      eCtx.fillRect(wx + Math.floor(ww / 2) - 3, wy, 6, wh);
    }
  }

  return {
    map: configureHdTexture(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    emissiveMap: configureHdTexture(new THREE.CanvasTexture(emCanvas), maxAnisotropy, true),
    roughnessMap: configureHdTexture(new THREE.CanvasTexture(roughCanvas), maxAnisotropy, false),
    bumpMap: configureHdTexture(new THREE.CanvasTexture(bumpCanvas), maxAnisotropy, false),
  };
}

export function createWetLightStreakTexture(): THREE.CanvasTexture {
  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Horizontally rippled, vertically elongated wet-asphalt reflection ribbon (no circular spots!)
  for (let y = 0; y < height; y++) {
    const ny = (y / height) * 2 - 1;
    const vFalloff = Math.exp(-ny * ny * 2.8);
    // Natural asphalt-grain scanline breakup
    const ripple = 0.52 + 0.48 * Math.sin(y * 1.9 + Math.cos(y * 0.43) * 2.4);
    const alpha = vFalloff * ripple * 0.65;
    if (alpha < 0.01) continue;

    const jitterX = Math.sin(y * 0.85) * 4;
    const halfSpan = (16 + (1 - Math.abs(ny)) * 30) * (0.78 + 0.22 * Math.cos(y * 1.3));
    const cx = width / 2 + jitterX;

    const grad = ctx.createLinearGradient(cx - halfSpan, y, cx + halfSpan, y);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.35, `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - halfSpan, y, halfSpan * 2, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createLampHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.10)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingFacadeTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 2048;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#121d2d';
  cCtx.fillRect(0, 0, width, height);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = '#e2e2e2';
  rCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(0, 0, width, height);

  // Fine precast concrete panel joints & vertical rain-streak patina
  for (let i = 0; i < 4800; i++) {
    const gx = (i * 59 + (i % 11) * 23) % width;
    const gy = (i * 107 + (i % 7) * 31) % height;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(200,224,248,0.025)';
    cCtx.fillRect(gx, gy, 4, 10);
    rCtx.fillStyle = i % 2 === 0 ? '#d2d2d2' : '#f0f0f0';
    rCtx.fillRect(gx, gy, 4, 8);
  }

  // Crisp fluted structural pilasters
  for (let x = 0; x < width; x += 128) {
    cCtx.fillStyle = '#19283d';
    cCtx.fillRect(x, 0, 20, height);
    cCtx.fillStyle = '#223550';
    cCtx.fillRect(x + 4, 0, 4, height);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(x, 0, 20, height);
    bCtx.fillStyle = '#f0f0f0';
    bCtx.fillRect(x, 0, 20, height);
  }

  const cols = 8;
  const rows = 28;
  const cellW = width / cols;
  const cellH = height / rows;

  for (let r = 0; r < rows; r++) {
    const fy = r * cellH;
    // Mechanical louver floor band every 7 floors with fine horizontal vent slats
    if (r % 7 === 0) {
      cCtx.fillStyle = '#0c1522';
      cCtx.fillRect(0, fy, width, cellH);
      rCtx.fillStyle = '#ececec';
      rCtx.fillRect(0, fy, width, cellH);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(0, fy, width, cellH);
      for (let ly = fy + 8; ly < fy + cellH - 8; ly += 6) {
        cCtx.fillStyle = '#1b2d44';
        cCtx.fillRect(8, ly, width - 16, 2);
        bCtx.fillStyle = '#f4f4f4';
        bCtx.fillRect(8, ly, width - 16, 2);
      }
      continue;
    }

    // Horizontal precast spandrel seam
    cCtx.fillStyle = '#0b131f';
    cCtx.fillRect(0, fy, width, 4);
    bCtx.fillStyle = '#787878';
    cCtx.fillRect(0, fy, width, 4);

    for (let c = 0; c < cols; c++) {
      const hash = ((r * 41 + c * 19 + r * c * 11) % 100) / 100;
      const wx = c * cellW + 24;
      const wy = fy + 14;
      const ww = cellW - 40;
      const wh = cellH - 26;

      // Recessed metallic window frame
      cCtx.fillStyle = '#08101c';
      cCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillStyle = '#303030';
      rCtx.fillRect(wx, wy, ww, wh);
      bCtx.fillStyle = '#2c2c2c';
      bCtx.fillRect(wx, wy, ww, wh);

      if (hash > 0.74) {
        const winColor =
          hash > 0.91 ? '#64d6cf' : hash > 0.83 ? '#dceaf5' : '#94b2cc';
        const grad = cCtx.createLinearGradient(0, wy + 4, 0, wy + wh - 4);
        grad.addColorStop(0, winColor);
        grad.addColorStop(1, '#18324c');
        cCtx.fillStyle = grad;
        cCtx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);

        eCtx.fillStyle = winColor;
        eCtx.fillRect(wx + 4, wy + 4, ww - 8, wh - 10);

        // Interior linear office ceiling light strip + center mullion
        cCtx.fillStyle = '#f2fbff';
        eCtx.fillStyle = '#e8f8f7';
        cCtx.fillRect(wx + 12, wy + 9, ww - 24, 3);
        eCtx.fillRect(wx + 12, wy + 9, ww - 24, 3);
      }

      // Crisp center mullion bar
      cCtx.fillStyle = '#0c1828';
      cCtx.fillRect(wx + Math.floor(ww / 2) - 2, wy, 4, wh);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(wx + Math.floor(ww / 2) - 2, wy, 4, wh);
    }
  }

  return {
    map: configureHdTexture(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    emissiveMap: configureHdTexture(new THREE.CanvasTexture(emCanvas), maxAnisotropy, true),
    roughnessMap: configureHdTexture(new THREE.CanvasTexture(roughCanvas), maxAnisotropy, false),
    bumpMap: configureHdTexture(new THREE.CanvasTexture(bumpCanvas), maxAnisotropy, false),
  };
}

export function createGlassCurtainFacadeTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 2048;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#0a1422';
  cCtx.fillRect(0, 0, width, height);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = '#282828';
  rCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#5c5c5c';
  bCtx.fillRect(0, 0, width, height);

  const floors = 24;
  const floorH = height / floors;
  const bays = 8;
  const bayW = width / bays;

  for (let r = 0; r < floors; r++) {
    const y = r * floorH;
    // Anodized dark aluminum spandrel band with double shadow seam
    cCtx.fillStyle = '#132236';
    cCtx.fillRect(0, y, width, 18);
    cCtx.fillStyle = '#233a56';
    cCtx.fillRect(0, y + 2, width, 3);
    rCtx.fillStyle = '#a4a4a4';
    rCtx.fillRect(0, y, width, 18);
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillRect(0, y, width, 18);

    const floorSeed = (r * 37 + 13) % 100;
    const isLitFloor = floorSeed > 60;

    for (let c = 0; c < bays; c++) {
      const x = c * bayW;
      // Crisp curtain-wall mullion & secondary transom
      cCtx.fillStyle = '#182a42';
      cCtx.fillRect(x, y, 8, floorH);
      cCtx.fillRect(x + Math.floor(bayW / 2) - 2, y + 18, 4, floorH - 18);
      bCtx.fillStyle = '#dcdcdc';
      bCtx.fillRect(x, y, 8, floorH);

      const cellSeed = (r * 23 + c * 41 + r * c * 7) % 100;
      if ((isLitFloor && cellSeed > 40) || cellSeed > 84) {
        const tone = cellSeed > 88 ? '#68d8d1' : cellSeed > 66 ? '#d8e8f5' : '#94b4cf';
        const grad = cCtx.createLinearGradient(0, y + 20, 0, y + floorH - 4);
        grad.addColorStop(0, tone);
        grad.addColorStop(0.65, '#345878');
        grad.addColorStop(1, '#12263c');
        cCtx.fillStyle = grad;
        cCtx.fillRect(x + 10, y + 20, bayW - 12, floorH - 24);

        eCtx.fillStyle = tone;
        eCtx.fillRect(x + 10, y + 20, bayW - 12, floorH - 30);

        // Open-plan office ceiling luminaire grid + desk horizon silhouette
        cCtx.fillStyle = '#f2fbff';
        eCtx.fillStyle = '#e8f9f8';
        cCtx.fillRect(x + 18, y + 26, 36, 4);
        cCtx.fillRect(x + bayW - 52, y + 26, 34, 4);
        eCtx.fillRect(x + 18, y + 26, 36, 4);
        eCtx.fillRect(x + bayW - 52, y + 26, 34, 4);

        // Re-cut crisp sub-mullion across lit glass
        cCtx.fillStyle = '#142438';
        eCtx.fillStyle = '#000000';
        cCtx.fillRect(x + Math.floor(bayW / 2) - 2, y + 18, 4, floorH - 18);
        eCtx.fillRect(x + Math.floor(bayW / 2) - 2, y + 18, 4, floorH - 18);
      }
    }
  }

  return {
    map: configureHdTexture(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    emissiveMap: configureHdTexture(new THREE.CanvasTexture(emCanvas), maxAnisotropy, true),
    roughnessMap: configureHdTexture(new THREE.CanvasTexture(roughCanvas), maxAnisotropy, false),
    bumpMap: configureHdTexture(new THREE.CanvasTexture(bumpCanvas), maxAnisotropy, false),
  };
}

export function createStorefrontTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  // 16x higher pixel density (1024x512) for crisp mullions, signage & lobby interiors
  const width = 1024;
  const height = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d')!;

  cCtx.fillStyle = '#081526';
  cCtx.fillRect(0, 0, width, height);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);

  // Executive brushed platinum-slate fascia with crisp PPS Turquoise accent rule
  const fasciaGrad = cCtx.createLinearGradient(0, 24, 0, 104);
  fasciaGrad.addColorStop(0, '#9eb2c7');
  fasciaGrad.addColorStop(1, '#788ea6');
  cCtx.fillStyle = fasciaGrad;
  cCtx.fillRect(0, 24, width, 80);

  cCtx.fillStyle = '#3dc5bd';
  cCtx.fillRect(0, 96, width, 6);
  eCtx.fillStyle = '#2d4863';
  eCtx.fillRect(0, 30, width, 64);
  eCtx.fillStyle = '#3dc5bd';
  eCtx.fillRect(0, 96, width, 6);

  // Architectural cornice molding above & below fascia
  cCtx.fillStyle = '#132a46';
  cCtx.fillRect(0, 0, width, 24);
  cCtx.fillRect(0, 104, width, 18);

  // Sharp architectural pin-mounted nameplate blocks along fascia
  cCtx.fillStyle = '#091a2e';
  for (let lx = 56; lx < width - 56; lx += 256) {
    cCtx.fillRect(lx, 50, 96, 16);
    cCtx.fillStyle = '#3dc5bd';
    cCtx.fillRect(lx - 18, 50, 12, 16);
    cCtx.fillStyle = '#091a2e';
  }

  // 4 high-resolution executive storefront / gallery / lobby bays
  const bays = 4;
  const bayW = width / bays;
  for (let i = 0; i < bays; i++) {
    const x = i * bayW + 22;
    const w = bayW - 44;
    const isDoor = i === 1;
    const hasTurquoiseAccent = i === 3;

    // Fluted stone pilaster flanking each bay
    cCtx.fillStyle = '#10233b';
    cCtx.fillRect(i * bayW + 4, 122, 14, height - 130);

    // Transom louver grille & clerestory light strip
    cCtx.fillStyle = '#cef0ed';
    cCtx.fillRect(x, 130, w, 34);
    eCtx.fillStyle = '#82ded8';
    eCtx.fillRect(x + 4, 134, w - 8, 26);

    // Recessed executive lobby / showroom interior
    const grad = cCtx.createLinearGradient(0, 178, 0, height - 36);
    if (hasTurquoiseAccent) {
      grad.addColorStop(0, '#62d8d1');
      grad.addColorStop(0.55, '#1d6e72');
      grad.addColorStop(1, '#081d2c');
    } else if (isDoor) {
      grad.addColorStop(0, '#8aa8c4');
      grad.addColorStop(0.6, '#2a4663');
      grad.addColorStop(1, '#091624');
    } else {
      grad.addColorStop(0, '#deecf7');
      grad.addColorStop(0.55, '#486f91');
      grad.addColorStop(1, '#0b1b2e');
    }
    cCtx.fillStyle = grad;
    cCtx.fillRect(x, 178, w, height - 214);

    eCtx.fillStyle = hasTurquoiseAccent ? '#3dc5bd' : isDoor ? '#446585' : '#94b8d4';
    eCtx.fillRect(x + 6, 184, w - 12, height - 242);

    // Interior ceiling downlights & reception desk / display plinth silhouette
    cCtx.fillStyle = '#f4fcff';
    eCtx.fillStyle = '#e8fbfa';
    cCtx.fillRect(x + 28, 192, 44, 6);
    cCtx.fillRect(x + w - 72, 192, 44, 6);
    eCtx.fillRect(x + 28, 192, 44, 6);
    eCtx.fillRect(x + w - 72, 192, 44, 6);

    if (!isDoor) {
      cCtx.fillStyle = 'rgba(8, 20, 36, 0.55)';
      eCtx.fillStyle = 'rgba(5, 12, 22, 0.72)';
      cCtx.fillRect(x + 24, height - 112, w - 48, 68);
      eCtx.fillRect(x + 24, height - 112, w - 48, 68);
    }

    // Subtle diagonal wet-night glass reflection streak
    cCtx.fillStyle = 'rgba(220, 240, 255, 0.12)';
    cCtx.beginPath();
    cCtx.moveTo(x + 18, 180);
    cCtx.lineTo(x + 54, 180);
    cCtx.lineTo(x + w - 22, height - 40);
    cCtx.lineTo(x + w - 58, height - 40);
    cCtx.closePath();
    cCtx.fill();

    // Crisp anodized dark navy mullions, transom bar & door pull handles
    cCtx.fillStyle = '#071322';
    cCtx.fillRect(x, 166, w, 12);
    cCtx.fillRect(x + Math.floor(w / 2) - 4, 130, 8, height - 166);
    eCtx.fillStyle = '#000000';
    cCtx.fillRect(x, 166, w, 12);
    cCtx.fillRect(x + Math.floor(w / 2) - 4, 130, 8, height - 166);

    if (isDoor) {
      cCtx.fillStyle = '#cbd5e1';
      cCtx.fillRect(x + Math.floor(w / 2) - 14, 310, 4, 52);
      cCtx.fillRect(x + Math.floor(w / 2) + 10, 310, 4, 52);
    }
  }

  return {
    map: configureHdTexture(
      new THREE.CanvasTexture(colorCanvas),
      maxAnisotropy,
      true,
      THREE.RepeatWrapping,
      THREE.ClampToEdgeWrapping,
    ),
    emissiveMap: configureHdTexture(
      new THREE.CanvasTexture(emCanvas),
      maxAnisotropy,
      true,
      THREE.RepeatWrapping,
      THREE.ClampToEdgeWrapping,
    ),
  };
}

export function createNightSkyTexture(sectorId: 1 | 2 | 3 | 4 = 1): THREE.CanvasTexture {
  // 8x higher sky dome resolution (2048x1024) for smooth gradients & crisp distant horizon towers
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (sectorId === 2) {
    grad.addColorStop(0.0, '#050d1a');
    grad.addColorStop(0.32, '#0c1e36');
    grad.addColorStop(0.50, '#1a3350');
    grad.addColorStop(0.62, '#3d5163');
    grad.addColorStop(0.70, '#6e654d');
    grad.addColorStop(0.78, '#0f1d2e');
    grad.addColorStop(1.0, '#060c16');
  } else if (sectorId === 3) {
    grad.addColorStop(0.0, '#040b14');
    grad.addColorStop(0.32, '#071c2b');
    grad.addColorStop(0.50, '#0f3346');
    grad.addColorStop(0.62, '#1d5664');
    grad.addColorStop(0.72, '#0f2533');
    grad.addColorStop(1.0, '#050d14');
  } else if (sectorId === 4) {
    grad.addColorStop(0.0, '#06101f');
    grad.addColorStop(0.30, '#102542');
    grad.addColorStop(0.48, '#214063');
    grad.addColorStop(0.62, '#3e6282');
    grad.addColorStop(0.74, '#132236');
    grad.addColorStop(1.0, '#060c16');
  } else {
    grad.addColorStop(0.0, '#030811');
    grad.addColorStop(0.32, '#061222');
    grad.addColorStop(0.50, '#0b1e36');
    grad.addColorStop(0.62, '#122c4a');
    grad.addColorStop(0.72, '#0b192b');
    grad.addColorStop(1.0, '#040912');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine high-resolution rain-curtain streaks in upper clouds
  for (let i = 0; i < 700; i++) {
    const rx = (i * 43 + (i % 11) * 29) % width;
    const ry = (i * 31) % Math.floor(height * 0.56);
    const rLen = 48 + (i % 6) * 28;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(182, 208, 236, 0.028)' : 'rgba(130, 162, 196, 0.018)';
    ctx.fillRect(rx, ry, 1.5, rLen);
  }

  const horizonY = Math.floor(height * 0.57);

  if (sectorId === 3) {
    ctx.fillStyle = '#081720';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 20);
    ctx.lineTo(260, horizonY - 44);
    ctx.lineTo(540, horizonY - 92);
    ctx.lineTo(1180, horizonY - 92);
    ctx.lineTo(1440, horizonY - 36);
    ctx.lineTo(1760, horizonY - 64);
    ctx.lineTo(width, horizonY - 20);
    ctx.lineTo(width, horizonY + 80);
    ctx.lineTo(0, horizonY + 80);
    ctx.closePath();
    ctx.fill();
  }

  const silhouetteColor =
    sectorId === 2 ? '#0a1626' : sectorId === 3 ? '#061520' : sectorId === 4 ? '#0a182b' : '#06101e';
  const windowPinColor =
    sectorId === 2
      ? 'rgba(204, 188, 142, 0.40)'
      : sectorId === 3
        ? 'rgba(92, 218, 211, 0.42)'
        : sectorId === 4
          ? 'rgba(212, 230, 245, 0.42)'
          : 'rgba(114, 218, 212, 0.38)';

  ctx.fillStyle = silhouetteColor;
  let bx = 0;
  let bi = sectorId * 13;
  while (bx < width) {
    const bw = 28 + ((bi * 19) % 44);
    const bh = (sectorId === 4 ? 42 : 30) + ((bi * 31) % 108);
    ctx.fillRect(bx, horizonY - bh, bw - 2, bh + 88);
    if (bi % 4 === 0 && bw >= 38) {
      ctx.fillRect(bx + 7, horizonY - bh - 18, bw - 16, 18);
      ctx.fillRect(bx + Math.floor(bw / 2) - 2, horizonY - bh - 34, 4, 16);
    }
    ctx.fillStyle = windowPinColor;
    for (let wy = horizonY - bh + 8; wy < horizonY - 10; wy += 9) {
      for (let wx = bx + 6; wx < bx + bw - 10; wx += 8) {
        if ((bi * 5 + wy + wx) % 5 === 0) {
          ctx.fillRect(wx, wy, 4, 3);
        }
      }
    }
    ctx.fillStyle = silhouetteColor;
    bx += bw;
    bi++;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createWetRoadRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Uniform fine-grained matte asphalt micro-roughness (no circular puddle spots)
  ctx.fillStyle = '#d6d6d6';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2000; i++) {
    const x = (i * 67) % size;
    const y = (i * 131) % size;
    ctx.fillStyle = i % 2 === 0 ? '#c8c8c8' : '#e4e4e4';
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 18);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(2, 6, 18, 0.78)');
  grad.addColorStop(0.55, 'rgba(2, 6, 18, 0.34)');
  grad.addColorStop(1, 'rgba(2, 6, 18, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function drawNodeLabelCanvas(
  canvas: HTMLCanvasElement,
  label: string,
  slotNumber: number,
  status: NodeStatus,
  accentHex: string,
  hovered: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const s = w / 480;
  ctx.clearRect(0, 0, w, h);

  const borderColor =
    status === 'locked'
      ? '#34c759'
      : status === 'wrong'
        ? '#d95338'
        : hovered
          ? '#f59e0b'
          : accentHex;

  const bgColor =
    status === 'locked'
      ? 'rgba(9, 44, 35, 0.84)'
      : status === 'wrong'
        ? 'rgba(54, 18, 14, 0.84)'
        : hovered
          ? 'rgba(18, 32, 54, 0.86)'
          : 'rgba(6, 20, 36, 0.80)';

  // Chamfered architectural sovereign plate
  const pad = Math.round(8 * s);
  const cut = Math.round(20 * s);
  ctx.beginPath();
  ctx.moveTo(cut, pad);
  ctx.lineTo(w - cut, pad);
  ctx.lineTo(w - pad, cut);
  ctx.lineTo(w - pad, h - cut);
  ctx.lineTo(w - cut, h - pad);
  ctx.lineTo(cut, h - pad);
  ctx.lineTo(pad, h - cut);
  ctx.lineTo(pad, cut);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();

  // Subtle top-edge inner highlight
  ctx.save();
  ctx.strokeStyle = hovered ? 'rgba(245, 158, 11, 0.68)' : 'rgba(242, 238, 230, 0.14)';
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.moveTo(cut + 4 * s, 14 * s);
  ctx.lineTo(w - cut - 4 * s, 14 * s);
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = (hovered ? 6 : 3.5) * s;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Top key index marker
  ctx.font = `700 ${Math.round(24 * s)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = hovered ? '#fbbf24' : borderColor;
  ctx.fillText(`[${slotNumber}]`, 24 * s, 16 * s);

  if (status === 'locked') {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 ${Math.round(21 * s)}px "Chakra Petch", sans-serif`;
    ctx.fillText('LOCKED', w - 24 * s, 18 * s);
  } else if (status === 'wrong') {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8a596';
    ctx.font = `700 ${Math.round(21 * s)}px "Chakra Petch", sans-serif`;
    ctx.fillText('MISS', w - 24 * s, 18 * s);
  } else if (hovered) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 ${Math.round(20 * s)}px "Chakra Petch", sans-serif`;
    ctx.fillText('TARGET LOCK', w - 24 * s, 18 * s);
  }

  // Canonical AST mathematical layout (stacked fractions, vinculum radicals, sub/superscripts, hats)
  const primary =
    status === 'locked'
      ? '#b8f3c8'
      : status === 'wrong'
        ? '#f8c3b8'
        : hovered
          ? '#fbbf24'
          : '#f2eee6';

  const operatorColor =
    status === 'idle' && !hovered ? '#d1b675' : primary;
  const relationColor =
    status === 'idle' && !hovered ? '#3dc5bd' : primary;
  const keywordColor =
    status === 'idle' && !hovered ? 'rgba(242, 238, 230, 0.72)' : primary;

  const boxLeft = Math.round(28 * s);
  const boxTop = Math.round(46 * s);
  const boxWidth = w - boxLeft * 2;
  const boxHeight = h - boxTop - Math.round(18 * s);

  drawMathExpressionToCanvas(ctx, label, boxLeft, boxTop, boxWidth, boxHeight, {
    primary,
    operator: operatorColor,
    relation: relationColor,
    keyword: keywordColor,
  });
}

/**
 * High-resolution 512x512 Tire Sidewall, Ventilated Brake Rotor & 10-Spoke Machined Alloy Rim.
 * Makes wheel rotation unmistakably visible as vehicles drive along the avenues.
 */
export function createAlloyWheelTexture(maxAnisotropy: number, heavyDuty = false): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // 1. Vulcanized rubber tire sidewall
  const tireGrad = ctx.createRadialGradient(cx, cy, size * 0.30, cx, cy, size * 0.50);
  tireGrad.addColorStop(0.0, '#10141b');
  tireGrad.addColorStop(0.62, '#171c24');
  tireGrad.addColorStop(0.84, '#0c0f14');
  tireGrad.addColorStop(1.0, '#06080b');
  ctx.fillStyle = tireGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.495, 0, Math.PI * 2);
  ctx.fill();

  // Radial sidewall tread shoulderblocks & subtle raised sidewall lettering ring
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    ctx.rotate((Math.PI * 2) / 48);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.35)';
    ctx.fillRect(size * 0.43, -3, size * 0.055, 6);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(180, 196, 214, 0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.39, 0, Math.PI * 2);
  ctx.stroke();

  const rimRadius = heavyDuty ? size * 0.315 : size * 0.345;

  // 2. Dark recessed inner barrel
  ctx.fillStyle = '#070a0f';
  ctx.beginPath();
  ctx.arc(cx, cy, rimRadius, 0, Math.PI * 2);
  ctx.fill();

  // 3. Cross-drilled metallic brake rotor & red/slate brake caliper inside barrel
  if (!heavyDuty) {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, rimRadius * 0.66, 0, Math.PI * 2);
    ctx.stroke();

    // Brake caliper at 2 o'clock
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.55);
    ctx.fillStyle = '#3dc5bd';
    ctx.fillRect(rimRadius * 0.50, -24, 34, 48);
    ctx.restore();
  }

  // 4. Machined outer alloy lip
  const lipGrad = ctx.createLinearGradient(0, 0, size, size);
  lipGrad.addColorStop(0, '#e2e8f0');
  lipGrad.addColorStop(0.5, '#94a3b8');
  lipGrad.addColorStop(1, '#cbd5e1');
  ctx.strokeStyle = lipGrad;
  ctx.lineWidth = heavyDuty ? 18 : 13;
  ctx.beginPath();
  ctx.arc(cx, cy, rimRadius - 6, 0, Math.PI * 2);
  ctx.stroke();

  // 5. High-contrast machined spokes (visible spinning motion!)
  ctx.save();
  ctx.translate(cx, cy);
  if (heavyDuty) {
    // Deep-dish commercial steel/Alcoa truck wheel with 10 oval ventilation holes
    const dishGrad = ctx.createRadialGradient(0, 0, 18, 0, 0, rimRadius - 10);
    dishGrad.addColorStop(0, '#94a3b8');
    dishGrad.addColorStop(0.58, '#cbd5e1');
    dishGrad.addColorStop(1, '#475569');
    ctx.fillStyle = dishGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rimRadius - 10, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 10; i++) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.ellipse(rimRadius * 0.62, 0, 14, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Split 5-twin-spoke (10 spokes) executive machined alloy wheel
    const pairs = 5;
    for (let i = 0; i < pairs; i++) {
      const baseAngle = (i * Math.PI * 2) / pairs;
      for (const offset of [-0.15, 0.15]) {
        ctx.save();
        ctx.rotate(baseAngle + offset);
        const spokeGrad = ctx.createLinearGradient(0, -8, rimRadius, 8);
        spokeGrad.addColorStop(0, '#f1f5f9');
        spokeGrad.addColorStop(0.6, '#cbd5e1');
        spokeGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = spokeGrad;
        ctx.beginPath();
        ctx.moveTo(28, -8);
        ctx.lineTo(rimRadius - 10, -5);
        ctx.lineTo(rimRadius - 10, 5);
        ctx.lineTo(28, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 6. Center hub cap + 5 chrome lug bolts
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 21, Math.sin(a) * 21, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return configureHdTexture(
    new THREE.CanvasTexture(canvas),
    maxAnisotropy,
    true,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
}

/**
 * Realistic smoked automotive windshield / backlight glass with black ceramic frit border,
 * interior leather headrests, defroster lines, and diagonal sky reflection.
 */
export function createCarWindshieldTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep tinted cabin interior base
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#0c1624');
  bg.addColorStop(0.5, '#132030');
  bg.addColorStop(1, '#080e17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle interior leather seat headrests & center console silhouette (like Attachment 2!)
  ctx.fillStyle = '#1e2938';
  ctx.beginPath();
  ctx.roundRect(102, 210, 108, 150, 26);
  ctx.roundRect(302, 210, 108, 150, 26);
  ctx.fill();
  ctx.fillStyle = '#283648';
  ctx.beginPath();
  ctx.roundRect(122, 165, 68, 52, 16);
  ctx.roundRect(322, 165, 68, 52, 16);
  ctx.fill();

  // Fine horizontal rear-defroster filaments
  ctx.strokeStyle = 'rgba(180, 200, 220, 0.08)';
  ctx.lineWidth = 1.5;
  for (let y = 72; y < size - 72; y += 26) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(size - 36, y);
    ctx.stroke();
  }

  // Soft diagonal sky/cloud reflection across curved glass
  const refl = ctx.createLinearGradient(0, 0, size, size);
  refl.addColorStop(0.0, 'rgba(200, 224, 248, 0.18)');
  refl.addColorStop(0.38, 'rgba(160, 196, 232, 0.05)');
  refl.addColorStop(0.65, 'rgba(255, 255, 255, 0.0)');
  refl.addColorStop(1.0, 'rgba(148, 184, 220, 0.10)');
  ctx.fillStyle = refl;
  ctx.fillRect(0, 0, size, size);

  // Black ceramic frit border around perimeter of automotive glass
  ctx.strokeStyle = '#05080d';
  ctx.lineWidth = 34;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  return configureHdTexture(
    new THREE.CanvasTexture(canvas),
    maxAnisotropy,
    true,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
}

/**
 * Photorealistic Sedan/SUV Rear Fascia (512x256): wraparound multi-chamber ruby tail-lamps,
 * recessed license-plate alcove with blue/white plate, chrome garnish bar, oval badge & black bumper rub-strip.
 */
export function createVehicleFasciaTextures(maxAnisotropy: number): {
  rearMap: THREE.CanvasTexture;
  rearEmissive: THREE.CanvasTexture;
  frontMap: THREE.CanvasTexture;
  frontEmissive: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;

  // --- REAR FASCIA ---
  const rCol = document.createElement('canvas');
  rCol.width = w;
  rCol.height = h;
  const rc = rCol.getContext('2d')!;

  const rEm = document.createElement('canvas');
  rEm.width = w;
  rEm.height = h;
  const re = rEm.getContext('2d')!;

  // Neutral metallic silver-white base (tints cleanly with body color or stands crisp)
  const bodyGrad = rc.createLinearGradient(0, 0, 0, h);
  bodyGrad.addColorStop(0, '#d8e0ea');
  bodyGrad.addColorStop(0.58, '#bbc6d4');
  bodyGrad.addColorStop(0.62, '#11161e'); // black bumper rub-strip molding!
  bodyGrad.addColorStop(0.69, '#11161e');
  bodyGrad.addColorStop(0.71, '#adb9c8');
  bodyGrad.addColorStop(1.0, '#6c7888');
  rc.fillStyle = bodyGrad;
  rc.fillRect(0, 0, w, h);

  re.fillStyle = '#000000';
  re.fillRect(0, 0, w, h);

  // Trunk shut-line seam
  rc.strokeStyle = 'rgba(10, 16, 24, 0.55)';
  rc.lineWidth = 3;
  rc.beginPath();
  rc.moveTo(96, 16);
  rc.lineTo(114, 146);
  rc.lineTo(w - 114, 146);
  rc.lineTo(w - 96, 16);
  rc.stroke();

  // Recessed trapezoidal license-plate alcove + chrome garnish bar + oval manufacturer emblem
  rc.fillStyle = '#5a6675';
  rc.beginPath();
  rc.moveTo(164, 58);
  rc.lineTo(w - 164, 58);
  rc.lineTo(w - 178, 134);
  rc.lineTo(178, 134);
  rc.closePath();
  rc.fill();

  // Chrome garnish strip above alcove
  rc.fillStyle = '#f1f5f9';
  rc.fillRect(160, 52, w - 320, 7);

  // Oval chrome badge centered on trunk lid
  rc.fillStyle = '#e2e8f0';
  rc.beginPath();
  rc.ellipse(w / 2, 34, 16, 8, 0, 0, Math.PI * 2);
  rc.fill();
  rc.fillStyle = '#1e3a5f';
  rc.beginPath();
  rc.ellipse(w / 2, 34, 11, 5, 0, 0, Math.PI * 2);
  rc.fill();

  // Realistic blue/ivory registration plate inside alcove
  rc.fillStyle = '#1d4d80';
  rc.fillRect(206, 72, 100, 50);
  rc.fillStyle = '#cbd5e1';
  rc.fillRect(210, 76, 92, 12);
  rc.fillStyle = '#e2e8f0';
  rc.font = '700 20px "JetBrains Mono", monospace';
  rc.textAlign = 'center';
  rc.fillText('PPS·89R', w / 2, 112);

  // Multi-chamber ruby wrap-around tail-lamps (left & right corners, just like Attachment 2!)
  const drawTailLamp = (isRight: boolean) => {
    rc.save();
    re.save();
    if (isRight) {
      rc.translate(w, 0);
      rc.scale(-1, 1);
      re.translate(w, 0);
      re.scale(-1, 1);
    }
    rc.beginPath();
    rc.moveTo(8, 34);
    rc.lineTo(94, 46);
    rc.lineTo(106, 138);
    rc.lineTo(8, 138);
    rc.closePath();

    const rubyGrad = rc.createLinearGradient(8, 34, 98, 138);
    rubyGrad.addColorStop(0, '#ff3b2f');
    rubyGrad.addColorStop(0.55, '#c81912');
    rubyGrad.addColorStop(1, '#6e0b08');
    rc.fillStyle = rubyGrad;
    rc.fill();
    rc.lineWidth = 4;
    rc.strokeStyle = '#1a0808';
    rc.stroke();

    // Emissive ruby brake glow
    re.beginPath();
    re.moveTo(12, 38);
    re.lineTo(90, 49);
    re.lineTo(100, 116);
    re.lineTo(12, 116);
    re.closePath();
    re.fillStyle = '#eb261a';
    re.fill();

    // White reverse-lamp & amber indicator lower strip
    rc.fillStyle = '#e2e8f0';
    rc.fillRect(46, 116, 54, 16);
    rc.fillStyle = '#f59e0b';
    rc.fillRect(12, 116, 32, 16);

    // Internal horizontal reflector ribs
    rc.strokeStyle = 'rgba(255, 190, 180, 0.35)';
    rc.lineWidth = 2;
    for (let ly = 56; ly <= 104; ly += 14) {
      rc.beginPath();
      rc.moveTo(14, ly);
      rc.lineTo(92, ly + 4);
      rc.stroke();
    }

    rc.restore();
    re.restore();
  };
  drawTailLamp(false);
  drawTailLamp(true);

  // --- FRONT FASCIA ---
  const fCol = document.createElement('canvas');
  fCol.width = w;
  fCol.height = h;
  const fc = fCol.getContext('2d')!;

  const fEm = document.createElement('canvas');
  fEm.width = w;
  fEm.height = h;
  const fe = fEm.getContext('2d')!;

  fc.fillStyle = bodyGrad;
  fc.fillRect(0, 0, w, h);
  fe.fillStyle = '#000000';
  fe.fillRect(0, 0, w, h);

  // Chrome-framed multi-slat radiator grille
  fc.fillStyle = '#e2e8f0';
  fc.beginPath();
  fc.roundRect(142, 48, w - 284, 78, 12);
  fc.fill();
  fc.fillStyle = '#0d131c';
  fc.beginPath();
  fc.roundRect(150, 55, w - 300, 64, 8);
  fc.fill();
  fc.strokeStyle = '#94a3b8';
  fc.lineWidth = 3;
  for (let gy = 68; gy <= 108; gy += 13) {
    fc.beginPath();
    fc.moveTo(156, gy);
    fc.lineTo(w - 156, gy);
    fc.stroke();
  }
  // Center grille badge
  fc.fillStyle = '#e2e8f0';
  fc.beginPath();
  fc.ellipse(w / 2, 87, 18, 10, 0, 0, Math.PI * 2);
  fc.fill();

  // Lower bumper air-dam intake + fog lamps
  fc.fillStyle = '#0a0e14';
  fc.beginPath();
  fc.roundRect(88, 184, w - 176, 42, 10);
  fc.fill();
  for (const fx of [116, w - 116]) {
    fc.fillStyle = '#fef3c7';
    fc.beginPath();
    fc.arc(fx, 205, 11, 0, Math.PI * 2);
    fc.fill();
    fe.fillStyle = '#fde68a';
    fe.beginPath();
    fe.arc(fx, 205, 9, 0, Math.PI * 2);
    fe.fill();
  }

  // Twin-projector xenon/LED headlamps with amber corner reflectors
  const drawHeadLamp = (isRight: boolean) => {
    fc.save();
    fe.save();
    if (isRight) {
      fc.translate(w, 0);
      fc.scale(-1, 1);
      fe.translate(w, 0);
      fe.scale(-1, 1);
    }
    fc.fillStyle = '#1e293b';
    fc.beginPath();
    fc.moveTo(10, 54);
    fc.lineTo(126, 62);
    fc.lineTo(118, 122);
    fc.lineTo(10, 114);
    fc.closePath();
    fc.fill();

    // Amber side marker
    fc.fillStyle = '#f59e0b';
    fc.fillRect(12, 58, 20, 52);
    fe.fillStyle = '#d97706';
    fe.fillRect(14, 62, 16, 44);

    // Twin projector lenses + crisp LED DRL eyebrow
    for (const px of [56, 94]) {
      fc.fillStyle = '#f8fafc';
      fc.beginPath();
      fc.arc(px, 90, 15, 0, Math.PI * 2);
      fc.fill();
      fe.fillStyle = '#fff9e6';
      fe.beginPath();
      fe.arc(px, 90, 13, 0, Math.PI * 2);
      fe.fill();
    }
    fe.strokeStyle = '#e0f2fe';
    fe.lineWidth = 4;
    fe.beginPath();
    fe.moveTo(36, 66);
    fe.lineTo(120, 70);
    fe.stroke();

    fc.restore();
    fe.restore();
  };
  drawHeadLamp(false);
  drawHeadLamp(true);

  const wrapClamp = (c: HTMLCanvasElement) =>
    configureHdTexture(
      new THREE.CanvasTexture(c),
      maxAnisotropy,
      true,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping,
    );

  return {
    rearMap: wrapClamp(rCol),
    rearEmissive: wrapClamp(rEm),
    frontMap: wrapClamp(fCol),
    frontEmissive: wrapClamp(fEm),
  };
}

/**
 * High-resolution 1024x512 Brushed-Aluminum Cylindrical Semi-Tanker Trailer Texture
 * (welded circumferential seam rings, road-spray weathering gradient, safety conspicuity tape & PPS Sovereign Logistics livery).
 */
export function createTankerTrailerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Cylindrical metallic shading + realistic lower road-grime weathering (like the tanker in Attachment 2!)
  const cylGrad = ctx.createLinearGradient(0, 0, width, 0);
  cylGrad.addColorStop(0.0, '#364152');
  cylGrad.addColorStop(0.22, '#94a3b8');
  cylGrad.addColorStop(0.45, '#cbd5e1');
  cylGrad.addColorStop(0.68, '#7c8b9e');
  cylGrad.addColorStop(0.88, '#2d3748');
  cylGrad.addColorStop(1.0, '#364152');
  ctx.fillStyle = cylGrad;
  ctx.fillRect(0, 0, width, height);

  // Welded circumferential tank baffle seam rings & rivets along length (Y = cylinder height)
  for (let y = 64; y < height; y += 96) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(0, y, width, 5);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.fillRect(0, y + 5, width, 3);
  }

  // Executive PPS Sovereign Logistics geometric side livery & fleet graphics on left/right flanks
  for (const cx of [width * 0.25, width * 0.75]) {
    ctx.save();
    ctx.translate(cx, height * 0.5);
    ctx.rotate(Math.PI / 2);

    // Accent stripe
    ctx.fillStyle = '#0b223c';
    ctx.fillRect(-190, -28, 380, 56);
    ctx.fillStyle = '#3dc5bd';
    ctx.fillRect(-190, 22, 380, 7);

    // Bold clean industrial fleet lettering
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 34px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SOVEREIGN', 16, -2);

    // Diamond emblem
    ctx.fillStyle = '#b09555';
    ctx.beginPath();
    ctx.moveTo(-148, -18);
    ctx.lineTo(-128, 0);
    ctx.lineTo(-148, 18);
    ctx.lineTo(-168, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  return configureHdTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
}

/**
 * High-resolution 1024x512 Commercial Box-Truck & City Transit Coach Side/Body Texture
 * (panel seams, rivets, luggage bay doors, reflective DOT conspicuity strips & passenger silhouettes).
 */
export function createCommercialBodyTexture(
  maxAnisotropy: number,
  kind: 'bus' | 'boxtruck',
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const width = 1024;
  const height = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = width;
  cCanvas.height = height;
  const cCtx = cCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = width;
  eCanvas.height = height;
  const eCtx = eCanvas.getContext('2d')!;

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);

  if (kind === 'bus') {
    // Sleek PPS Midnight Navy & Brushed Platinum-Slate Transit Coachwork
    const bodyGrad = cCtx.createLinearGradient(0, 0, 0, height);
    bodyGrad.addColorStop(0.0, '#1e334d');
    bodyGrad.addColorStop(0.16, '#0d1e33');
    bodyGrad.addColorStop(0.56, '#0a1728');
    bodyGrad.addColorStop(0.60, '#3dc5bd');
    bodyGrad.addColorStop(0.64, '#3dc5bd');
    bodyGrad.addColorStop(0.65, '#16283e');
    bodyGrad.addColorStop(1.0, '#0a121e');
    cCtx.fillStyle = bodyGrad;
    cCtx.fillRect(0, 0, width, height);

    // Panoramic illuminated passenger window belt with seated passenger silhouettes & vertical mullions
    const winTop = 86;
    const winH = 188;
    for (let i = 0; i < 7; i++) {
      const wx = 32 + i * 138;
      const ww = 124;
      const wGrad = cCtx.createLinearGradient(0, winTop, 0, winTop + winH);
      wGrad.addColorStop(0, '#9ec4de');
      wGrad.addColorStop(0.55, '#3b6282');
      wGrad.addColorStop(1, '#102236');
      cCtx.fillStyle = wGrad;
      cCtx.beginPath();
      cCtx.roundRect(wx, winTop, ww, winH, 10);
      cCtx.fill();

      eCtx.fillStyle = '#6da0c2';
      eCtx.beginPath();
      eCtx.roundRect(wx + 4, winTop + 6, ww - 8, winH - 18, 8);
      eCtx.fill();

      // Clean architectural glass reflection streak (no passenger silhouettes)
      cCtx.fillStyle = 'rgba(226, 242, 255, 0.16)';
      cCtx.beginPath();
      cCtx.moveTo(wx + 18, winTop + 8);
      cCtx.lineTo(wx + 46, winTop + 8);
      cCtx.lineTo(wx + ww - 18, winTop + winH - 8);
      cCtx.lineTo(wx + ww - 46, winTop + winH - 8);
      cCtx.closePath();
      cCtx.fill();
    }

    // Lower luggage-compartment bay shut-lines & recessed latch handles
    cCtx.strokeStyle = 'rgba(5, 10, 18, 0.78)';
    cCtx.lineWidth = 4;
    for (let bx = 160; bx < width - 180; bx += 180) {
      cCtx.strokeRect(bx, 345, 166, 130);
      cCtx.fillStyle = '#08101a';
      cCtx.fillRect(bx + 70, 360, 26, 10);
    }
  } else {
    // Commercial Box-Delivery Van / Truck (vertical riveted aluminum panels, lower rub-rail & DOT safety tape)
    const boxGrad = cCtx.createLinearGradient(0, 0, 0, height);
    boxGrad.addColorStop(0, '#cbd5e1');
    boxGrad.addColorStop(0.72, '#94a3b8');
    boxGrad.addColorStop(0.88, '#64748b');
    boxGrad.addColorStop(1, '#334155');
    cCtx.fillStyle = boxGrad;
    cCtx.fillRect(0, 0, width, height);

    // Vertical aluminum panel seams & fine rivets
    for (let x = 64; x < width; x += 80) {
      cCtx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      cCtx.fillRect(x, 16, 3, height - 48);
      cCtx.fillStyle = 'rgba(248, 250, 252, 0.38)';
      for (let ry = 28; ry < height - 56; ry += 28) {
        cCtx.fillRect(x - 4, ry, 2, 3);
      }
    }

    // Executive PPS Logistics navy & turquoise livery band
    cCtx.fillStyle = '#0b223c';
    cCtx.fillRect(0, 190, width, 74);
    cCtx.fillStyle = '#3dc5bd';
    cCtx.fillRect(0, 256, width, 8);
    cCtx.fillStyle = '#f1f5f9';
    cCtx.font = '800 36px "Chakra Petch", sans-serif';
    cCtx.textAlign = 'center';
    cCtx.fillText('METRO LOGISTICS', width / 2, 235);

    // Red/white reflective safety conspicuity tape strip along bottom rub-rail
    for (let sx = 0; sx < width; sx += 48) {
      cCtx.fillStyle = (sx / 48) % 2 === 0 ? '#dc2626' : '#f8fafc';
      cCtx.fillRect(sx, height - 30, 44, 10);
      eCtx.fillStyle = (sx / 48) % 2 === 0 ? '#991b1b' : '#94a3b8';
      eCtx.fillRect(sx, height - 30, 44, 10);
    }
  }

  return {
    map: configureHdTexture(
      new THREE.CanvasTexture(cCanvas),
      maxAnisotropy,
      true,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping,
    ),
    emissiveMap: configureHdTexture(
      new THREE.CanvasTexture(eCanvas),
      maxAnisotropy,
      true,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping,
    ),
  };
}
