'use client';

interface Props {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

export default function SegmentedControl({
  label,
  value,
  options,
  onChange,
}: Props) {
  return (
    <div>
      <p className='mb-1 text-xs text-ink-3'>{label}</p>
      <div
        className='inline-flex rounded-lg border border-line bg-surface p-0.5'
        role='radiogroup'
        aria-label={label}
      >
        {options.map((o) => (
          <button
            key={o.value}
            role='radio'
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-md px-3 py-1.5 text-sm transition ${
              value === o.value
                ? 'bg-ink text-surface'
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
