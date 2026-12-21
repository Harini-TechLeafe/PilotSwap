import { memo } from 'react';
import type { Token } from '../config/tokens';
import TokenIcon from './TokenIcon';
import './swap-flight.css';

const PLANE_D = 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';
const ICON = 44; // token icon size (px)
const R = 88; // arc radius (px): distance from the arc's centre to each icon's centre
const PAD = 14; // headroom above the arc for the plane
const W = 2 * R + ICON;
const PIVOT_Y = PAD + R; // the arc's centre line, where both icons sit
const H = PIVOT_Y + ICON / 2 + 2;

// Trailing dots: each replays the plane's flight a little later, so they follow it along the arc.
const TRAIL: { delay: number; size: number; opacity: number }[] = [
  { delay: 0.07, size: 7, opacity: 0.55 },
  { delay: 0.14, size: 5.5, opacity: 0.38 },
  { delay: 0.21, size: 4, opacity: 0.22 },
];

/**
 * Purely visual: source token on the left, destination token on the right, and a plane that flies the
 * semicircle between them. Icons only, no text.
 *
 * Cost: zero state, zero timers, zero network. The motion is CSS `transform`/`opacity` keyframes on a
 * handful of elements, and the component is memoised on the two tokens, so a parent re-render never touches it.
 * It never reads or delays transaction state; the parent simply unmounts it when the phase changes.
 */
function SwapFlight({ from, to }: { from: Token; to: Token }) {
  return (
    <div className="swap-flight" style={{ width: W, height: H }} aria-hidden="true">
      <svg className="sf-arc" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <path d={`M ${ICON / 2} ${PIVOT_Y} A ${R} ${R} 0 0 1 ${W - ICON / 2} ${PIVOT_Y}`} />
      </svg>

      <span className="sf-token" style={{ left: 0, top: PIVOT_Y - ICON / 2 }}>
        <TokenIcon token={from} size={ICON} />
      </span>
      <span className="sf-token sf-token-to" style={{ right: 0, top: PIVOT_Y - ICON / 2 }}>
        <TokenIcon token={to} size={ICON} />
      </span>

      {TRAIL.map((d) => (
        <span key={d.delay} className="sf-orbit" style={{ left: W / 2, top: PIVOT_Y, animationDelay: `${d.delay}s`, ['--o' as string]: d.opacity }}>
          <i className="sf-dot" style={{ width: d.size, height: d.size, left: -d.size / 2, top: -R - d.size / 2 }} />
        </span>
      ))}
      <span className="sf-orbit" style={{ left: W / 2, top: PIVOT_Y, ['--o' as string]: 1 }}>
        {/* The plane's nose points up in its own drawing; rotate it to face along the +x tangent at the top of the arc. */}
        <svg className="sf-plane" width="24" height="24" viewBox="0 0 24 24" style={{ left: -12, top: -R - 12 }}>
          <path d={PLANE_D} transform="rotate(90 12 12)" />
        </svg>
      </span>
    </div>
  );
}

export default memo(SwapFlight);
