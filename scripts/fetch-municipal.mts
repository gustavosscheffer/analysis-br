/**
 * Downloads municipal socioeconomic indicators from IBGE (SIDRA API) and writes
 * .cache/ibge/municipal-features.json, the input of the vote model.
 *
 *   npm run fetch:municipal            # uses the local cache when present
 *   npm run fetch:municipal -- --fresh # downloads everything again
 *
 * Six requests in total (one per SIDRA table, all 5,570 municipalities each).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const CACHE_DIR = path.join(process.cwd(), '.cache', 'ibge');
const OUT_FILE = path.join(CACHE_DIR, 'municipal-features.json');
const FRESH = process.argv.includes('--fresh');
const API = 'https://apisidra.ibge.gov.br/values';

interface Query {
  id: string;
  path: string; // SIDRA API path after /values
  description: string;
  /** feature name for each (variable code, year) pair */
  features: Record<string, string>; // `${variable}|${year}` → feature
}

const QUERIES: Query[] = [
  {
    id: 'population',
    path: '/t/4714/n6/all/v/93,614/p/2022',
    description: 'Censo 2022: população e densidade demográfica',
    features: { '93|2022': 'population', '614|2022': 'density' },
  },
  {
    id: 'urban',
    path: '/t/9923/n6/all/v/1000093/p/2022/c1/1',
    description: 'Censo 2022: % da população em área urbana',
    features: { '1000093|2022': 'urbanPct' },
  },
  {
    id: 'gdp',
    path: '/t/5938/n6/all/v/37,516,520,528/p/2021,2023',
    description: 'PIB dos Municípios: PIB 2023 e participação dos setores 2021',
    features: {
      '37|2023': 'gdp2023', // R$ thousand
      '516|2021': 'agroPct',
      '520|2021': 'industryPct',
      '528|2021': 'publicAdminPct',
    },
  },
  {
    id: 'income',
    path: '/t/10295/n6/all/v/13431,13534/p/2022',
    description:
      'Censo 2022: rendimento domiciliar per capita (médio e mediano)',
    features: { '13431|2022': 'incomeMean', '13534|2022': 'incomeMedian' },
  },
  {
    id: 'literacy',
    path: '/t/9543/n6/all/v/2513/p/2022',
    description: 'Censo 2022: taxa de alfabetização (15 anos ou mais)',
    features: { '2513|2022': 'literacyPct' },
  },
  {
    id: 'age',
    path: '/t/9756/n6/all/v/10613,9175/p/2022',
    description: 'Censo 2022: idade mediana e índice de envelhecimento',
    features: { '10613|2022': 'medianAge', '9175|2022': 'agingIndex' },
  },
];

type Row = Record<string, string>;

async function getJson(q: Query): Promise<Row[]> {
  const file = path.join(CACHE_DIR, `${q.id}.json`);
  if (!FRESH && existsSync(file))
    return JSON.parse(await readFile(file, 'utf8'));
  const url = API + q.path;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const rows = JSON.parse(text) as Row[];
      if (!Array.isArray(rows) || rows.length < 2)
        throw new Error('resposta vazia');
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file, text);
      return rows;
    } catch (e) {
      if (attempt >= 3)
        throw new Error(
          `Falha ao baixar ${url}: ${e instanceof Error ? e.message : e}`,
        );
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

/** Finds the dimension key ("D1C", "D2C"…) whose header starts with `label`. */
function dimension(header: Row, label: string): string {
  const key = Object.keys(header).find(
    (k) => /^D\dC$/.test(k) && header[k].startsWith(label),
  );
  if (!key) throw new Error(`Dimensão "${label}" não encontrada`);
  return key;
}

function toNumber(v: string): number | null {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) ? n : null; // "-", "...", "X" → null
}

async function main() {
  const features = new Map<string, Record<string, number | null>>();
  const names = new Map<string, string>();

  for (const q of QUERIES) {
    process.stdout.write(`• ${q.description}… `);
    const [header, ...rows] = await getJson(q);
    const mun = dimension(header, 'Município (Código)');
    const munName = mun.replace(/C$/, 'N');
    const variable = dimension(header, 'Variável (Código)');
    const year = dimension(header, 'Ano (Código)');
    let used = 0;
    for (const r of rows) {
      const feature = q.features[`${r[variable]}|${r[year]}`];
      if (!feature) continue;
      const code = r[mun];
      const f = features.get(code) ?? {};
      f[feature] = toNumber(r.V);
      features.set(code, f);
      names.set(code, r[munName]);
      used++;
    }
    console.log(`${used} valores`);
  }

  const municipalities = [...features].map(([code, f]) => ({
    ibge: Number(code),
    name: names.get(code),
    ...f,
  }));
  const complete = municipalities.filter((m) =>
    QUERIES.every((q) =>
      Object.values(q.features).every(
        (k) => (m as Record<string, unknown>)[k] != null,
      ),
    ),
  ).length;

  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(
    OUT_FILE,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      sources: QUERIES.map((q) => ({
        id: q.id,
        description: q.description,
        url: API + q.path,
      })),
      municipalities,
    }),
  );
  console.log(
    `Pronto: ${path.relative(process.cwd(), OUT_FILE)} — ${municipalities.length} municípios (${complete} com todos os dados)`,
  );
}

main().catch((e) => {
  console.error('\nErro:', e instanceof Error ? e.message : e);
  process.exit(1);
});
