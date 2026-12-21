import type { Hex } from 'viem';
import type { TxState } from '../hooks/useSwap';
import { WalletTimeoutError, raceTimeout } from './timeouts';

/** Longest we wait for the wallet popup to be answered. */
export const WALLET_TIMEOUT_MS = 5 * 60_000;
/** Longest we wait for the pre-flight simulation (RPC) before giving up. */
export const SIMULATE_TIMEOUT_MS = 45_000;

export interface LifecycleOptions {
  step: TxState['step'];
  /** Dry-run through the RPC. Throws with a decoded revert reason BEFORE the wallet opens. */
  simulate: () => Promise<unknown>;
  /** Opens the wallet and resolves with the transaction hash. */
  send: () => Promise<Hex>;
  /** Resolves with the receipt, or throws (ReceiptTimeoutError when it takes too long). */
  waitReceipt: (hash: Hex) => Promise<{ status: string }>;
  /** Extra waiting after a successful receipt (e.g. the RPC reflecting a new allowance). Throwing makes the step fail. */
  afterReceipt?: (hash: Hex) => Promise<void>;
  /** Extra fields for the success state (e.g. the swap summary). */
  successExtras?: () => Pick<TxState, 'summary'>;
  revertMessage: string;
  accountConnected: () => boolean;
  /** False once a newer operation started; a late wallet answer is then ignored. */
  isCurrent: () => boolean;
  /** Sets the UI state. This is the only way the screen learns anything, and it is never delayed. */
  emit: (state: TxState) => void;
  onError: (e: unknown, hash?: Hex) => void;
  /** Side effects after the success state is already on screen (toast, refresh). Failures here are ignored. */
  onSuccess: (hash: Hex, late: boolean) => void | Promise<void>;
  /** Called last, whatever happened: if the state is still "wallet", turn it into an error. */
  ensureSettled: () => void;
  walletTimeoutMs?: number;
  simulateTimeoutMs?: number;
}

/**
 * Runs simulate → wallet → receipt → success, and guarantees a terminal state:
 *   success | error (revert, rejection, RPC failure, wallet timeout, receipt timeout)
 * It knows nothing about animation. Each state change is emitted the moment it is known.
 */
export async function runTxLifecycle(o: LifecycleOptions): Promise<void> {
  const { step } = o;
  const walletMs = o.walletTimeoutMs ?? WALLET_TIMEOUT_MS;
  const simMs = o.simulateTimeoutMs ?? SIMULATE_TIMEOUT_MS;

  /** From "hash known" to a final state. Never throws; never leaves the state at "pending". */
  const track = async (hash: Hex, late: boolean): Promise<void> => {
    try {
      o.emit({ step, phase: 'pending', hash });
      const receipt = await o.waitReceipt(hash);
      if (receipt.status !== 'success') throw new Error(o.revertMessage);
      if (o.afterReceipt) await o.afterReceipt(hash);
      o.emit({ step, phase: 'success', hash, ...o.successExtras?.() });
    } catch (e) {
      o.onError(e, hash);
      return;
    }
    // The result is already on screen. Nothing below may change it.
    try { await o.onSuccess(hash, late); } catch { /* ignore */ }
  };

  try {
    o.emit({ step, phase: 'checking' });
    let hash: Hex;
    try {
      await raceTimeout(o.simulate(), simMs, () => new Error('RPC request timed out while simulating the transaction.'));
      if (!o.accountConnected()) return; // the disconnect effect / ensureSettled show the error
      o.emit({ step, phase: 'wallet' });
      hash = await raceTimeout(
        o.send(),
        walletMs,
        () => new WalletTimeoutError(walletMs),
        // The user confirmed after we gave up: still track it, unless they started something else meanwhile.
        (lateHash) => { if (o.isCurrent()) void track(lateHash, true); },
      );
    } catch (e) {
      o.onError(e);
      return;
    }
    await track(hash, false);
  } finally {
    o.ensureSettled();
  }
}
