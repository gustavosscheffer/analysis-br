'use client';

import { useEffect, useState } from 'react';
import { NEUTRAL_DARK } from '@/lib/colors';
import type {
  ElectionResponse,
  FactorsResponse,
  VoteModelResponse,
  IncomeResponse,
  Round,
  TransfersResponse,
} from '@/lib/types';

// Module-level caches: switching rounds or pages doesn't refetch what we already have.
const electionCache = new Map<Round, Promise<ElectionResponse>>();
let incomeCache: Promise<IncomeResponse> | null = null;

function loadElection(round: Round): Promise<ElectionResponse> {
  let p = electionCache.get(round);
  if (!p) {
    p = fetch(`/api/election?round=${round}`).then(async (r) => {
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
      return body as ElectionResponse;
    });
    p.catch(() => electionCache.delete(round)); // allow retry after a failure
    electionCache.set(round, p);
  }
  return p;
}

function loadIncome(): Promise<IncomeResponse> {
  if (!incomeCache) {
    incomeCache = fetch('/api/income').then(async (r) => {
      if (!r.ok)
        throw new Error('Não foi possível carregar os dados de renda.');
      return (await r.json()) as IncomeResponse;
    });
    incomeCache.catch(() => (incomeCache = null));
  }
  return incomeCache;
}

let transfersCache: Promise<TransfersResponse> | null = null;

function loadTransfers(): Promise<TransfersResponse> {
  if (!transfersCache) {
    transfersCache = fetch('/api/transfers').then(async (r) => {
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
      return body as TransfersResponse;
    });
    transfersCache.catch(() => (transfersCache = null));
  }
  return transfersCache;
}

const factorSetCache = new Map<string, Promise<FactorsResponse>>();

function loadFactorSet(endpoint: string): Promise<FactorsResponse> {
  let cached = factorSetCache.get(endpoint);
  if (!cached) {
    cached = fetch(endpoint).then(async (r) => {
      if (!r.ok) throw new Error('Não foi possível carregar os indicadores.');
      return (await r.json()) as FactorsResponse;
    });
    cached.catch(() => factorSetCache.delete(endpoint));
    factorSetCache.set(endpoint, cached);
  }
  return cached;
}

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then(
        (data) => !cancelled && setState({ data, loading: false, error: null }),
      )
      .catch(
        (e) =>
          !cancelled &&
          setState((s) => ({
            ...s,
            loading: false,
            error: e instanceof Error ? e.message : String(e),
          })),
      );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useElection(round: Round) {
  return useAsync(() => loadElection(round), [round]);
}

export function useTransfers() {
  return useAsync(loadTransfers, []);
}

const jsonCache = new Map<string, Promise<unknown>>();

function loadJson<T>(url: string, message: string): Promise<T> {
  let cached = jsonCache.get(url) as Promise<T> | undefined;
  if (!cached) {
    cached = fetch(url).then(async (r) => {
      if (!r.ok) {
        const body = await r.json().catch(() => null);
        throw new Error(body?.error ?? message);
      }
      return (await r.json()) as T;
    });
    cached.catch(() => jsonCache.delete(url));
    jsonCache.set(url, cached);
  }
  return cached;
}

/** Results of the municipal vote model. */
export function useVoteModel() {
  return useAsync(
    () =>
      loadJson<VoteModelResponse>(
        '/api/vote-model',
        'Não foi possível carregar o modelo.',
      ),
    [],
  );
}

/** SVG paths of every municipality, keyed by IBGE code (public/geo). */
export function useMunicipalMap() {
  return useAsync(
    () =>
      loadJson<{ viewBox: string; paths: Record<string, string> }>(
        '/geo/municipalities.json',
        'Não foi possível carregar o mapa dos municípios.',
      ),
    [],
  );
}

/** Indicators of a factor set: '/api/factors' or '/api/economy'. */
export function useFactorSet(endpoint: string) {
  return useAsync(() => loadFactorSet(endpoint), [endpoint]);
}

export function useIncome() {
  return useAsync(loadIncome, []);
}

/** Neutral map/chart base. The site is dark-only, so this is always the dark neutral. */
export function useNeutral() {
  return NEUTRAL_DARK;
}
