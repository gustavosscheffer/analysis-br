import type { Metadata } from 'next';
import FactorAnalysis from '@/components/factors/FactorAnalysis';
import { ECONOMY_SET, isFactorIn } from '@/lib/factors';

export const metadata: Metadata = { title: 'Cenário econômico' };

export default async function EconomyPage({
  searchParams,
}: {
  searchParams: Promise<{ fator?: string }>;
}) {
  const { fator } = await searchParams;
  return (
    <FactorAnalysis
      setId='economy'
      initialFactor={isFactorIn(ECONOMY_SET, fator) ? fator : undefined}
    />
  );
}
