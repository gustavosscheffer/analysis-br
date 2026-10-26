import { NextResponse } from 'next/server';
import { buildFactors } from '@/lib/factors-data';

// GET /api/factors -> income, violence, urbanization and education by state
export function GET() {
  return NextResponse.json(buildFactors(), {
    headers: {
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}
