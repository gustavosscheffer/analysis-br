import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const FILE = path.join(process.cwd(), 'src', 'data', 'transfers.json');

// GET /api/transfers -> estimated vote transfers between rounds (built offline by
// `npm run build:transfers` from ~5,570 municipal results)
export async function GET() {
  try {
    const json = await readFile(FILE, 'utf8');
    return new NextResponse(json, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'A estimativa ainda não foi gerada. Rode "npm run build:transfers" para baixar os resultados municipais do TSE.',
      },
      { status: 404 },
    );
  }
}
