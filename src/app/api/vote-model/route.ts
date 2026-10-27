import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const FILE = path.join(process.cwd(), 'src', 'data', 'vote-model.json');

// GET /api/vote-model -> municipal vote model results (built offline by
// `python3 scripts/train-vote-model.py`)
export async function GET() {
  try {
    const json = await readFile(FILE, 'utf8');
    return new NextResponse(json, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control':
          'public, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'O modelo ainda não foi treinado. Rode "npm run fetch:municipal" e "python3 scripts/train-vote-model.py".',
      },
      { status: 404 },
    );
  }
}
