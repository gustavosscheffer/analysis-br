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
 * chose option j in the 2nd. It's a constrained, electorate-weighted least
 * squares (Goodman's ecological regression with bounds), solved with
 * accelerated projected gradient. Uncertainty comes from a bootstrap over
 * municipalities.
 *
 * Caveat: this assumes transfer rates are similar across municipalities of the
 * same group. It's an estimate, not a measurement of individual behaviour.
 */

export type Matrix = number[][];

export interface Observation {
  x: number[]; // 1st-round shares of the electorate (sum ≈ 1)
  y: number[]; // 2nd-round shares of the electorate (sum ≈ 1)
  weight: number; // electorate
}

export interface FitResult {
  matrix: Matrix; // K × J, rows sum to 1
  r2: number; // weighted R² of the fitted 2nd-round shares
  iterations: number;
}

export interface TransferEstimate extends FitResult {
  lower: Matrix; // 5th percentile (bootstrap)
  upper: Matrix; // 95th percentile (bootstrap)
  observations: number;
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

/** Gram matrices G = Σ w xᵀx (K×K) and H = Σ w xᵀy (K×J) for the chosen observations. */
function gram(obs: Observation[], idx: number[], K: number, J: number) {
  const G = zeros(K, K);
  const H = zeros(K, J);
  for (const i of idx) {
    const { x, y, weight: w } = obs[i];
    for (let a = 0; a < K; a++) {
      const wa = w * x[a];
      if (!wa) continue;
      for (let b = 0; b < K; b++) G[a][b] += wa * x[b];
      for (let j = 0; j < J; j++) H[a][j] += wa * y[j];
    }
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

/** Minimises ‖Y − XT‖²_W with rows of T on the simplex (FISTA). */
function solve(G: Matrix, H: Matrix, maxIter = 20000, tol = 1e-10) {
  const K = G.length;
  const J = H[0].length;
  const L = 2 * maxEigen(G) || 1;
  let T = Array.from({ length: K }, () => new Array<number>(J).fill(1 / J));
  let Z = T.map((r) => [...r]);
  let t = 1;
  let it = 0;
  for (; it < maxIter; it++) {
    // gradient at Z: 2(GZ − H)
    const next: Matrix = [];
    for (let a = 0; a < K; a++) {
      const row = new Array<number>(J);
      for (let j = 0; j < J; j++) {
        let gz = 0;
        for (let b = 0; b < K; b++) gz += G[a][b] * Z[b][j];
        row[j] = Z[a][j] - (2 * (gz - H[a][j])) / L;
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
  return { T, iterations: it };
}

function weightedR2(obs: Observation[], T: Matrix): number {
  const J = T[0].length;
  let wsum = 0;
  const mean = new Array<number>(J).fill(0);
  for (const o of obs) {
    wsum += o.weight;
    for (let j = 0; j < J; j++) mean[j] += o.weight * o.y[j];
  }
  if (!wsum) return 0;
  for (let j = 0; j < J; j++) mean[j] /= wsum;
  let res = 0;
  let tot = 0;
  for (const o of obs) {
    for (let j = 0; j < J; j++) {
      let pred = 0;
      for (let k = 0; k < o.x.length; k++) pred += o.x[k] * T[k][j];
      res += o.weight * (o.y[j] - pred) ** 2;
      tot += o.weight * (o.y[j] - mean[j]) ** 2;
    }
  }
  return tot ? 1 - res / tot : 0;
}

export function fitTransfers(obs: Observation[]): FitResult {
  if (!obs.length) throw new Error('No observations');
  const K = obs[0].x.length;
  const J = obs[0].y.length;
  const { G, H } = gram(
    obs,
    obs.map((_, i) => i),
    K,
    J,
  );
  const { T, iterations } = solve(G, H);
  return { matrix: T, r2: weightedR2(obs, T), iterations };
}

/** Deterministic PRNG so the published numbers are reproducible. */
function mulberry32(seed: number) {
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

export function estimateTransfers(
  obs: Observation[],
  { bootstrap = 200, seed = 2026 }: { bootstrap?: number; seed?: number } = {},
): TransferEstimate {
  const base = fitTransfers(obs);
  const K = base.matrix.length;
  const J = base.matrix[0].length;
  const samples: number[][][] = Array.from({ length: K }, () =>
    Array.from({ length: J }, () => [] as number[]),
  );

  const rand = mulberry32(seed);
  const n = obs.length;
  for (let b = 0; b < bootstrap; b++) {
    const idx = Array.from({ length: n }, () => Math.floor(rand() * n));
    const { G, H } = gram(obs, idx, K, J);
    const { T } = solve(G, H, 5000, 1e-8);
    for (let k = 0; k < K; k++)
      for (let j = 0; j < J; j++) samples[k][j].push(T[k][j]);
  }

  const lower = zeros(K, J);
  const upper = zeros(K, J);
  for (let k = 0; k < K; k++)
    for (let j = 0; j < J; j++) {
      const s = samples[k][j].sort((a, b) => a - b);
      lower[k][j] = s.length ? percentile(s, 0.05) : base.matrix[k][j];
      upper[k][j] = s.length ? percentile(s, 0.95) : base.matrix[k][j];
    }

  return { ...base, lower, upper, observations: n };
}
