/**
 * Loads the optional "airplane flying" Lottie file and recolours it to the app palette.
 *
 * Drop the Lottie JSON at  public/animations/plane.json  (LottieFiles → Download → Lottie JSON).
 * If the file is missing or invalid, PilotLoader falls back to the built-in SVG plane.
 */

export const PLANE_URL = `${import.meta.env.BASE_URL}animations/plane.json`;

type Json = any; // Lottie JSON is deeply dynamic; we only touch fills/strokes.

let cached: Promise<Json | null> | null = null;

/** Fetches plane.json once. Resolves null when absent (note: SPA hosts return index.html with 200, so we parse + validate). */
export function loadPlaneJson(): Promise<Json | null> {
  if (!cached) {
    cached = fetch(PLANE_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && Array.isArray(j.layers) ? j : null))
      .catch(() => null);
  }
  return cached;
}

const rgbVar = (name: string, fallback: [number, number, number]): [number, number, number] => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number);
  return raw.length === 3 && raw.every((n) => Number.isFinite(n)) ? (raw as [number, number, number]) : fallback;
};
const unit = (c: [number, number, number]): [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];

/** Theme-aware tones taken from the CSS variables in index.css, so light/dark both match. */
function palette() {
  const dark = document.documentElement.classList.contains('dark');
  const horizon = rgbVar('--c-horizon', [21, 80, 232]);
  const altitude = rgbVar('--c-altitude', [0, 149, 255]);
  const deep = horizon.map((n) => Math.round(n * 0.65)) as [number, number, number];
  const light: [number, number, number] = dark ? [234, 239, 249] : rgbVar('--c-blue-200', [191, 219, 254]);
  return { deep: unit(deep), horizon: unit(horizon), altitude: unit(altitude), light: unit(light) };
}

/** Map any colour to the nearest palette tone by brightness, keeping the animation's light/dark structure. */
function remap(rgb: number[], p: ReturnType<typeof palette>): number[] {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const tone = lum >= 0.93 ? p.light : lum >= 0.7 ? p.altitude : lum >= 0.35 ? p.horizon : p.deep;
  return rgb.length > 3 ? [...tone, rgb[3]] : [...tone];
}

function recolorProp(c: Json, p: ReturnType<typeof palette>) {
  if (!c || !Array.isArray(c.k) && typeof c.k !== 'object') return;
  if (c.a === 1 && Array.isArray(c.k)) {
    for (const kf of c.k) {
      if (Array.isArray(kf.s)) kf.s = remap(kf.s, p);
      if (Array.isArray(kf.e)) kf.e = remap(kf.e, p);
    }
  } else if (Array.isArray(c.k) && typeof c.k[0] === 'number') {
    c.k = remap(c.k, p);
  }
}

function walk(node: Json, p: ReturnType<typeof palette>, comp: { w: number; h: number }) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, p, comp));
  if (!node || typeof node !== 'object') return;
  if ((node.ty === 'fl' || node.ty === 'st') && node.c) recolorProp(node.c, p);
  // A full-canvas solid layer would be a visible box behind the plane; the loader needs a transparent background.
  if (node.ty === 1 && node.sw >= comp.w && node.sh >= comp.h) node.hd = true;
  for (const k of Object.keys(node)) walk(node[k], p, comp);
}

/** Returns a recoloured deep copy (the cached original is never mutated). */
export function recolorPlane(data: Json): Json {
  const copy = JSON.parse(JSON.stringify(data));
  walk(copy.layers, palette(), { w: copy.w ?? 0, h: copy.h ?? 0 });
  if (copy.assets) walk(copy.assets, palette(), { w: copy.w ?? 0, h: copy.h ?? 0 });
  return copy;
}
