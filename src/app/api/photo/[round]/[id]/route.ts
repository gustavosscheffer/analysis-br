import { NextResponse } from 'next/server';
import { photoUrl } from '@/lib/tse';

const ONE_WEEK = 60 * 60 * 24 * 7;

// GET /api/photo/:round/:id -> official candidate photo from TSE (proxied + cached)
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ round: string; id: string }> },
) {
  const { round, id } = await params;
  if ((round !== '1' && round !== '2') || !/^\d{1,15}$/.test(id)) {
    return new NextResponse(null, { status: 400 });
  }

  const res = await fetch(photoUrl(Number(round) as 1 | 2, id), {
    headers: { 'User-Agent': 'eleicoes-br (portfolio project)' },
    next: { revalidate: ONE_WEEK },
  }).catch(() => null);

  if (!res?.ok) return new NextResponse(null, { status: res?.status ?? 502 });

  return new NextResponse(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'image/jpeg',
      'Cache-Control': `public, max-age=${ONE_WEEK}, s-maxage=${ONE_WEEK}, immutable`,
    },
  });
}
