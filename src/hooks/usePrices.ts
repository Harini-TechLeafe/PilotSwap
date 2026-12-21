import { useCallback, useEffect, useState } from 'react';
import { ENV } from '../config/env';
import { TOKENS } from '../config/tokens';
import { binanceGet } from '../lib/binance';

export interface TokenPrice {
  usd: number;
  /** 24-hour change in percent (can be undefined if CoinGecko omits it). */
  change24h?: number;
}

type PriceMap = Record<string, TokenPrice>; // keyed by CoinGecko id

const REFRESH_MS = 60_000;
const MAX_RETRY_MS = 15 * 60_000;
const UNPRICED_TESTNET_IDS = ENV.chainId === 97 ? new Set(['binancecoin', 'wbnb']) : new Set<string>();
const IDS = [...new Set(TOKENS.map((t) => t.coingeckoId).filter((id) => !UNPRICED_TESTNET_IDS.has(id)))].join(',');
const PRICE_URL = `https://api.coingecko.com/api/v3/simple/price?ids=${IDS}&vs_currencies=usd&include_24hr_change=true`;
const BINANCE_PAIRS: Record<string, string> = {
  ethereum: 'ETHUSDT',
  weth: 'ETHUSDT',
  'usd-coin': 'USDCUSDT',
  dai: 'DAIUSDT',
};

interface PriceLoadResult {
  prices?: PriceMap;
  error?: string;
  coinGeckoAvailable: boolean;
}

let cachedPriceResult: { at: number; result: PriceLoadResult } | null = null;
let pendingPriceRequest: Promise<PriceLoadResult> | null = null;

async function loadBinanceFallback(signal?: AbortSignal): Promise<PriceMap> {
  const pairs = [...new Set(Object.values(BINANCE_PAIRS))];
  const results = await Promise.all(pairs.map(async (pair) => {
    try {
      const ticker = await binanceGet<{ lastPrice: string; priceChangePercent: string }>(
        `/api/v3/ticker/24hr?symbol=${pair}`,
        signal,
      );
      const usd = Number(ticker.lastPrice);
      if (!Number.isFinite(usd) || usd <= 0) return null;
      const change24h = Number(ticker.priceChangePercent);
      return [pair, { usd, ...(Number.isFinite(change24h) ? { change24h } : {}) }] as const;
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      return null;
    }
  }));
  const pricesByPair = new Map(results.filter((result): result is NonNullable<typeof result> => result !== null));
  if (!pricesByPair.size) throw new Error('CoinGecko is unavailable and Binance could not provide fallback prices.');

  const fallback: PriceMap = {};
  for (const [id, pair] of Object.entries(BINANCE_PAIRS)) {
    const price = pricesByPair.get(pair);
    if (price) fallback[id] = price;
  }
  // Use the common stablecoin peg only when the live CoinGecko prices are unavailable.
  fallback.tether = { usd: 1 };
  return fallback;
}

async function fetchPrices(): Promise<PriceLoadResult> {
  try {
    const res = await fetch(PRICE_URL, {
      headers: ENV.coingeckoApiKey ? { 'x-cg-demo-api-key': ENV.coingeckoApiKey } : undefined,
    });
    if (!res.ok) throw new Error(res.status === 429 ? 'Rate limited by CoinGecko.' : `CoinGecko error ${res.status}`);
    const data = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
    const prices: PriceMap = {};
    for (const [id, value] of Object.entries(data)) {
      if (typeof value.usd === 'number') prices[id] = { usd: value.usd, change24h: value.usd_24h_change };
    }
    return { prices, coinGeckoAvailable: true };
  } catch {
    try {
      return {
        prices: await loadBinanceFallback(),
        error: 'CoinGecko is unavailable; showing Binance fallback prices.',
        coinGeckoAvailable: false,
      };
    } catch (error) {
      return {
        error: (error as Error).message || 'Could not load prices.',
        coinGeckoAvailable: false,
      };
    }
  }
}

function loadSharedPrices(force = false): Promise<PriceLoadResult> {
  if (!force && cachedPriceResult && Date.now() - cachedPriceResult.at < REFRESH_MS) {
    return Promise.resolve(cachedPriceResult.result);
  }
  if (pendingPriceRequest) return pendingPriceRequest;

  const request = fetchPrices();
  pendingPriceRequest = request;
  return request.then((result) => {
    cachedPriceResult = { at: Date.now(), result };
    return result;
  }).finally(() => {
    if (pendingPriceRequest === request) pendingPriceRequest = null;
  });
}

/** Live USD prices from CoinGecko through the same-origin proxy. Refreshes every 60 s. */
export function usePrices() {
  const [prices, setPrices] = useState<PriceMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    const result = await loadSharedPrices(force);
    if (signal?.aborted) return result.coinGeckoAvailable;
    if (result.prices) {
      setPrices(result.prices);
      setUpdatedAt(new Date());
    }
    setError(result.error ?? null);
    setLoading(false);
    return result.coinGeckoAvailable;
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    let timer: number | undefined;
    let retryDelay = REFRESH_MS;
    const refresh = async () => {
      const coinGeckoAvailable = await load(ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (coinGeckoAvailable) {
        retryDelay = REFRESH_MS;
      } else {
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
      }
      timer = window.setTimeout(() => void refresh(), retryDelay);
    };
    void refresh();
    return () => {
      ctrl.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [load]);

  return { prices, loading, error, updatedAt, refresh: () => load(undefined, true) };
}
