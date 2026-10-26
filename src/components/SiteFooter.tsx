import Link from 'next/link';
import { BrandMark } from './SiteHeader';
import { NAV_ITEMS } from '@/lib/navigation';

export default function SiteFooter() {
  return (
    <footer className='mt-24 border-t border-white/[0.06]'>
      <div className='mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1fr_auto_auto]'>
        <div>
          <div className='flex items-center gap-2.5'>
            <BrandMark size={24} />
            <span className='text-[12px] font-semibold tracking-[0.18em]'>
              ANALYSIS BR
            </span>
          </div>
          <p className='mt-4 max-w-xs text-sm text-ink-3'>
            Análises interativas com dados públicos sobre o Brasil.
          </p>
        </div>

        <div>
          <p className='mb-3 text-xs font-medium text-ink'>Análises</p>
          <ul className='space-y-2 text-sm text-ink-3'>
            {NAV_ITEMS.map((item) =>
              item.href ? (
                <li key={item.label}>
                  <Link href={item.href} className='hover:text-ink'>
                    {item.label}
                  </Link>
                </li>
              ) : (
                <li key={item.label}>{item.label} · em breve</li>
              ),
            )}
          </ul>
        </div>

        <div>
          <p className='mb-3 text-xs font-medium text-ink'>Fontes</p>
          <ul className='space-y-2 text-sm text-ink-3'>
            <li>
              <a
                className='hover:text-ink'
                href='https://resultados.tse.jus.br/oficial/app/index.html'
                target='_blank'
                rel='noreferrer'
              >
                TSE — Resultados
              </a>
            </li>
            <li>
              <a
                className='hover:text-ink'
                href='https://www.ibge.gov.br/estatisticas/sociais/trabalho/17270-pnad-continua.html'
                target='_blank'
                rel='noreferrer'
              >
                IBGE — PNAD Contínua
              </a>
            </li>
            <li>Mapa: @svg-maps/brazil (CC BY 4.0)</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
