# Voto x Renda — Eleições 2026

Mapa interativo do Brasil com o resultado da eleição presidencial de 2026 por estado, cruzado com a
renda domiciliar per capita (IBGE). Projeto de portfólio em **Next.js 16 + React 19 + TypeScript + Tailwind 4**.

## Funcionalidades (v1)

- Menu superior com as análises; novas rotas entram em `src/lib/navigation.ts`
- **Análise detalhada** (`/detailed`): voto por região e por faixa de renda, correlação dentro de cada região, extremos de renda e mudança do 1º para o 2º turno
- **Visão geral — Fatores x Voto** (`/?fator=income|violence|urbanization|education`): placar nacional com os cards dos candidatos +: renda, violência, urbanização e escolaridade lado a lado — mapa do fator, dispersão fator x voto, correlação simples e parcial (descontada a renda), comparação "qual fator pesa mais?" com matriz de correlação entre fatores, voto por tercil e tabela com todos os indicadores. `/factors` e `/security` redirecionam para `/`

- Mapa do Brasil por UF, colorido pelo vencedor (intensidade = % de votos válidos) ou pela renda per capita
- Alternância entre 1º e 2º turno
- Painel do estado: votos por candidato, renda vs. média nacional, abstenção, brancos/nulos, totalização
- Gráfico de dispersão **renda x % de votos** com linha de tendência e correlação de Pearson (r)
- Tabela ordenável com todos os estados (mapa, gráfico e tabela compartilham a seleção)
- Tema claro/escuro automático, navegação por teclado no mapa

## Arquitetura

```
src/
  app/
    page.tsx               / → Visão geral (mapa, dispersão, tabela)
    detailed/page.tsx      /detailed → Análise detalhada
    api/election/route.ts  GET /api/election?round=1|2 → busca o TSE em runtime (28 arquivos, com cache)
    api/income/route.ts    GET /api/income             → renda per capita por UF (IBGE)
    api/transfers/route.ts GET /api/transfers          → transferência de votos entre turnos (src/data/transfers.json)
    layout.tsx             header com o menu (SiteHeader) em todas as páginas
  hooks/
    useAnalysisData.ts     useElection / useIncome (com cache entre páginas) e useNeutral
  lib/
    tse.ts                 cliente + parser dos arquivos do TSE (EA20 "resultado unificado")
    ecological.ts          inferência ecológica (regressão com restrições + bootstrap)
    analysis.ts            junção TSE + IBGE e agregações (região, faixas de renda)
    navigation.ts          itens do menu superior (rotas futuras marcadas como "em breve")
    income.ts              dados do IBGE (PNAD Contínua 2025)
    colors.ts, stats.ts, states.ts, types.ts
  components/
    SiteHeader.tsx         marca ANALYSIS BR + menu
    Dashboard.tsx          visão geral
    BrazilMap.tsx, IncomeVoteScatter.tsx, StatePanel.tsx, StatesTable.tsx, SegmentedControl.tsx
    detailed/              voto por região, por faixa de renda, correlação por região,
                           extremos de renda, 1º → 2º turno
```

### Fonte dos votos (TSE)

Arquivos públicos do Portal de Resultados:

```
https://resultados.tse.jus.br/oficial/ele2026/{eleicao}/dados/{uf}/{uf}-c0001-e{eleicao:6}-u.json
```

- `c0001` = Presidente · `6257` = 1º turno · `6258` = 2º turno (Eleição Geral Federal 2026)
- Estrutura: `carg → agr → par → cand` (`n`, `nmu`, `vap`, `pvap`), totais em `v`, `e`, `s`
- O TSE bloqueia IPs com mais de 100 req/s ou muitos 404 seguidos. Por isso as URLs são fixas e
  as respostas ficam em cache (`TSE_REVALIDATE`, padrão 1h).

Documentação: [Informações técnicas sobre a divulgação de resultados](https://www.tse.jus.br/eleicoes/informacoes-tecnicas-sobre-a-divulgacao-de-resultados).

### Fonte da renda (IBGE)

Rendimento nominal mensal domiciliar per capita 2025 (PNAD Contínua), divulgado anualmente pelo IBGE.
Como muda uma vez por ano, fica versionado em `src/lib/income.ts`.

### Fatores socioeconômicos

Versionados em `src/lib/` e servidos por `GET /api/factors`:

| Fator | Indicador | Fonte |
| --- | --- | --- |
| Renda | Rendimento domiciliar per capita 2025 (R$) | IBGE — PNAD Contínua |
| Violência | Mortes violentas intencionais por 100 mil hab., 2025 | FBSP — Anuário Brasileiro de Segurança Pública 2026, Tabela 01 |
| Urbanização | % da população em área urbana, 2022 | IBGE — Censo 2022 ([SIDRA 9923](https://sidra.ibge.gov.br/tabela/9923)) |
| Escolaridade | Média de anos de estudo, 25 anos ou mais, 2025 | IBGE — PNAD Contínua ([SIDRA 7126](https://sidra.ibge.gov.br/tabela/7126)) |

### Cenário econômico (`/economy?fator=...`)

Mesma análise da Visão geral (mapa, dispersão, correlação descontada a renda, comparação, tercis
e tabela), com dez indicadores em `src/lib/economy.ts`, servidos por `GET /api/economy`:

| Grupo | Indicador | Fonte |
| --- | --- | --- |
| Riqueza e desigualdade | PIB per capita 2023 | IBGE Contas Regionais ([SIDRA 5938](https://sidra.ibge.gov.br/tabela/5938)) ÷ Censo 2022 ([SIDRA 4709](https://sidra.ibge.gov.br/tabela/4709)) |
| | Índice de Gini 2025 | PNAD Contínua ([SIDRA 7435](https://sidra.ibge.gov.br/tabela/7435)) |
| | % na pobreza 2024 (US$ 6,85 PPC/dia) | IBGE, Síntese de Indicadores Sociais 2025 |
| Trabalho | Desemprego, 2º tri 2026 | PNAD Contínua ([SIDRA 4099](https://sidra.ibge.gov.br/tabela/4099)) |
| | Informalidade, 2º tri 2026 | PNAD Contínua ([SIDRA 8529](https://sidra.ibge.gov.br/tabela/8529)) |
| | Variação do emprego com carteira (setor privado), 2º tri 2025 → 2026 | PNAD Contínua ([SIDRA 4097](https://sidra.ibge.gov.br/tabela/4097)) |
| Momento econômico | Variação do desemprego, 2º tri 2025 → 2026 | PNAD Contínua ([SIDRA 4099](https://sidra.ibge.gov.br/tabela/4099)) |
| | Crescimento real da renda per capita 2024 → 2025 | PNAD Contínua ([SIDRA 7533](https://sidra.ibge.gov.br/tabela/7533)) |
| | Crescimento real do PIB 2023 | IBGE Contas Regionais 2023 |
| Estrutura | Peso da agropecuária no valor adicionado 2021 | [SIDRA 5938](https://sidra.ibge.gov.br/tabela/5938) (último ano aberto por setor) |

A página reaproveita `FactorAnalysis` com um "conjunto de fatores" (`FACTOR_SETS` em
`src/lib/factors.ts`).

### Modelo preditivo (`/model`)

Prevê o percentual do candidato mais votado no 2º turno em cada um dos 5.570 municípios a partir
do perfil socioeconômico (Censo 2022 e PIB dos Municípios) e mostra onde o voto fugiu do previsto.

```bash
npm run fetch:municipal                       # baixa os indicadores municipais do IBGE (.cache/ibge)
pip install -r scripts/requirements.txt       # numpy, pandas, scikit-learn
python3 scripts/train-vote-model.py           # treina e grava src/data/vote-model.json (~4 min)
python3 scripts/build-municipal-map.py        # (opcional) refaz public/geo/municipalities.json
```

- Variáveis: renda per capita mediana, alfabetização, idade mediana, índice de envelhecimento,
  % urbana, população, densidade, PIB per capita e peso da agropecuária, indústria e setor
  público. Cor/raça e religião ficaram de fora de propósito.
- Modelos: regressão linear (referência) e gradient boosting, com e sem geografia (região,
  latitude, longitude), ponderados pelos votos válidos.
- Tudo fora da amostra: validação cruzada em 5 partes e, no teste mais difícil, um estado inteiro
  fora do treino. Resultado (só socioeconômico, gradient boosting): erro médio de 6,0 p.p.,
  R² 0,76; com um estado fora, R² 0,67. Com geografia: 4,6 p.p., R² 0,86.
- Importância das variáveis por permutação (fora da amostra) e curvas de dependência parcial.
- O mapa "onde o voto surpreendeu" usa os resíduos fora da amostra do modelo socioeconômico.
- Códigos TSE → IBGE: [betafcc/Municipios-Brasileiros-TSE](https://github.com/betafcc/Municipios-Brasileiros-TSE);
  coordenadas: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros);
  malha: [tbrugz/geodata-br](https://github.com/tbrugz/geodata-br) (CC0, a partir do IBGE).

### Transferência de votos entre turnos (inferência ecológica)

A seção "Para onde foram os eleitores de cada candidato" (em `/detailed`) estima o que os
eleitores de cada candidato do 1º turno — e quem anulou ou não votou — fizeram no 2º turno.

Como são ~5.570 municípios × 2 turnos, os dados **não** são buscados em tempo real: um script
baixa os arquivos municipais do TSE uma vez, faz a estimativa e grava `src/data/transfers.json`
(commite esse arquivo).

```bash
npm run build:transfers            # ~10 min na primeira vez (≈ 25 req/s para não ser bloqueado)
npm run build:transfers -- --fresh # ignora o cache local (.cache/tse)
```

- Lista os municípios pelo arquivo de abrangência de cada estado (`{uf}-e{eleição}-ab.json`) e
  baixa `{uf}{município}-c0001-e{eleição}-u.json` dos dois turnos.
- Método: inferência ecológica **hierárquica** — uma matriz de transferência por estado
  (regressão de Goodman com restrições: taxas entre 0 e 1 somando 100%, ponderada pelo
  eleitorado), puxada para a matriz da sua região, que por sua vez é puxada para a do Brasil
  (penalidade ridge, resolvida com FISTA). A força de cada nível é escolhida a cada execução por
  validação cruzada em 5 partes entre municípios; com os dados de 2026 o erro fora da amostra é
  cerca de metade do de uma matriz única nacional. No simulador (sem variação regional) a
  validação cruzada volta sozinha para uma matriz única.
- Os grupos (Brasil e faixas de renda) somam as matrizes dos estados pelo número de pessoas em
  cada origem; intervalos de 90% por bootstrap (200 reamostragens de municípios dentro de cada
  estado, refazendo todos os níveis).
- Candidatos eliminados só aparecem separados quando os dados os identificam (≥ 50% da
  estimativa vem dos dados, medido refazendo o modelo com prioris opostas); o resto vai para
  "Outros candidatos". Origens abaixo disso aparecem marcadas como "pouca informação".
- É uma estimativa, não uma medida individual.

## Convenções

Código (nomes, comentários, rotas, variáveis de ambiente) em inglês; textos da interface em português.

## Rodando

```bash
npm install
cp .env.example .env.local   # opcional
npm run dev                  # http://localhost:3000
```

Para testar contra o ambiente de simulação do TSE, troque `TSE_BASE_URL` e os códigos no `.env.local`.

## Próximos passos (ideias para v2)

- Nível municipal (arquivos `{uf}{municipio}-c0001-...`) com zoom no estado
- Outras variáveis socioeconômicas (IDH, Bolsa Família)
- Comparação 2022 x 2026

## Créditos

Votos: TSE · Renda, urbanização e escolaridade: IBGE · Violência: FBSP · Mapa: [@svg-maps/brazil](https://www.npmjs.com/package/@svg-maps/brazil) (CC BY 4.0)
