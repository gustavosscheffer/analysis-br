'use client';

import { useEffect, useMemo, useState } from 'react';
import BrazilMap from './BrazilMap';
import IncomeVoteScatter, { type ScatterPoint } from './IncomeVoteScatter';
import SegmentedControl from './SegmentedControl';
import StatePanel from './StatePanel';
import StatesTable from './StatesTable';
import { useElection, useIncome, useNeutral } from '@/hooks/useAnalysisData';
import {
  buildStateRows,
  nationalCandidatesOf,
  type StateRow,
} from '@/lib/analysis';
import {
  incomeColor,
  incomeRamp,
  mix,
  NEUTRAL_DARK,
  partyColor,
} from '@/lib/colors';
import { fmtBRL, fmtPct } from '@/lib/stats';
import type { CandidateResult, IncomeResponse, Round } from '@/lib/types';

type MapMode = 'result' | 'income';

export default function Dashboard() {
  const [round, setRound] = useState<Round>(2);
  const [mode, setMode] = useState<MapMode>('result');
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null); // candidate number on the Y axis
  const neutral = useNeutral();
  const isDark = neutral === NEUTRAL_DARK;

  const electionState = useElection(round);
  const incomeState = useIncome();
  const election = electionState.data;
  const income = incomeState.data;
  const loading = electionState.loading;
  const error = electionState.error ?? incomeState.error;

  // ---------- derived data ----------
  const nationalCandidates: CandidateResult[] = useMemo(
    () => nationalCandidatesOf(election),
    [election],
  );

  const partyOrder = useMemo(
    () => nationalCandidates.map((c) => c.party),
    [nationalCandidates],
  );
  const color = (party: string) => partyColor(party, partyOrder);

  const rows: StateRow[] = useMemo(
    () => buildStateRows(election, income),
    [election, income],
  );

  const rowByState = useMemo(
    () => new Map(rows.map((r) => [r.code, r])),
    [rows],
  );

  // income rank in [0, 1] — quantile-like scale, so DF doesn't flatten everyone else
  const incomeRank = useMemo(() => {
    const ordered = rows
      .filter((r) => r.income !== null)
      .sort((a, b) => a.income! - b.income!);
    return new Map(
      ordered.map((r, i) => [
        r.code,
        ordered.length > 1 ? i / (ordered.length - 1) : 0,
      ]),
    );
  }, [rows]);

  const focusCandidate =
    nationalCandidates.find((c) => c.number === focus) ??
    nationalCandidates[0] ??
    null;
  // when switching rounds, keep the focus only if the candidate is still in the race
  useEffect(() => {
    if (focus && !nationalCandidates.some((c) => c.number === focus))
      setFocus(null);
  }, [nationalCandidates, focus]);

  const fill = (state: string) => {
    const row = rowByState.get(state);
    if (!row) return neutral;
    if (mode === 'income')
      return row.income !== null
        ? incomeColor(incomeRank.get(state) ?? 0, isDark)
        : neutral;
    if (!row.winner) return neutral;
    const [base, span] = round === 2 ? [50, 25] : [30, 40];
    const t =
      0.3 + 0.7 * Math.max(0, Math.min(1, (row.winner.pct - base) / span));
    return mix(color(row.winner.party), neutral, t);
  };

  const points: ScatterPoint[] = useMemo(() => {
    if (!focusCandidate) return [];
    return rows
      .filter((r) => r.income !== null && r.result)
      .map((r) => ({
        state: r.code,
        name: r.name,
        x: r.income!,
        y:
          r.result!.candidates.find((c) => c.number === focusCandidate.number)
            ?.pct ?? 0,
        color: r.winner ? partyColor(r.winner.party, partyOrder) : neutral,
      }));
  }, [rows, focusCandidate, partyOrder, neutral]);

  const leaders = nationalCandidates.slice(0, round === 2 ? 2 : 4);
  const selectedRow = selected ? (rowByState.get(selected) ?? null) : null;

  return (
    <main className='mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12'>
      {/* ---------- header ---------- */}
      <section className='mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
        <div>
          <p className='text-xs font-semibold uppercase tracking-widest text-accent'>
            Eleições 2026 · Presidente
          </p>
          <h1 className='mt-1 text-3xl font-bold tracking-tight sm:text-4xl'>
            Voto x Renda nos estados
          </h1>
          <p className='mt-2 max-w-2xl text-ink-2'>
            Como cada estado votou para presidente, lado a lado com a renda
            domiciliar per capita. Clique em um estado no mapa ou no gráfico
            para ver os detalhes.
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <SegmentedControl
            label='Turno'
            value={String(round)}
            options={[
              { value: '1', label: '1º turno' },
              { value: '2', label: '2º turno' },
            ]}
            onChange={(v) => setRound(Number(v) as Round)}
          />
          <SegmentedControl
            label='Colorir mapa por'
            value={mode}
            options={[
              { value: 'result', label: 'Resultado' },
              { value: 'income', label: 'Renda' },
            ]}
            onChange={(v) => setMode(v as MapMode)}
          />
        </div>
      </section>

      {error && (
        <div
          role='alert'
          className='mb-6 rounded-lg border border-line bg-surface p-4 text-sm'
        >
          <strong>Não foi possível carregar o resultado do TSE.</strong>{' '}
          <span className='text-ink-2'>{error}</span>
        </div>
      )}
      {election && election.errors.length > 0 && (
        <p className='mb-6 text-sm text-ink-2'>
          Sem dados para:{' '}
          {election.errors.map((e) => e.area.toUpperCase()).join(', ')}.
        </p>
      )}

      {/* ---------- national scoreboard ---------- */}
      {leaders.length > 0 && (
        <section
          aria-label='Resultado nacional'
          className='mb-6 grid grid-cols-2 gap-3 md:grid-cols-4'
        >
          {leaders.map((c) => (
            <div
              key={c.number}
              className='rounded-xl border border-line bg-surface p-4'
            >
              <div className='flex items-center gap-2'>
                <span
                  className='h-3 w-3 rounded-full'
                  style={{ background: color(c.party) }}
                  aria-hidden
                />
                <span className='truncate text-sm font-medium'>{c.name}</span>
                <span className='text-xs text-ink-3'>{c.party}</span>
              </div>
              <p className='mt-2 text-3xl font-semibold tracking-tight'>
                {fmtPct(c.pct, 2)}
              </p>
              <p className='text-xs text-ink-3'>
                {c.votes.toLocaleString('pt-BR')} votos · Brasil
              </p>
            </div>
          ))}
        </section>
      )}

      {/* ---------- map + panel ---------- */}
      <section className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]'>
        <div className='rounded-2xl border border-line bg-surface p-4 sm:p-6'>
          <div className={loading ? 'animate-pulse opacity-60' : ''}>
            <BrazilMap
              fill={fill}
              selected={selected}
              onSelect={setSelected}
              tooltip={(state) => (
                <StateTooltip row={rowByState.get(state)} color={color} />
              )}
            />
          </div>
          <MapLegend
            mode={mode}
            round={round}
            candidates={leaders}
            color={color}
            income={income}
            neutral={neutral}
            isDark={isDark}
          />
        </div>

        <StatePanel
          row={selectedRow}
          national={election?.national ?? null}
          nationalIncome={income?.national ?? null}
          color={color}
        />
      </section>

      {/* ---------- scatter ---------- */}
      <section className='mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-6'>
        <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
          <h2 className='text-lg font-semibold'>Renda per capita x voto</h2>
          {nationalCandidates.length > 1 && (
            <div
              className='flex flex-wrap gap-2'
              role='radiogroup'
              aria-label='Candidato no eixo Y'
            >
              {nationalCandidates.slice(0, 6).map((c) => {
                const active = c.number === focusCandidate?.number;
                return (
                  <button
                    key={c.number}
                    role='radio'
                    aria-checked={active}
                    onClick={() => setFocus(c.number)}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition ${
                      active
                        ? 'border-ink bg-ink text-surface'
                        : 'border-line text-ink-2 hover:border-ink-3'
                    }`}
                  >
                    <span
                      className='h-2.5 w-2.5 rounded-full'
                      style={{ background: color(c.party) }}
                      aria-hidden
                    />
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <IncomeVoteScatter
          points={points}
          candidate={focusCandidate?.name ?? ''}
          selected={selected}
          onSelect={setSelected}
        />
        <p className='mt-2 text-xs text-ink-3'>
          Cor do ponto = vencedor no estado. Linha tracejada = tendência linear.
          Correlação não implica causalidade: renda é só uma das muitas
          variáveis que se relacionam com o voto.
        </p>
      </section>

      {/* ---------- table ---------- */}
      <section className='mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-6'>
        <h2 className='mb-4 text-lg font-semibold'>Todos os estados</h2>
        <StatesTable
          rows={rows}
          candidates={leaders}
          color={color}
          selected={selected}
          onSelect={setSelected}
        />
      </section>

      {/* ---------- sources ---------- */}
      <footer className='mt-10 space-y-1 text-xs text-ink-3'>
        <p>
          Votos:{' '}
          <a
            className='underline hover:text-ink'
            href='https://resultados.tse.jus.br/oficial/app/index.html'
            target='_blank'
            rel='noreferrer'
          >
            TSE — Portal de Resultados
          </a>{' '}
          (eleição {election?.electionCode ?? '—'}
          {election?.updatedAt
            ? `, atualizado em ${new Date(election.updatedAt).toLocaleString('pt-BR')}`
            : ''}
          ). Percentuais sobre votos válidos.
        </p>
        {income && (
          <p>
            Renda:{' '}
            <a
              className='underline hover:text-ink'
              href={income.source.url}
              target='_blank'
              rel='noreferrer'
            >
              {income.source.name}
            </a>
            . {income.notes.join(' ')}
          </p>
        )}
        <p>Mapa: @svg-maps/brazil (CC BY 4.0).</p>
      </footer>
    </main>
  );
}

// ---------- small subcomponents ----------

function StateTooltip({
  row,
  color,
}: {
  row?: StateRow;
  color: (party: string) => string;
}) {
  if (!row) return null;
  return (
    <div>
      <p className='font-semibold'>{row.name}</p>
      <p className='mb-2 text-xs text-ink-3'>
        Renda per capita:{' '}
        {row.income !== null ? fmtBRL.format(row.income) : '—'}
      </p>
      {row.result?.candidates.slice(0, 3).map((c) => (
        <div
          key={c.number}
          className='flex items-center justify-between gap-2 text-xs'
        >
          <span className='flex items-center gap-1.5 truncate'>
            <span
              className='h-2 w-2 shrink-0 rounded-full'
              style={{ background: color(c.party) }}
              aria-hidden
            />
            {c.name}
          </span>
          <span className='font-medium'>{fmtPct(c.pct)}</span>
        </div>
      )) ?? <p className='text-xs text-ink-3'>Sem resultado.</p>}
    </div>
  );
}

function MapLegend({
  mode,
  round,
  candidates,
  color,
  income,
  neutral,
  isDark,
}: {
  mode: MapMode;
  round: Round;
  candidates: CandidateResult[];
  color: (party: string) => string;
  income: IncomeResponse | null;
  neutral: string;
  isDark: boolean;
}) {
  if (mode === 'income') {
    const values = income?.states.map((s) => s.value) ?? [];
    return (
      <div className='mt-4'>
        <p className='mb-1 text-xs text-ink-3'>
          Renda per capita (posição entre os estados)
        </p>
        <div className='flex h-2.5 max-w-xs overflow-hidden rounded-full'>
          {incomeRamp(isDark).map((c) => (
            <span key={c} className='flex-1' style={{ background: c }} />
          ))}
        </div>
        <div className='flex max-w-xs justify-between text-xs text-ink-3'>
          <span>{values.length ? fmtBRL.format(Math.min(...values)) : ''}</span>
          <span>{values.length ? fmtBRL.format(Math.max(...values)) : ''}</span>
        </div>
      </div>
    );
  }
  const [low, high] = round === 2 ? ['50%', '75%+'] : ['30%', '70%+'];
  return (
    <div className='mt-4 flex flex-wrap items-end gap-x-6 gap-y-3'>
      {candidates.map((c) => (
        <div key={c.number}>
          <p className='mb-1 text-xs text-ink-2'>{c.name}</p>
          <div className='flex h-2.5 w-28 overflow-hidden rounded-full'>
            {[0.3, 0.475, 0.65, 0.825, 1].map((t) => (
              <span
                key={t}
                className='flex-1'
                style={{ background: mix(color(c.party), neutral, t) }}
              />
            ))}
          </div>
          <div className='flex w-28 justify-between text-[10px] text-ink-3'>
            <span>{low}</span>
            <span>{high}</span>
          </div>
        </div>
      ))}
      <p className='text-xs text-ink-3'>
        Intensidade = % de votos válidos do vencedor
      </p>
    </div>
  );
}
