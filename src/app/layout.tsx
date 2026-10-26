import type { Metadata } from 'next';
import SiteHeader from '@/components/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Analysis BR', template: '%s · Analysis BR' },
  description:
    'Análises interativas com mapa do Brasil: cenário político, cenário econômico e assistencialismo.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang='pt-BR'>
      <body className='font-sans antialiased'>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
