import type { SecurityResponse } from './types';

/**
 * Intentional violent deaths (MVI — "mortes violentas intencionais") per 100k
 * inhabitants, by state. Source: Fórum Brasileiro de Segurança Pública,
 * Anuário Brasileiro de Segurança Pública 2026, Tabela 01 (2024–2025).
 *
 * MVI = homicídio doloso + latrocínio + lesão corporal seguida de morte +
 * mortes decorrentes de intervenção policial. Published once a year.
 */
const RATES: Record<string, [number, number]> = {
  // state: [2024, 2025]
  ac: [20.3, 21.6],
  al: [35.4, 33.1],
  ap: [45.2, 42.5],
  am: [27.4, 18.5],
  ba: [40.7, 36.8],
  ce: [37.5, 34.7],
  df: [9.1, 9.6],
  es: [24.0, 22.0],
  go: [18.9, 16.5],
  ma: [30.3, 29.7],
  mt: [29.8, 22.9],
  ms: [19.3, 20.2],
  mg: [15.1, 12.9],
  pa: [29.5, 28.4],
  pb: [25.6, 24.6],
  pr: [18.4, 15.5],
  pe: [36.4, 33.0],
  pi: [20.3, 17.1],
  rj: [22.1, 22.6],
  rn: [24.4, 29.1],
  rs: [15.2, 11.3],
  ro: [26.2, 28.1],
  rr: [18.4, 19.5],
  sc: [8.6, 7.6],
  sp: [8.2, 7.8],
  se: [22.8, 22.1],
  to: [19.8, 19.3],
};

export const SECURITY: SecurityResponse = {
  year: 2025,
  previousYear: 2024,
  indicator: 'Mortes violentas intencionais (MVI)',
  unit: 'por 100 mil habitantes',
  national: 19.1,
  nationalPrevious: 20.8,
  states: Object.entries(RATES).map(([state, [previous, value]]) => ({
    state,
    value,
    previous,
  })),
  source: {
    name: 'Fórum Brasileiro de Segurança Pública — Anuário Brasileiro de Segurança Pública 2026 (Tabela 01)',
    url: 'https://forumseguranca.org.br/anuario-brasileiro-seguranca-publica/',
  },
  notes: [
    'MVI soma homicídios dolosos, latrocínios, lesões corporais seguidas de morte e mortes decorrentes de intervenção policial.',
  ],
};
