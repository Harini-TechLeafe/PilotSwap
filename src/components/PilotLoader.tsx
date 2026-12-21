import { useEffect, useRef, useState } from 'react';
import './pilot-loader.css';
import { loadPlaneJson, recolorPlane } from '../lib/planeAnimation';

const FLIGHT_PATH = 'M12 66 Q 58 2 104 34';
const DUR = 2.4; // seconds per flight
// Trail dots sit on the arc and grow toward the plane: [x, y, radius, progress along the path 0..1]
const DOTS: [number, number, number, number][] = [
  [12, 66, 1.2, 0], [27.6, 47, 2, 0.17], [43.3, 33.6, 3, 0.34], [58.9, 25.7, 4.2, 0.51], [74.6, 23.4, 5, 0.68],
];
const PLANE_D = 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Built-in loader: a plane flies an arc and leaves a trail of growing dots. Palette-coloured, theme-aware. Used until / unless public/animations/plane.json exists. */
function SvgPlane() {
  const still = prefersReducedMotion();
  return (
    <svg className="pilot-flight" viewBox="0 0 120 80" aria-hidden="true">
      {DOTS.map(([x, y, r, t]) => (
        <circle key={t} cx={x} cy={y} r={r} className="pilot-dot" style={still ? { opacity: 1, animation: 'none' } : { animationDelay: `${(t * DUR).toFixed(2)}s`, animationDuration: `${DUR}s` }} />
      ))}
      <g transform={still ? 'translate(104 34) rotate(35)' : undefined} className="pilot-plane">
        {!still && (
          <>
            <animateMotion dur={`${DUR}s`} repeatCount="indefinite" rotate="auto" path={FLIGHT_PATH} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.6 1" />
            <animate attributeName="opacity" dur={`${DUR}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.1;0.88;1" />
          </>
        )}
        <g transform="scale(1.15) rotate(90) translate(-12 -12)"><path d={PLANE_D} /></g>
      </g>
    </svg>
  );
}

/** Lottie "airplane flying", recoloured to the palette. lottie-web is code-split: only loaded when plane.json exists. */
function LottiePlane({ data, onError }: { data: object; onError: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let anim: { destroy: () => void } | undefined;
    import('lottie-web')
      .then(({ default: lottie }) => {
        if (cancelled || !ref.current) return;
        anim = lottie.loadAnimation({
          container: ref.current,
          renderer: 'svg',
          loop: true,
          autoplay: !prefersReducedMotion(),
          animationData: recolorPlane(data),
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
      })
      .catch(() => !cancelled && onError());
    return () => {
      cancelled = true;
      anim?.destroy();
    };
  }, [data, onError]);

  const ar = (data as { w?: number; h?: number }).w && (data as { h?: number }).h ? `${(data as { w: number }).w} / ${(data as { h: number }).h}` : '2 / 1';
  return <div ref={ref} className="pilot-lottie" style={{ ['--ar' as string]: ar }} aria-hidden="true" />;
}

/** Shown while a wallet confirmation or on-chain transaction is in progress. */
export default function PilotLoader({ label, large = false }: { label?: string; large?: boolean }) {
  const [lottie, setLottie] = useState<object | null>(null);

  useEffect(() => {
    let alive = true;
    loadPlaneJson().then((j) => alive && j && setLottie(j));
    return () => { alive = false; };
  }, []);

  return (
    <div className={`flex flex-col items-center ${large ? 'pilot-xl' : 'py-2'}`}>
      {lottie ? <LottiePlane data={lottie} onError={() => setLottie(null)} /> : <SvgPlane />}
      {label && (
        <p className="mt-1 text-sm font-medium text-slate-600">
          {label}
          <span className="pilot-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
        </p>
      )}
    </div>
  );
}
