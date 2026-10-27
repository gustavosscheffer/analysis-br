import { ECONOMY } from './economy';
import { EDUCATION } from './education';
import { INCOME } from './income';
import { SECURITY } from './security';
import type { FactorsResponse } from './types';
import { URBANIZATION } from './urbanization';

function incomeFactor() {
  return {
    key: 'income' as const,
    year: INCOME.year,
    national: INCOME.national,
    values: Object.fromEntries(INCOME.states.map((s) => [s.state, s.value])),
    source: INCOME.source,
    notes: INCOME.notes,
  };
}

/** Economic indicators served by /api/economy, plus income as the control variable. */
export function buildEconomy(): FactorsResponse {
  return { factors: [...ECONOMY, incomeFactor()] };
}

/** All state-level factors served by /api/factors (plain data, no formatting). */
export function buildFactors(): FactorsResponse {
  return {
    factors: [
      incomeFactor(),
      {
        key: 'violence',
        year: SECURITY.year,
        national: SECURITY.national,
        values: Object.fromEntries(
          SECURITY.states.map((s) => [s.state, s.value]),
        ),
        previous: {
          year: SECURITY.previousYear,
          national: SECURITY.nationalPrevious,
          values: Object.fromEntries(
            SECURITY.states.map((s) => [s.state, s.previous]),
          ),
        },
        source: SECURITY.source,
        notes: SECURITY.notes,
      },
      {
        key: 'urbanization',
        year: URBANIZATION.year,
        national: URBANIZATION.national,
        values: URBANIZATION.values,
        source: URBANIZATION.source,
        notes: URBANIZATION.notes,
      },
      {
        key: 'education',
        year: EDUCATION.year,
        national: EDUCATION.national,
        values: EDUCATION.values,
        source: EDUCATION.source,
        notes: EDUCATION.notes,
      },
    ],
  };
}
