import type { Hex, PublicClient, TransactionReceipt } from 'viem';
import { isRpcRequestError } from './rpcError';

/** The transaction was submitted but no receipt showed up in time. It may still be mined later. */
export class ReceiptTimeoutError extends Error {
  hash: Hex;
  constructor(hash: Hex, ms: number) {
    super(`Transaction ${hash} was not confirmed within ${Math.round(ms / 60_000)} minutes.`);
    this.name = 'ReceiptTimeoutError';
    this.hash = hash;
  }
}

/** Longest we show a spinner for a submitted transaction. */
export const RECEIPT_TIMEOUT_MS = 5 * 60_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Matched by name so this file needs no runtime import of viem.
const isViemWaitTimeout = (e: unknown) => (e as { name?: string } | null)?.name === 'WaitForTransactionReceiptTimeoutError';

/**
 * Waits for a transaction receipt, for at most `timeoutMs` (default 5 min), then throws ReceiptTimeoutError.
 * - polls every 2s (viem's default is 4s)
 * - a transient RPC/network error while polling is NOT a failure (the transaction may already be mined): it is retried until the deadline
 * - after 45s it inspects the transaction and reports why it is slow through `onNote`
 * Always terminates, so the caller's loading state always ends.
 */
export async function waitForReceiptPatiently(
  client: PublicClient,
  hash: Hex,
  opts: { onNote?: (note: string | null) => void; onLongWait?: () => void; timeoutMs?: number } = {},
): Promise<TransactionReceipt> {
  const timeoutMs = opts.timeoutMs ?? RECEIPT_TIMEOUT_MS;
  const started = Date.now();
  const deadline = started + timeoutMs;
  const watcher = window.setInterval(async () => {
    if (Date.now() - started < 45_000) return;
    try {
      const tx = await client.getTransaction({ hash });
      if (tx.blockNumber) return; // mined; the receipt is about to arrive
      const network = await client.getGasPrice();
      const paid = tx.maxFeePerGas ?? tx.gasPrice;
      opts.onNote?.(paid !== undefined && paid < network
        ? `Your wallet set a gas fee (${(Number(paid) / 1e9).toFixed(2)} gwei) below the current network fee (${(Number(network) / 1e9).toFixed(2)} gwei), so validators are skipping it. Open your wallet and use “Speed up” on this transaction.`
        : 'The network has your transaction and it is waiting to be included in a block. This can take a while when the testnet is busy.');
    } catch {
      opts.onNote?.('The network node PilotSwap is connected to cannot see this transaction yet. It may still be propagating. Open the explorer link; if it shows “not found”, the wallet did not broadcast it, so check your wallet for a stuck earlier transaction (same nonce) and speed up or cancel it.');
    }
  }, 15_000);
  try {
    for (;;) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new ReceiptTimeoutError(hash, timeoutMs);
      try {
        return await client.waitForTransactionReceipt({ hash, pollingInterval: 2_000, timeout: remaining });
      } catch (e) {
        if (isViemWaitTimeout(e)) { opts.onLongWait?.(); continue; }
        if (isRpcRequestError(e)) { await sleep(Math.min(2_000, Math.max(0, deadline - Date.now()))); continue; }
        throw e;
      }
    }
  } finally {
    window.clearInterval(watcher);
    opts.onNote?.(null);
  }
}
