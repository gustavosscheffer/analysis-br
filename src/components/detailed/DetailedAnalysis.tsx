'use client';

import { useMemo, useState } from 'react';
import Reveal from '../Reveal';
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
    <section className='card h-full min-w-0 p-5 sm:p-8'>
      <h2 className='section-title text-2xl'>{title}</h2>
      {subtitle && <p className='mt-2 text-sm text-ink-2'>{subtitle}</p>}
      <div className='mt-6'>{children}</div>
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

  // candidate number → photo id; the 1st round has every candidate
  const photos = useMemo(
    () =>
      Object.fromEntries(
        [...national2, ...national1]
          .filter((c) => c.photoId)
          .map((c) => [c.number, c.photoId!]),
      ),
    [national1, national2],
  );

  const shown = candidates.slice(0, round === 2 ? 2 : 3);
  const leader = candidates[0] ?? null;

  return (
    <main className='relative overflow-x-clip'>
      {/* ---------- hero ---------- */}
      <section className='relative mx-auto max-w-6xl px-4 pb-14 pt-20 text-center sm:px-6 sm:pt-28'>
        <div className='hero-glow' aria-hidden />
        <Reveal className='relative'>
          <span className='eyebrow'>
            <span className='h-1.5 w-1.5 rounded-full bg-accent' />
            Eleições 2026 · Presidente
          </span>
          <h1 className='display mx-auto mt-6 max-w-4xl text-[44px] sm:text-7xl lg:text-[84px]'>
            Análise
            <br />
            <span className='text-ink-3'>detalhada</span>
          </h1>
          <p className='mx-auto mt-6 max-w-xl text-lg text-ink-2 sm:text-xl'>
            O mesmo cruzamento entre voto e renda, por região, por faixa de
            renda e pela mudança entre o 1º e o 2º turno.
          </p>
        </Reveal>
        <Reveal delay={150} className='relative mt-10 flex justify-center'>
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
        </Reveal>
      </section>

      <div className='mx-auto max-w-6xl px-4 sm:px-6'>
        {error && (
          <div role='alert' className='card mb-6 p-4 text-sm'>
            <strong>Não foi possível carregar os dados.</strong>{' '}
            <span className='text-ink-2'>{error}</span>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${current.loading ? 'animate-pulse opacity-60' : ''}`}
        >
          <Reveal>
            <Card
              title='Voto por região'
              subtitle='Soma dos votos válidos dos estados de cada região. Renda média ponderada pelo eleitorado.'
            >
              <GroupShareBars
                groups={regions}
                candidates={shown}
                color={color}
                round={round}
              />
            </Card>
          </Reveal>

          <Reveal delay={100}>
            <Card
              title='Voto por faixa de renda'
              subtitle='Os 27 estados divididos em três grupos de 9, do menor para o maior rendimento domiciliar per capita.'
            >
              <GroupShareBars
                groups={terciles}
                candidates={shown}
                color={color}
                round={round}
                showStates
              />
            </Card>
          </Reveal>

          {leader && (
            <Reveal>
              <Card title='Correlação dentro de cada região'>
                <RegionCorrelation rows={rows} candidate={leader} />
              </Card>
            </Reveal>
          )}

          <Reveal delay={100}>
            <Card
              title='Extremos de renda'
              subtitle='Estados com maior e menor renda per capita e quem venceu em cada um.'
            >
              <IncomeExtremes rows={rows} color={color} round={round} />
            </Card>
          </Reveal>
        </div>

        {finalists.length === 2 && (
          <Reveal>
            <section className='mt-28'>
              <div className='mb-10 text-center'>
                <h2 className='section-title text-3xl sm:text-5xl'>
                  Do 1º para o 2º turno
                </h2>
                <p className='mx-auto mt-4 max-w-lg text-ink-2'>
                  Quem herdou os votos dos candidatos eliminados — e se isso
                  muda com a renda do estado.
                </p>
              </div>
              <div className='card p-5 sm:p-8'>
                <RoundShift
                  round1={rows1}
                  national1={national1}
                  national2={national2}
                  round2={rows2}
                  finalists={finalists}
                  color={(party) => partyColor(party, finalistParties)}
                />
              </div>
            </section>
          </Reveal>
        )}

        <Reveal>
          <section className='mt-28'>
            <div className='mb-10 text-center'>
              <h2 className='section-title text-3xl sm:text-5xl'>
                Para onde foram os eleitores
              </h2>
              <p className='mx-auto mt-4 max-w-lg text-ink-2'>
                Inferência ecológica a partir dos resultados por município: o
                que os eleitores de cada candidato do 1º turno fizeram no 2º.
              </p>
            </div>
            <div className='card p-5 sm:p-8'>
              <VoterTransfers photos={photos} />
            </div>
          </section>
        </Reveal>

        <p className='mt-16 text-center text-xs text-ink-3'>
          Fontes: TSE — Portal de Resultados · IBGE — PNAD Contínua 2025.
          Percentuais sobre votos válidos. Correlação não implica causalidade.
        </p>
      </div>
    </main>
  );
}
