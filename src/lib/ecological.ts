/**
 * Ecological inference of vote transfers between rounds.
 *
 * For each municipality i we know the shares of its electorate in each 1st-round
 * option (x_i: candidates, blank/null, abstention) and in each 2nd-round option
 * (y_i). We look for a transfer matrix T (K origins × J destinations) such that
 *
 *     y_i ≈ x_i · T        with T ≥ 0 and every row of T summing to 1
 *
 * i.e. T[k][j] = share of the people who chose option k in the 1st round that
 * chose option j in the 2nd.
 *
 * A single national T (plain Goodman regression) pushes small origins to 0% or
 * 100%: their shares barely vary, so they get whatever value best patches the
 * regional differences of the big groups (aggregation bias). Instead we fit a
 * three-level hierarchy, each level a ridge-penalised, electorate-weighted least
 * squares on the simplex (solved with FISTA):
 *
 *   Brasil   → shrunk towards a neutral prior (the 2nd-round distribution)
 *   região   → shrunk towards the national matrix
 *   estado   → shrunk towards its region's matrix
 *
 * Group results (Brasil, income terciles) are the state matrices averaged with
 * the number of people in each origin as weights. A ridge penalty affects an
 * origin in inverse proportion to how much data identifies it, so big groups
 * follow the data and tiny ones fall back on the level above. The region and
 * state penalty strengths are chosen on every run by 5-fold cross-validation
 * over municipalities (`choosePenalties`); a very strong penalty reproduces a
 * single national matrix, so the data decide how much regional variation to
 * keep.
 *
 * Caveat: still an estimate from aggregates, not a measurement of individual
 * behaviour.
 */

export type Matrix = number[][];

export interface Observation {
  x: number[]; // 1st-round shares of the electorate (sum ≈ 1)
  y: number[]; // 2nd-round shares of the electorate (sum ≈ 1)
  weight: number; // electorate
}

export interface HierarchyInput {
  /** observations (municipalities) by state code */
  states: Record<string, Observation[]>;
  /** region key → state codes */
  regions: Record<string, string[]>;
}

export interface Penalties {
  national: number;
  region: number;
  state: number;
}

/** Starting point; `choosePenalties` picks region/state values from the data. */
export const DEFAULT_PENALTIES: Penalties = {
  national: 1e-5,
  region: 1e-4,
  state: 0.1,
};

export interface HierarchyFit {
  national: Matrix;
  regions: Record<string, Matrix>;
  states: Record<string, Matrix>;
}

/** Euclidean projection of v onto the probability simplex. */
export function projectToSimplex(v: number[]): number[] {
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let theta = 0;
  for (let i = 0; i < u.length; i++) {
    css += u[i];
    const t = (css - 1) / (i + 1);
    if (u[i] - t > 0) theta = t;
  }
  return v.map((x) => Math.max(0, x - theta));
}

function zeros(r: number, c: number): Matrix {
  return Array.from({ length: r }, () => new Array<number>(c).fill(0));
}

/**
 * Normalised Gram matrices G = Σ w xᵀx / Σ w (K×K) and H = Σ w xᵀy / Σ w (K×J).
 * Normalising makes the penalties independent of the electorate size.
 */
export function gram(obs: Observation[], K: number, J: number) {
  const G = zeros(K, K);
  const H = zeros(K, J);
  let total = 0;
  for (const { x, y, weight: w } of obs) {
    total += w;
    for (let a = 0; a < K; a++) {
      const wa = w * x[a];
      if (!wa) continue;
      for (let b = 0; b < K; b++) G[a][b] += wa * x[b];
      for (let j = 0; j < J; j++) H[a][j] += wa * y[j];
    }
  }
  if (total)
    for (let a = 0; a < K; a++) {
      for (let b = 0; b < K; b++) G[a][b] /= total;
      for (let j = 0; j < J; j++) H[a][j] /= total;
    }
  return { G, H };
}

/** Largest eigenvalue of a symmetric PSD matrix (power iteration). */
function maxEigen(G: Matrix): number {
  const K = G.length;
  let v = new Array<number>(K).fill(1 / Math.sqrt(K));
  let lambda = 0;
  for (let it = 0; it < 200; it++) {
    const w = G.map((row) => row.reduce((s, g, b) => s + g * v[b], 0));
    const norm = Math.hypot(...w);
    if (!norm) return 0;
    v = w.map((x) => x / norm);
    if (Math.abs(norm - lambda) < 1e-12 * norm) return norm;
    lambda = norm;
  }
  return lambda;
}

/**
 * Minimises ‖Y − XT‖²_W / Σw + λ‖T − P‖² with every row of T on the simplex
 * (FISTA, accelerated projected gradient).
 */
export function solveRidge(
  G: Matrix,
  H: Matrix,
  lambda: number,
  prior: Matrix,
  maxIter = 20000,
  tol = 1e-10,
): Matrix {
  const K = G.length;
  const J = H[0].length;
  const L = 2 * (maxEigen(G) + lambda) || 1;
  let T = prior.map((r) => [...r]);
  const Z = T.map((r) => [...r]);
  let t = 1;
  for (let it = 0; it < maxIter; it++) {
    const next: Matrix = [];
    for (let a = 0; a < K; a++) {
      const row = new Array<number>(J);
      for (let j = 0; j < J; j++) {
        let gz = 0;
        for (let b = 0; b < K; b++) gz += G[a][b] * Z[b][j];
        const grad = 2 * (gz - H[a][j]) + 2 * lambda * (Z[a][j] - prior[a][j]);
        row[j] = Z[a][j] - grad / L;
      }
      next.push(projectToSimplex(row));
    }
    const tNext = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    let delta = 0;
    for (let a = 0; a < K; a++)
      for (let j = 0; j < J; j++) {
        const d = next[a][j] - T[a][j];
        delta = Math.max(delta, Math.abs(d));
        Z[a][j] = next[a][j] + ((t - 1) / tNext) * d;
      }
    T = next;
    t = tNext;
    if (delta < tol) break;
  }
  return T;
}

function dims(input: HierarchyInput) {
  for (const list of Object.values(input.states))
    if (list.length) return { K: list[0].x.length, J: list[0].y.length };
  throw new Error('No observations');
}

/** Fits the national → region → state hierarchy. */
export function fitHierarchy(
  input: HierarchyInput,
  penalties: Penalties = DEFAULT_PENALTIES,
  {
    maxIter = 20000,
    tol = 1e-10,
    prior: givenPrior,
  }: { maxIter?: number; tol?: number; prior?: Matrix } = {},
): HierarchyFit {
  const { K, J } = dims(input);
  const all = Object.values(input.states).flat();

  // Neutral prior: every origin behaves like the electorate as a whole
  const mean = new Array<number>(J).fill(0);
  let total = 0;
  for (const o of all) {
    total += o.weight;
    for (let j = 0; j < J; j++) mean[j] += o.weight * o.y[j];
  }
  const prior =
    givenPrior ?? Array.from({ length: K }, () => mean.map((m) => m / total));

  const g = gram(all, K, J);
  const national = solveRidge(
    g.G,
    g.H,
    penalties.national,
    prior,
    maxIter,
    tol,
  );

  const regions: Record<string, Matrix> = {};
  const regionOf: Record<string, string> = {};
  for (const [region, codes] of Object.entries(input.regions)) {
    codes.forEach((c) => (regionOf[c] = region));
    const obs = codes.flatMap((c) => input.states[c] ?? []);
    if (!obs.length) {
      regions[region] = national;
      continue;
    }
    const r = gram(obs, K, J);
    regions[region] = solveRidge(
      r.G,
      r.H,
      penalties.region,
      national,
      maxIter,
      tol,
    );
  }

  const states: Record<string, Matrix> = {};
  for (const [code, obs] of Object.entries(input.states)) {
    const parent = regions[regionOf[code]] ?? national;
    if (!obs.length) {
      states[code] = parent;
      continue;
    }
    const s = gram(obs, K, J);
    states[code] = solveRidge(s.G, s.H, penalties.state, parent, maxIter, tol);
  }

  return { national, regions, states };
}

/**
 * Group matrix = state matrices averaged with the people in each origin as
 * weights (so it adds up to the group's actual transfers).
 */
export function aggregate(
  states: Record<string, Matrix>,
  people: Record<string, number[]>,
  codes: string[],
): Matrix {
  const first = states[codes.find((c) => states[c])!];
  const K = first.length;
  const J = first[0].length;
  const out = zeros(K, J);
  const totals = new Array<number>(K).fill(0);
  for (const c of codes) {
    const T = states[c];
    const p = people[c];
    if (!T || !p) continue;
    for (let k = 0; k < K; k++) {
      totals[k] += p[k];
      for (let j = 0; j < J; j++) out[k][j] += p[k] * T[k][j];
    }
  }
  return out.map((row, k) =>
    totals[k] ? row.map((v) => v / totals[k]) : first[k],
  );
}

/** Weighted R² of the 2nd-round shares predicted with each state's own matrix. */
export function weightedR2(
  input: HierarchyInput,
  states: Record<string, Matrix>,
  codes: string[],
): number {
  const obs = codes.flatMap((c) =>
    (input.states[c] ?? []).map((o) => ({ o, T: states[c] })),
  );
  if (!obs.length) return 0;
  const J = obs[0].o.y.length;
  let wsum = 0;
  const mean = new Array<number>(J).fill(0);
  for (const { o } of obs) {
    wsum += o.weight;
    for (let j = 0; j < J; j++) mean[j] += o.weight * o.y[j];
  }
  for (let j = 0; j < J; j++) mean[j] /= wsum;
  let res = 0;
  let tot = 0;
  for (const { o, T } of obs)
    for (let j = 0; j < J; j++) {
      let pred = 0;
      for (let k = 0; k < o.x.length; k++) pred += o.x[k] * T[k][j];
      res += o.weight * (o.y[j] - pred) ** 2;
      tot += o.weight * (o.y[j] - mean[j]) ** 2;
    }
  return tot ? 1 - res / tot : 0;
}

/**
 * How much of each origin's estimate comes from the data rather than from the
 * prior (0–1). The hierarchy is refitted with two opposite priors — everyone
 * goes to the first destination vs. everyone goes to the second — and the
 * group's rows compared: 1 − the largest gap. An origin the data pin down
 * barely moves (≈ 1); one too small to identify follows the prior (≈ 0).
 */
export function dataShare(
  input: HierarchyInput,
  people: Record<string, number[]>,
  codes: string[],
  penalties: Penalties = DEFAULT_PENALTIES,
): number[] {
  const { K, J } = dims(input);
  const towards = (j: number) =>
    Array.from({ length: K }, () =>
      Array.from({ length: J }, (_, d) => (d === j ? 1 : 0)),
    );
  const a = aggregate(
    fitHierarchy(input, penalties, { prior: towards(0) }).states,
    people,
    codes,
  );
  const b = aggregate(
    fitHierarchy(input, penalties, { prior: towards(1) }).states,
    people,
    codes,
  );
  return a.map((row, k) =>
    Math.max(0, 1 - Math.max(...row.map((v, j) => Math.abs(v - b[k][j])))),
  );
}

export interface PenaltyTrial extends Penalties {
  error: number; // held-out weighted squared error, relative to the best
}

/**
 * K-fold cross-validation over municipalities (stratified by state): fits the
 * hierarchy without one fold and measures how well each state's matrix
 * predicts the held-out municipalities' 2nd round.
 */
export function choosePenalties(
  input: HierarchyInput,
  {
    nationalGrid = [1e-6, 1e-5, 1e-4],
    regionGrid = [1e-4, 1e-3, 1e-2, 1e-1, 10],
    stateGrid = [1e-2, 1e-1, 1, 10],
    folds = 5,
    seed = 7,
  } = {},
): { best: Penalties; trials: PenaltyTrial[] } {
  const rand = mulberry32(seed);
  const foldOf: Record<string, number[]> = {};
  for (const [code, obs] of Object.entries(input.states))
    foldOf[code] = obs.map(() => Math.floor(rand() * folds));
  const trainSets = Array.from({ length: folds }, (_, f) => {
    const train: Record<string, Observation[]> = {};
    for (const [code, obs] of Object.entries(input.states))
      train[code] = obs.filter((_, i) => foldOf[code][i] !== f);
    return train;
  });

  const cache = new Map<string, number>();
  const score = (penalties: Penalties) => {
    const id = `${penalties.national}|${penalties.region}|${penalties.state}`;
    const hit = cache.get(id);
    if (hit !== undefined) return hit;
    let error = 0;
    for (let f = 0; f < folds; f++) {
      const fit = fitHierarchy(
        { states: trainSets[f], regions: input.regions },
        penalties,
        { maxIter: 5000, tol: 1e-8 },
      );
      for (const [code, obs] of Object.entries(input.states)) {
        const T = fit.states[code];
        obs.forEach((o, i) => {
          if (foldOf[code][i] !== f) return;
          for (let j = 0; j < o.y.length; j++) {
            let pred = 0;
            for (let k = 0; k < o.x.length; k++) pred += o.x[k] * T[k][j];
            error += o.weight * (o.y[j] - pred) ** 2;
          }
        });
      }
    }
    cache.set(id, error);
    return error;
  };
  const argmin = (candidates: Penalties[]) =>
    candidates.reduce((a, b) => (score(b) < score(a) ? b : a));

  // Coordinate search: prior strength, then region × state, then prior again.
  let best = argmin(
    nationalGrid.map((national) => ({ ...DEFAULT_PENALTIES, national })),
  );
  best = argmin(
    regionGrid.flatMap((region) =>
      stateGrid.map((state) => ({ national: best.national, region, state })),
    ),
  );
  best = argmin(nationalGrid.map((national) => ({ ...best, national })));
  // Reference: a single national matrix (very strong region/state penalties)
  score({ national: best.national, region: 10, state: 10 });

  const min = score(best);
  const trials = [...cache].map(([id, error]) => {
    const [national, region, state] = id.split('|').map(Number);
    return { national, region, state, error: error / min };
  });
  return { best, trials };
}

/** Deterministic PRNG so the published numbers are reproducible. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export interface GroupEstimate {
  matrix: Matrix;
  lower: Matrix; // 5th percentile (bootstrap)
  upper: Matrix; // 95th percentile (bootstrap)
  r2: number;
  observations: number;
}

/**
 * Fits the hierarchy and, for each requested group of states, its aggregated
 * matrix with 90% intervals from a bootstrap that resamples municipalities
 * within each state and refits every level.
 */
export function estimateGroups(
  input: HierarchyInput,
  people: Record<string, number[]>,
  groups: Record<string, string[]>,
  {
    bootstrap = 200,
    seed = 2026,
    penalties = DEFAULT_PENALTIES,
    onProgress,
  }: {
    bootstrap?: number;
    seed?: number;
    penalties?: Penalties;
    onProgress?: (done: number, total: number) => void;
  } = {},
): Record<string, GroupEstimate> {
  const base = fitHierarchy(input, penalties);
  const { K, J } = dims(input);
  const keys = Object.keys(groups);
  const samples: Record<string, number[][][]> = Object.fromEntries(
    keys.map((g) => [
      g,
      Array.from({ length: K }, () =>
        Array.from({ length: J }, () => [] as number[]),
      ),
    ]),
  );

  const rand = mulberry32(seed);
  for (let b = 0; b < bootstrap; b++) {
    const states: Record<string, Observation[]> = {};
    for (const [code, obs] of Object.entries(input.states))
      states[code] = obs.map(() => obs[Math.floor(rand() * obs.length)]);
    const fit = fitHierarchy({ states, regions: input.regions }, penalties, {
      maxIter: 5000,
      tol: 1e-8,
    });
    for (const g of keys) {
      const M = aggregate(fit.states, people, groups[g]);
      for (let k = 0; k < K; k++)
        for (let j = 0; j < J; j++) samples[g][k][j].push(M[k][j]);
    }
    onProgress?.(b + 1, bootstrap);
  }

  const out: Record<string, GroupEstimate> = {};
  for (const g of keys) {
    const matrix = aggregate(base.states, people, groups[g]);
    const lower = zeros(K, J);
    const upper = zeros(K, J);
    for (let k = 0; k < K; k++)
      for (let j = 0; j < J; j++) {
        const s = samples[g][k][j].sort((a, b) => a - b);
        lower[k][j] = s.length ? percentile(s, 0.05) : matrix[k][j];
        upper[k][j] = s.length ? percentile(s, 0.95) : matrix[k][j];
      }
    out[g] = {
      matrix,
      lower,
      upper,
      r2: weightedR2(input, base.states, groups[g]),
      observations: groups[g].reduce(
        (n, c) => n + (input.states[c]?.length ?? 0),
        0,
      ),
    };
  }
  return out;
}
