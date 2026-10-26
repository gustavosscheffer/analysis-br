'use client';

import { useMemo, useState } from 'react';
import CandidateAvatar from '../CandidateAvatar';
import SegmentedControl from '../SegmentedControl';
import { useTransfers } from '@/hooks/useAnalysisData';
import { OTHER_COLOR, partyColor } from '@/lib/colors';
import { fmtInt, fmtPct } from '@/lib/stats';
import type {
  TransferGroup,
  TransferOption,
  TransfersResponse,
} from '@/lib/types';

const BLANK_NULL_COLOR = OTHER_COLOR;
const ABSTENTION_COLOR = '#c4c2bb';
const WIDE_INTERVAL = 25;
const LOW_INFO = 0.5; // share of the estimate that comes from the data

function fmtPeople(n: number) {
  if (n >= 1e6)
    return `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (n >= 1e3) return `${Math.round(n / 1e3).toLocaleString('pt-BR')} mil`;
  return fmtInt.format(Math.round(n));
}

function destinationColor(d: TransferOption, partyOrder: string[]): string {
  if (d.kind === 'candidate') return partyColor(d.party ?? '', partyOrder);
  return d.kind === 'blank_null' ? BLANK_NULL_COLOR : ABSTENTION_COLOR;
}

function Row({
  origin,
  k,
  group,
  data,
  partyOrder,
  photoId,
}: {
  origin: TransferOption;
  k: number;
  group: TransferGroup;
  data: TransfersResponse;
  partyOrder: string[];
  photoId?: string;
}) {
  const people = group.originVotes[k] ?? 0;
  const row = group.matrix[k];
  const widest = Math.max(
    ...row.map((_, j) => (group.upper[k][j] - group.lower[k][j]) * 100),
  );
  const lowInfo = (data.originDataShare?.[k] ?? 1) < LOW_INFO;
  const describe = (j: number) =>
    `${data.destinations[j].label}: ${fmtPct(row[j] * 100, 0)} (entre ${fmtPct(
      group.lower[k][j] * 100,
      0,
    )} e ${fmtPct(group.upper[k][j] * 100, 0)}) · ≈ ${fmtPeople(people * row[j])}`;

  return (
    <li className='grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] sm:items-center'>
      <div className='flex min-w-0 items-center gap-2.5'>
        {origin.kind === 'candidate' ? (
          <CandidateAvatar
            name={origin.label}
            photoId={photoId}
            round={1}
            color={partyColor(origin.party ?? '', partyOrder)}
            size={30}
          />
        ) : (
          <span
            className='flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-neutral text-xs font-semibold text-ink-2'
            aria-hidden
          >
            {origin.kind === 'others'
              ? '+'
              : origin.kind === 'blank_null'
                ? '∅'
                : '—'}
          </span>
        )}
        <div className='min-w-0'>
          <p className='truncate text-sm font-medium'>{origin.label}</p>
          <p className='text-[11px] text-ink-3'>
            {fmtPeople(people)} no 1º turno
            {lowInfo && (
              <span
                className='ml-1.5 whitespace-nowrap rounded-full border border-amber-400/40 px-1.5 py-px text-[10px] uppercase tracking-wider text-amber-200'
                title='Poucos eleitores: os resultados por município quase não distinguem esse grupo, e a estimativa fica perto do comportamento médio do eleitorado.'
              >
                pouca informação
              </span>
            )}
            {!lowInfo && widest > WIDE_INTERVAL && (
              <span className='ml-1.5 whitespace-nowrap rounded-full border border-line px-1.5 py-px text-[10px] uppercase tracking-wider'>
                incerteza alta
              </span>
            )}
          </p>
        </div>
      </div>
      <div
        className='flex h-7 gap-0.5 overflow-hidden rounded-md'
        role='img'
        aria-label={`${origin.label}: ${row.map((_, j) => describe(j)).join('; ')}`}
      >
        {row.map((share, j) => (
          <div
            key={data.destinations[j].key}
            className='flex items-center justify-center text-xs font-medium transition-[width] duration-700 ease-out motion-reduce:transition-none'
            style={{
              width: `${share * 100}%`,
              background: destinationColor(data.destinations[j], partyOrder),
              // light grey segment needs dark text in both themes
              color:
                data.destinations[j].kind === 'abstention' ? '#1f1e1c' : '#fff',
            }}
            title={describe(j)}
          >
            {share >= 0.1 ? fmtPct(share * 100, 0) : ''}
          </div>
        ))}
      </div>
    </li>
  );
}

export default function VoterTransfers({
  photos = {},
}: {
  /** candidate number → TSE photo id (1st round) */
  photos?: Record<string, string>;
}) {
  const { data, loading, error } = useTransfers();
  const [groupKey, setGroupKey] = useState('br');

  const view = useMemo(() => {
    if (!data) return null;
    const group =
      groupKey === 'br'
        ? data.national
        : (data.groups.find((g) => g.key === groupKey) ?? data.national);
    // finalists come first in `origins`, so their colors match the destinations
    const partyOrder = data.origins
      .filter((o) => o.kind === 'candidate')
      .map((o) => o.party ?? '');
    const finalistKeys = new Set(
      data.destinations.filter((d) => d.kind === 'candidate').map((d) => d.key),
    );

    // Order: eliminated candidates (biggest first) → blank/null → abstention → finalists
    const indexed = data.origins.map((o, k) => ({ o, k }));
    const eliminated = indexed
      .filter(({ o }) => o.kind === 'candidate' && !finalistKeys.has(o.key))
      .sort((a, b) => group.originVotes[b.k] - group.originVotes[a.k]);
    const others = indexed.filter(({ o }) => o.kind === 'others');
    const nonVoters = indexed.filter(
      ({ o }) => o.kind === 'blank_null' || o.kind === 'abstention',
    );
    const finalists = indexed.filter(({ o }) => finalistKeys.has(o.key));

    // Votes that were NOT on a finalist in the 1st round, and where they went
    const movers = [...eliminated, ...others];
    const flows = data.destinations.map((_, j) =>
      movers.reduce(
        (s, { k }) => s + group.originVotes[k] * group.matrix[k][j],
        0,
      ),
    );

    return {
      group,
      partyOrder,
      eliminated,
      others,
      nonVoters,
      finalists,
      flows,
      top: eliminated[0] ?? null,
    };
  }, [data, groupKey]);

  if (loading)
    return <p className='text-sm text-ink-3'>Carregando estimativa…</p>;
  if (error || !data || !view)
    return (
      <div className='rounded-lg border border-dashed border-line p-4 text-sm text-ink-2'>
        <p className='font-medium text-ink'>Estimativa indisponível.</p>
        <p className='mt-1'>{error}</p>
      </div>
    );

  const { group, partyOrder } = view;

  const rows = (list: { o: TransferOption; k: number }[]) =>
    list.map(({ o, k }) => (
      <Row
        key={o.key}
        origin={o}
        k={k}
        group={group}
        data={data}
        partyOrder={partyOrder}
        photoId={o.number ? photos[o.number] : undefined}
      />
    ));

  return (
    <div>
      <div className='mb-5 flex flex-wrap items-end justify-between gap-3'>
        <p className='max-w-2xl text-sm text-ink-2'>
          Estimativa feita com os resultados de{' '}
          {fmtInt.format(group.observations)} municípios: comparando, cidade a
          cidade, o 1º e o 2º turno, dá para estimar o que fez cada grupo de
          eleitores.
        </p>
        <SegmentedControl
          label='Faixa de renda dos estados'
          value={groupKey}
          options={[
            { value: 'br', label: 'Brasil' },
            ...data.groups.map((g) => ({
              value: g.key,
              label:
                g.key === 'low'
                  ? 'Renda baixa'
                  : g.key === 'high'
                    ? 'Renda alta'
                    : 'Intermediária',
            })),
          ]}
          onChange={setGroupKey}
        />
      </div>

      {/* legend */}
      <ul className='mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2'>
        <li className='mr-1 text-ink-3'>No 2º turno:</li>
        {data.destinations.map((d) => (
          <li key={d.key} className='flex items-center gap-1.5'>
            {d.kind === 'candidate' ? (
              <CandidateAvatar
                name={d.label}
                photoId={d.number ? photos[d.number] : undefined}
                round={1}
                color={destinationColor(d, partyOrder)}
                size={20}
              />
            ) : (
              <span
                className='h-2.5 w-2.5 rounded-sm'
                style={{ background: destinationColor(d, partyOrder) }}
                aria-hidden
              />
            )}
            {d.kind === 'candidate'
              ? `votou em ${d.label}`
              : d.kind === 'blank_null'
                ? 'branco ou nulo'
                : 'não votou'}
          </li>
        ))}
      </ul>

      <h3 className='mt-4 text-xs font-medium uppercase tracking-wider text-ink-3'>
        Eleitores dos candidatos eliminados
      </h3>
      <ul className='divide-y divide-line'>
        {rows([...view.eliminated, ...view.others])}
      </ul>

      <h3 className='mt-5 text-xs font-medium uppercase tracking-wider text-ink-3'>
        Quem não votou em ninguém no 1º turno
      </h3>
      <ul className='divide-y divide-line'>{rows(view.nonVoters)}</ul>

      <h3 className='mt-5 text-xs font-medium uppercase tracking-wider text-ink-3'>
        Fidelidade dos finalistas
      </h3>
      <ul className='divide-y divide-line'>{rows(view.finalists)}</ul>

      <details className='mt-5 text-xs text-ink-3'>
        <summary className='cursor-pointer text-ink-2 hover:text-ink'>
          Como essa estimativa é feita
        </summary>
        <div className='mt-2 space-y-1.5'>
          <p>{data.method}</p>
          <p>
            Qualidade do ajuste neste grupo: R² ={' '}
            {group.r2.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} (1
            = o modelo reproduz perfeitamente o 2º turno de cada município).
            Passe o mouse sobre as barras para ver o intervalo de cada número.
          </p>
          {data.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <p>
            Gerado em {new Date(data.generatedAt).toLocaleString('pt-BR')} ·
            eleições {data.electionCodes[1]} e {data.electionCodes[2]} do TSE.
          </p>
        </div>
      </details>
    </div>
  );
}
