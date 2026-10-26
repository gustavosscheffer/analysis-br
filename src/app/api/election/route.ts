import { NextRequest, NextResponse } from 'next/server';
import { fetchElection } from '@/lib/tse';
import type { Round } from '@/lib/types';

// GET /api/election?round=1|2  -> presidential result for Brazil and the 27 states
export async function GET(req: NextRequest) {
  const round = req.nextUrl.searchParams.get('round') ?? '2';
  if (round !== '1' && round !== '2') {
    return NextResponse.json(
      { error: "O parâmetro 'round' deve ser 1 ou 2." },
      { status: 400 },
    );
  }

  try {
    const data = await fetchElection(Number(round) as Round);
    const allFailed = data.states.length === 0;
    return NextResponse.json(data, {
      status: allFailed ? 502 : 200,
      headers: allFailed
        ? {}
        : {
            'Cache-Control':
              'public, s-maxage=600, stale-while-revalidate=3600',
          },
    });
  } catch (e) {
    return NextResponse.json(
      {
        error: 'Falha ao consultar o TSE.',
        detail: e instanceof Error ? e.message : String(e),
      },
      { status: 502 },
    );
  }
}
