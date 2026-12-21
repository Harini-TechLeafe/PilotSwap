/** Rocket Launch Lottie, recoloured to the PilotSwap theme (light + dark). The file itself is bundled in src/assets. */
type Json = any;
type RGB = [number, number, number];

const rgbVar = (name: string, fallback: RGB): RGB => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number);
  return raw.length === 3 && raw.every((n) => Number.isFinite(n)) ? (raw as RGB) : fallback;
};
const unit = (c: RGB): RGB => [c[0] / 255, c[1] / 255, c[2] / 255];
const near = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.06;

export async function loadRocket(): Promise<Json> {
  const data: Json = JSON.parse(JSON.stringify((await import('../assets/rocket-launch.json')).default));
  const dark = document.documentElement.classList.contains('dark');
  const horizon = rgbVar('--c-horizon', [21, 80, 232]);
  const altitude = rgbVar('--c-altitude', [0, 149, 255]);
  // Original fills -> theme tones. Body, flame and smoke keep their own colours.
  const swaps: Array<[RGB, RGB]> = [
    [[0.13, 0.29, 0.51], unit(dark ? horizon : (horizon.map((n) => Math.round(n * 0.7)) as RGB))], // dark blue nose / bottom ring / outer circle
    [[0.52, 0.71, 1], unit(dark ? altitude : ([76, 168, 255] as RGB))], // wings
  ];
  const ground = unit(rgbVar('--c-blue-100', [219, 234, 254])); // the planet the rocket lifts off from

  const recolor = (n: Json, layerName: string) => {
    if (Array.isArray(n)) return n.forEach((x) => recolor(x, layerName));
    if (!n || typeof n !== 'object') return;
    if (n.ty === 'fl' && n.c && Array.isArray(n.c.k) && typeof n.c.k[0] === 'number') {
      const a = n.c.k.length > 3 ? n.c.k[3] : 1;
      if (layerName === 'Background Circle') n.c.k = [...ground, a];
      else for (const [from, to] of swaps) if (near(n.c.k, from)) { n.c.k = [...to, a]; break; }
    }
    for (const k of Object.keys(n)) recolor(n[k], layerName);
  };
  for (const layer of data.layers) recolor(layer, layer.nm);
  return data;
}
