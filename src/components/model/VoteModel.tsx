'use client';

import { useCallback, useMemo, useState } from 'react';
import BrazilMap from '../BrazilMap';
import Reveal from '../Reveal';
import SegmentedControl from '../SegmentedControl';
import MunicipalMap from './MunicipalMap';
import PredictedScatter from './PredictedScatter';
import {
  useElection,
  useMunicipalMap,
  useVoteModel,
} from '@/hooks/useAnalysisData';
import { mix, NEUTRAL_DARK, partyColor } from '@/lib/colors';
import { nationalCandidatesOf } from '@/lib/analysis';
import { STATES } from '@/lib/states';
import { fmtBRL } from '@/lib/stats';
import type {
  ModelMetrics,
  ModelMunicipality,
  VoteModelResponse,
} from '@/lib/types';

const pp = (v: number, digits = 1) =>
  `${v.toFixed(digits).replace('.', ',')} p.p.`;
const pct = (v: number, digits = 1) =>
  `${v.toFixed(digits).replace('.', ',')}%`;
const signedPp = (v: number) =>
  `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')} p.p.`;
const fmt2 = (v: number) => v.toFixed(2).replace('.', ',');
const compact = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MODEL_ROWS: { key: string; label: string; detail: string }[] = [
  {
    key: 'naive',
    label: 'Sem modelo',
    detail: 'todos recebem a média nacional',
  },
  {
    key: 'socio-linear',
    label: 'Regressão linear',
    detail: 'só socioeconômico',
  },
  {
    key: 'socio-boosting',
    label: 'Gradient boosting',
    detail: 'só socioeconômico',
  },
  {
    key: 'geo-linear',
    label: 'Regressão linear',
    detail: 'socioeconômico + geografia',
  },
  {
    key: 'geo-boosting',
    label: 'Gradient boosting',
    detail: 'socioeconômico + geografia',
  },
];
const MAIN_MODEL = 'socio-boosting';
const SURPRISE_MIN_POP = 100_000;
const SATURATION = 20; // p.p. of difference at full color

function formatFeature(key: string, unit: string, v: number) {
  if (key === 'income' || key === 'gdpPerCapita') return fmtBRL.format(v);
  if (unit.startsWith('%')) return pct(v, 0);
  if (key === 'population' || key === 'density') return compact.format(v);
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function Metric({
  value,
  label,
  hint,
}: {
  value: string;
  label: string;
  hint: string;
}) {
  return (
    <div className='card p-5'>
      <p className='display text-4xl tabular-nums sm:text-5xl'>{value}</p>
      <p className='mt-2 text-sm font-medium'>{label}</p>
      <p className='mt-1 text-xs leading-relaxed text-ink-3'>{hint}</p>
    </div>
  );
}

function SectionTitle({
  title,
  text,
}: {
  title: string;
  text: React.ReactNode;
}) {
  return (
    <div className='mb-8 text-center'>
      <h2 className='section-title text-3xl sm:text-5xl'>{title}</h2>
      <p className='mx-auto mt-4 max-w-xl text-ink-2'>{text}</p>
    </div>
  );
}

export default function VoteModel() {
  const modelState = useVoteModel();
  const mapState = useMunicipalMap();
  const electionState = useElection(2);
  const model = modelState.data;

  const [validation, setValidation] = useState<'cv' | 'leaveStateOut'>('cv');
  const [importanceSet, setImportanceSet] = useState<'socio' | 'geo'>('socio');
  const [mapLevel, setMapLevel] = useState<'municipal' | 'state'>('municipal');
  const [selected, setSelected] = useState<number | null>(null);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // names and colors of the two finalists
  const candidates = useMemo(
    () => nationalCandidatesOf(electionState.data),
    [electionState.data],
  );
  const partyOrder = candidates.map((c) => c.party);
  const target = candidates.find((c) => c.number === model?.target);
  const other = candidates.find(
    (c) => model?.finalists.includes(c.number) && c.number !== model?.target,
  );
  const targetName = target?.name ?? 'o candidato mais votado';
  const otherName = other?.name ?? 'o adversário';
  const targetColor = target ? partyColor(target.party, partyOrder) : '#e34948';
  const otherColor = other ? partyColor(other.party, partyOrder) : '#2a78d6';

  const residualColor = useCallback(
    (r: number) =>
      mix(
        r >= 0 ? targetColor : otherColor,
        NEUTRAL_DARK,
        0.15 + 0.85 * Math.min(1, Math.abs(r) / SATURATION),
      ),
    [targetColor, otherColor],
  );

  const byIbge = useMemo(
    () => new Map((model?.municipalities ?? []).map((m) => [m.ibge, m])),
    [model],
  );
  const municipalFill = useCallback(
    (ibge: number) => {
      const m = byIbge.get(ibge);
      return m ? residualColor(m.actual - m.predicted) : '#151515';
    },
    [byIbge, residualColor],
  );
  const stateResidual = useMemo(
    () => new Map((model?.states ?? []).map((s) => [s.state, s])),
    [model],
  );

  const suggestions = useMemo(() => {
    if (!model || query.trim().length < 2) return [];
    const q = normalize(query.trim());
    return model.municipalities
      .filter((m) => normalize(m.name).includes(q))
      .sort(
        (a, b) =>
          Number(normalize(b.name).startsWith(q)) -
            Number(normalize(a.name).startsWith(q)) || b.pop - a.pop,
      )
      .slice(0, 6);
  }, [model, query]);

  const surprises = useMemo(() => {
    const big = (model?.municipalities ?? []).filter(
      (m) => m.pop >= SURPRISE_MIN_POP,
    );
    const sorted = [...big].sort(
      (a, b) => a.actual - a.predicted - (b.actual - b.predicted),
    );
    return { below: sorted.slice(0, 8), above: sorted.slice(-8).reverse() };
  }, [model]);

  const error = modelState.error ?? mapState.error;
  const main = model?.models[MAIN_MODEL];
  const geo = model?.models['geo-boosting'];
  const selectedMun = selected ? byIbge.get(selected) : undefined;

  return (
    <main className='relative overflow-x-clip'>
      {/* ---------- hero ---------- */}
      <section className='relative mx-auto max-w-6xl px-4 pb-14 pt-20 text-center sm:px-6 sm:pt-28'>
        <div className='hero-glow' aria-hidden />
        <Reveal className='relative'>
          <span className='eyebrow'>
            <span className='h-1.5 w-1.5 rounded-full bg-accent' />
            Gradient boosting ·{' '}
            {model ? model.observations.toLocaleString('pt-BR') : '5.570'}{' '}
            municípios
          </span>
          <h1 className='display mx-auto mt-6 max-w-4xl text-[44px] sm:text-7xl lg:text-[84px]'>
            Modelo preditivo
            <br />
            <span className='text-ink-3'>do voto</span>
          </h1>
          <p className='mx-auto mt-6 max-w-xl text-lg text-ink-2 sm:text-xl'>
            Dá para prever o voto de um município só pelo perfil dele? Um modelo
            treinado com dados do Censo 2022 tenta — e mostra onde erra.
          </p>
        </Reveal>
      </section>

      <div className='mx-auto max-w-6xl px-4 sm:px-6'>
        {error && (
          <div role='alert' className='card mb-6 p-4 text-sm'>
            <strong>Não foi possível carregar o modelo.</strong>{' '}
            <span className='text-ink-2'>{error}</span>
          </div>
        )}

        {main && geo && model && (
          <>
            {/* ---------- headline numbers ---------- */}
            <Reveal>
              <section className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                <Metric
                  value={pp(main.cv.mae)}
                  label='Erro médio por município'
                  hint={`Sem modelo (chutando a média nacional para todos), o erro seria de ${pp(model.models.naive.cv.mae)}.`}
                />
                <Metric
                  value={fmt2(main.cv.r2)}
                  label='R² — quanto da variação ele explica'
                  hint='0 = nada além da média; 1 = acerta tudo. Calculado em municípios que o modelo não viu.'
                />
                <Metric
                  value={pct(main.cv.within5 * 100, 0)}
                  label='dos municípios com erro de até 5 p.p.'
                  hint={`Com a geografia (região e coordenadas), sobe para ${pct(geo.cv.within5 * 100, 0)}.`}
                />
                <Metric
                  value={fmt2(main.leaveStateOut!.r2)}
                  label='R² prevendo um estado inteiro que ficou de fora'
                  hint='O teste mais difícil: o padrão aprendido nos outros 26 estados vale para o que ficou de fora.'
                />
              </section>
            </Reveal>

            {/* ---------- comparison ---------- */}
            <Reveal>
              <section className='mt-24'>
                <SectionTitle
                  title='O quanto o modelo acerta'
                  text={`O alvo é o percentual de ${targetName} nos votos válidos do 2º turno em cada município. Todos os números são fora da amostra.`}
                />
                <div className='card p-4 sm:p-8'>
                  <div className='mb-5 flex justify-center'>
                    <SegmentedControl
                      label='Validação'
                      hideLabel
                      value={validation}
                      options={[
                        { value: 'cv', label: 'Municípios fora do treino' },
                        {
                          value: 'leaveStateOut',
                          label: 'Estado inteiro fora',
                        },
                      ]}
                      onChange={(v) =>
                        setValidation(v as 'cv' | 'leaveStateOut')
                      }
                    />
                  </div>
                  <div className='overflow-x-auto'>
                    <table className='w-full min-w-[560px] text-sm'>
                      <thead className='border-b border-line text-xs text-ink-2'>
                        <tr>
                          <th className='px-3 py-2 text-left font-medium'>
                            Modelo
                          </th>
                          <th className='px-3 py-2 text-right font-medium'>
                            Erro médio
                          </th>
                          <th className='px-3 py-2 text-right font-medium'>
                            R²
                          </th>
                          <th className='px-3 py-2 text-right font-medium'>
                            Até ±5 p.p.
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {MODEL_ROWS.map((row) => {
                          const r = model.models[row.key];
                          const m: ModelMetrics | undefined =
                            row.key === 'naive' ? r?.cv : r?.[validation];
                          if (!m) return null;
                          const isMain = row.key === MAIN_MODEL;
                          return (
                            <tr
                              key={row.key}
                              className={`border-b border-line last:border-0 ${isMain ? 'bg-white/[0.04]' : ''}`}
                            >
                              <td className='px-3 py-3'>
                                <span className='font-medium'>{row.label}</span>{' '}
                                <span className='text-ink-3'>
                                  · {row.detail}
                                </span>
                                {isMain && (
                                  <span className='ml-2 rounded-full border border-line-strong px-1.5 py-px text-[10px] uppercase tracking-wider text-ink-2'>
                                    usado no mapa
                                  </span>
                                )}
                              </td>
                              <td className='px-3 py-3 text-right tabular-nums'>
                                {pp(m.mae)}
                              </td>
                              <td className='px-3 py-3 text-right tabular-nums'>
                                {fmt2(m.r2)}
                              </td>
                              <td className='px-3 py-3 text-right tabular-nums'>
                                {pct(m.within5 * 100, 0)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className='mt-4 text-xs leading-relaxed text-ink-3'>
                    O mapa e o gráfico usam o modelo só socioeconômico, de
                    propósito: assim a diferença entre real e previsto mostra o
                    que o perfil do município não explica — inclusive padrões
                    regionais.
                  </p>
                </div>
              </section>
            </Reveal>

            {/* ---------- predicted x actual ---------- */}
            <Reveal>
              <section className='mt-24'>
                <SectionTitle
                  title='Previsto x real'
                  text='Cada ponto é um município, do tamanho do seu eleitorado. Na linha tracejada o modelo acertou em cheio; a faixa clara marca ±5 p.p.'
                />
                <div className='card p-4 sm:p-8'>
                  <div className='relative mx-auto mb-5 max-w-sm'>
                    <input
                      type='search'
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder='Procure um município…'
                      className='w-full rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm outline-none placeholder:text-ink-3 focus:border-line-strong'
                      aria-label='Procurar município'
                    />
                    {suggestions.length > 0 && (
                      <ul className='absolute z-20 mt-1 w-full overflow-hidden rounded-2xl border border-line-strong bg-black/95 text-sm shadow-xl'>
                        {suggestions.map((m) => (
                          <li key={m.ibge}>
                            <button
                              className='flex w-full justify-between px-4 py-2 text-left hover:bg-white/[0.06]'
                              onClick={() => {
                                setSelected(m.ibge);
                                setQuery('');
                              }}
                            >
                              <span>{m.name}</span>
                              <span className='text-ink-3'>
                                {m.uf.toUpperCase()}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {selectedMun && (
                    <MunicipalityCard
                      m={selectedMun}
                      targetName={targetName}
                      color={residualColor}
                      onClose={() => setSelected(null)}
                    />
                  )}

                  <p className='mb-2 text-sm text-ink-2'>
                    Eixo X: previsto pelo modelo · Eixo Y: resultado real · % de{' '}
                    <strong className='text-ink'>{targetName}</strong> entre os
                    dois finalistas
                  </p>
                  <PredictedScatter
                    municipalities={model.municipalities}
                    color={residualColor}
                    candidate={targetName}
                    selected={selected}
                    onSelect={setSelected}
                  />
                  <Legend
                    targetName={targetName}
                    otherName={otherName}
                    color={residualColor}
                  />
                </div>
              </section>
            </Reveal>

            {/* ---------- importance ---------- */}
            <Reveal>
              <section className='mt-24'>
                <SectionTitle
                  title='O que mais pesa'
                  text='Quanto o erro do modelo cresce quando embaralhamos uma variável — se ele piora muito, é porque dependia dela.'
                />
                <div className='card p-4 sm:p-8'>
                  <div className='mb-6 flex justify-center'>
                    <SegmentedControl
                      label='Variáveis'
                      hideLabel
                      value={importanceSet}
                      options={[
                        { value: 'socio', label: 'Só socioeconômico' },
                        { value: 'geo', label: 'Com geografia' },
                      ]}
                      onChange={(v) => setImportanceSet(v as 'socio' | 'geo')}
                    />
                  </div>
                  <Importance model={model} set={importanceSet} />
                </div>
              </section>
            </Reveal>

            {/* ---------- partial dependence ---------- */}
            <Reveal>
              <section className='mt-24'>
                <SectionTitle
                  title='Como o voto previsto muda'
                  text={`O efeito de cada variável no modelo, com as outras mantidas como estão. A linha tracejada é a média nacional de ${targetName}.`}
                />
                <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
                  {model.partialDependence.map((c) => (
                    <PartialDependence
                      key={c.key}
                      curve={c}
                      label={model.features[c.key]?.label ?? c.key}
                      unit={model.features[c.key]?.unit ?? ''}
                      national={model.nationalShare}
                      color={targetColor}
                    />
                  ))}
                </div>
              </section>
            </Reveal>

            {/* ---------- surprise map ---------- */}
            <Reveal>
              <section className='mt-24'>
                <SectionTitle
                  title='Onde o voto surpreendeu o modelo'
                  text={`Diferença entre o resultado real e o previsto pelo perfil socioeconômico. Vermelho: ${targetName} teve mais votos do que o perfil indicava; azul: menos.`}
                />
                <div className='card p-4 sm:p-8'>
                  <div className='mb-5 flex justify-center'>
                    <SegmentedControl
                      label='Nível'
                      hideLabel
                      value={mapLevel}
                      options={[
                        { value: 'municipal', label: 'Municípios' },
                        { value: 'state', label: 'Estados' },
                      ]}
                      onChange={(v) => setMapLevel(v as 'municipal' | 'state')}
                    />
                  </div>
                  <div className='mx-auto max-w-3xl'>
                    {mapLevel === 'municipal' ? (
                      mapState.data ? (
                        <MunicipalMap
                          viewBox={mapState.data.viewBox}
                          paths={mapState.data.paths}
                          fill={municipalFill}
                          selected={selected}
                          onSelect={setSelected}
                          label='Mapa dos municípios pela diferença entre voto real e previsto'
                          tooltip={(ibge) => {
                            const m = byIbge.get(ibge);
                            return m ? (
                              <MunicipalityTooltip m={m} />
                            ) : (
                              <p className='text-ink-3'>
                                Sem dados para este município.
                              </p>
                            );
                          }}
                        />
                      ) : (
                        <div className='aspect-square animate-pulse rounded-2xl bg-white/[0.03]' />
                      )
                    ) : (
                      <BrazilMap
                        fill={(code) => {
                          const s = stateResidual.get(code);
                          return s ? residualColor(s.residual) : NEUTRAL_DARK;
                        }}
                        selected={selectedState}
                        onSelect={setSelectedState}
                        tooltip={(code) => {
                          const s = stateResidual.get(code);
                          const name = STATES.find(
                            (x) => x.code === code,
                          )?.name;
                          return s ? (
                            <div className='text-xs'>
                              <p className='font-semibold'>{name}</p>
                              <p className='mt-1 text-ink-2'>
                                Real {pct(s.actual)} · previsto{' '}
                                {pct(s.predicted)}
                              </p>
                              <p className='font-medium'>
                                {signedPp(s.residual)}
                              </p>
                            </div>
                          ) : null;
                        }}
                      />
                    )}
                  </div>
                  <Legend
                    targetName={targetName}
                    otherName={otherName}
                    color={residualColor}
                  />

                  <div className='mt-10 grid gap-6 md:grid-cols-2'>
                    <SurpriseList
                      title={`${targetName} acima do previsto`}
                      items={surprises.above}
                      color={residualColor}
                      onSelect={setSelected}
                    />
                    <SurpriseList
                      title={`${targetName} abaixo do previsto`}
                      items={surprises.below}
                      color={residualColor}
                      onSelect={setSelected}
                    />
                  </div>
                  <p className='mt-4 text-xs text-ink-3'>
                    Cidades com mais de 100 mil habitantes. Em municípios
                    pequenos a diferença oscila mais.
                  </p>
                </div>
              </section>
            </Reveal>

            {/* ---------- how to read ---------- */}
            <Reveal>
              <section className='mx-auto mt-24 max-w-3xl'>
                <div className='card space-y-3 p-6 text-sm leading-relaxed text-ink-2'>
                  <h2 className='text-base font-semibold text-ink'>
                    Como ler este modelo
                  </h2>
                  <p>
                    <strong className='text-ink'>
                      É associação, não causa.
                    </strong>{' '}
                    O modelo aprende que municípios com certo perfil votaram de
                    certo jeito; ele não diz que a renda ou a idade{' '}
                    <em>fazem</em> alguém votar em um candidato, nem explica
                    escolhas individuais.
                  </p>
                  <p>
                    <strong className='text-ink'>
                      Errar também é informação.
                    </strong>{' '}
                    Onde o real fica longe do previsto, entram fatores que os
                    dados do Censo não medem: história política local,
                    lideranças, campanha, economia regional.
                  </p>
                  <p>
                    <strong className='text-ink'>
                      Os números são honestos.
                    </strong>{' '}
                    Cada município é previsto por um modelo que não o viu no
                    treino (validação cruzada em 5 partes); no teste mais duro,
                    um estado inteiro fica de fora.
                  </p>
                  <details className='pt-1 text-xs text-ink-3'>
                    <summary className='cursor-pointer text-ink-2 hover:text-ink'>
                      Detalhes técnicos e fontes
                    </summary>
                    <div className='mt-2 space-y-1.5'>
                      <p>{model.method}</p>
                      <p>
                        Variáveis:{' '}
                        {Object.entries(model.features)
                          .filter(
                            ([k]) =>
                              !k.startsWith('region') &&
                              k !== 'lat' &&
                              k !== 'lon',
                          )
                          .map(([, f]) => f.label.toLowerCase())
                          .join(', ')}
                        . Valores em escala log para renda, PIB per capita,
                        população e densidade.
                      </p>
                      <p>
                        Fontes: TSE (resultados por município, 2º turno de
                        2026); IBGE — Censo 2022 (população, densidade,
                        urbanização, rendimento, alfabetização, idade) e PIB dos
                        Municípios (PIB 2023, setores 2021). Malha municipal:
                        geodata-br (CC0), a partir do IBGE.
                      </p>
                      <p>
                        {model.dropped} município(s) sem dados completos ficaram
                        de fora. Alguns valores de participação dos setores no
                        PIB vêm negativos ou acima de 100% na fonte (valor
                        adicionado negativo em outro setor); o modelo de árvores
                        é pouco sensível a isso.
                      </p>
                      <p>
                        Treinado em{' '}
                        {new Date(model.generatedAt).toLocaleDateString(
                          'pt-BR',
                        )}{' '}
                        · código em scripts/train-vote-model.py.
                      </p>
                    </div>
                  </details>
                </div>
              </section>
            </Reveal>
          </>
        )}

        {!model && !error && (
          <div className='card h-96 animate-pulse' aria-busy='true' />
        )}
      </div>
    </main>
  );
}

// ---------- pieces ----------

function Legend({
  targetName,
  otherName,
  color,
}: {
  targetName: string;
  otherName: string;
  color: (r: number) => string;
}) {
  const steps = [-20, -15, -10, -5, 0, 5, 10, 15, 20];
  return (
    <div className='mx-auto mt-5 max-w-md text-xs text-ink-3'>
      <div className='flex h-2.5 overflow-hidden rounded-full'>
        {steps.map((s) => (
          <span key={s} className='flex-1' style={{ background: color(s) }} />
        ))}
      </div>
      <div className='mt-1 flex justify-between'>
        <span>{otherName} acima do previsto</span>
        <span>±20 p.p.</span>
        <span>{targetName} acima do previsto</span>
      </div>
    </div>
  );
}

function MunicipalityTooltip({ m }: { m: ModelMunicipality }) {
  const r = m.actual - m.predicted;
  return (
    <div>
      <p className='font-semibold text-ink'>
        {m.name} <span className='text-ink-3'>{m.uf.toUpperCase()}</span>
      </p>
      <div className='mt-2 grid grid-cols-2 gap-1 tabular-nums'>
        <span className='text-ink-3'>Real</span>
        <span className='text-right font-medium'>{pct(m.actual)}</span>
        <span className='text-ink-3'>Previsto</span>
        <span className='text-right'>{pct(m.predicted)}</span>
        <span className='text-ink-3'>Diferença</span>
        <span className='text-right font-medium'>{signedPp(r)}</span>
      </div>
    </div>
  );
}

function MunicipalityCard({
  m,
  targetName,
  color,
  onClose,
}: {
  m: ModelMunicipality;
  targetName: string;
  color: (r: number) => string;
  onClose: () => void;
}) {
  const r = m.actual - m.predicted;
  return (
    <div className='mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-line bg-white/[0.03] p-4 text-sm'>
      <span className='h-3 w-3 rounded-full' style={{ background: color(r) }} />
      <span className='font-semibold'>
        {m.name} <span className='text-ink-3'>{m.uf.toUpperCase()}</span>
      </span>
      <span className='text-ink-2'>
        {targetName}: real <strong className='text-ink'>{pct(m.actual)}</strong>{' '}
        · previsto {pct(m.predicted)} ·{' '}
        <strong className='text-ink'>{signedPp(r)}</strong>
      </span>
      <span className='text-ink-3'>{compact.format(m.pop)} hab.</span>
      <button
        onClick={onClose}
        className='ml-auto text-xs text-ink-3 hover:text-ink'
        aria-label='Limpar seleção'
      >
        limpar ✕
      </button>
    </div>
  );
}

function Importance({
  model,
  set,
}: {
  model: VoteModelResponse;
  set: 'socio' | 'geo';
}) {
  const items = model.importance[set];
  const max = Math.max(...items.map((i) => i.increase), 0.01);
  return (
    <ul className='space-y-2.5'>
      {items.map((i) => (
        <li
          key={i.key}
          className='grid grid-cols-[132px_minmax(0,1fr)_52px] items-center gap-2 text-xs sm:grid-cols-[220px_minmax(0,1fr)_80px] sm:gap-3 sm:text-sm'
        >
          <span className='truncate text-ink-2'>
            {model.features[i.key]?.label ?? i.key}
          </span>
          <div className='h-2.5 rounded-full bg-neutral'>
            <div
              className='h-2.5 rounded-full bg-accent transition-[width] duration-700'
              style={{
                width: `${Math.max(1, (Math.max(0, i.increase) / max) * 100)}%`,
              }}
            />
          </div>
          <span className='text-right tabular-nums text-ink-2'>
            +{Math.max(0, i.increase).toFixed(2).replace('.', ',')}
          </span>
        </li>
      ))}
      <li className='pt-2 text-xs text-ink-3'>
        Valor = pontos percentuais a mais de erro médio quando a variável é
        embaralhada (medido fora da amostra).
      </li>
    </ul>
  );
}

function PartialDependence({
  curve,
  label,
  unit,
  national,
  color,
}: {
  curve: { key: string; x: number[]; y: number[] };
  label: string;
  unit: string;
  national: number;
  color: string;
}) {
  const W = 300;
  const H = 170;
  const P = { t: 12, r: 12, b: 28, l: 36 };
  const yMin = Math.min(...curve.y, national) - 3;
  const yMax = Math.max(...curve.y, national) + 3;
  const log =
    curve.key === 'income' ||
    curve.key === 'gdpPerCapita' ||
    curve.key === 'population' ||
    curve.key === 'density';
  const tx = (v: number) => (log ? Math.log(v) : v);
  const x0 = tx(curve.x[0]);
  const x1 = tx(curve.x[curve.x.length - 1]);
  const sx = (v: number) => P.l + ((tx(v) - x0) / (x1 - x0)) * (W - P.l - P.r);
  const sy = (v: number) =>
    H - P.b - ((v - yMin) / (yMax - yMin)) * (H - P.t - P.b);
  const d = curve.x
    .map((x, i) => `${i ? 'L' : 'M'}${sx(x)},${sy(curve.y[i])}`)
    .join('');
  const first = curve.y[0];
  const last = curve.y[curve.y.length - 1];
  return (
    <div className='card p-4'>
      <p className='text-sm font-medium'>{label}</p>
      <p className='text-xs text-ink-3'>
        {pct(first, 0)} → {pct(last, 0)} de voto previsto
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className='mt-2 h-auto w-full'
        role='img'
        aria-label={`Efeito de ${label} no voto previsto`}
      >
        {[yMin + 3, (yMin + yMax) / 2, yMax - 3].map((t) => (
          <g key={t}>
            <line
              x1={P.l}
              x2={W - P.r}
              y1={sy(t)}
              y2={sy(t)}
              stroke='var(--grid)'
            />
            <text
              x={P.l - 6}
              y={sy(t)}
              dy='0.32em'
              textAnchor='end'
              fontSize={10}
              fill='var(--ink-3)'
            >
              {Math.round(t)}%
            </text>
          </g>
        ))}
        <line
          x1={P.l}
          x2={W - P.r}
          y1={sy(national)}
          y2={sy(national)}
          stroke='var(--ink-3)'
          strokeDasharray='3 4'
        />
        <path
          d={d}
          fill='none'
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin='round'
        />
        {[
          curve.x[0],
          curve.x[Math.floor(curve.x.length / 2)],
          curve.x[curve.x.length - 1],
        ].map((x, i) => (
          <text
            key={i}
            x={sx(x)}
            y={H - 8}
            textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
            fontSize={10}
            fill='var(--ink-3)'
          >
            {formatFeature(curve.key, unit, x)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function SurpriseList({
  title,
  items,
  color,
  onSelect,
}: {
  title: string;
  items: ModelMunicipality[];
  color: (r: number) => string;
  onSelect: (ibge: number) => void;
}) {
  return (
    <div>
      <h3 className='mb-2 text-xs font-medium uppercase tracking-wider text-ink-3'>
        {title}
      </h3>
      <ul className='divide-y divide-line'>
        {items.map((m) => {
          const r = m.actual - m.predicted;
          return (
            <li key={m.ibge}>
              <button
                onClick={() => onSelect(m.ibge)}
                className='flex w-full items-center gap-3 py-2 text-left text-sm hover:text-ink'
              >
                <span
                  className='h-2.5 w-2.5 shrink-0 rounded-full'
                  style={{ background: color(r) }}
                />
                <span className='min-w-0 flex-1 truncate'>
                  {m.name}{' '}
                  <span className='text-ink-3'>{m.uf.toUpperCase()}</span>
                </span>
                <span className='tabular-nums text-ink-3'>
                  {pct(m.actual, 0)} vs {pct(m.predicted, 0)}
                </span>
                <span className='w-20 text-right font-medium tabular-nums'>
                  {signedPp(r)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
