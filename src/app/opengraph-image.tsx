import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import brazilMap from '@svg-maps/brazil';
import { incomeRamp } from '@/lib/colors';
import { INCOME } from '@/lib/income';

// Link preview image (WhatsApp, X, LinkedIn, Slack…). Rendered once at build time.
export const alt =
  'Analysis BR — eleição presidencial de 2026 cruzada com renda, violência, urbanização e escolaridade dos estados';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const brazil = brazilMap as unknown as {
  viewBox: string;
  locations: { id: string; path: string }[];
};

const FONT_DIR = path.join(
  process.cwd(),
  'node_modules/geist/dist/fonts/geist-sans',
);

/** States colored by income rank with the site's violet ramp. */
function stateColors() {
  const ramp = incomeRamp(true);
  const sorted = [...INCOME.states].sort((a, b) => a.value - b.value);
  return new Map(
    sorted.map((s, i) => [
      s.state,
      ramp[
        Math.min(ramp.length - 1, Math.floor((i / sorted.length) * ramp.length))
      ],
    ]),
  );
}

export default async function OpengraphImage() {
  const [regular, semibold] = await Promise.all([
    readFile(path.join(FONT_DIR, 'Geist-Regular.ttf')),
    readFile(path.join(FONT_DIR, 'Geist-SemiBold.ttf')),
  ]);
  const colors = stateColors();

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        backgroundColor: '#000',
        // violet glow, as in the site's hero
        backgroundImage:
          'radial-gradient(circle at 76% 0%, rgba(98,80,214,0.42) 0%, rgba(98,80,214,0.16) 28%, rgba(98,80,214,0.04) 46%, rgba(0,0,0,0) 62%)',
        color: '#fff',
        fontFamily: 'Geist',
        position: 'relative',
      }}
    >
      {/* text column */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 0 60px 72px',
          width: 640,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: '#fff',
              color: '#000',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 19,
              fontWeight: 600,
              letterSpacing: -0.5,
            }}
          >
            BR
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: 4,
            }}
          >
            ANALYSIS BR
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              alignSelf: 'flex-start',
              alignItems: 'center',
              gap: 10,
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: 999,
              padding: '8px 18px',
              fontSize: 20,
              color: 'rgba(255,255,255,0.7)',
              marginBottom: 28,
            }}
          >
            <div
              style={{
                width: 9,
                height: 9,
                borderRadius: 999,
                background: '#9085e9',
                display: 'flex',
              }}
            />
            Eleições 2026 · Presidente
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 96,
              fontWeight: 600,
              lineHeight: 0.98,
              letterSpacing: -4,
            }}
          >
            <span>Fatores</span>
            <span style={{ color: 'rgba(255,255,255,0.45)' }}>x voto</span>
          </div>
          <div
            style={{
              display: 'flex',
              marginTop: 28,
              fontSize: 27,
              lineHeight: 1.35,
              color: 'rgba(255,255,255,0.68)',
            }}
          >
            Renda, violência, urbanização e escolaridade dos estados lado a lado
            com o voto para presidente.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            fontSize: 18,
            color: 'rgba(255,255,255,0.45)',
          }}
        >
          Dados: TSE · IBGE · Fórum Brasileiro de Segurança Pública
        </div>
      </div>

      {/* map */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          paddingRight: 48,
        }}
      >
        <svg width={500} height={521} viewBox={brazil.viewBox}>
          {brazil.locations.map((l) => (
            <path
              key={l.id}
              d={l.path}
              fill={colors.get(l.id) ?? '#2b2450'}
              stroke='#000'
              strokeWidth={1.4}
            />
          ))}
        </svg>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: 'Geist', data: regular, weight: 400, style: 'normal' },
        { name: 'Geist', data: semibold, weight: 600, style: 'normal' },
      ],
    },
  );
}
