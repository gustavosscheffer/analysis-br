/**
 * Share of the population living in urban households (%), by state.
 * Source: IBGE, Censo Demográfico 2022 — SIDRA table 9923 ("População residente,
 * por situação do domicílio"), reference date 1 Aug 2022.
 */
export const URBANIZATION = {
  year: 2022,
  national: 87.41,
  values: {
    ro: 78.53,
    ac: 74.45,
    am: 82.83,
    rr: 78.18,
    pa: 75.07,
    ap: 88.76,
    to: 82.89,
    ma: 70.93,
    pi: 69.44,
    ce: 76.89,
    rn: 81.98,
    pb: 79.57,
    pe: 83.89,
    al: 80.57,
    se: 79.95,
    ba: 76.72,
    mg: 88.23,
    es: 85.9,
    rj: 97.9,
    sp: 96.82,
    pr: 88.95,
    sc: 88.36,
    rs: 87.5,
    ms: 88.13,
    mt: 86.28,
    go: 93.19,
    df: 96.48,
  } as Record<string, number>,
  source: {
    name: 'IBGE — Censo Demográfico 2022, população residente por situação do domicílio (SIDRA 9923)',
    url: 'https://sidra.ibge.gov.br/tabela/9923',
  },
  notes: [
    'Urbano: domicílios em áreas urbanas de alta ou baixa densidade de cidades e vilas, ou em núcleos urbanos (critério do Censo 2022).',
  ],
};
