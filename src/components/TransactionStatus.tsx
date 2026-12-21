import { useState } from 'react';
import { explorerTxUrl } from '../config/chains';
import type { Token } from '../config/tokens';
import type { TxState } from '../hooks/useSwap';
import LoadingDots from './LoadingDots';
import FlightOverlay from './FlightOverlay';
import LogoRingLoader from './LogoRingLoader';
import LaunchSuccess from './LaunchSuccess';

const TITLES: Record<TxState['step'], Record<TxState['phase'], string>> = {
  approve: { checking: 'Preparing approval', wallet: 'Confirm the approval in MetaMask', pending: 'Approval pending on-chain', success: 'Approval confirmed', error: 'Approval failed' },
  swap: { checking: 'Preparing swap', wallet: 'Confirm the swap in MetaMask', pending: 'Swap pending on-chain', success: 'Swap successful', error: 'Swap failed' },
  send: { checking: 'Preparing transfer', wallet: 'Confirm the transfer in your wallet', pending: 'Transfer pending on-chain', success: 'Transfer sent', error: 'Transfer failed' },
};

export default function TransactionStatus({ tx, onDismiss, note, pair }: { tx: TxState; onDismiss: () => void; note?: string | null; pair?: { from: Token; to: Token } }) {
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const key = `${tx.step}:${tx.phase}`;
  const [launchedHash, setLaunchedHash] = useState<string | null>(null); // rocket plays once per swap
  const link = tx.hash ? explorerTxUrl(tx.hash) : null;
  const working = tx.phase === 'checking' || tx.phase === 'wallet' || tx.phase === 'pending';
  const tone = tx.phase === 'success' ? 'border-emerald-400/40 bg-emerald-400/5' : tx.phase === 'error' ? 'border-rose-400/40 bg-rose-400/5' : 'border-horizon/30 bg-horizon/5';

  return (
    <>
    {/* In flight: a blurred-dashboard overlay with the plane. The inline box below always stays, so nothing needs scrolling. */}
    {/* Swap confirmed: rocket launch + summary, once per transaction. */}
    {tx.step === 'swap' && tx.phase === 'success' && tx.hash && launchedHash !== tx.hash && (
      <LaunchSuccess
        title="Swap complete"
        subtitle="Your tokens have landed in your wallet."
        hash={tx.hash}
        rows={tx.summary && [
          { label: 'You paid', value: `${tx.summary.fromAmount} ${tx.summary.fromSymbol}` },
          { label: 'You received', value: `≈ ${tx.summary.toAmount} ${tx.summary.toSymbol}`, good: true },
        ]}
        onClose={() => setLaunchedHash(tx.hash ?? null)}
      />
    )}
    {working && hiddenKey !== key && <FlightOverlay tx={tx} onHide={() => setHiddenKey(key)} pair={pair} />}
    <div role="status" className={`mt-4 rounded-2xl border p-4 ${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{TITLES[tx.step][tx.phase]}</p>
        {!working && <button onClick={onDismiss} aria-label="Dismiss" className="text-slate-500 hover:text-cloud">✕</button>}
      </div>

      {working && <LogoRingLoader label={tx.phase === 'checking' ? 'Preparing transaction' : tx.phase === 'wallet' ? 'Waiting for your wallet' : 'Confirming on-chain, please wait'} />}
      {tx.phase === 'checking' && <p className="mt-2 text-sm text-slate-600">Checking the transaction with the network. Nothing has been sent yet.</p>}
      {tx.phase === 'wallet' && <p className="mt-2 text-sm text-slate-600">Waiting for your signature<LoadingDots /> Nothing is sent until you confirm.</p>}
      {tx.phase === 'pending' && <p className="mt-2 text-sm text-slate-600">Submitted. Waiting for blockchain confirmation<LoadingDots /></p>}
      {tx.phase === 'pending' && note && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{note}</p>}
      {tx.phase === 'error' && <p className="mt-2 text-sm text-rose-700">{tx.message}</p>}

      {tx.hash && (
        <div className="mt-3 text-sm">
          <span className="text-slate-500">Tx hash: </span>
          <span className="font-mono">{tx.hash.slice(0, 10)}…{tx.hash.slice(-8)}</span>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="ml-2 font-medium text-horizon hover:underline">
              View on explorer
            </a>
          )}
        </div>
      )}
    </div>
    </>
  );
}
