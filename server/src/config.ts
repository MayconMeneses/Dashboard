import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const BUNDLED_BOUNDARY = resolve(import.meta.dirname, '../../boundary/croata-ibge.geojson');

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  dbFile: string;
  uploadDir: string;
  maxUploadBytes: number;
  /** Confia no X-Forwarded-For do proxy reverso (padrão: false). */
  trustProxy: boolean;
  secureCookies: boolean;
  tileUrl: string | null;
  tileAttribution: string;
  sessionHours: number;
  webDist: string | null;
  boundaryFile: string | null;
  boundarySource: string;
  /** chave da API de mapas-base CARTO (opcional; nunca fica no código) */
  cartoKey: string | null;
  /** GeoJSON oficial opcional do Brasil (com UFs) e do Ceará, para os mapas de localização */
  brasilGeojson: string | null;
  cearaGeojson: string | null;
}

function numberEnv(env: NodeJS.ProcessEnv, name: string, fallback: number, valid: (n: number) => boolean, hint: string): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || !valid(n)) throw new Error(`${name} inválido: "${raw}". ${hint}`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Config> = {}): Config {
  const dataDir = resolve(env.DATA_DIR ?? './data');
  const port = numberEnv(env, 'PORT', 3000, (n) => Number.isInteger(n) && n >= 1 && n <= 65535, 'Use um número inteiro entre 1 e 65535.');
  const sessionHours = numberEnv(env, 'SESSION_HOURS', 12, (n) => n > 0, 'Use um número maior que zero.');
  const maxUploadMb = numberEnv(env, 'MAX_UPLOAD_MB', 25, (n) => n > 0, 'Use um número maior que zero.');
  return {
    port,
    host: env.HOST ?? '127.0.0.1',
    dataDir,
    dbFile: resolve(dataDir, 'dashboard.sqlite'),
    uploadDir: resolve(dataDir, 'uploads'),
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    trustProxy: (env.TRUST_PROXY ?? '').toLowerCase() === 'true',
    secureCookies: env.COOKIE_SECURE === 'true',
    // Mapa-base: por padrão OpenStreetMap. Use TILE_URL="" para desativar (sem requisições a terceiros).
    tileUrl: env.TILE_URL === undefined ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' : env.TILE_URL || null,
    tileAttribution: env.TILE_ATTRIBUTION ?? '© colaboradores do OpenStreetMap',
    sessionHours,
    webDist: resolve(import.meta.dirname, '../../web/dist'),
    // Limite municipal oficial (GeoJSON) opcional, ex.: malha municipal do IBGE. Nunca é desenhado um limite "inventado".
    cartoKey: env.CARTO_API_KEY?.trim() || null,
    brasilGeojson: env.BRASIL_GEOJSON ? resolve(env.BRASIL_GEOJSON) : null,
    cearaGeojson: env.CEARA_GEOJSON ? resolve(env.CEARA_GEOJSON) : null,
    boundaryFile: env.BOUNDARY_FILE ? resolve(env.BOUNDARY_FILE) : existsSync(BUNDLED_BOUNDARY) ? BUNDLED_BOUNDARY : null,
    boundarySource:
      env.BOUNDARY_SOURCE ??
      (env.BOUNDARY_FILE
        ? 'Limite municipal fornecido pelo administrador'
        : 'IBGE – Mapa Municipal de Croatá-CE (2304236), Malha Territorial ed. 04/2021; contorno vetorizado do PDF (precisão aproximada)'),
    ...overrides,
  };
}
