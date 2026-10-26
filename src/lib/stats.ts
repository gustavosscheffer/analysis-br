export interface Regression {
  r: number; // Pearson correlation
  intercept: number;
  slope: number;
  n: number;
}

export function linearRegression(
  xs: number[],
  ys: number[],
): Regression | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (!sxx || !syy) return null;
  const slope = sxy / sxx;
  return {
    r: sxy / Math.sqrt(sxx * syy),
    intercept: meanY - slope * meanX,
    slope,
    n,
  };
}

/**
 * Partial correlation between x and y controlling for z: how much x and y move
 * together once the part explained by z (e.g. income) is removed from both.
 */
export function partialCorrelation(
  xs: number[],
  ys: number[],
  zs: number[],
): number | null {
  const rxy = linearRegression(xs, ys)?.r;
  const rxz = linearRegression(xs, zs)?.r;
  const ryz = linearRegression(ys, zs)?.r;
  if (rxy === undefined || rxz === undefined || ryz === undefined) return null;
  const den = Math.sqrt((1 - rxz ** 2) * (1 - ryz ** 2));
  return den ? (rxy - rxz * ryz) / den : null;
}

/** Continued fraction for the regularized incomplete beta function (Numerical Recipes). */
function betaContinuedFraction(a: number, b: number, x: number) {
  const EPS = 1e-12;
  const TINY = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }
  return h;
}

function logGamma(z: number): number {
  // Lanczos approximation
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5)
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return (
    0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x)
  );
}

function regularizedBeta(x: number, a: number, b: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log(1 - x),
  );
  return x < (a + 1) / (a + b + 2)
    ? (front * betaContinuedFraction(a, b, x)) / a
    : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Two-tailed p-value for a correlation r with `df` degrees of freedom
 * (n − 2 for a simple correlation, n − 3 for a partial one controlling for 1 variable):
 * the chance of seeing a correlation at least this strong if there were none.
 */
export function correlationPValue(r: number, df: number): number | null {
  if (df < 1 || !Number.isFinite(r) || Math.abs(r) >= 1) return null;
  const t2 = (r * r * df) / (1 - r * r);
  return regularizedBeta(df / (df + t2), df / 2, 0.5);
}

/** Human-readable label for a correlation coefficient (UI text, Portuguese). */
export function describeCorrelation(r: number): string {
  const a = Math.abs(r);
  const strength =
    a >= 0.7 ? 'forte' : a >= 0.4 ? 'moderada' : a >= 0.2 ? 'fraca' : null;
  if (!strength) return 'Correlação desprezível';
  return `Correlação ${strength} ${r > 0 ? 'positiva' : 'negativa'}`;
}

export const fmtInt = new Intl.NumberFormat('pt-BR');
export const fmtBRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
export const fmtPct = (v: number, digits = 1) =>
  `${v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
