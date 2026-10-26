'use client';

import CandidateAvatar from './CandidateAvatar';
import PartyBadge from './PartyBadge';
import { useCountUp } from '@/hooks/useCountUp';
import { fmtInt, fmtPct } from '@/lib/stats';
import type { CandidateResult, Round } from '@/lib/types';

interface Props {
  candidate: CandidateResult;
  round: Round;
  color: string;
  leader?: boolean;
}

export default function CandidateScoreCard({
  candidate: c,
  round,
  color,
  leader,
}: Props) {
  const pct = useCountUp(c.pct);
  const votes = useCountUp(c.votes);
  const status = c.elected
    ? round === 2
      ? 'Eleito'
      : 'Vai ao 2º turno'
    : null;

  return (
    <div className='card relative h-full overflow-hidden p-5'>
      <div
        className='pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full opacity-25 blur-3xl'
        style={{ background: color }}
        aria-hidden
      />
      <div className='relative flex items-start gap-3'>
        <CandidateAvatar
          name={c.name}
          photoId={c.photoId}
          round={round}
          color={color}
          size={52}
        />
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-semibold' title={c.name}>
            {c.name}
          </p>
          <div className='mt-1 flex flex-wrap items-center gap-1.5'>
            <PartyBadge party={c.party} number={c.number} color={color} />
            {status && (
              <span className='rounded-full bg-ink px-2 py-px text-[10px] font-semibold uppercase tracking-wider text-surface'>
                {status}
              </span>
            )}
          </div>
        </div>
      </div>

      <p className='display relative mt-5 text-5xl tabular-nums'>
        {fmtPct(pct, 2)}
      </p>
      <p className='text-xs text-ink-3 tabular-nums'>
        {fmtInt.format(Math.round(votes))} votos · Brasil
      </p>

      <div className='mt-3 h-1.5 overflow-hidden rounded-full bg-neutral'>
        <div
          className='h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none'
          style={{ width: `${c.pct}%`, background: color }}
        />
      </div>
    </div>
  );
}
