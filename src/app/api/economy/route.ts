import { NextResponse } from 'next/server';
import { buildEconomy } from '@/lib/factors-data';

// GET /api/economy -> economic indicators by state (+ income, the control variable)
export function GET() {
  return NextResponse.json(buildEconomy(), {
    headers: {
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}
