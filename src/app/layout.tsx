import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Analysis BR', template: '%s · Analysis BR' },
  description:
    'Análises interativas com mapa do Brasil: cenário político, cenário econômico e assistencialismo.',
};

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang='pt-BR'
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className='min-h-screen font-sans antialiased'>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
