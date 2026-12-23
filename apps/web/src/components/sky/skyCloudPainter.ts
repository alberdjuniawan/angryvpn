/**
 * Natural atmospheric cloud strata generator using wind-sheared multi-octave
 * fractional Brownian noise so the backdrop reads as organic daylight mist
 * rather than repeating circular cloud stamps.
 */

function hash2d(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function periodicNoise(x: number, y: number, periodX: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smoothstep(x - xi);
  const fy = smoothstep(y - yi);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;

  const v00 = hash2d(x0, yi, seed);
  const v10 = hash2d(x1, yi, seed);
  const v01 = hash2d(x0, yi + 1, seed);
  const v11 = hash2d(x1, yi + 1, seed);

  const top = v00 + (v10 - v00) * fx;
  const bottom = v01 + (v11 - v01) * fx;
  return top + (bottom - top) * fy;
}

function tileableFbm(nx: number, ny: number, baseFreqX: number, baseFreqY: number, seed: number): number {
  let value = 0;
  let amplitude = 0.54;
  let freqX = baseFreqX;
  let freqY = baseFreqY;
  let norm = 0;

  for (let i = 0; i < 4; i++) {
    value += amplitude * periodicNoise(nx * freqX, ny * freqY, freqX, seed + i * 19);
    norm += amplitude;
    freqX *= 2;
    freqY *= 2;
    amplitude *= 0.48;
  }

  return value / norm;
}

export interface SkyLayerSpec {
  seed: number;
  freqX: number;
  freqY: number;
  threshold: number;
  softness: number;
  verticalCenter: number;
  verticalSpread: number;
  tintR: number;
  tintG: number;
  tintB: number;
  maxAlpha: number;
}

/**
 * Generates a seamlessly tileable horizontal atmospheric cloud veil onto an
 * offscreen canvas once on mount so frame redraws only composite bitmaps.
 */
export function buildNaturalCloudLayer(width: number, height: number, spec: SkyLayerSpec): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const ctx = off.getContext("2d");
  if (!ctx) return off;

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const distFromBand = Math.abs(v - spec.verticalCenter) / spec.verticalSpread;
    const verticalMask = Math.max(0, 1 - distFromBand * distFromBand);
    if (verticalMask <= 0.002) continue;

    for (let x = 0; x < width; x++) {
      const u = x / width;
      // Domain warp gently shears cloud edges along the wind vector
      const warpX = tileableFbm(u, v * 1.4, spec.freqX, spec.freqY, spec.seed + 5) - 0.5;
      const densityNoise = tileableFbm(u + warpX * 0.09, v, spec.freqX, spec.freqY, spec.seed);
      const ridgeNoise = tileableFbm(u + 0.012, v + 0.015, spec.freqX, spec.freqY, spec.seed);

      const raw = densityNoise * verticalMask;
      const clamped = Math.max(0, Math.min(1, (raw - spec.threshold) / spec.softness));
      const alphaCurve = clamped * clamped * (3 - 2 * clamped);
      if (alphaCurve <= 0.004) continue;

      // Subtle sunlit crown vs cool atmospheric undershadow
      const lightDelta = Math.max(0, Math.min(1, (densityNoise - ridgeNoise) * 3.8 + 0.58));
      const r = Math.round(spec.tintR + (255 - spec.tintR) * lightDelta);
      const g = Math.round(spec.tintG + (255 - spec.tintG) * lightDelta);
      const b = Math.round(spec.tintB + (255 - spec.tintB) * lightDelta);

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(alphaCurve * spec.maxAlpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return off;
}
