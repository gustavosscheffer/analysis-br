import type { IncomeResponse } from './types';

/**
 * Monthly nominal household income per capita — PNAD Contínua 2025 (IBGE).
 * Official values released by IBGE in Feb/2026 (used to allocate the FPE state fund).
 *
 * IBGE publishes this indicator once a year, so it is versioned here and served by
 * /api/income. To update it, change the year and the values below.
 *
 * `indicator`, `unit`, `source.name` and `notes` are rendered in the UI (Portuguese).
 */
const VALUES_2025: Record<string, number> = {
  ro: 1991,
  ac: 1392,
  am: 1484,
  rr: 1878,
  pa: 1420,
  ap: 1697,
  to: 2036,
  ma: 1219,
  pi: 1546,
  ce: 1390,
  rn: 1819,
  pb: 1543,
  pe: 1600,
  al: 1422,
  se: 1697,
  ba: 1465,
  mg: 2353,
  es: 2249,
  rj: 2794,
  sp: 2956,
  pr: 2762,
  sc: 2809,
  rs: 2839,
  ms: 2454,
  mt: 2335,
  go: 2407,
  df: 4538,
};

export const INCOME: IncomeResponse = {
  year: 2025,
  indicator: 'Rendimento nominal mensal domiciliar per capita',
  unit: 'R$/mês',
  national: 2316,
  states: Object.entries(VALUES_2025).map(([state, value]) => ({
    state,
    value,
  })),
  source: {
    name: 'IBGE — PNAD Contínua, Rendimento domiciliar per capita 2025',
    url: 'https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/45942-ibge-divulga-rendimento-domiciliar-per-capita-2025-para-brasil-e-unidades-da-federacao.html',
  },
  notes: [
    'Roraima: o IBGE informa R$ 1.878; por decisão judicial (MS nº 1000261-89.2020.4.01.4200), o valor considerado para o FPE é R$ 1.764.',
  ],
};
