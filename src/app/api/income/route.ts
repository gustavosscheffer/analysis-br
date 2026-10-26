import { NextResponse } from 'next/server';
import { INCOME } from '@/lib/income';

// GET /api/income -> household income per capita by state (IBGE, PNAD Contínua)
export function GET() {
  return NextResponse.json(INCOME, {
    headers: {
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}
