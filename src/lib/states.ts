// Region names are shown in the UI, so they stay in Portuguese.
export type Region = 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul';

export interface StateInfo {
  code: string; // lowercase, same as TSE files and the map ids ("sp")
  name: string;
  region: Region;
}

export const STATES: StateInfo[] = [
  { code: 'ac', name: 'Acre', region: 'Norte' },
  { code: 'al', name: 'Alagoas', region: 'Nordeste' },
  { code: 'ap', name: 'Amapá', region: 'Norte' },
  { code: 'am', name: 'Amazonas', region: 'Norte' },
  { code: 'ba', name: 'Bahia', region: 'Nordeste' },
  { code: 'ce', name: 'Ceará', region: 'Nordeste' },
  { code: 'df', name: 'Distrito Federal', region: 'Centro-Oeste' },
  { code: 'es', name: 'Espírito Santo', region: 'Sudeste' },
  { code: 'go', name: 'Goiás', region: 'Centro-Oeste' },
  { code: 'ma', name: 'Maranhão', region: 'Nordeste' },
  { code: 'mt', name: 'Mato Grosso', region: 'Centro-Oeste' },
  { code: 'ms', name: 'Mato Grosso do Sul', region: 'Centro-Oeste' },
  { code: 'mg', name: 'Minas Gerais', region: 'Sudeste' },
  { code: 'pa', name: 'Pará', region: 'Norte' },
  { code: 'pb', name: 'Paraíba', region: 'Nordeste' },
  { code: 'pr', name: 'Paraná', region: 'Sul' },
  { code: 'pe', name: 'Pernambuco', region: 'Nordeste' },
  { code: 'pi', name: 'Piauí', region: 'Nordeste' },
  { code: 'rj', name: 'Rio de Janeiro', region: 'Sudeste' },
  { code: 'rn', name: 'Rio Grande do Norte', region: 'Nordeste' },
  { code: 'rs', name: 'Rio Grande do Sul', region: 'Sul' },
  { code: 'ro', name: 'Rondônia', region: 'Norte' },
  { code: 'rr', name: 'Roraima', region: 'Norte' },
  { code: 'sc', name: 'Santa Catarina', region: 'Sul' },
  { code: 'sp', name: 'São Paulo', region: 'Sudeste' },
  { code: 'se', name: 'Sergipe', region: 'Nordeste' },
  { code: 'to', name: 'Tocantins', region: 'Norte' },
];

export const STATES_BY_CODE: Record<string, StateInfo> = Object.fromEntries(
  STATES.map((s) => [s.code, s]),
);
