'use client';

import { useEffect, useMemo, useState } from 'react';
import BrazilMap from '../BrazilMap';
import CandidateAvatar from '../CandidateAvatar';
import CandidateScoreCard from '../CandidateScoreCard';
import IncomeVoteScatter, {
  type ScatterPoint,
  type XAxisConfig,
} from '../IncomeVoteScatter';
import PartyBadge from '../PartyBadge';
import Reveal from '../Reveal';
import SegmentedControl from '../SegmentedControl';
import GroupShareBars from '../detailed/GroupShareBars';
import FactorComparison, { type FactorCorrelation } from './FactorComparison';
import {
  useElection,
  useFactorSet,
  useIncome,
  useNeutral,
} from '@/hooks/useAnalysisData';
import {
  buildStateRows,
  candidatePct,
  groupStats,
  nationalCandidatesOf,
  splitIntoIncomeTerciles,
  type GroupStats,
  type StateRow,
} from '@/lib/analysis';
import { mix, partyColor } from '@/lib/colors';
import {
  FACTOR_SETS,
  FACTORS,
  rampColor,
  type FactorSet,
  type FactorSetId,
} from '@/lib/factors';
import {
  correlationPValue,
  describeCorrelation,
  fmtPct,
  linearRegression,
  partialCorrelation,
} from '@/lib/stats';
import type {
  CandidateResult,
  FactorData,
  FactorKey,
  Round,
} from '@/lib/types';

type MapMode = 'factor' | 'result';

const fmtR = (r: number) => r.toFixed(2).replace('.', ',').replace('-', '−');

function strength(r: number) {
  const a = Math.abs(r);
  return a >= 0.7
    ? 'forte'
    : a >= 0.4
      ? 'moderada'
      : a >= 0.2
        ? 'fraca'
        : 'desprezível';
}

function chance(p: number) {
  if (p < 0.001) return 'menos de 0,1%';
  if (p < 0.01) return 'menos de 1%';
  return `cerca de ${Math.round(p * 100)}%`;
}

function Correlation({
  label,
  r,
  hint,
}: {
  label: string;
  r: number | null;
  hint: string;
}) {
  return (
    <div className='rounded-2xl border border-line bg-white/[0.02] p-4'>
      <p className='text-xs text-ink-3'>{label}</p>
      <p className='display mt-2 text-4xl tabular-nums'>
        {r !== null ? fmtR(r) : '—'}
      </p>
      <p className='mt-1 text-xs text-ink-2'>
        {r !== null ? describeCorrelation(r) : 'Sem dados suficientes'}
      </p>
      <p className='mt-3 text-[11px] leading-relaxed text-ink-3'>{hint}</p>
    </div>
  );
}

export default function FactorAnalysis({
  setId = 'social',
  initialFactor,
}: {
  setId?: FactorSetId;
  initialFactor?: FactorKey;
}) {
  const set = FACTOR_SETS[setId];
  const order = set.order;
  const [factor, setFactor] = useState<FactorKey>(
    initialFactor ?? set.defaultKey,
  );
  const [round, setRound] = useState<Round>(2);
  const [mode, setMode] = useState<MapMode>('factor');
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const neutral = useNeutral();

  // keep ?fator= in the URL so a factor can be linked directly
  useEffect(() => {
    const url = new URL(window.location.href);
    if (factor === set.defaultKey) url.searchParams.delete('fator');
    else url.searchParams.set('fator', factor);
    window.history.replaceState(null, '', url);
  }, [factor, set.defaultKey]);

  const electionState = useElection(round);
  const incomeState = useIncome();
  const factorsState = useFactorSet(set.endpoint);
  const election = electionState.data;
  const error = electionState.error ?? incomeState.error ?? factorsState.error;

  const cfg = FACTORS[factor];
  // control variable for the partial correlation (income, unless the factor is income)
  const control: FactorKey = set.control(factor);

  const data = useMemo(() => {
    const m = new Map<FactorKey, FactorData>();
    for (const f of factorsState.data?.factors ?? []) m.set(f.key, f);
    return m;
  }, [factorsState.data]);
  const valueOf = (key: FactorKey, code: string) =>
    data.get(key)?.values[code] ?? null;
  const current = data.get(factor);

  const candidates = useMemo(() => nationalCandidatesOf(election), [election]);
  const partyOrder = useMemo(
    () => candidates.map((c) => c.party),
    [candidates],
  );
  const color = (party: string) => partyColor(party, partyOrder);
  const rows = useMemo(
    () => buildStateRows(election, incomeState.data),
    [election, incomeState.data],
  );
  const rowByState = useMemo(
    () => new Map(rows.map((r) => [r.code, r])),
    [rows],
  );

  const focusCandidate =
    candidates.find((c) => c.number === focus) ?? candidates[0] ?? null;
  useEffect(() => {
    if (focus && !candidates.some((c) => c.number === focus)) setFocus(null);
  }, [candidates, focus]);

  // rank of each state for the current factor, in [0, 1]
  const rank = useMemo(() => {
    const entries = Object.entries(current?.values ?? {}).sort(
      (a, b) => a[1] - b[1],
    );
    return new Map(
      entries.map(([code], i) => [
        code,
        entries.length > 1 ? i / (entries.length - 1) : 0,
      ]),
    );
  }, [current]);

  const fill = (code: string) => {
    if (mode === 'factor')
      return rank.has(code) ? rampColor(cfg.ramp, rank.get(code)!) : neutral;
    const row = rowByState.get(code);
    if (!row?.winner) return neutral;
    const [base, span] = round === 2 ? [50, 25] : [30, 40];
    const t =
      0.4 + 0.6 * Math.max(0, Math.min(1, (row.winner.pct - base) / span));
    return mix(color(row.winner.party), neutral, t);
  };

  const xAxis: XAxisConfig = {
    title: `${cfg.axisTitle}${current ? ` (${current.year})` : ''}`,
    short: cfg.axisShort,
    tooltip: cfg.tooltip,
    format: cfg.format,
    step: cfg.step,
    bigStep: cfg.bigStep,
  };

  const points: ScatterPoint[] = useMemo(() => {
    if (!focusCandidate) return [];
    return rows
      .filter((r) => valueOf(factor, r.code) !== null && r.result)
      .map((r) => ({
        state: r.code,
        name: r.name,
        x: valueOf(factor, r.code)!,
        y: candidatePct(r, focusCandidate.number) ?? 0,
        color: r.winner ? partyColor(r.winner.party, partyOrder) : neutral,
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, focusCandidate, partyOrder, neutral, data, factor]);

  // ---------- correlations ----------
  const stats = useMemo(() => {
    if (!focusCandidate || !data.size) return null;
    const needed = [...new Set<FactorKey>([...order, 'income', control])];
    const usable = rows.filter(
      (r) =>
        candidatePct(r, focusCandidate.number) !== null &&
        needed.every((k) => valueOf(k, r.code) !== null),
    );
    const vote = usable.map((r) => candidatePct(r, focusCandidate.number)!);
    const series = Object.fromEntries(
      needed.map((k) => [k, usable.map((r) => valueOf(k, r.code)!)]),
    ) as Record<FactorKey, number[]>;

    const comparison: FactorCorrelation[] = order.map((k) => ({
      key: k,
      r: linearRegression(series[k], vote)?.r ?? null,
      partial:
        k === 'income'
          ? null
          : partialCorrelation(series[k], vote, series.income),
    }));
    const matrix = Object.fromEntries(
      order.map((a) => [
        a,
        Object.fromEntries(
          order.map((b) => [
            b,
            a === b ? 1 : (linearRegression(series[a], series[b])?.r ?? null),
          ]),
        ),
      ]),
    ) as Record<FactorKey, Record<FactorKey, number | null>>;

    return {
      n: usable.length,
      comparison,
      matrix,
      factorVote: linearRegression(series[factor], vote)?.r ?? null,
      controlVote: linearRegression(series[control], vote)?.r ?? null,
      factorControl:
        linearRegression(series[factor], series[control])?.r ?? null,
      partial: partialCorrelation(series[factor], vote, series[control]),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, focusCandidate, data, factor, control, order]);

  // ---------- groups (terciles of the current factor) ----------
  const groups = useMemo(() => {
    const split = splitIntoIncomeTerciles(rows, (r) => valueOf(factor, r.code));
    return cfg.groups.map((label, i) =>
      groupStats(['low', 'mid', 'high'][i], label, split[i]),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, data, factor]);

  const weighted = (g: GroupStats) => {
    let sum = 0;
    let w = 0;
    for (const s of g.states) {
      const v = valueOf(factor, s.code);
      const weight = s.result?.electorate ?? 0;
      if (v === null || !weight) continue;
      sum += v * weight;
      w += weight;
    }
    return w ? sum / w : null;
  };

  const leaders = candidates.slice(0, round === 2 ? 2 : 3);
  const selectedRow = selected ? (rowByState.get(selected) ?? null) : null;
  const controlCfg = FACTORS[control];

  // takeaway about the partial correlation
  let takeaway: string | null = null;
  if (stats?.factorVote != null && stats.partial != null && focusCandidate) {
    const raw = Math.abs(stats.factorVote);
    const part = Math.abs(stats.partial);
    const name = focusCandidate.name;
    const Noun = cfg.noun.charAt(0).toUpperCase() + cfg.noun.slice(1);
    if (raw < 0.2)
      takeaway = `${Noun} quase não se relaciona com o voto em ${name} entre os estados.`;
    else if (part < 0.2)
      takeaway = `${Noun} anda junto com ${controlCfg.noun}. Descontando ${controlCfg.noun}, a relação com o voto em ${name} praticamente desaparece.`;
    else if (part < raw - 0.15)
      takeaway = `Parte da relação entre ${cfg.noun} e o voto em ${name} vem de ${controlCfg.noun}, mas ela continua ${stats.partial > 0 ? 'positiva' : 'negativa'} mesmo descontando ${controlCfg.noun}.`;
    else
      takeaway = `A relação se mantém mesmo descontando ${controlCfg.noun}: estados ${cfg.more} votaram ${stats.partial > 0 ? 'mais' : 'menos'} em ${name}.`;
  }

  return (
    <main className='relative overflow-x-clip'>
      {/* ---------- hero ---------- */}
      <section className='relative mx-auto max-w-6xl px-4 pb-14 pt-20 text-center sm:px-6 sm:pt-28'>
        <div className='hero-glow' aria-hidden />
        <Reveal className='relative'>
          <span className='eyebrow'>
            <span
              className='h-1.5 w-1.5 rounded-full'
              style={{ background: cfg.accent }}
            />
            {set.eyebrow}
          </span>
          <h1 className='display mx-auto mt-6 max-w-4xl text-[44px] sm:text-7xl lg:text-[84px]'>
            {set.titleTop}
            <br />
            <span className='text-ink-3'>{set.titleBottom}</span>
          </h1>
          <p className='mx-auto mt-6 max-w-xl text-lg text-ink-2 sm:text-xl'>
            {set.subtitle}
          </p>
        </Reveal>
        <Reveal
          delay={150}
          className='relative mt-10 flex flex-col items-center gap-3'
        >
          {set.groups.length === 1 ? (
            <SegmentedControl
              label={set.groups[0].label}
              hideLabel
              value={factor}
              options={order.map((k) => ({
                value: k,
                label: FACTORS[k].label,
              }))}
              onChange={(v) => setFactor(v as FactorKey)}
            />
          ) : (
            <FactorPicker set={set} value={factor} onChange={setFactor} />
          )}
          <div className='flex flex-wrap justify-center gap-3'>
            <SegmentedControl
              label='Turno'
              hideLabel
              value={String(round)}
              options={[
                { value: '1', label: '1º turno' },
                { value: '2', label: '2º turno' },
              ]}
              onChange={(v) => setRound(Number(v) as Round)}
            />
            <SegmentedControl
              label='Colorir mapa por'
              hideLabel
              value={mode}
              options={[
                { value: 'factor', label: cfg.label },
                { value: 'result', label: 'Resultado' },
              ]}
              onChange={(v) => setMode(v as MapMode)}
            />
          </div>
        </Reveal>
      </section>

      <div className='mx-auto max-w-6xl px-4 sm:px-6'>
        {error && (
          <div role='alert' className='card mb-6 p-4 text-sm'>
            <strong>Não foi possível carregar os dados.</strong>{' '}
            <span className='text-ink-2'>{error}</span>
          </div>
        )}

        {/* ---------- national scoreboard ---------- */}
        {candidates.length > 0 && (
          <section
            aria-label='Resultado nacional'
            className={`mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 ${
              round === 1 ? 'lg:grid-cols-4' : ''
            }`}
          >
            {candidates.slice(0, round === 2 ? 2 : 4).map((c, i) => (
              <Reveal key={c.number} delay={i * 80}>
                <CandidateScoreCard
                  candidate={c}
                  round={round}
                  color={color(c.party)}
                  leader={i === 0}
                />
              </Reveal>
            ))}
          </section>
        )}

        {/* ---------- map + panel ---------- */}
        <Reveal>
          <section className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]'>
            <div className='card relative overflow-hidden p-4 sm:p-8'>
              <div
                className='pointer-events-none absolute inset-x-0 top-0 h-64 opacity-20'
                style={{
                  background: `radial-gradient(60% 100% at 50% 0%, ${cfg.accent}, transparent)`,
                }}
                aria-hidden
              />
              <div
                className={`relative ${electionState.loading ? 'animate-pulse opacity-60' : ''}`}
              >
                <BrazilMap
                  fill={fill}
                  selected={selected}
                  onSelect={setSelected}
                  tooltip={(code) => {
                    const row = rowByState.get(code);
                    if (!row) return null;
                    const v = valueOf(factor, code);
                    return (
                      <div>
                        <p className='font-semibold'>{row.name}</p>
                        <p className='mb-2 text-xs text-ink-3'>
                          {cfg.tooltip}: {v !== null ? cfg.format(v) : '—'}
                        </p>
                        {row.result?.candidates.slice(0, 2).map((c) => (
                          <div
                            key={c.number}
                            className='flex items-center justify-between gap-2 py-0.5 text-xs'
                          >
                            <span className='flex min-w-0 items-center gap-2'>
                              <CandidateAvatar
                                name={c.name}
                                photoId={c.photoId}
                                round={round}
                                color={color(c.party)}
                                size={20}
                              />
                              <span className='truncate'>{c.name}</span>
                            </span>
                            <span className='font-medium'>{fmtPct(c.pct)}</span>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
              </div>
              {mode === 'factor' && current && (
                <div className='relative mt-4'>
                  <p className='mb-1 text-xs text-ink-3'>
                    {cfg.indicator} ({current.year}) — posição entre os estados
                  </p>
                  <div className='flex h-2.5 max-w-xs overflow-hidden rounded-full'>
                    {cfg.ramp.map((c) => (
                      <span
                        key={c}
                        className='flex-1'
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                  <div className='flex max-w-xs justify-between text-xs text-ink-3'>
                    <span>
                      {cfg.format(Math.min(...Object.values(current.values)))}
                    </span>
                    <span>
                      {cfg.format(Math.max(...Object.values(current.values)))}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <FactorPanel
              row={selectedRow}
              factor={factor}
              order={order}
              data={data}
              national={election?.national?.candidates ?? candidates}
              round={round}
              color={color}
            />
          </section>
        </Reveal>

        {/* ---------- which factor matters most ---------- */}
        {stats && focusCandidate && (
          <Reveal>
            <section className='mt-24'>
              <div className='mb-8 text-center'>
                <h2 className='section-title text-3xl sm:text-5xl'>
                  {set.comparisonTitle}
                </h2>
                <p className='mx-auto mt-4 max-w-lg text-ink-2'>
                  A correlação de cada {set.noun} com o voto em{' '}
                  {focusCandidate.name}, e o que sobra dela depois de descontar
                  a renda. Clique num {set.noun} para explorá-lo.
                </p>
              </div>
              <div className='card p-5 sm:p-8'>
                <FactorComparison
                  candidate={focusCandidate.name}
                  rows={stats.comparison}
                  matrix={stats.matrix}
                  n={stats.n}
                  order={order}
                  noun={set.noun}
                  active={factor}
                  onSelect={setFactor}
                />
              </div>
            </section>
          </Reveal>
        )}

        {/* ---------- scatter + correlations ---------- */}
        <Reveal>
          <section className='mt-24'>
            <div className='mb-8 text-center'>
              <h2 className='section-title text-3xl sm:text-5xl'>
                {cfg.title}
              </h2>
              <p className='mx-auto mt-4 max-w-lg text-ink-2'>
                Cada ponto é um estado. Escolha um candidato para ver como o
                voto dele muda com {cfg.noun}.
              </p>
            </div>
            <div className='card p-4 sm:p-8'>
              {candidates.length > 1 && (
                <div
                  className='mb-6 flex flex-wrap justify-center gap-2'
                  role='radiogroup'
                  aria-label='Candidato no eixo Y'
                >
                  {candidates.slice(0, 6).map((c) => {
                    const active = c.number === focusCandidate?.number;
                    return (
                      <button
                        key={c.number}
                        role='radio'
                        aria-checked={active}
                        onClick={() => setFocus(c.number)}
                        className={`flex items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-[13px] font-medium transition-colors ${
                          active
                            ? 'border-white bg-white text-black'
                            : 'border-line text-ink-2 hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        <CandidateAvatar
                          name={c.name}
                          photoId={c.photoId}
                          round={round}
                          color={color(c.party)}
                          size={22}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {takeaway && (
                <p className='mb-6 rounded-xl border border-line bg-white/[0.03] p-4 text-base leading-relaxed'>
                  {takeaway}
                </p>
              )}

              <IncomeVoteScatter
                points={points}
                candidate={focusCandidate?.name ?? ''}
                selected={selected}
                onSelect={setSelected}
                xAxis={xAxis}
              />

              {stats && (
                <div className='mt-8 grid gap-3 sm:grid-cols-3'>
                  <Correlation
                    label={`${cfg.label} x voto`}
                    r={stats.factorVote}
                    hint={`Correlação simples entre ${cfg.noun} e o voto no candidato.`}
                  />
                  <Correlation
                    label={`${controlCfg.label} x voto`}
                    r={stats.controlVote}
                    hint={`A mesma conta usando ${controlCfg.noun}, para comparação.`}
                  />
                  <Correlation
                    label={`${cfg.label} x voto, descontada ${controlCfg.noun.replace(/^a /, 'a ')}`}
                    r={stats.partial}
                    hint={`Correlação parcial: o que sobra depois de tirar o efeito de ${controlCfg.noun}. ${cfg.label} e ${controlCfg.noun} têm r = ${stats.factorControl !== null ? fmtR(stats.factorControl) : '—'} entre si.`}
                  />
                </div>
              )}

              {stats && focusCandidate && (
                <HowToRead
                  name={focusCandidate.name}
                  factorLabel={cfg.label}
                  factorNoun={cfg.noun}
                  more={cfg.more}
                  less={cfg.less}
                  controlLabel={controlCfg.label}
                  controlNoun={controlCfg.noun}
                  controlMore={controlCfg.more}
                  factorVote={stats.factorVote}
                  controlVote={stats.controlVote}
                  factorControl={stats.factorControl}
                  partial={stats.partial}
                  n={stats.n}
                />
              )}
            </div>
          </section>
        </Reveal>

        {/* ---------- vote by tercile ---------- */}
        <Reveal>
          <section className='mt-24'>
            <div className='mb-8 text-center'>
              <h2 className='section-title text-3xl sm:text-5xl'>
                Voto por nível de {cfg.label.toLowerCase()}
              </h2>
              <p className='mx-auto mt-4 max-w-lg text-ink-2'>
                Os 27 estados divididos em três grupos de 9 (
                {cfg.groups[0].toLowerCase()} → {cfg.groups[2].toLowerCase()}).
                Soma dos votos válidos de cada grupo.
              </p>
            </div>
            <div className='card p-5 sm:p-8'>
              <GroupShareBars
                groups={groups}
                candidates={leaders}
                color={color}
                round={round}
                showStates
                metric={(g) => {
                  const avg = weighted(g);
                  return avg !== null ? `${cfg.format(avg)} em média` : '—';
                }}
              />
            </div>
          </section>
        </Reveal>

        {/* ---------- table ---------- */}
        <Reveal>
          <section className='mt-24'>
            <h2 className='section-title mb-8 text-center text-3xl sm:text-5xl'>
              Todos os estados
            </h2>
            <div className='card overflow-x-auto p-2 sm:p-4'>
              <FactorTable
                rows={rows}
                data={data}
                order={order}
                active={factor}
                candidates={leaders}
                color={color}
                round={round}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
          </section>
        </Reveal>

        {data.size > 0 && (
          <div className='mx-auto mt-16 max-w-3xl space-y-1 text-center text-xs text-ink-3'>
            {[...new Set<FactorKey>([...order, 'income'])].map((k) => {
              const d = data.get(k);
              if (!d) return null;
              return (
                <p key={k}>
                  {FACTORS[k].label}:{' '}
                  <a
                    className='underline decoration-white/20 underline-offset-2 hover:text-ink'
                    href={d.source.url}
                    target='_blank'
                    rel='noreferrer'
                  >
                    {d.source.name}
                  </a>
                  .
                </p>
              );
            })}
            <p>
              Votos: TSE — Portal de Resultados. Percentuais sobre votos
              válidos.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

// ---------- "como ler estes números" ----------

function HowToRead(p: {
  name: string;
  factorLabel: string;
  factorNoun: string;
  more: string;
  less: string;
  controlLabel: string;
  controlNoun: string;
  controlMore: string;
  factorVote: number | null;
  controlVote: number | null;
  factorControl: number | null;
  partial: number | null;
  n: number;
}) {
  const pRaw =
    p.factorVote !== null ? correlationPValue(p.factorVote, p.n - 2) : null;
  const pPartial =
    p.partial !== null ? correlationPValue(p.partial, p.n - 3) : null;
  const Noun = p.factorNoun.charAt(0).toUpperCase() + p.factorNoun.slice(1);

  return (
    <details className='group mt-6 rounded-2xl border border-line bg-white/[0.02] p-4 text-sm text-ink-2'>
      <summary className='cursor-pointer list-none font-medium text-ink'>
        <span className='mr-2 inline-block transition-transform group-open:rotate-90'>
          ›
        </span>
        Como ler estes números
      </summary>
      <div className='mt-4 space-y-4 leading-relaxed'>
        <p>
          Os três cartões são <strong className='text-ink'>correlações</strong>:
          medem o quanto duas coisas sobem e descem juntas entre os {p.n}{' '}
          estados. Vão de −1 a +1. Perto de +1, quando uma sobe a outra também
          sobe; perto de −1, quando uma sobe a outra desce; perto de 0, não há
          relação.
        </p>
        {p.factorVote !== null && (
          <p>
            <strong className='text-ink'>
              {p.factorLabel} x voto ({fmtR(p.factorVote)})
            </strong>{' '}
            —{' '}
            {Math.abs(p.factorVote) < 0.2
              ? `${p.factorNoun} praticamente não se relaciona com o voto em ${p.name}.`
              : `estados ${p.more} votaram ${p.factorVote > 0 ? 'mais' : 'menos'} em ${p.name}, e os ${p.less}, ${p.factorVote > 0 ? 'menos' : 'mais'}. É uma relação ${strength(p.factorVote)}: ${p.factorNoun} acompanha cerca de ${Math.round(p.factorVote ** 2 * 100)}% das diferenças de voto entre os estados.`}
            {pRaw !== null &&
              pRaw < 0.05 &&
              Math.abs(p.factorVote) >= 0.2 &&
              ' Dificilmente é obra do acaso.'}
          </p>
        )}
        {p.controlVote !== null && (
          <p>
            <strong className='text-ink'>
              {p.controlLabel} x voto ({fmtR(p.controlVote)})
            </strong>{' '}
            —{' '}
            {Math.abs(p.controlVote) < 0.2
              ? `${p.controlNoun} praticamente não se relaciona com o voto em ${p.name}.`
              : `estados ${p.controlMore} votaram ${p.controlVote > 0 ? 'mais' : 'menos'} em ${p.name} (relação ${strength(p.controlVote)}).`}
          </p>
        )}
        {p.factorControl !== null && (
          <p>
            <strong className='text-ink'>
              {p.factorLabel} x {p.controlLabel.toLowerCase()} (
              {fmtR(p.factorControl)})
            </strong>{' '}
            —{' '}
            {Math.abs(p.factorControl) < 0.2
              ? `${p.factorNoun} e ${p.controlNoun} quase não andam juntas, então uma não explica a outra.`
              : `os dois andam juntos (relação ${strength(p.factorControl)}). Por isso, parte do que parece efeito de ${p.factorNoun} pode ser ${p.controlNoun} aparecendo por outro caminho.`}
          </p>
        )}
        {p.partial !== null && p.factorVote !== null && (
          <p>
            <strong className='text-ink'>
              Descontando {p.controlNoun} ({fmtR(p.partial)})
            </strong>{' '}
            — compara estados com {p.controlNoun.replace(/^a /, '')} parecida e
            pergunta se {p.factorNoun} ainda se relaciona com o voto em {p.name}
            .{' '}
            {Math.abs(p.partial) < 0.2
              ? `Quase nada sobra: a relação vinha basicamente de ${p.controlNoun}.`
              : Math.abs(p.partial) < Math.abs(p.factorVote) - 0.1
                ? `Sobra uma relação ${strength(p.partial)}, menor que a original (${fmtR(p.factorVote)}).`
                : `${Noun} mantém a relação mesmo assim: não é só efeito de ${p.controlNoun}.`}
            {pPartial !== null && Math.abs(p.partial) >= 0.2 && (
              <>
                {' '}
                Com {p.n} estados, um valor assim apareceria por puro acaso em{' '}
                {chance(pPartial)} das vezes —{' '}
                {pPartial < 0.05
                  ? 'pouco provável que seja coincidência.'
                  : 'não dá para descartar que seja coincidência.'}
              </>
            )}
          </p>
        )}
        <p className='text-xs text-ink-3'>
          Correlação não é causa: os fatores se misturam entre si e com outros
          que esta página não mede (região, idade, religião, história política
          local).
        </p>
      </div>
    </details>
  );
}

// ---------- side panel ----------

function FactorPanel({
  row,
  factor,
  order,
  data,
  national,
  round,
  color,
}: {
  row: StateRow | null;
  factor: FactorKey;
  order: FactorKey[];
  data: Map<FactorKey, FactorData>;
  national: CandidateResult[];
  round: Round;
  color: (party: string) => string;
}) {
  const cfg = FACTORS[factor];
  const d = data.get(factor);
  const value = row ? (d?.values[row.code] ?? null) : (d?.national ?? null);
  const all = d ? Object.values(d.values) : [];
  const max = all.length ? Math.max(...all) : 1;
  const min = all.length ? Math.min(...all) : 0;
  const position =
    row && d
      ? Object.values(d.values).filter((v) => v > (d.values[row.code] ?? 0))
          .length + 1
      : null;
  const prev = d?.previous;
  const prevValue = row
    ? (prev?.values[row.code] ?? null)
    : (prev?.national ?? null);
  const list = row ? (row.result?.candidates ?? []) : national;

  return (
    <aside className='card h-full p-6' aria-live='polite'>
      <p className='text-xs uppercase tracking-widest text-ink-3'>
        {row ? row.region : 'Visão nacional'}
      </p>
      <h2 className='section-title text-3xl'>{row ? row.name : 'Brasil'}</h2>
      {!row && (
        <p className='mt-1 text-sm text-ink-3'>Selecione um estado no mapa.</p>
      )}

      <div className='mt-6'>
        <p className='text-xs text-ink-3'>
          {cfg.indicator} {d ? `(${d.year})` : ''}
        </p>
        <p className='display mt-1 text-5xl tabular-nums'>
          {value !== null ? cfg.format(value) : '—'}
        </p>
        {value !== null && (
          <div className='relative mt-3 h-2 rounded-full bg-neutral'>
            <div
              className='h-2 rounded-full transition-[width] duration-700'
              style={{
                width: `${Math.max(4, ((value - min * 0.9) / (max - min * 0.9)) * 100)}%`,
                background: cfg.accent,
              }}
            />
          </div>
        )}
        <p className='mt-2 text-xs text-ink-2'>
          {row && d
            ? `${position}º de 27 · Brasil: ${cfg.format(d.national)}`
            : cfg.unit}
          {prevValue !== null && value !== null && prev && (
            <>
              {' · '}
              {prev.year}: {cfg.format(prevValue)}
            </>
          )}
        </p>
      </div>

      {row && (
        <dl className='mt-5 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-4 text-xs'>
          {order
            .filter((k) => k !== factor)
            .map((k) => {
              const v = data.get(k)?.values[row.code];
              return (
                <div key={k}>
                  <dt className='text-ink-3'>{FACTORS[k].label}</dt>
                  <dd className='font-medium tabular-nums'>
                    {v != null ? FACTORS[k].format(v) : '—'}
                  </dd>
                </div>
              );
            })}
        </dl>
      )}

      <div className='mt-5 border-t border-line pt-5'>
        <p className='mb-3 text-xs text-ink-3'>Votos válidos para presidente</p>
        <ul className='space-y-3'>
          {list.slice(0, 4).map((c) => (
            <li key={c.number} className='flex items-center gap-3'>
              <CandidateAvatar
                name={c.name}
                photoId={c.photoId}
                round={round}
                color={color(c.party)}
                size={32}
              />
              <div className='min-w-0 flex-1'>
                <div className='flex items-center justify-between gap-2 text-sm'>
                  <span className='flex min-w-0 items-center gap-1.5'>
                    <span className='truncate font-medium'>{c.name}</span>
                    <PartyBadge party={c.party} color={color(c.party)} />
                  </span>
                  <span className='font-semibold tabular-nums'>
                    {fmtPct(c.pct)}
                  </span>
                </div>
                <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-neutral'>
                  <div
                    className='h-full rounded-full transition-[width] duration-700'
                    style={{ width: `${c.pct}%`, background: color(c.party) }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

// ---------- table ----------

type SortKey = FactorKey | 'name' | string;

function FactorTable({
  rows,
  data,
  order,
  active,
  candidates,
  color,
  round,
  selected,
  onSelect,
}: {
  rows: StateRow[];
  data: Map<FactorKey, FactorData>;
  order: FactorKey[];
  active: FactorKey;
  candidates: CandidateResult[];
  color: (party: string) => string;
  round: Round;
  selected: string | null;
  onSelect: (s: string | null) => void;
}) {
  const compact = order.length > 5;
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: active,
    desc: true,
  });
  useEffect(() => setSort({ key: active, desc: true }), [active]);

  const value = (r: StateRow, key: SortKey): number | string | null => {
    if (key === 'name') return r.name;
    if ((order as string[]).includes(key))
      return data.get(key as FactorKey)?.values[r.code] ?? null;
    return candidatePct(r, key);
  };
  const sorted = [...rows].sort((a, b) => {
    const x = value(a, sort.key);
    const y = value(b, sort.key);
    const cmp =
      typeof x === 'string'
        ? x.localeCompare(String(y), 'pt-BR')
        : ((x as number) ?? -1) - ((y as number) ?? -1);
    return sort.desc ? -cmp : cmp;
  });

  const header = (
    key: SortKey,
    label: React.ReactNode,
    align = 'text-right',
  ) => (
    <th key={key} scope='col' className={`px-3 py-2 font-medium ${align}`}>
      <button
        className={`inline-flex items-center gap-1 hover:text-ink ${key === active ? 'text-ink' : ''}`}
        onClick={() =>
          setSort((s) => ({
            key,
            desc: s.key === key ? !s.desc : key !== 'name',
          }))
        }
      >
        {label}
        <span aria-hidden className='text-ink-3'>
          {sort.key === key ? (sort.desc ? '↓' : '↑') : ''}
        </span>
      </button>
    </th>
  );

  return (
    <table
      className={`w-full text-sm ${compact ? 'min-w-[1100px]' : 'min-w-[760px]'}`}
    >
      <thead className='border-b border-line text-xs text-ink-2'>
        <tr>
          {header('name', 'Estado', 'text-left')}
          {order.map((k) =>
            header(
              k,
              compact ? (
                <span title={FACTORS[k].label}>{FACTORS[k].short}</span>
              ) : (
                FACTORS[k].label
              ),
            ),
          )}
          {candidates.map((c) =>
            header(
              c.number,
              <span className='inline-flex items-center gap-2'>
                <CandidateAvatar
                  name={c.name}
                  photoId={c.photoId}
                  round={round}
                  color={color(c.party)}
                  size={22}
                />
                {c.name}
              </span>,
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => (
          <tr
            key={row.code}
            onClick={() => onSelect(row.code === selected ? null : row.code)}
            className={`cursor-pointer border-b border-line last:border-0 hover:bg-neutral/60 ${row.code === selected ? 'bg-neutral' : ''}`}
          >
            <td className='whitespace-nowrap px-3 py-2'>
              <span className='mr-2 inline-block w-6 text-xs text-ink-3'>
                {row.code.toUpperCase()}
              </span>
              {row.name}
            </td>
            {order.map((k) => {
              const v = data.get(k)?.values[row.code];
              return (
                <td
                  key={k}
                  className={`px-3 py-2 text-right tabular-nums ${k === active ? 'font-medium text-ink' : 'text-ink-2'}`}
                >
                  {v != null ? FACTORS[k].format(v) : '—'}
                </td>
              );
            })}
            {candidates.map((c) => {
              const p = candidatePct(row, c.number);
              const won = row.winner?.number === c.number;
              return (
                <td
                  key={c.number}
                  className={`px-3 py-2 text-right ${won ? 'font-semibold' : 'text-ink-2'}`}
                >
                  {p !== null ? fmtPct(p) : '—'}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------- grouped picker (many indicators) ----------

function FactorPicker({
  set,
  value,
  onChange,
}: {
  set: FactorSet;
  value: FactorKey;
  onChange: (key: FactorKey) => void;
}) {
  return (
    <div
      className='grid w-full max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4'
      role='radiogroup'
      aria-label='Indicador'
    >
      {set.groups.map((g) => (
        <div
          key={g.label}
          className='rounded-2xl border border-line bg-white/[0.02] p-2 text-left'
        >
          <p className='px-2 pb-1.5 pt-1 text-[11px] uppercase tracking-widest text-ink-3'>
            {g.label}
          </p>
          <div className='flex flex-wrap gap-1'>
            {g.keys.map((k) => {
              const active = k === value;
              return (
                <button
                  key={k}
                  role='radio'
                  aria-checked={active}
                  onClick={() => onChange(k)}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-white text-black shadow-[0_1px_12px_rgba(255,255,255,0.15)]'
                      : 'text-ink-2 hover:bg-white/[0.05] hover:text-ink'
                  }`}
                >
                  {FACTORS[k].label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
