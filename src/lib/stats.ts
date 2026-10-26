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
