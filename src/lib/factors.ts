import { incomeRamp, violenceRamp } from './colors';
import { fmtBRL } from './stats';
import type { FactorKey } from './types';

/** How each factor is labelled, formatted and colored in the UI (texts in Portuguese). */
export interface FactorConfig {
  key: FactorKey;
  label: string; // tab label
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

export const FACTORS: Record<FactorKey, FactorConfig> = {
  income: {
    key: 'income',
    label: 'Renda',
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

export const FACTOR_ORDER: FactorKey[] = [
  'income',
  'violence',
  'urbanization',
  'education',
];

export function isFactorKey(v: unknown): v is FactorKey {
  return typeof v === 'string' && v in FACTORS;
}

export function rampColor(ramp: string[], t: number) {
  const k = Math.max(0, Math.min(0.9999, t));
  return ramp[Math.floor(k * ramp.length)];
}
