import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { explorerTxUrl } from '../config/chains';
import { loadRocket } from '../lib/rocketAnimation';
import './launch-success.css';

export interface LaunchRow { label: string; value: string; /** green = the thing the user gained */ good?: boolean }

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const delay = (s: number) => ({ ['--d' as string]: `${s}s` });

/**
 * Success popup used after a confirmed swap and after liquidity is added: the dashboard blurs, a rocket lifts off a
 * planet horizon, then a check mark and a short receipt appear. Rendered in a portal, so it is always centred on screen
 * (even when opened from inside the sliding drawer).
 */
export default function LaunchSuccess({ title, subtitle, rows, hash, onClose }: {
  title: string; subtitle?: string; rows?: LaunchRow[]; hash?: string; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [launched, setLaunched] = useState(reduceMotion());
  const link = hash ? explorerTxUrl(hash as `0x${string}`) : null;

  useEffect(() => {
    if (reduceMotion()) return;
    let cancelled = false;
    let anim: { destroy: () => void } | undefined;
    Promise.all([import('lottie-web'), loadRocket()])
      .then(([{ default: lottie }, data]) => {
        if (cancelled || !box.current) return;
        const a = lottie.loadAnimation({
          container: box.current, renderer: 'svg', loop: false, autoplay: true, animationData: data,
          // Crop the 1080x1080 scene to the part with the rocket and the horizon, so the popup stays short.
          rendererSettings: { preserveAspectRatio: 'xMidYMid slice', viewBoxSize: '0 170 1080 640' },
        });
        a.addEventListener('complete', () => setLaunched(true));
        anim = a;
      })
      .catch(() => !cancelled && setLaunched(true)); // animation unavailable: go straight to the check mark
    return () => { cancelled = true; anim?.destroy(); };
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [onClose]);

  return createPortal(
    <div className="launch-overlay" role="dialog" aria-modal="true" aria-labelledby="launch-title" onMouseDown={onClose}>
      <div className="launch-card glass" onMouseDown={(e) => e.stopPropagation()}>
        <div className="launch-scene" aria-hidden="true">
          <div ref={box} className="launch-lottie" />
          {launched && (
            <span className="launch-check">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          )}
        </div>

        <h2 id="launch-title" className="launch-rise mt-4 font-display text-xl font-semibold text-cloud" style={delay(0.5)}>{title}</h2>
        {subtitle && <p className="launch-rise mt-0.5 text-sm text-slate-600" style={delay(0.6)}>{subtitle}</p>}

        {rows && rows.length > 0 && (
          <div className="launch-rows launch-rise mt-3 text-left text-sm" style={delay(0.7)}>
            {rows.map((r) => (
              <div key={`${r.label}-${r.value}`}>
                <span className="text-slate-500">{r.label}</span>
                <span className={`min-w-0 break-words text-right font-display font-semibold ${r.good ? 'text-emerald-600' : 'text-cloud'}`}>{r.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="launch-rise mt-3 flex flex-col gap-1.5" style={delay(0.85)}>
          <button type="button" autoFocus onClick={onClose} className="btn-primary focus-ring">Done</button>
          {link && <a href={link} target="_blank" rel="noopener noreferrer" className="py-1.5 text-center text-sm font-medium text-horizon hover:underline focus-ring">View on explorer ↗</a>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
