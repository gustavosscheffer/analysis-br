'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS } from '@/lib/navigation';

export default function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className='sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur'>
      <div className='mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between'>
        <Link href='/' className='flex items-center gap-3'>
          <span
            className='flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-xs font-bold text-surface'
            aria-hidden
          >
            BR
          </span>
          <span className='text-lg font-extrabold tracking-[0.2em] text-ink'>
            ANALYSIS BR
          </span>
        </Link>

        <nav
          aria-label='Análises'
          className='-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0'
        >
          <ul className='flex gap-1 whitespace-nowrap'>
            {NAV_ITEMS.map((item) => {
              if (!item.href) {
                return (
                  <li key={item.label}>
                    <span
                      aria-disabled
                      className='flex cursor-not-allowed items-center gap-2 rounded-md px-3 py-1.5 text-sm text-ink-3'
                    >
                      {item.label}
                      {item.soon && (
                        <span className='rounded-full border border-line px-1.5 py-px text-[10px] uppercase tracking-wider'>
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
                    className={`block rounded-md px-3 py-1.5 text-sm transition ${
                      active
                        ? 'bg-ink text-surface'
                        : 'text-ink-2 hover:bg-neutral hover:text-ink'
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
