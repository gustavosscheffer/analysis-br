/**
 * Color follows the party (the entity), never its rank:
 * switching rounds does not repaint candidates who stay in the race.
 */
const BY_PARTY: Record<string, string> = {
  PT: '#e34948', // red
  PL: '#2a78d6', // blue
};

// Fixed categorical order for any other party (validated for color blindness)
const ORDER = [
  '#eb6834',
  '#1baf7a',
  '#eda100',
  '#e87ba4',
  '#008300',
  '#6250d6',
];
const OTHER = '#8a8984';
export const OTHER_COLOR = OTHER; // "Outros" bucket in stacked bars

export function partyColor(party: string, partyOrder: string[]): string {
  const p = party.toUpperCase();
  if (BY_PARTY[p]) return BY_PARTY[p];
  const rest = partyOrder.filter((x) => !BY_PARTY[x.toUpperCase()]);
  const i = rest.indexOf(party);
  return i >= 0 && i < ORDER.length ? ORDER[i] : OTHER;
}

export const NEUTRAL = '#f0efec';
export const NEUTRAL_DARK = '#383835';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mixes `color` into `base` (t=0 → base, t=1 → color). */
export function mix(color: string, base: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const a = hexToRgb(base);
  const b = hexToRgb(color);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Sequential ramp (single hue, light → dark) for income. */
const INCOME_RAMP = [
  '#e6e3fa',
  '#c3bcf2',
  '#9a8fe6',
  '#7a6bdc',
  '#6250d6',
  '#4a3aa8',
  '#33277a',
];

// In dark mode the ramp flips: the lowest value sits closest to the dark surface.
const INCOME_RAMP_DARK = [
  '#2b2450',
  '#3c3275',
  '#51439f',
  '#6a5ac8',
  '#8a7de0',
  '#ada3ec',
  '#d3cdf6',
];

export function incomeRamp(dark: boolean) {
  return dark ? INCOME_RAMP_DARK : INCOME_RAMP;
}

export function incomeColor(t: number, dark = false): string {
  const ramp = incomeRamp(dark);
  const k = Math.max(0, Math.min(0.9999, t));
  return ramp[Math.floor(k * ramp.length)];
}

/**
 * Sequential amber ramp for violence (dark → bright = low → high on the dark canvas).
 * Amber keeps it clear of the party reds and blues.
 */
const VIOLENCE_RAMP = [
  '#3a2a06',
  '#5c420a',
  '#86600d',
  '#b07f10',
  '#d99c12',
  '#f2b742',
  '#f8d488',
];

export function violenceRamp() {
  return VIOLENCE_RAMP;
}

export function violenceColor(t: number): string {
  const k = Math.max(0, Math.min(0.9999, t));
  return VIOLENCE_RAMP[Math.floor(k * VIOLENCE_RAMP.length)];
}
