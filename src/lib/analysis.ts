import type {
  AreaResult,
  CandidateResult,
  ElectionResponse,
  IncomeResponse,
} from './types';
import { STATES, type Region, type StateInfo } from './states';

export interface StateRow extends StateInfo {
  income: number | null;
  result: AreaResult | null;
  winner: CandidateResult | null;
}

export const REGIONS: Region[] = [
  'Norte',
  'Nordeste',
  'Centro-Oeste',
  'Sudeste',
  'Sul',
];

/** National candidate list; falls back to the sum of the states (no votes from abroad). */
export function nationalCandidatesOf(
  election: ElectionResponse | null,
): CandidateResult[] {
  if (!election) return [];
  if (election.national?.candidates.length) return election.national.candidates;
  const acc = new Map<string, CandidateResult>();
  for (const s of election.states)
    for (const c of s.candidates) {
      const prev = acc.get(c.number);
      acc.set(c.number, { ...c, votes: (prev?.votes ?? 0) + c.votes, pct: 0 });
    }
  const list = [...acc.values()];
  const total = list.reduce((s, c) => s + c.votes, 0);
  return list
    .map((c) => ({ ...c, pct: total ? (c.votes / total) * 100 : 0 }))
    .sort((a, b) => b.votes - a.votes);
}

/** One row per state joining TSE results and IBGE income. */
export function buildStateRows(
  election: ElectionResponse | null,
  income: IncomeResponse | null,
): StateRow[] {
  const incomeByState = new Map(
    income?.states.map((i) => [i.state, i.value]) ?? [],
  );
  const resultByState = new Map(election?.states.map((s) => [s.area, s]) ?? []);
  return STATES.map((s) => {
    const result = resultByState.get(s.code) ?? null;
    return {
      ...s,
      income: incomeByState.get(s.code) ?? null,
      result,
      winner: result?.candidates[0] ?? null,
    };
  });
}

export function candidatePct(row: StateRow, number: string): number | null {
  return row.result?.candidates.find((c) => c.number === number)?.pct ?? null;
}

export interface GroupStats {
  key: string;
  label: string;
  states: StateRow[];
  /** income per capita averaged across the group's states, weighted by electorate */
  income: number | null;
  validVotes: number;
  /** vote share (% of valid votes) per candidate number, summed across the group */
  shares: Map<string, number>;
}

/** Aggregates a set of states: summed votes (true share of the group) + weighted income. */
export function groupStats(
  key: string,
  label: string,
  rows: StateRow[],
): GroupStats {
  const votes = new Map<string, number>();
  let validVotes = 0;
  let incomeWeighted = 0;
  let weight = 0;
  let incomeSimple = 0;
  let incomeCount = 0;

  for (const r of rows) {
    if (r.result) {
      for (const c of r.result.candidates) {
        votes.set(c.number, (votes.get(c.number) ?? 0) + c.votes);
        validVotes += c.votes;
      }
    }
    if (r.income !== null) {
      incomeSimple += r.income;
      incomeCount++;
      const w = r.result?.electorate ?? 0;
      if (w > 0) {
        incomeWeighted += r.income * w;
        weight += w;
      }
    }
  }

  const shares = new Map<string, number>();
  for (const [n, v] of votes)
    shares.set(n, validVotes ? (v / validVotes) * 100 : 0);

  const income = weight
    ? incomeWeighted / weight
    : incomeCount
      ? incomeSimple / incomeCount
      : null;

  return { key, label, states: rows, income, validVotes, shares };
}

export function regionStats(rows: StateRow[]): GroupStats[] {
  return REGIONS.map((region) =>
    groupStats(
      region,
      region,
      rows.filter((r) => r.region === region),
    ),
  );
}

export const INCOME_GROUPS = [
  { key: 'low', label: 'Renda mais baixa' },
  { key: 'mid', label: 'Renda intermediária' },
  { key: 'high', label: 'Renda mais alta' },
] as const;

/**
 * Splits items into three equal-size groups by income rank (lowest first).
 * Shared by the UI and the transfers script so the groups always match.
 */
export function splitIntoIncomeTerciles<T>(
  items: T[],
  income: (item: T) => number | null,
): [T[], T[], T[]] {
  const ordered = items
    .filter((i) => income(i) !== null)
    .sort((a, b) => income(a)! - income(b)!);
  const n = ordered.length;
  const cut1 = Math.round(n / 3);
  const cut2 = Math.round((2 * n) / 3);
  return [
    ordered.slice(0, cut1),
    ordered.slice(cut1, cut2),
    ordered.slice(cut2),
  ];
}

/** Splits the states into three equal-size income groups (by rank). */
export function incomeTercileStats(rows: StateRow[]): GroupStats[] {
  const groups = splitIntoIncomeTerciles(rows, (r) => r.income);
  return INCOME_GROUPS.map((g, i) => groupStats(g.key, g.label, groups[i]));
}

export interface TransferSplit {
  /** % of valid votes that went to eliminated candidates in the 1st round */
  eliminated: number;
  /** growth of each finalist between rounds, in percentage points */
  gainA: number;
  gainB: number;
  /** share of the growth each finalist captured (sums to 100), null if nobody grew */
  shareA: number | null;
  shareB: number | null;
}

/**
 * Approximates how the votes of eliminated candidates split between the two
 * finalists, from each finalist's % of valid votes in the 1st (a1, b1) and
 * 2nd (a2, b2) rounds. It's an estimate: some voters abstain or vote null in
 * the 2nd round, and turnout changes between rounds.
 */
export function transferSplit(
  a1: number,
  b1: number,
  a2: number,
  b2: number,
): TransferSplit {
  const gainA = a2 - a1;
  const gainB = b2 - b1;
  const posA = Math.max(0, gainA);
  const posB = Math.max(0, gainB);
  const total = posA + posB;
  return {
    eliminated: Math.max(0, 100 - a1 - b1),
    gainA,
    gainB,
    shareA: total ? (posA / total) * 100 : null,
    shareB: total ? (posB / total) * 100 : null,
  };
}
