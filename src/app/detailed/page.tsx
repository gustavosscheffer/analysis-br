import type { Metadata } from 'next';
import DetailedAnalysis from '@/components/detailed/DetailedAnalysis';

export const metadata: Metadata = {
  title: 'Análise detalhada',
};

export default function DetailedPage() {
  return <DetailedAnalysis />;
}
