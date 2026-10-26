import type {
  AreaResult,
  CandidateResult,
  ElectionResponse,
  Round,
} from './types';
import { STATES } from './states';

/**
 * Client for the TSE results portal ("EA20 — unified result" files).
 *
 * URL: {base}/ele2026/{election}/dados/{area}/{area}-c0001-e{election:6}-u.json
 *   - c0001 = office of President
 *   - election = 6257 (1st round) / 6258 (2nd round) — "Eleição Geral Federal 2026"
 *
 * Heads-up: TSE blocks IPs that send too many requests (>100/s) or too many 404s in a
 * row. That's why the codes are fixed (no URL guessing) and responses are cached.
 */

const BASE = (
  process.env.TSE_BASE_URL ?? 'https://resultados.tse.jus.br/oficial'
).replace(/\/$/, '');
const CYCLE = 'ele2026';
const OFFICE_PRESIDENT = '0001';
const REVALIDATE = Number(process.env.TSE_REVALIDATE ?? 3600);

export const ELECTION_CODES: Record<Round, string> = {
  1: process.env.TSE_ELECTION_ROUND_1 ?? '6257',
  2: process.env.TSE_ELECTION_ROUND_2 ?? '6258',
};

/**
 * Result file for an area. `area` is "br", a state ("sp") or a municipality
 * ("sp71072" = state + 5-digit TSE code); municipal files live in the state's folder.
 */
export function resultUrl(round: Round, area: string, folder = area) {
  const code = ELECTION_CODES[round];
  const code6 = code.padStart(6, '0');
  return `${BASE}/${CYCLE}/${code}/dados/${folder}/${area}-c${OFFICE_PRESIDENT}-e${code6}-u.json`;
}

/** Official candidate photo, keyed by the candidate's `sqcand` (TSE sequence number). */
export function photoUrl(round: Round, photoId: string) {
  const code = ELECTION_CODES[round];
  return `${BASE}/${CYCLE}/${code}/fotos/br/${photoId}.jpeg`;
}

/** State "abrangência" file: progress of every municipality in the state (lists their codes). */
export function coverageUrl(round: Round, state: string) {
  const code = ELECTION_CODES[round];
  const code6 = code.padStart(6, '0');
  return `${BASE}/${CYCLE}/${code}/dados/${state}/${state}-e${code6}-ab.json`;
}

// ---------- parsing helpers (TSE sends strings, sometimes with a decimal comma) ----------

type Json = Record<string, unknown>;

function toNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return 0;
    // "51,23" -> 51.23 ; "1.234.567,8" -> 1234567.8 ; "1234" -> 1234
    const normalized = s.includes(',')
      ? s.replace(/\./g, '').replace(',', '.')
      : s;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toStr(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function asObject(v: unknown): Json {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
}

function asArray(v: unknown): Json[] {
  return Array.isArray(v)
    ? (v.filter((x) => x && typeof x === 'object') as Json[])
    : [];
}

/** Reads a field that may live inside a group object (e.g. root.v.vv) or at the root (root.vv). */
function field(root: Json, group: string, key: string): unknown {
  const g = asObject(root[group]);
  return key in g ? g[key] : root[key];
}

function parseTimestamp(date: string, time: string): string | null {
  // date "25/10/2026", time "21:34:12" (Brasília time)
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
  if (!m) return null;
  const hms = /^\d{2}:\d{2}(:\d{2})?$/.test(time)
    ? time.length === 5
      ? `${time}:00`
      : time
    : '00:00:00';
  return `${m[3]}-${m[2]}-${m[1]}T${hms}-03:00`;
}

function collectCandidates(root: Json): CandidateResult[] {
  const out: CandidateResult[] = [];

  const push = (c: Json, party: string) => {
    const number = toStr(c.n);
    if (!number) return;
    out.push({
      number,
      name: toStr(c.nmu) || toStr(c.nm),
      party,
      votes: toNumber(c.vap),
      pct: toNumber(c.pvapn ?? c.pvap),
      status: toStr(c.st) || undefined,
      elected: toStr(c.e) === 's',
      photoId: toStr(c.sqcand) || undefined,
    });
  };

  // Documented structure: carg[] -> agr[] -> par[] -> cand[]
  for (const office of asArray(root.carg)) {
    for (const coalition of asArray(office.agr)) {
      for (const partyObj of asArray(coalition.par)) {
        const party =
          toStr(partyObj.sg) || toStr(partyObj.nm) || toStr(partyObj.n);
        for (const c of asArray(partyObj.cand)) push(c, party);
      }
    }
  }

  // Fallback: "simplified" format (root.cand[] with cc = "PT - Federação ...")
  if (out.length === 0) {
    for (const c of asArray(root.cand)) {
      const party = toStr(c.cc).split(/\s*-\s*/)[0] || toStr(c.sg);
      push(c, party);
    }
  }

  // If TSE omits the percentage, compute it over the candidates' total (= valid votes)
  const total = out.reduce((s, c) => s + c.votes, 0);
  for (const c of out) if (!c.pct && total) c.pct = (c.votes / total) * 100;

  return out.sort((a, b) => b.votes - a.votes);
}

export function parseResult(
  area: string,
  raw: unknown,
): { result: AreaResult; updatedAt: string | null } {
  const root = asObject(raw);
  const candidates = collectCandidates(root);
  const validVotes =
    toNumber(field(root, 'v', 'vv')) ||
    candidates.reduce((s, c) => s + c.votes, 0);

  const result: AreaResult = {
    area,
    countedPct: toNumber(field(root, 's', 'pst')),
    final: toStr(root.tf) === 's',
    electorate: toNumber(field(root, 'e', 'te')),
    turnout: toNumber(field(root, 'e', 'c')),
    abstentionPct: toNumber(field(root, 'e', 'pa')),
    validVotes,
    blankVotes: toNumber(field(root, 'v', 'vb')),
    nullVotes:
      toNumber(field(root, 'v', 'tvn')) || toNumber(field(root, 'v', 'vn')),
    candidates,
  };

  const updatedAt = parseTimestamp(
    toStr(root.dt) || toStr(root.dg),
    toStr(root.ht) || toStr(root.hg),
  );
  return { result, updatedAt };
}

async function fetchArea(round: Round, area: string) {
  const res = await fetch(resultUrl(round, area), {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'eleicoes-br (portfolio project)',
    },
    next: { revalidate: REVALIDATE, tags: [`tse-${round}`] },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseResult(area, await res.json());
}

export async function fetchElection(round: Round): Promise<ElectionResponse> {
  const areas = ['br', ...STATES.map((s) => s.code)]; // 28 requests, well under the rate limit
  const settled = await Promise.allSettled(
    areas.map((area) => fetchArea(round, area)),
  );

  let national: AreaResult | null = null;
  const states: AreaResult[] = [];
  const errors: ElectionResponse['errors'] = [];
  let updatedAt: string | null = null;

  settled.forEach((r, i) => {
    const area = areas[i];
    if (r.status === 'rejected') {
      errors.push({
        area,
        message:
          r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
      return;
    }
    if (r.value.updatedAt && (!updatedAt || r.value.updatedAt > updatedAt)) {
      updatedAt = r.value.updatedAt;
    }
    if (area === 'br') national = r.value.result;
    else states.push(r.value.result);
  });

  return {
    round,
    electionCode: ELECTION_CODES[round],
    updatedAt,
    source: 'TSE — Portal de Resultados (EA20, resultado unificado)',
    national,
    states,
    errors,
  };
}
