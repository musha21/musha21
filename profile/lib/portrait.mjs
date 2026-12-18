import sharp from 'sharp';

// 7 accent shades for portrait quantization, ordered from darkest feature -> brightest highlight
// Flipped polarity relative to empty background so both modes render a natural positive face.
const PORTRAIT_SHADES = {
  light: ['#5E0509', '#8A090E', '#B50E14', '#E1141A', '#EC5D57', '#F39A92', '#F8CCC6'],
  dark:  ['#3E0A0D', '#620E14', '#8F1117', '#C4141B', '#E1141A', '#FF5A5E', '#FFA19E']
};

export async function extractPortraitGrid(photoPath, customCrop = null) {
  const img = sharp(photoPath);
  const meta = await img.metadata();
  const w = meta.width ?? 400;
  const h = meta.height ?? 400;

  let extractRegion;
  if (customCrop) {
    extractRegion = customCrop;
  } else if (w > h * 1.2) {
    const size = Math.min(h, Math.round(h * 0.72));
    extractRegion = {
      left: Math.max(0, Math.round((w - size) / 2) - Math.round(w * 0.01)),
      top: Math.max(0, Math.round(h * 0.02)),
      width: size,
      height: size
    };
  } else {
    const size = Math.min(w, h);
    extractRegion = {
      left: Math.round((w - size) / 2),
      top: 0,
      width: size,
      height: size
    };
  }

  const size = 40;
  const raw = await sharp(photoPath)
    .extract(extractRegion)
    .resize(size, size, { fit: 'cover' })
    .raw()
    .toBuffer();

  const px = (x, y) => {
    const i = (y * size + x) * 3;
    return [raw[i], raw[i + 1], raw[i + 2]];
  };

  // Sample top-left and top-right corners to adapt to plain or gradient studio backgrounds
  const avgCorner = (x0, y0) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y0 + 3; y++) {
      for (let x = x0; x < x0 + 3; x++) {
        const [pr, pg, pb] = px(x, y);
        r += pr; g += pg; b += pb; n++;
      }
    }
    return [r / n, g / n, b / n];
  };

  const tl = avgCorner(0, 0);
  const tr = avgCorner(size - 3, 0);

  const isBgLike = (x, y) => {
    const [r, g, b] = px(x, y);
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    const t = x / (size - 1);
    const er = tl[0] * (1 - t) + tr[0] * t;
    const eg = tl[1] * (1 - t) + tr[1] * t;
    const eb = tl[2] * (1 - t) + tr[2] * t;
    const dist = Math.hypot(r - er, g - eg, b - eb);

    const tlSat = Math.max(...tl) ? (Math.max(...tl) - Math.min(...tl)) / Math.max(...tl) : 0;
    if (tlSat > 0.7) {
      // High-saturation studio background (e.g. orange/red)
      return sat > 0.74 && b < 45 && r > 70 && (r - b) > 50;
    }
    return dist < 42 && lum > 35;
  };

  const isBg = Array.from({ length: size * size }, () => false);
  const queue = [];
  for (let x = 0; x < size; x++) {
    if (isBgLike(x, 0)) queue.push([x, 0]);
  }
  for (let y = 0; y < size; y++) {
    if (isBgLike(0, y)) queue.push([0, y]);
    if (isBgLike(size - 1, y)) queue.push([size - 1, y]);
  }

  while (queue.length > 0) {
    const [x, y] = queue.pop();
    const idx = y * size + x;
    if (isBg[idx] || !isBgLike(x, y)) continue;
    isBg[idx] = true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < size && ny >= 0 && ny < size && !isBg[ny * size + nx]) {
        queue.push([nx, ny]);
      }
    }
  }

  // Prune isolated single foreground pixels surrounded on 3+ sides by background
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      if (isBg[idx]) continue;
      let bgNeighbors = 0;
      if (isBg[idx - 1]) bgNeighbors++;
      if (isBg[idx + 1]) bgNeighbors++;
      if (isBg[idx - size]) bgNeighbors++;
      if (isBg[idx + size]) bgNeighbors++;
      if (bgNeighbors >= 3) isBg[idx] = true;
    }
  }

  // Compute foreground luminance range for contrast-stretched 7-shade quantization
  const fgLums = [];
  const lums = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const [r, g, b] = px(x, y);
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lums[idx] = l;
      if (!isBg[idx]) fgLums.push(l);
    }
  }

  fgLums.sort((a, b) => a - b);
  const lo = fgLums[Math.floor(fgLums.length * 0.04)] ?? 15;
  const hi = fgLums[Math.floor(fgLums.length * 0.96)] ?? 210;
  const span = Math.max(1, hi - lo);

  // Returns grid[y][x] = -1 for background, or 0..6 for 7 shades
  const grid = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      const idx = y * size + x;
      if (isBg[idx]) return -1;
      const norm = Math.max(0, Math.min(1, (lums[idx] - lo) / span));
      return Math.min(6, Math.floor(norm * 7));
    })
  );

  return grid;
}

export function getPortraitShade(shadeIndex, mode, emptyColor) {
  if (shadeIndex < 0) return emptyColor;
  const shades = mode === 'dark' ? PORTRAIT_SHADES.dark : PORTRAIT_SHADES.light;
  return shades[Math.max(0, Math.min(6, shadeIndex))];
}
