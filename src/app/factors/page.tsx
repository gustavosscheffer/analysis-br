import { redirect } from 'next/navigation';

// The factors page is now the home page.
export default async function FactorsPage({
  searchParams,
}: {
  searchParams: Promise<{ fator?: string }>;
}) {
  const { fator } = await searchParams;
  redirect(fator ? `/?fator=${encodeURIComponent(fator)}` : '/');
}
