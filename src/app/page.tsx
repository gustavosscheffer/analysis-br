import type { Metadata } from 'next';
import FactorAnalysis from '@/components/factors/FactorAnalysis';
import { isFactorIn, SOCIAL_SET } from '@/lib/factors';

export const metadata: Metadata = { title: 'Visão geral' };

// Home: factors x vote (income, violence, urbanization, education).
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ fator?: string }>;
}) {
  const { fator } = await searchParams;
  return (
    <FactorAnalysis
      initialFactor={isFactorIn(SOCIAL_SET, fator) ? fator : undefined}
    />
  );
}
