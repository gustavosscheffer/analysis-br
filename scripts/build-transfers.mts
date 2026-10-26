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
const { estimateGroups, choosePenalties, dataShare, DEFAULT_PENALTIES } =
  await import('../src/lib/ecological');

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
const MIN_DATA_SHARE = 0.5; // below this an eliminated candidate is folded into "Outros"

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
  const usable = results.filter(
    (item): item is NonNullable<typeof item> =>
      !!item &&
      !!item.r1.electorate &&
      item.r1.candidates.length > 0 &&
      item.r2.candidates.length > 0,
  );

  const allStates = STATES.map((s) => s.code);
  const regions: Record<string, string[]> = {};
  for (const s of STATES) (regions[s.region] ??= []).push(s.code);

  // 2nd-round shares of the electorate: finalists, blank/null, abstention
  const secondRound = (r1: AreaResult, r2: AreaResult) => {
    const e2 = r2.electorate || r1.electorate;
    const y = finalists.map(
      (f) => r2.candidates.find((c) => c.number === f.number)?.votes ?? 0,
    );
    y.push(r2.blankVotes + r2.nullVotes, Math.max(0, e2 - turnoutOf(r2)));
    return normalize(y);
  };

  // Eliminated candidates are shown on their own only when the municipal
  // results carry enough information about them; the rest go to "Outros".
  // Slots: finalists, the top eliminated, everyone else, blank/null, abstention
  const provisional = eliminated.slice(0, ELIMINATED_SHOWN);
  const P = provisional.length;
  const provisionalStates: Record<string, Observation[]> = {};
  const provisionalPeople: Record<string, number[]> = {};
  for (const { state, r1, r2 } of usable) {
    const x = new Array<number>(P + 5).fill(0);
    for (const c of r1.candidates) {
      const f = finalists.findIndex((o) => o.number === c.number);
      const e = provisional.findIndex((o) => o.number === c.number);
      x[f >= 0 ? f : e >= 0 ? 2 + e : 2 + P] += c.votes;
    }
    x[P + 3] = r1.blankVotes + r1.nullVotes;
    x[P + 4] = Math.max(0, r1.electorate - turnoutOf(r1));
    const people = (provisionalPeople[state] ??= new Array<number>(P + 5).fill(
      0,
    ));
    x.forEach((v, k) => (people[k] += v));
    (provisionalStates[state] ??= []).push({
      x: normalize(x),
      y: secondRound(r1, r2),
      weight: r1.electorate,
    });
  }
  const provisionalShares = dataShare(
    { states: provisionalStates, regions },
    provisionalPeople,
    allStates,
  );
  const shown = provisional.filter(
    (_, i) => provisionalShares[2 + i] >= MIN_DATA_SHARE,
  );
  const hasOthers = eliminated.length > shown.length;

  const asOption = (c: { number: string; name: string; party: string }) => ({
    key: c.number,
    label: c.name,
    kind: 'candidate' as const,
    number: c.number,
    party: c.party,
  });
  const origins: TransferOption[] = [
    ...finalists.map(asOption),
    ...shown.map(asOption),
    ...(hasOthers
      ? [{ key: 'others', label: 'Outros candidatos', kind: 'others' as const }]
      : []),
    { key: 'blank_null', label: 'Brancos e nulos', kind: 'blank_null' },
    { key: 'abstention', label: 'Abstenção', kind: 'abstention' },
  ];
  const destinations: TransferOption[] = [
    ...finalists.map(asOption),
    { key: 'blank_null', label: 'Brancos e nulos', kind: 'blank_null' },
    { key: 'abstention', label: 'Abstenção', kind: 'abstention' },
  ];
  const originIndex = new Map(origins.map((o, i) => [o.key, i]));

  // Build one observation per municipality
  const obsByState: Record<string, Observation[]> = {};
  const peopleByState: Record<string, number[]> = {};
  for (const { state, r1, r2 } of usable) {
    const e1 = r1.electorate;

    const x = new Array<number>(origins.length).fill(0);
    for (const c of r1.candidates) {
      const k =
        originIndex.get(c.number) ??
        (hasOthers ? originIndex.get('others') : undefined);
      if (k !== undefined) x[k] += c.votes;
    }
    x[originIndex.get('blank_null')!] = r1.blankVotes + r1.nullVotes;
    x[originIndex.get('abstention')!] = Math.max(0, e1 - turnoutOf(r1));

    const people = (peopleByState[state] ??= new Array<number>(
      origins.length,
    ).fill(0));
    x.forEach((v, k) => (people[k] += v));

    (obsByState[state] ??= []).push({
      x: normalize(x),
      y: secondRound(r1, r2),
      weight: e1,
    });
  }

  console.log(
    `3/3 Estimando transferências (Brasil → região → estado, ${BOOTSTRAP} reamostragens)…`,
  );
  const incomeOf = new Map(INCOME.states.map((s) => [s.state, s.value]));
  const terciles = splitIntoIncomeTerciles(
    allStates,
    (s) => incomeOf.get(s) ?? null,
  );
  const groupStates: Record<string, string[]> = {
    br: allStates,
    ...Object.fromEntries(INCOME_GROUPS.map((g, i) => [g.key, terciles[i]])),
  };
  const input = { states: obsByState, regions };
  const { best: penalties, trials } = choosePenalties(input);
  const pooled = trials.find((t) => t.region === 10 && t.state === 10);
  console.log(
    `  validação cruzada: Brasil λ=${penalties.national}, região λ=${penalties.region}, estado λ=${penalties.state}` +
      (pooled
        ? ` (uma matriz só para o Brasil erraria ${((pooled.error - 1) * 100).toFixed(0)}% a mais)`
        : ''),
  );
  const estimates = estimateGroups(input, peopleByState, groupStates, {
    bootstrap: BOOTSTRAP,
    penalties,
    onProgress: (done, total) =>
      process.stdout.write(`\r  ${done}/${total} reamostragens`),
  });
  process.stdout.write('\n');

  const toGroup = (key: string, label: string): TransferGroup => {
    const states = groupStates[key];
    const est = estimates[key];
    const people = new Array<number>(origins.length).fill(0);
    for (const s of states)
      (peopleByState[s] ?? []).forEach((v, k) => (people[k] += v));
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

  const output: TransfersResponse = {
    generatedAt: new Date().toISOString(),
    method:
      'Inferência ecológica hierárquica: uma matriz de transferência por estado, estimada por regressão de Goodman com restrições (taxas entre 0 e 1, somando 100% por origem) e ponderada pelo eleitorado de cada município. Cada estado é puxado para a estimativa da sua região, e cada região para a do Brasil, com força escolhida por validação cruzada entre municípios — o que evita taxas extremas em grupos pequenos. Os resultados de cada grupo somam as matrizes dos estados pelo número de pessoas em cada origem; intervalos de 90% por bootstrap.',
    electionCodes: { 1: ELECTION_CODES[1], 2: ELECTION_CODES[2] },
    origins,
    destinations,
    originDataShare: dataShare(input, peopleByState, allStates, penalties).map(
      (v) => Math.round(v * 1e3) / 1e3,
    ),
    national: toGroup('br', 'Brasil'),
    groups: INCOME_GROUPS.map((g) => toGroup(g.key, g.label)),
    notes: [
      'Estimativa estatística a partir dos resultados por município, não uma medida do comportamento individual: supõe que eleitores de uma mesma origem se comportaram de forma parecida dentro de cada estado.',
      'Origens marcadas com "pouca informação" têm tão poucos eleitores que os resultados municipais quase não as distinguem; a estimativa delas fica perto do comportamento médio do eleitorado.',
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
