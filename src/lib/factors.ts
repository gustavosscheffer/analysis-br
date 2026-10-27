import { incomeRamp, violenceRamp } from './colors';
import { fmtBRL } from './stats';
import type { EconomicFactorKey, FactorKey, SocialFactorKey } from './types';

/** How each factor is labelled, formatted and colored in the UI (texts in Portuguese). */
export interface FactorConfig {
  key: FactorKey;
  label: string; // tab label
  short: string; // compact label for the matrix and table headers
  title: string; // section title: "Renda x voto"
  noun: string; // "a renda", "a violência"…
  indicator: string; // full indicator name
  unit: string; // short unit for the panel
  axisTitle: string;
  axisShort: string;
  tooltip: string;
  format: (v: number) => string;
  step: number;
  bigStep: number;
  ramp: string[]; // sequential, dark → bright = low → high
  accent: string;
  more: string; // adjective for high values: "mais ricos"
  less: string; // adjective for low values: "mais pobres"
  groups: [string, string, string]; // tercile labels, low → high
}

const fmt1 = (v: number) =>
  v.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

const URBAN_RAMP = [
  '#0b2e2a',
  '#0f4a42',
  '#13665a',
  '#178373',
  '#1ea38e',
  '#4cc3ab',
  '#8fe0cc',
];
const EDUCATION_RAMP = [
  '#3a0f26',
  '#5a1838',
  '#7d2350',
  '#a12f69',
  '#c44a86',
  '#de78a8',
  '#f0aecb',
];

const SOCIAL_FACTORS: Record<SocialFactorKey, FactorConfig> = {
  income: {
    key: 'income',
    label: 'Renda',
    short: 'Renda',
    title: 'Renda x voto',
    noun: 'a renda',
    indicator: 'Rendimento domiciliar per capita',
    unit: 'R$/mês por pessoa',
    axisTitle: 'Rendimento domiciliar per capita (R$/mês)',
    axisShort: 'renda per capita',
    tooltip: 'Renda',
    format: (v) => fmtBRL.format(v),
    step: 500,
    bigStep: 1000,
    ramp: incomeRamp(true),
    accent: '#9085e9',
    more: 'mais ricos',
    less: 'mais pobres',
    groups: ['Renda mais baixa', 'Renda intermediária', 'Renda mais alta'],
  },
  violence: {
    key: 'violence',
    label: 'Violência',
    short: 'Violên.',
    title: 'Violência x voto',
    noun: 'a violência',
    indicator: 'Mortes violentas intencionais',
    unit: 'mortes por 100 mil hab.',
    axisTitle: 'Mortes violentas intencionais por 100 mil habitantes',
    axisShort: 'mortes violentas por 100 mil hab.',
    tooltip: 'Mortes / 100 mil',
    format: (v) => fmt1(v),
    step: 5,
    bigStep: 10,
    ramp: violenceRamp(),
    accent: '#f2b742',
    more: 'mais violentos',
    less: 'menos violentos',
    groups: ['Menos violentos', 'Intermediários', 'Mais violentos'],
  },
  urbanization: {
    key: 'urbanization',
    label: 'Urbanização',
    short: 'Urban.',
    title: 'Urbanização x voto',
    noun: 'a urbanização',
    indicator: 'População em área urbana',
    unit: '% da população',
    axisTitle: 'População vivendo em área urbana (%)',
    axisShort: '% da população urbana',
    tooltip: 'Urbana',
    format: (v) => `${fmt1(v)}%`,
    step: 5,
    bigStep: 10,
    ramp: URBAN_RAMP,
    accent: '#4cc3ab',
    more: 'mais urbanos',
    less: 'mais rurais',
    groups: ['Mais rurais', 'Intermediários', 'Mais urbanos'],
  },
  education: {
    key: 'education',
    label: 'Escolaridade',
    short: 'Escol.',
    title: 'Escolaridade x voto',
    noun: 'a escolaridade',
    indicator: 'Média de anos de estudo (25 anos ou mais)',
    unit: 'anos de estudo',
    axisTitle: 'Média de anos de estudo das pessoas de 25 anos ou mais',
    axisShort: 'anos de estudo (25+)',
    tooltip: 'Anos de estudo',
    format: (v) => fmt1(v),
    step: 0.5,
    bigStep: 1,
    ramp: EDUCATION_RAMP,
    accent: '#de78a8',
    more: 'mais escolarizados',
    less: 'menos escolarizados',
    groups: ['Menos escolarizados', 'Intermediários', 'Mais escolarizados'],
  },
};

const fmt3 = (v: number) =>
  v.toLocaleString('pt-BR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
const signed = (v: number, suffix: string) =>
  `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt1(Math.abs(v))}${suffix}`;

// One ramp per theme, so the picker groups read as families
const LABOR_RAMP = URBAN_RAMP;
const MOMENTUM_RAMP = violenceRamp();
const AGRO_RAMP = [
  '#1f2a0c',
  '#33461a',
  '#4a6424',
  '#62822f',
  '#7ca23b',
  '#9cc25a',
  '#c3e08f',
];

const ECONOMIC_FACTORS: Record<EconomicFactorKey, FactorConfig> = {
  gdpPerCapita: {
    key: 'gdpPerCapita',
    label: 'PIB per capita',
    short: 'PIB pc',
    title: 'PIB per capita x voto',
    noun: 'o PIB per capita',
    indicator: 'PIB per capita',
    unit: 'R$ por habitante no ano',
    axisTitle: 'PIB per capita (R$ por ano)',
    axisShort: 'PIB per capita',
    tooltip: 'PIB per capita',
    format: (v) => fmtBRL.format(v),
    step: 10000,
    bigStep: 20000,
    ramp: incomeRamp(true),
    accent: '#9085e9',
    more: 'com PIB per capita maior',
    less: 'com PIB per capita menor',
    groups: ['PIB per capita menor', 'Intermediários', 'PIB per capita maior'],
  },
  gini: {
    key: 'gini',
    label: 'Desigualdade',
    short: 'Gini',
    title: 'Desigualdade x voto',
    noun: 'a desigualdade',
    indicator: 'Índice de Gini da renda domiciliar per capita',
    unit: 'índice de 0 a 1',
    axisTitle: 'Índice de Gini (0 = igualdade total)',
    axisShort: 'índice de Gini',
    tooltip: 'Gini',
    format: fmt3,
    step: 0.02,
    bigStep: 0.05,
    ramp: incomeRamp(true),
    accent: '#9085e9',
    more: 'mais desiguais',
    less: 'menos desiguais',
    groups: ['Menos desiguais', 'Intermediários', 'Mais desiguais'],
  },
  poverty: {
    key: 'poverty',
    label: 'Pobreza',
    short: 'Pobreza',
    title: 'Pobreza x voto',
    noun: 'a pobreza',
    indicator: 'População abaixo da linha de pobreza',
    unit: '% da população',
    axisTitle: 'População abaixo da linha de pobreza (%)',
    axisShort: '% na pobreza',
    tooltip: 'Na pobreza',
    format: (v) => `${fmt1(v)}%`,
    step: 5,
    bigStep: 10,
    ramp: incomeRamp(true),
    accent: '#9085e9',
    more: 'com mais pobreza',
    less: 'com menos pobreza',
    groups: ['Menos pobreza', 'Intermediários', 'Mais pobreza'],
  },
  unemployment: {
    key: 'unemployment',
    label: 'Desemprego',
    short: 'Desemp.',
    title: 'Desemprego x voto',
    noun: 'o desemprego',
    indicator: 'Taxa de desemprego (2º trimestre)',
    unit: '% da força de trabalho',
    axisTitle: 'Taxa de desemprego, 2º trimestre (%)',
    axisShort: 'taxa de desemprego',
    tooltip: 'Desemprego',
    format: (v) => `${fmt1(v)}%`,
    step: 1,
    bigStep: 2,
    ramp: LABOR_RAMP,
    accent: '#4cc3ab',
    more: 'com mais desemprego',
    less: 'com menos desemprego',
    groups: ['Menos desemprego', 'Intermediários', 'Mais desemprego'],
  },
  informality: {
    key: 'informality',
    label: 'Informalidade',
    short: 'Inform.',
    title: 'Informalidade x voto',
    noun: 'a informalidade',
    indicator: 'Taxa de informalidade (2º trimestre)',
    unit: '% dos ocupados',
    axisTitle: 'Ocupados na informalidade, 2º trimestre (%)',
    axisShort: 'taxa de informalidade',
    tooltip: 'Informalidade',
    format: (v) => `${fmt1(v)}%`,
    step: 5,
    bigStep: 10,
    ramp: LABOR_RAMP,
    accent: '#4cc3ab',
    more: 'mais informais',
    less: 'mais formais',
    groups: ['Mais formais', 'Intermediários', 'Mais informais'],
  },
  formalJobs: {
    key: 'formalJobs',
    label: 'Emprego com carteira',
    short: 'Carteira',
    title: 'Emprego com carteira x voto',
    noun: 'o crescimento do emprego com carteira',
    indicator: 'Variação do emprego com carteira em um ano',
    unit: 'variação em 12 meses',
    axisTitle: 'Variação do emprego com carteira, 2º tri 2025 → 2026 (%)',
    axisShort: 'variação do emprego com carteira',
    tooltip: 'Emprego c/ carteira',
    format: (v) => signed(v, '%'),
    step: 2,
    bigStep: 5,
    ramp: LABOR_RAMP,
    accent: '#4cc3ab',
    more: 'onde o emprego com carteira cresceu mais',
    less: 'onde ele cresceu menos',
    groups: ['Cresceu menos', 'Intermediários', 'Cresceu mais'],
  },
  unemploymentChange: {
    key: 'unemploymentChange',
    label: 'Variação do desemprego',
    short: 'Δ Desemp.',
    title: 'Variação do desemprego x voto',
    noun: 'a variação do desemprego',
    indicator: 'Variação do desemprego em um ano',
    unit: 'pontos percentuais',
    axisTitle: 'Variação do desemprego, 2º tri 2025 → 2026 (p.p.)',
    axisShort: 'variação do desemprego',
    tooltip: 'Δ desemprego',
    format: (v) => signed(v, ' p.p.'),
    step: 0.5,
    bigStep: 1,
    ramp: MOMENTUM_RAMP,
    accent: '#f2b742',
    more: 'onde o desemprego subiu',
    less: 'onde ele caiu mais',
    groups: ['Caiu mais', 'Intermediários', 'Caiu menos ou subiu'],
  },
  incomeGrowth: {
    key: 'incomeGrowth',
    label: 'Crescimento da renda',
    short: 'Δ Renda',
    title: 'Crescimento da renda x voto',
    noun: 'o crescimento da renda',
    indicator: 'Crescimento real da renda per capita',
    unit: 'variação real em um ano',
    axisTitle: 'Crescimento real da renda per capita, 2024 → 2025 (%)',
    axisShort: 'crescimento da renda',
    tooltip: 'Δ renda',
    format: (v) => signed(v, '%'),
    step: 5,
    bigStep: 10,
    ramp: MOMENTUM_RAMP,
    accent: '#f2b742',
    more: 'onde a renda cresceu mais',
    less: 'onde ela cresceu menos',
    groups: ['Cresceu menos', 'Intermediários', 'Cresceu mais'],
  },
  gdpGrowth: {
    key: 'gdpGrowth',
    label: 'Crescimento do PIB',
    short: 'Δ PIB',
    title: 'Crescimento do PIB x voto',
    noun: 'o crescimento do PIB',
    indicator: 'Crescimento real do PIB',
    unit: 'variação real no ano',
    axisTitle: 'Crescimento real do PIB do estado em 2023 (%)',
    axisShort: 'crescimento do PIB',
    tooltip: 'Δ PIB',
    format: (v) => signed(v, '%'),
    step: 2,
    bigStep: 5,
    ramp: MOMENTUM_RAMP,
    accent: '#f2b742',
    more: 'onde o PIB cresceu mais',
    less: 'onde ele cresceu menos',
    groups: ['Cresceu menos', 'Intermediários', 'Cresceu mais'],
  },
  agriculture: {
    key: 'agriculture',
    label: 'Peso do agro',
    short: 'Agro',
    title: 'Peso do agro x voto',
    noun: 'o peso da agropecuária',
    indicator: 'Agropecuária no valor adicionado',
    unit: '% da economia do estado',
    axisTitle: 'Participação da agropecuária no valor adicionado (%)',
    axisShort: '% da agropecuária',
    tooltip: 'Agropecuária',
    format: (v) => `${fmt1(v)}%`,
    step: 5,
    bigStep: 10,
    ramp: AGRO_RAMP,
    accent: '#9cc25a',
    more: 'mais agrícolas',
    less: 'menos agrícolas',
    groups: ['Menos agrícolas', 'Intermediários', 'Mais agrícolas'],
  },
};

export const FACTORS: Record<FactorKey, FactorConfig> = {
  ...SOCIAL_FACTORS,
  ...ECONOMIC_FACTORS,
};

/** A page built on the factor analysis: which indicators, texts and data. */
export interface FactorSet {
  id: 'social' | 'economy';
  endpoint: string;
  order: FactorKey[];
  /** picker groups (label → keys); a single group shows a plain switch */
  groups: { label: string; keys: FactorKey[] }[];
  defaultKey: FactorKey;
  /** control variable for the partial correlation of a given factor */
  control: (key: FactorKey) => FactorKey;
  eyebrow: string;
  titleTop: string;
  titleBottom: string;
  subtitle: string;
  comparisonTitle: string;
  noun: string; // "fator", "indicador"
}

export const SOCIAL_SET: FactorSet = {
  id: 'social',
  endpoint: '/api/factors',
  order: ['income', 'violence', 'urbanization', 'education'],
  groups: [
    {
      label: 'Fator',
      keys: ['income', 'violence', 'urbanization', 'education'],
    },
  ],
  defaultKey: 'income',
  control: (key) => (key === 'income' ? 'education' : 'income'),
  eyebrow: 'Renda · Violência · Urbanização · Escolaridade',
  titleTop: 'Fatores',
  titleBottom: 'x voto',
  subtitle:
    'Quatro características dos estados lado a lado com o voto para presidente — e o que cada uma diz além da renda.',
  comparisonTitle: 'Qual fator pesa mais?',
  noun: 'fator',
};

export const ECONOMY_SET: FactorSet = {
  id: 'economy',
  endpoint: '/api/economy',
  order: [
    'gdpPerCapita',
    'gini',
    'poverty',
    'unemployment',
    'informality',
    'formalJobs',
    'unemploymentChange',
    'incomeGrowth',
    'gdpGrowth',
    'agriculture',
  ],
  groups: [
    {
      label: 'Riqueza e desigualdade',
      keys: ['gdpPerCapita', 'gini', 'poverty'],
    },
    {
      label: 'Trabalho',
      keys: ['unemployment', 'informality', 'formalJobs'],
    },
    {
      label: 'Momento econômico',
      keys: ['unemploymentChange', 'incomeGrowth', 'gdpGrowth'],
    },
    { label: 'Estrutura', keys: ['agriculture'] },
  ],
  defaultKey: 'gdpPerCapita',
  control: () => 'income',
  eyebrow: 'Riqueza · Trabalho · Momento · Estrutura',
  titleTop: 'Cenário econômico',
  titleBottom: 'x voto',
  subtitle:
    'Dez indicadores econômicos dos estados lado a lado com o voto para presidente — e o que cada um diz além da renda.',
  comparisonTitle: 'Qual indicador pesa mais?',
  noun: 'indicador',
};

export const FACTOR_SETS = { social: SOCIAL_SET, economy: ECONOMY_SET };
export type FactorSetId = keyof typeof FACTOR_SETS;

/** Kept for the social page links (?fator=...). */
export const FACTOR_ORDER = SOCIAL_SET.order;

export function isFactorKey(v: unknown): v is FactorKey {
  return typeof v === 'string' && v in FACTORS;
}

export function isFactorIn(set: FactorSet, v: unknown): v is FactorKey {
  return isFactorKey(v) && set.order.includes(v);
}

export function rampColor(ramp: string[], t: number) {
  const k = Math.max(0, Math.min(0.9999, t));
  return ramp[Math.floor(k * ramp.length)];
}
