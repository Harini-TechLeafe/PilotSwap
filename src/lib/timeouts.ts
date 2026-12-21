/** The wallet never answered (popup ignored / closed without a response). */
export class WalletTimeoutError extends Error {
  constructor(ms: number) {
    super(`Your wallet did not respond within ${Math.round(ms / 60_000)} minutes.`);
    this.name = 'WalletTimeoutError';
  }
}

/**
 * Settles with `promise`, or rejects via `makeError()` after `ms`. The original promise is NOT cancelled
 * (a wallet request cannot be): if it resolves later, `onLate` receives the value so nothing is lost.
 * Late rejections are swallowed (the caller already got an error).
 */
export function raceTimeout<T>(promise: Promise<T>, ms: number, makeError: () => Error, onLate?: (value: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(makeError());
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        if (settled) onLate?.(value);
        else { settled = true; resolve(value); }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) { settled = true; reject(err); }
      },
    );
  });
}
