interface Props {
  party: string;
  number?: string;
  color: string;
  size?: 'sm' | 'md';
}

/**
 * Party identifier: acronym + ballot number on a tint of the party color.
 * (Official party logos are trademarks, so we use a neutral badge instead.)
 */
export default function PartyBadge({
  party,
  number,
  color,
  size = 'sm',
}: Props) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border font-semibold tracking-wide text-ink ${
        size === 'md' ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-px text-[10px]'
      }`}
      style={{
        borderColor: `color-mix(in oklab, ${color} 45%, transparent)`,
        background: `color-mix(in oklab, ${color} 14%, transparent)`,
      }}
    >
      <span
        className='h-1.5 w-1.5 rounded-full'
        style={{ background: color }}
        aria-hidden
      />
      {party}
      {number && <span className='font-normal text-ink-2'>{number}</span>}
    </span>
  );
}
