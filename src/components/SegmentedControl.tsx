'use client';

interface Props {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hideLabel?: boolean;
}

export default function SegmentedControl({
  label,
  value,
  options,
  onChange,
  hideLabel,
}: Props) {
  return (
    <div>
      <p className={hideLabel ? 'sr-only' : 'mb-1.5 text-xs text-ink-3'}>
        {label}
      </p>
      <div
        className='inline-flex rounded-full border border-line bg-white/[0.04] p-1'
        role='radiogroup'
        aria-label={label}
      >
        {options.map((o) => (
          <button
            key={o.value}
            role='radio'
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
              value === o.value
                ? 'bg-white text-black shadow-[0_1px_12px_rgba(255,255,255,0.15)]'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
