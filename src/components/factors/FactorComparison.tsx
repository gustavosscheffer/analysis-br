'use client';

import { FACTOR_ORDER, FACTORS } from '@/lib/factors';

const COUNT = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
];
import { correlationPValue } from '@/lib/stats';
import type { FactorKey } from '@/lib/types';

export interface FactorCorrelation {
  key: FactorKey;
  r: number | null; // factor x vote
  partial: number | null; // factor x vote, controlling for income (null for income itself)
}

interface Props {
  candidate: string;
  rows: FactorCorrelation[];
  matrix: Record<FactorKey, Record<FactorKey, number | null>>; // factor x factor
  n: number;
  order?: FactorKey[];
  noun?: string; // "fator", "indicador"
  active: FactorKey;
  onSelect: (key: FactorKey) => void;
}

const fmtR = (r: number) => r.toFixed(2).replace('.', ',').replace('-', '−');

/** Diverging −1…+1 track with the simple r as a bar and the partial r as a marker. */
function Track({
  r,
  partial,
  color,
}: {
  r: number | null;
  partial: number | null;
  color: string;
}) {
  return (
    <div className='relative h-6'>
      <div className='absolute inset-y-2.5 left-0 right-0 rounded-full bg-neutral' />
      <div className='absolute inset-y-0 left-1/2 w-px bg-white/25' />
      {r !== null && (
        <div
          className='absolute inset-y-1.5 rounded-full transition-all duration-700'
          style={{
            left: `${50 + Math.min(0, r) * 50}%`,
            width: `${Math.abs(r) * 50}%`,
            background: color,
          }}
        />
      )}
      {partial !== null && (
        <div
          className='absolute top-0 h-6 w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_#000] transition-all duration-700'
          style={{ left: `${50 + partial * 50}%` }}
          title={`Descontada a renda: ${fmtR(partial)}`}
        />
      )}
    </div>
  );
}

export default function FactorComparison({
  candidate,
  rows,
  matrix,
  n,
  order = FACTOR_ORDER,
  noun = 'fator',
  active,
  onSelect,
}: Props) {
  const wide = order.length > 5;
  const plural = `${noun}es`;
  const cols = wide
    ? 'grid-cols-[minmax(0,150px)_minmax(0,1fr)_92px] sm:grid-cols-[180px_minmax(0,1fr)_92px]'
    : 'grid-cols-[110px_minmax(0,1fr)_92px]';
  const strongest = [...rows]
    .filter((r) => r.r !== null)
    .sort((a, b) => Math.abs(b.r!) - Math.abs(a.r!))[0];

  return (
    <div>
      {strongest && (
        <p className='mb-6 rounded-xl border border-line bg-white/[0.03] p-4 text-base leading-relaxed'>
          Entre os {COUNT[order.length] ?? order.length} {plural},{' '}
          <strong>{FACTORS[strongest.key].noun}</strong> é o que mais anda junto
          com o voto em <strong>{candidate}</strong> (r = {fmtR(strongest.r!)}).
          Mas eles estão ligados entre si — veja a tabela{' '}
          {wide ? 'abaixo' : 'ao lado'}: por isso vale olhar o marcador
          &ldquo;descontada a renda&rdquo;, que mostra o que cada um diz além
          dela.
        </p>
      )}

      <div
        className={`grid gap-8 ${wide ? '' : 'lg:grid-cols-[minmax(0,1fr)_320px]'}`}
      >
        {/* correlations with the vote */}
        <div>
          <div className='mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-3'>
            <span className='flex items-center gap-1.5'>
              <span className='h-2 w-4 rounded-full bg-white/60' /> correlação
              com o voto
            </span>
            <span className='flex items-center gap-1.5'>
              <span className='h-3 w-1 rounded-full bg-white' /> descontada a
              renda
            </span>
            <span>● = dificilmente é acaso (p &lt; 5%)</span>
          </div>
          <ul className='space-y-2'>
            {order.map((key) => {
              const row = rows.find((r) => r.key === key);
              const cfg = FACTORS[key];
              const p = row?.r != null ? correlationPValue(row.r, n - 2) : null;
              const pp =
                row?.partial != null
                  ? correlationPValue(row.partial, n - 3)
                  : null;
              return (
                <li key={key}>
                  <button
                    onClick={() => onSelect(key)}
                    className={`grid w-full ${cols} items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                      active === key
                        ? 'bg-white/[0.06]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className='flex items-center gap-2 font-medium'>
                      <span
                        className='h-2 w-2 rounded-full'
                        style={{ background: cfg.accent }}
                      />
                      {cfg.label}
                    </span>
                    <Track
                      r={row?.r ?? null}
                      partial={row?.partial ?? null}
                      color={cfg.accent}
                    />
                    <span className='text-right tabular-nums'>
                      <span className='font-medium'>
                        {row?.r != null ? fmtR(row.r) : '—'}
                        {p !== null && p < 0.05 && (
                          <span className='ml-0.5 text-[10px]'>●</span>
                        )}
                      </span>
                      {row?.partial != null && (
                        <span className='block text-[11px] text-ink-3'>
                          sem renda {fmtR(row.partial)}
                          {pp !== null && pp < 0.05 && (
                            <span className='ml-0.5 text-[9px]'>●</span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div
            className={`mt-1 grid ${cols} gap-3 px-3 text-[10px] text-ink-3`}
          >
            <span />
            <div className='flex justify-between'>
              <span>−1</span>
              <span>0</span>
              <span>+1</span>
            </div>
            <span />
          </div>
        </div>

        {/* factor x factor matrix */}
        <div className={wide ? 'overflow-x-auto' : ''}>
          <p className='mb-3 text-xs text-ink-3'>
            Como os {plural} se relacionam entre si (r)
          </p>
          <table
            className={`w-full table-fixed text-center text-xs ${wide ? 'min-w-[760px]' : ''}`}
          >
            <thead>
              <tr>
                <th className={wide ? 'w-40' : 'w-20'} />
                {order.map((k) => (
                  <th
                    key={k}
                    className='pb-2 font-medium text-ink-2'
                    title={FACTORS[k].label}
                  >
                    {FACTORS[k].short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.map((a) => (
                <tr key={a}>
                  <th className='py-1 pr-2 text-left font-medium text-ink-2'>
                    {FACTORS[a].label}
                  </th>
                  {order.map((b) => {
                    const r = a === b ? 1 : matrix[a]?.[b];
                    const alpha = r == null ? 0 : Math.abs(r) * 0.55;
                    const bg =
                      r == null
                        ? 'transparent'
                        : r >= 0
                          ? `rgba(144,133,233,${alpha})`
                          : `rgba(242,183,66,${alpha})`;
                    return (
                      <td key={b} className='p-0.5'>
                        <div
                          className={`rounded-md py-2 tabular-nums ${a === b ? 'text-ink-3' : 'text-ink'}`}
                          style={{
                            background: a === b ? 'rgba(255,255,255,0.04)' : bg,
                          }}
                        >
                          {r == null ? '—' : a === b ? '1' : fmtR(r)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className='mt-3 text-[11px] leading-relaxed text-ink-3'>
            Violeta = sobem juntos; âmbar = um sobe quando o outro desce. Quanto
            mais forte a cor, mais forte a relação. Por isso o marcador
            “descontada a renda” importa: ele mostra o que cada um diz sobre o
            voto além do que a renda já explica.
          </p>
        </div>
      </div>
    </div>
  );
}
