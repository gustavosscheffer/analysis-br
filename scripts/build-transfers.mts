/**
 * Builds src/data/transfers.json: estimated vote transfers between the 1st and
 * 2nd rounds, from municipal results (~5,570 municipalities × 2 rounds).
 *
 *   npm run build:transfers             # uses .env (TSE_BASE_URL, codes) if present
 *   npm run build:transfers -- --fresh # ignores the local download cache
 *
 * Raw TSE files are cached in .cache/tse/ so re-runs are instant and resumable.
 * TSE blocks IPs above ~100 req/s or after repeated 404s, so this script is
 * deliberately slow (≈ 25 req/s) and never guesses URLs.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

try {
  process.loadEnvFile('.env');
} catch {
  // no .env: defaults from src/lib/tse.ts are used
}

// Imported after the env is loaded (tse.ts reads process.env at import time)
const { coverageUrl, resultUrl, parseResult, ELECTION_CODES } =
  await import('../src/lib/tse');
const { STATES } = await import('../src/lib/states');
const { INCOME } = await import('../src/lib/income');
const { INCOME_GROUPS, splitIntoIncomeTerciles } =
  await import('../src/lib/analysis');
const { estimateTransfers } = await import('../src/lib/ecological');

import type {
  AreaResult,
  Round,
  TransferGroup,
  TransferOption,
  TransfersResponse,
} from '../src/lib/types';
import type { Observation } from '../src/lib/ecological';

const CACHE_DIR = path.join(process.cwd(), '.cache', 'tse');
const OUT_FILE = path.join(process.cwd(), 'src', 'data', 'transfers.json');
const FRESH = process.argv.includes('--fresh');

const CONCURRENCY = 8;
const MIN_INTERVAL_MS = 40; // ≤ 25 requests/s overall
const MAX_404_IN_A_ROW = 15; // stop before TSE starts blocking us
const ELIMINATED_SHOWN = 4; // eliminated candidates shown individually; the rest → "Outros"
const BOOTSTRAP = 200;

// ---------- polite fetching with disk cache ----------

let lastRequest = 0;
let notFoundInARow = 0;
let requests = 0;

async function throttle() {
  const wait = lastRequest + MIN_INTERVAL_MS - Date.now();
  lastRequest = Math.max(Date.now(), lastRequest + MIN_INTERVAL_MS);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

class NotFound extends Error {}

async function getJson(url: string): Promise<unknown> {
  const file = path.join(CACHE_DIR, new URL(url).pathname);
  if (!FRESH && existsSync(file))
    return JSON.parse(await readFile(file, 'utf8'));

  for (let attempt = 1; ; attempt++) {
    await throttle();
    requests++;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'eleicoes-br (portfolio project)',
        },
      });
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    if (res.status === 404) {
      notFoundInARow++;
      if (notFoundInARow >= MAX_404_IN_A_ROW)
        throw new Error(
          `${MAX_404_IN_A_ROW} respostas 404 seguidas — parando para não ser bloqueado pelo TSE. Confira os códigos da eleição no .env. Última URL: ${url}`,
        );
      throw new NotFound(url);
    }
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
    notFoundInARow = 0;
    const text = await res.text();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    return JSON.parse(text);
  }
}

async function pool<T, R>(
  items: T[],
  worker: (item: T, i: number) => Promise<R>,
) {
  const out = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  const runners = Array.from({ length: CONCURRENCY }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await worker(items[i], i);
      done++;
      if (done % 250 === 0 || done === items.length)
        process.stdout.write(
          `\r  ${done}/${items.length} arquivos (${requests} baixados)`,
        );
    }
  });
  await Promise.all(runners);
  process.stdout.write('\n');
  return out;
}

// ---------- 1. list municipalities ----------

function municipalityCodes(raw: unknown): string[] {
  const codes = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (
        o.tpabr === 'mun' &&
        (typeof o.cdabr === 'string' || typeof o.cdabr === 'number')
      )
        codes.add(String(o.cdabr).padStart(5, '0'));
      Object.values(o).forEach(walk);
    }
  };
  walk(raw);
  return [...codes];
}

// ---------- helpers ----------

function turnoutOf(r: AreaResult) {
  return r.turnout || r.validVotes + r.blankVotes + r.nullVotes;
}

function normalize(v: number[]) {
  const s = v.reduce((a, b) => a + b, 0);
  return s > 0 ? v.map((x) => x / s) : v;
}

const round4 = (m: number[][]) =>
  m.map((r) => r.map((v) => Math.round(v * 1e4) / 1e4));

// ---------- main ----------

async function main() {
  console.log(
    `TSE: eleições ${ELECTION_CODES[1]} (1º turno) e ${ELECTION_CODES[2]} (2º turno)`,
  );

  // National files define the finalists and the eliminated candidates
  const br1 = parseResult('br', await getJson(resultUrl(1, 'br'))).result;
  const br2 = parseResult('br', await getJson(resultUrl(2, 'br'))).result;
  const finalists = br2.candidates.slice(0, 2);
  if (finalists.length < 2)
    throw new Error('Resultado do 2º turno sem dois finalistas.');
  const finalistNumbers = new Set(finalists.map((c) => c.number));
  const eliminated = br1.candidates.filter(
    (c) => !finalistNumbers.has(c.number),
  );
  const shown = eliminated.slice(0, ELIMINATED_SHOWN);
  const hasOthers = eliminated.length > shown.length;

  const origins: TransferOption[] = [
    ...finalists.map((c) => ({
      key: c.number,
      label: c.name,
      kind: 'candidate' as const,
      number: c.number,
      party: c.party,
    })),
    ...shown.map((c) => ({
      key: c.number,
      label: c.name,
      kind: 'candidate' as const,
      number: c.number,
      party: c.party,
    })),
    ...(hasOthers
      ? [{ key: 'others', label: 'Outros candidatos', kind: 'others' as const }]
      : []),
    { key: 'blank_null', label: 'Brancos e nulos', kind: 'blank_null' },
    { key: 'abstention', label: 'Abstenção', kind: 'abstention' },
  ];
  const destinations: TransferOption[] = [
    ...finalists.map((c) => ({
      key: c.number,
      label: c.name,
      kind: 'candidate' as const,
      number: c.number,
      party: c.party,
    })),
    { key: 'blank_null', label: 'Brancos e nulos', kind: 'blank_null' },
    { key: 'abstention', label: 'Abstenção', kind: 'abstention' },
  ];
  const originIndex = new Map(origins.map((o, i) => [o.key, i]));

  console.log('1/3 Listando municípios…');
  const munByState = new Map<string, string[]>();
  for (const s of STATES) {
    const codes = municipalityCodes(await getJson(coverageUrl(1, s.code)));
    munByState.set(s.code, codes);
  }
  const targets = [...munByState].flatMap(([state, codes]) =>
    codes.map((cd) => ({ state, cd })),
  );
  console.log(`  ${targets.length} municípios`);

  console.log('2/3 Baixando resultados municipais (os dois turnos)…');
  let missing = 0;
  const results = await pool(targets, async ({ state, cd }) => {
    const area = `${state}${cd}`;
    try {
      const r1 = parseResult(
        area,
        await getJson(resultUrl(1, area, state)),
      ).result;
      const r2 = parseResult(
        area,
        await getJson(resultUrl(2, area, state)),
      ).result;
      return { state, area, r1, r2 };
    } catch (e) {
      if (e instanceof NotFound) {
        missing++;
        return null;
      }
      throw e;
    }
  });

  // Build one observation per municipality
  const obsByState = new Map<string, Observation[]>();
  const peopleByState = new Map<string, number[]>();
  for (const item of results) {
    if (!item) continue;
    const { state, r1, r2 } = item;
    const e1 = r1.electorate;
    const e2 = r2.electorate || e1;
    if (!e1 || !e2 || !r1.candidates.length || !r2.candidates.length) continue;

    const x = new Array<number>(origins.length).fill(0);
    for (const c of r1.candidates) {
      const k =
        originIndex.get(c.number) ??
        (hasOthers ? originIndex.get('others') : undefined);
      if (k !== undefined) x[k] += c.votes;
    }
    x[originIndex.get('blank_null')!] = r1.blankVotes + r1.nullVotes;
    x[originIndex.get('abstention')!] = Math.max(0, e1 - turnoutOf(r1));

    const y = new Array<number>(destinations.length).fill(0);
    finalists.forEach((f, j) => {
      y[j] = r2.candidates.find((c) => c.number === f.number)?.votes ?? 0;
    });
    y[destinations.length - 2] = r2.blankVotes + r2.nullVotes;
    y[destinations.length - 1] = Math.max(0, e2 - turnoutOf(r2));

    const people =
      peopleByState.get(state) ?? new Array<number>(origins.length).fill(0);
    x.forEach((v, k) => (people[k] += v));
    peopleByState.set(state, people);

    const list = obsByState.get(state) ?? [];
    list.push({ x: normalize(x), y: normalize(y), weight: e1 });
    obsByState.set(state, list);
  }

  console.log('3/3 Estimando transferências…');
  const fitGroup = (
    key: string,
    label: string,
    states: string[],
  ): TransferGroup => {
    const obs = states.flatMap((s) => obsByState.get(s) ?? []);
    const people = new Array<number>(origins.length).fill(0);
    for (const s of states)
      (peopleByState.get(s) ?? []).forEach((v, k) => (people[k] += v));
    const est = estimateTransfers(obs, { bootstrap: BOOTSTRAP });
    console.log(
      `  ${label}: ${est.observations} municípios, R² = ${est.r2.toFixed(3)}`,
    );
    return {
      key,
      label,
      states,
      observations: est.observations,
      r2: Math.round(est.r2 * 1e4) / 1e4,
      matrix: round4(est.matrix),
      lower: round4(est.lower),
      upper: round4(est.upper),
      originVotes: people.map(Math.round),
    };
  };

  const allStates = STATES.map((s) => s.code);
  const incomeOf = new Map(INCOME.states.map((s) => [s.state, s.value]));
  const terciles = splitIntoIncomeTerciles(
    allStates,
    (s) => incomeOf.get(s) ?? null,
  );

  const output: TransfersResponse = {
    generatedAt: new Date().toISOString(),
    method:
      'Inferência ecológica: regressão de Goodman com restrições (taxas entre 0 e 1, somando 100% por origem), ponderada pelo eleitorado de cada município; intervalos de 90% por bootstrap.',
    electionCodes: { 1: ELECTION_CODES[1], 2: ELECTION_CODES[2] },
    origins,
    destinations,
    national: fitGroup('br', 'Brasil', allStates),
    groups: INCOME_GROUPS.map((g, i) => fitGroup(g.key, g.label, terciles[i])),
    notes: [
      'Estimativa estatística a partir dos resultados por município, não uma medida do comportamento individual: supõe que eleitores de um mesmo candidato se comportaram de forma parecida nos municípios de um mesmo grupo.',
      'Votos no exterior não entram (não há resultado municipal).',
      ...(missing
        ? [`${missing} municípios sem arquivo no TSE foram ignorados.`]
        : []),
    ],
  };

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(output, null, 2) + '\n');
  console.log(
    `Pronto: ${path.relative(process.cwd(), OUT_FILE)} (${requests} arquivos baixados, ${missing} ausentes)`,
  );
}

main().catch((e) => {
  console.error('\nErro:', e instanceof Error ? e.message : e);
  process.exit(1);
});
