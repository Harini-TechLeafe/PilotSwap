import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Token } from '../config/tokens';
import type { TxState } from '../hooks/useSwap';
import PilotLoader from './PilotLoader';
import SwapFlight from './SwapFlight';

/**
 * Full-screen "in flight" loader: the dashboard blurs behind it and only a small plane flies. No text.
 * With a token `pair` the plane flies from the source token to the destination token; otherwise (e.g. a plain send) the generic plane loader is used.
 * Rendered through a portal so no parent layout can clip it.
 */
export default function FlightOverlay({ tx, onHide, pair }: { tx: TxState; onHide: () => void; pair?: { from: Token; to: Token } }) {
  const [canHide, setCanHide] = useState(false);

  // Safety exit: after 25s a small close icon appears (no words) so the user is never stuck behind the overlay.
  useEffect(() => {
    setCanHide(false);
    const id = window.setTimeout(() => setCanHide(true), 25000);
    return () => window.clearTimeout(id);
  }, [tx.phase]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="pilot-overlay" role="alertdialog" aria-modal="true" aria-busy="true" aria-label={tx.phase === 'wallet' ? 'Waiting for your wallet' : tx.phase === 'checking' ? 'Preparing transaction' : 'Transaction in progress'}>
      {pair ? <SwapFlight from={pair.from} to={pair.to} /> : <PilotLoader large />}
      {canHide && (
        <button type="button" onClick={onHide} aria-label="Hide loader" className="absolute right-4 top-4 rounded-full p-2 text-slate-600 transition hover:bg-blue-100/70 hover:text-cloud focus-ring">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>,
    document.body,
  );
}
