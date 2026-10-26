'use client';

import { useMemo, useState } from 'react';
import SegmentedControl from '../SegmentedControl';
import GroupShareBars from './GroupShareBars';
import IncomeExtremes from './IncomeExtremes';
import RegionCorrelation from './RegionCorrelation';
import RoundShift from './RoundShift';
import VoterTransfers from './VoterTransfers';
import { useElection, useIncome } from '@/hooks/useAnalysisData';
import {
  buildStateRows,
  incomeTercileStats,
  nationalCandidatesOf,
  regionStats,
} from '@/lib/analysis';
import { partyColor } from '@/lib/colors';
import type { Round } from '@/lib/types';

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className='min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-6'>
      <h2 className='text-lg font-semibold'>{title}</h2>
      {subtitle && <p className='mt-1 text-sm text-ink-2'>{subtitle}</p>}
      <div className='mt-5'>{children}</div>
    </section>
  );
}

export default function DetailedAnalysis() {
  const [round, setRound] = useState<Round>(2);

  // both rounds are needed for the 1st → 2nd round comparison (cached by the hook)
  const round1 = useElection(1);
  const round2 = useElection(2);
  const incomeState = useIncome();
  const current = round === 1 ? round1 : round2;

  const income = incomeState.data;
  const election = current.data;
  const error = current.error ?? incomeState.error;

  const candidates = useMemo(() => nationalCandidatesOf(election), [election]);
  const partyOrder = useMemo(
    () => candidates.map((c) => c.party),
    [candidates],
  );
  const color = (party: string) => partyColor(party, partyOrder);

  const rows = useMemo(
    () => buildStateRows(election, income),
    [election, income],
  );
  const regions = useMemo(() => regionStats(rows), [rows]);
  const terciles = useMemo(() => incomeTercileStats(rows), [rows]);

  const rows1 = useMemo(
    () => buildStateRows(round1.data, income),
    [round1.data, income],
  );
  const rows2 = useMemo(
    () => buildStateRows(round2.data, income),
    [round2.data, income],
  );
  const national1 = useMemo(
    () => nationalCandidatesOf(round1.data),
    [round1.data],
  );
  const national2 = useMemo(
    () => nationalCandidatesOf(round2.data),
    [round2.data],
  );
  const finalists = useMemo(() => national2.slice(0, 2), [national2]);
  const finalistParties = useMemo(
    () => nationalCandidatesOf(round2.data).map((c) => c.party),
    [round2.data],
  );

  const shown = candidates.slice(0, round === 2 ? 2 : 3);
  const leader = candidates[0] ?? null;

  return (
    <main className='mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12'>
      <section className='mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
        <div>
          <p className='text-xs font-semibold uppercase tracking-widest text-accent'>
            Eleições 2026 · Presidente
          </p>
          <h1 className='mt-1 text-3xl font-bold tracking-tight sm:text-4xl'>
            Análise detalhada
          </h1>
          <p className='mt-2 max-w-2xl text-ink-2'>
            O mesmo cruzamento entre voto e renda, olhando por região, por faixa
            de renda e pela mudança entre o 1º e o 2º turno.
          </p>
        </div>
        <SegmentedControl
          label='Turno'
          value={String(round)}
          options={[
            { value: '1', label: '1º turno' },
            { value: '2', label: '2º turno' },
          ]}
          onChange={(v) => setRound(Number(v) as Round)}
        />
      </section>

      {error && (
        <div
          role='alert'
          className='mb-6 rounded-lg border border-line bg-surface p-4 text-sm'
        >
          <strong>Não foi possível carregar os dados.</strong>{' '}
          <span className='text-ink-2'>{error}</span>
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-6 lg:grid-cols-2 ${current.loading ? 'animate-pulse opacity-60' : ''}`}
      >
        <Card
          title='Voto por região'
          subtitle='Soma dos votos válidos dos estados de cada região. Renda média ponderada pelo eleitorado.'
        >
          <GroupShareBars groups={regions} candidates={shown} color={color} />
        </Card>

        <Card
          title='Voto por faixa de renda'
          subtitle='Os 27 estados divididos em três grupos de 9, do menor para o maior rendimento domiciliar per capita.'
        >
          <GroupShareBars
            groups={terciles}
            candidates={shown}
            color={color}
            showStates
          />
        </Card>

        {leader && (
          <Card title='Correlação dentro de cada região'>
            <RegionCorrelation rows={rows} candidate={leader} />
          </Card>
        )}

        <Card
          title='Extremos de renda'
          subtitle='Estados com maior e menor renda per capita e quem venceu em cada um.'
        >
          <IncomeExtremes rows={rows} color={color} />
        </Card>
      </div>

      {finalists.length === 2 && (
        <div className='mt-6'>
          <Card
            title='Do 1º para o 2º turno'
            subtitle='Quem herdou os votos dos candidatos eliminados — e se isso muda com a renda do estado.'
          >
            <RoundShift
              round1={rows1}
              national1={national1}
              national2={national2}
              round2={rows2}
              finalists={finalists}
              color={(party) => partyColor(party, finalistParties)}
            />
          </Card>
        </div>
      )}

      <div className='mt-6'>
        <Card
          title='Para onde foram os eleitores de cada candidato'
          subtitle='Inferência ecológica a partir dos resultados por município: o que os eleitores de cada candidato do 1º turno fizeram no 2º.'
        >
          <VoterTransfers />
        </Card>
      </div>

      <p className='mt-10 text-xs text-ink-3'>
        Fontes: TSE — Portal de Resultados · IBGE — PNAD Contínua 2025.
        Percentuais sobre votos válidos. Correlação não implica causalidade.
      </p>
    </main>
  );
}
