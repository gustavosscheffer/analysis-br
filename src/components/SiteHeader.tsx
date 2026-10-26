'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS } from '@/lib/navigation';

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      className='flex items-center justify-center rounded-[9px] bg-white text-[11px] font-bold tracking-tight text-black'
      style={{ width: size, height: size }}
      aria-hidden
    >
      BR
    </span>
  );
}

export default function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className='sticky top-0 z-30 border-b border-white/[0.06] bg-black/70 backdrop-blur-xl backdrop-saturate-150'>
      <div className='mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6'>
        <Link href='/' className='flex shrink-0 items-center gap-2.5'>
          <BrandMark />
          <span className='text-[13px] font-semibold tracking-[0.18em] text-ink'>
            ANALYSIS BR
          </span>
        </Link>

        <nav
          aria-label='Análises'
          className='-mr-4 overflow-x-auto pr-4 sm:mr-0 sm:pr-0'
        >
          <ul className='flex items-center gap-1 whitespace-nowrap text-[13px]'>
            {NAV_ITEMS.map((item) => {
              if (!item.href) {
                return (
                  <li key={item.label} className='hidden md:block'>
                    <span
                      aria-disabled
                      className='flex cursor-not-allowed items-center gap-1.5 rounded-full px-3 py-1.5 text-ink-3'
                    >
                      {item.label}
                      {item.soon && (
                        <span className='rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] uppercase tracking-wider text-ink-3'>
                          em breve
                        </span>
                      )}
                    </span>
                  </li>
                );
              }
              const active = pathname === item.href;
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`block rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                      active
                        ? 'bg-white text-black'
                        : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
