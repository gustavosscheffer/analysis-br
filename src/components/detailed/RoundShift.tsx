'use client';

import { useMemo, useState } from 'react';
import {
  candidatePct,
  incomeTercileStats,
  transferSplit,
  type StateRow,
  type TransferSplit,
} from '@/lib/analysis';
import CandidateAvatar from '../CandidateAvatar';
import { fmtBRL, fmtPct } from '@/lib/stats';
import type { CandidateResult } from '@/lib/types';

interface Props {
  round1: StateRow[];
  round2: StateRow[];
  national1: CandidateResult[];
  national2: CandidateResult[];
  finalists: CandidateResult[]; // the two 2nd-round candidates
  color: (party: string) => string;
}

// Below this gap (in p.p.) between income groups we call the split "similar".
const SIMILAR_GAP = 3;

const fmtPP = (v: number) =>
  `${v >= 0 ? '+' : '−'}${Math.abs(v).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} p.p.`;

function pctOf(list: CandidateResult[], number: string) {
  return list.find((c) => c.number === number)?.pct ?? null;
}

interface Line {
  key: string;
  label: string;
  detail?: string;
  states?: string; // state codes in the group (income groups only)
  split: TransferSplit | null;
}

/** One row: label + 100% bar showing how the moving votes split between the finalists. */
function SplitRow({
  line,
  finalists,
  color,
  compact,
  emphasis,
}: {
  line: Line;
  finalists: CandidateResult[];
  color: (party: string) => string;
  compact?: boolean;
  emphasis?: boolean;
}) {
  const [a, b] = finalists;
  const s = line.split;
  return (
    <li
      className={`grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto] sm:items-center ${
        compact ? 'py-1.5' : 'py-2'
      }`}
    >
      <div className='min-w-0'>
        <p
          className={`truncate text-sm ${emphasis ? 'font-semibold' : 'font-medium'}`}
        >
          {line.label}
        </p>
        {line.detail && <p className='text-[11px] text-ink-3'>{line.detail}</p>}
        {line.states && <p className='text-[11px] text-ink-3'>{line.states}</p>}
      </div>

      {s && s.shareA !== null && s.shareB !== null ? (
        <div
          className={`flex gap-0.5 overflow-hidden rounded-md ${compact ? 'h-5' : 'h-7'}`}
          role='img'
          aria-label={`${a.name} ${fmtPct(s.shareA, 0)}, ${b.name} ${fmtPct(s.shareB, 0)}`}
        >
          {[
            { c: a, pct: s.shareA },
            { c: b, pct: s.shareB },
          ].map(({ c, pct }) => (
            <div
              key={c.number}
              className='flex items-center justify-center text-xs font-medium text-white transition-[width] duration-700 ease-out motion-reduce:transition-none'
              style={{ width: `${pct}%`, background: color(c.party) }}
            >
              {pct >= 12 ? fmtPct(pct, 0) : ''}
            </div>
          ))}
        </div>
      ) : (
        <p className='text-xs text-ink-3'>Sem dados dos dois turnos.</p>
      )}

      {s && (
        <p className='whitespace-nowrap text-xs text-ink-2 sm:text-right'>
          {a.name}{' '}
          <span className='font-medium text-ink'>{fmtPP(s.gainA)}</span>
          {' · '}
          {b.name}{' '}
          <span className='font-medium text-ink'>{fmtPP(s.gainB)}</span>
        </p>
      )}
    </li>
  );
}

export default function RoundShift({
  round1,
  round2,
  national1,
  national2,
  finalists,
  color,
}: Props) {
  const [showStates, setShowStates] = useState(false);
  const [a, b] = finalists;

  const data = useMemo(() => {
    // Brasil (reference)
    const na1 = pctOf(national1, a.number);
    const nb1 = pctOf(national1, b.number);
    const na2 = pctOf(national2, a.number);
    const nb2 = pctOf(national2, b.number);
    const brasil: Line = {
      key: 'br',
      label: 'Brasil',
      split:
        na1 !== null && nb1 !== null && na2 !== null && nb2 !== null
          ? transferSplit(na1, nb1, na2, nb2)
          : null,
    };

    // Income groups: same states in both rounds (income doesn't change)
    const t1 = incomeTercileStats(round1);
    const t2 = incomeTercileStats(round2);
    const groups: Line[] = t2.map((g2, i) => {
      const g1 = t1[i];
      const get = (m: Map<string, number>, n: string) => m.get(n) ?? 0;
      const split =
        g1.validVotes && g2.validVotes
          ? transferSplit(
              get(g1.shares, a.number),
              get(g1.shares, b.number),
              get(g2.shares, a.number),
              get(g2.shares, b.number),
            )
          : null;
      return {
        key: g2.key,
        label: g2.label,
        detail: split
          ? `Eliminados tinham ${fmtPct(split.eliminated, 0)} no 1º turno`
          : undefined,
        states: g2.states.map((st) => st.code.toUpperCase()).join(', '),
        split,
      };
    });

    // States, richest first
    const before = new Map(round1.map((r) => [r.code, r]));
    const states: Line[] = round2
      .filter((r) => r.income !== null)
      .sort((x, y) => y.income! - x.income!)
      .map((r) => {
        const r1 = before.get(r.code);
        const a1 = r1 ? candidatePct(r1, a.number) : null;
        const b1 = r1 ? candidatePct(r1, b.number) : null;
        const a2 = candidatePct(r, a.number);
        const b2 = candidatePct(r, b.number);
        return {
          key: r.code,
          label: r.name,
          detail: fmtBRL.format(r.income!),
          split:
            a1 !== null && b1 !== null && a2 !== null && b2 !== null
              ? transferSplit(a1, b1, a2, b2)
              : null,
        };
      });

    return { brasil, groups, states };
  }, [round1, round2, national1, national2, a, b]);

  // ---------- headline (computed from the data) ----------
  const low = data.groups[0]?.split;
  const high = data.groups[data.groups.length - 1]?.split;
  let headline: React.ReactNode = null;
  if (low?.shareA != null && high?.shareA != null) {
    // talk about the finalist who did better among the richer states
    const aBetterHigh = high.shareA >= low.shareA;
    const who = aBetterHigh ? a : b;
    const hi = aBetterHigh ? high.shareA : high.shareB!;
    const lo = aBetterHigh ? low.shareA : low.shareB!;
    headline =
      Math.abs(hi - lo) < SIMILAR_GAP ? (
        <>
          A divisão dos votos que mudaram de candidato foi parecida em todas as
          faixas de renda: <strong>{who.name}</strong> ficou com cerca de{' '}
          <strong>{fmtPct((hi + lo) / 2, 0)}</strong>.
        </>
      ) : (
        <>
          Nos estados de renda mais alta, <strong>{who.name}</strong> ficou com{' '}
          <strong>{fmtPct(hi, 0)}</strong> dos votos que mudaram de candidato;
          nos de renda mais baixa, com <strong>{fmtPct(lo, 0)}</strong>.
        </>
      );
  }

  return (
    <div>
      {headline && (
        <p className='mb-6 rounded-xl border border-line bg-neutral/50 p-4 text-base leading-relaxed text-ink'>
          {headline}
        </p>
      )}

      <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
        <h3 className='text-sm font-medium text-ink-2'>
          Para quem foram os votos dos candidatos eliminados
        </h3>
        <ul className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2'>
          {finalists.map((c) => (
            <li key={c.number} className='flex items-center gap-2'>
              <CandidateAvatar
                name={c.name}
                photoId={c.photoId}
                round={2}
                color={color(c.party)}
                size={22}
              />
              ficou com {c.name}
            </li>
          ))}
        </ul>
      </div>

      <ul className='divide-y divide-line'>
        <SplitRow
          line={data.brasil}
          finalists={finalists}
          color={color}
          emphasis
        />
        {data.groups.map((g) => (
          <SplitRow key={g.key} line={g} finalists={finalists} color={color} />
        ))}
      </ul>

      <button
        type='button'
        onClick={() => setShowStates((v) => !v)}
        aria-expanded={showStates}
        className='mt-4 rounded-lg border border-line px-3 py-1.5 text-sm text-ink-2 transition hover:border-ink-3 hover:text-ink'
      >
        {showStates
          ? 'Ocultar estados'
          : `Ver todos os estados (${data.states.length})`}
      </button>

      {showStates && (
        <div className='mt-4'>
          <p className='mb-2 text-xs text-ink-3'>
            Ordenados da maior para a menor renda per capita.
          </p>
          <ul className='divide-y divide-line'>
            <SplitRow
              line={data.brasil}
              finalists={finalists}
              color={color}
              compact
              emphasis
            />
            {data.states.map((s) => (
              <SplitRow
                key={s.key}
                line={s}
                finalists={finalists}
                color={color}
                compact
              />
            ))}
          </ul>
        </div>
      )}

      <p className='mt-4 text-xs text-ink-3'>
        Como ler: a barra divide o crescimento dos dois finalistas entre o 1º e
        o 2º turno (em pontos percentuais dos votos válidos). É uma estimativa:
        nem todo eleitor de um candidato eliminado vai para um finalista — parte
        se abstém ou anula, e o comparecimento muda entre os turnos.
      </p>
    </div>
  );
}
