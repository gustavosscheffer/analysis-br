/**
 * Average years of schooling of people aged 25+, by state.
 * Source: IBGE, PNAD Contínua 2025 (Educação) — SIDRA table 7126.
 */
export const EDUCATION = {
  year: 2025,
  national: 10.2,
  values: {
    ro: 9.2,
    ac: 9.3,
    am: 10.4,
    rr: 11.0,
    pa: 9.4,
    ap: 10.7,
    to: 10.0,
    ma: 8.8,
    pi: 8.7,
    ce: 8.9,
    rn: 9.4,
    pb: 8.6,
    pe: 9.3,
    al: 8.6,
    se: 9.0,
    ba: 8.9,
    mg: 10.0,
    es: 10.2,
    rj: 11.4,
    sp: 11.2,
    pr: 10.3,
    sc: 10.8,
    rs: 10.6,
    ms: 10.3,
    mt: 10.4,
    go: 10.5,
    df: 12.2,
  } as Record<string, number>,
  source: {
    name: 'IBGE — PNAD Contínua 2025, número médio de anos de estudo das pessoas de 25 anos ou mais (SIDRA 7126)',
    url: 'https://sidra.ibge.gov.br/tabela/7126',
  },
  notes: [
    'Média de anos de estudo concluídos pelas pessoas de 25 anos ou mais.',
  ],
};
