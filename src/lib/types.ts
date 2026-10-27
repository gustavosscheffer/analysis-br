export type Round = 1 | 2;

export interface CandidateResult {
  number: string;
  name: string; // ballot name
  party: string;
  votes: number;
  pct: number; // % of valid votes
  status?: string; // as reported by TSE ("Eleito", "2º turno", ...)
  elected?: boolean; // TSE flag `e`: elected, or qualified for the 2nd round
  photoId?: string; // TSE `sqcand`, used to build the photo URL
}

export interface AreaResult {
  area: string; // state code ("sp") or "br" for the whole country
  countedPct: number; // % of polling sections counted
  final: boolean;
  electorate: number;
  turnout: number;
  abstentionPct: number;
  validVotes: number;
  blankVotes: number;
  nullVotes: number;
  candidates: CandidateResult[]; // sorted by votes, desc
}

export interface ElectionResponse {
  round: Round;
  electionCode: string; // TSE election code
  updatedAt: string | null;
  source: string;
  national: AreaResult | null;
  states: AreaResult[];
  errors: { area: string; message: string }[];
}

export interface StateIncome {
  state: string;
  value: number; // R$ / month
}

export interface IncomeResponse {
  year: number;
  indicator: string;
  unit: string;
  national: number;
  states: StateIncome[];
  source: { name: string; url: string };
  notes: string[];
}

// ---------- vote transfers between rounds (ecological inference) ----------

export type TransferOptionKind =
  'candidate' | 'others' | 'blank_null' | 'abstention';

export interface TransferOption {
  key: string;
  label: string; // shown in the UI (Portuguese)
  kind: TransferOptionKind;
  number?: string;
  party?: string;
}

export interface TransferGroup {
  key: string; // 'br' | 'low' | 'mid' | 'high'
  label: string;
  states: string[];
  observations: number; // municipalities used
  r2: number;
  /** matrix[origin][destination] = share of the origin's voters (0–1) */
  matrix: number[][];
  lower: number[][]; // 5th percentile (bootstrap)
  upper: number[][]; // 95th percentile (bootstrap)
  /** people in each 1st-round origin (votes, blank/null or abstentions) */
  originVotes: number[];
}

export interface TransfersResponse {
  generatedAt: string;
  method: string;
  electionCodes: { 1: string; 2: string };
  origins: TransferOption[];
  destinations: TransferOption[];
  /**
   * Share of each origin's estimate that comes from the data rather than from
   * the prior (0–1). Below 0.5 the origin is flagged as "pouca informação".
   */
  originDataShare?: number[];
  national: TransferGroup;
  groups: TransferGroup[];
  notes: string[];
}

// ---------- public security (FBSP) ----------

export interface StateSecurity {
  state: string;
  value: number; // MVI per 100k, latest year
  previous: number; // MVI per 100k, previous year
}

export interface SecurityResponse {
  year: number;
  previousYear: number;
  indicator: string; // UI text
  unit: string; // UI text
  national: number;
  nationalPrevious: number;
  states: StateSecurity[];
  source: { name: string; url: string };
  notes: string[];
}

// ---------- socioeconomic factors (income, violence, urbanization, education) ----------

export type SocialFactorKey =
  'income' | 'violence' | 'urbanization' | 'education';
export type EconomicFactorKey =
  | 'gdpPerCapita'
  | 'gini'
  | 'poverty'
  | 'unemployment'
  | 'informality'
  | 'formalJobs'
  | 'unemploymentChange'
  | 'incomeGrowth'
  | 'gdpGrowth'
  | 'agriculture';
export type FactorKey = SocialFactorKey | EconomicFactorKey;

export interface FactorData {
  key: FactorKey;
  year: number;
  national: number;
  values: Record<string, number>; // state code → value
  previous?: { year: number; national: number; values: Record<string, number> };
  source: { name: string; url: string };
  notes: string[];
}

export interface FactorsResponse {
  factors: FactorData[];
}

// ---------- vote model (scripts/train-vote-model.py) ----------

export interface ModelMetrics {
  mae: number; // p.p., each municipality counts the same
  maeWeighted: number; // p.p., weighted by valid votes
  r2: number;
  within5: number; // share of municipalities within ±5 p.p.
}

export interface ModelResult {
  features: 'socio' | 'geo' | 'none';
  model: 'linear' | 'boosting' | 'national';
  cv: ModelMetrics;
  leaveStateOut?: ModelMetrics;
}

export interface ModelMunicipality {
  tse: string;
  ibge: number;
  name: string;
  uf: string;
  pop: number;
  valid: number;
  actual: number; // % of the target candidate among the two finalists
  predicted: number; // out-of-fold, socioeconomic gradient boosting
  lat: number;
  lon: number;
}

export interface VoteModelResponse {
  generatedAt: string;
  target: string; // candidate number
  finalists: string[];
  observations: number;
  dropped: number;
  nationalShare: number;
  features: Record<string, { label: string; unit: string }>;
  models: Record<string, ModelResult>;
  importance: Record<'socio' | 'geo', { key: string; increase: number }[]>;
  partialDependence: { key: string; x: number[]; y: number[] }[];
  states: {
    state: string;
    actual: number;
    predicted: number;
    residual: number;
    municipalities: number;
  }[];
  municipalities: ModelMunicipality[];
  method: string;
}
