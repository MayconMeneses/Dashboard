import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import { formatDateTime } from './lib/format';
import type { Me, Summary } from './lib/types';
import { DashboardPage } from './pages/Dashboard';
import { ImportPage } from './pages/Import';
import { LoginPage } from './pages/Login';
import { ReportPage } from './pages/Report';
import { UsersPage } from './pages/Users';
import { AboutPage } from './pages/About';
import { IS_STATIC, getSnapshot } from './lib/static';
import { ManualPage } from './pages/Manual';

type Page = 'painel' | 'dados' | 'manual' | 'sobre' | 'relatorio' | 'usuarios';

function pageAllowed(me: Me, page: Page): boolean {
  if (page === 'painel' || page === 'relatorio') return true;
  if (page === 'usuarios') return !!me.permissions.administrar;
  if (page === 'dados') return me.permissions.importar;
  if (page === 'manual') return me.permissions.manual;
  return page === 'sobre' && IS_STATIC;
}

const staticMe = (): Me => ({
  username: 'visitante',
  role: 'leitor',
  permissions: { importar: false, manual: false, exportar: false, restrito: false, auditoria: false },
  map: { tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© colaboradores do OpenStreetMap', maxUploadMb: 0, cartoKey: getSnapshot()?.cartoKey ?? null },
});

export function App() {
  const [me, setMe] = useState<Me | null | undefined>(IS_STATIC ? staticMe() : undefined);
  const [meError, setMeError] = useState<string | null>(null);
  const [page, setPage] = useState<Page>('painel');
  const [version, setVersion] = useState<Summary['versao']>(null);
  const [dataEpoch, setDataEpoch] = useState(0);

  const loadMe = useCallback(() => {
    if (IS_STATIC) return;
    setMeError(null);
    api.get<Me>('/api/me').then(
      (m) => {
        setMe(m);
        setMeError(null);
      },
      (e: unknown) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          setMe(null);
          return;
        }
        setMeError(e instanceof ApiError ? e.message : 'Não foi possível verificar a sessão.');
      },
    );
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);

  const lastUser = useRef<string | null>(null);
  useEffect(() => {
    if (!me) {
      lastUser.current = null;
      return;
    }
    if (lastUser.current !== me.username) {
      lastUser.current = me.username;
      setPage('painel');
    } else if (!pageAllowed(me, page)) {
      setPage('painel');
    }
  }, [me, page]);

  const refresh = useCallback(() => setDataEpoch((n) => n + 1), []);
  useEffect(() => {
    if (!me) return;
    api.get<Summary>('/api/summary').then((s) => setVersion(s.versao), () => setVersion(null));
  }, [me, dataEpoch]);

  if (me === undefined) {
    return (
      <div className="container" style={{ marginTop: 24 }}>
        {meError ? (
          <div className="notice erro" role="alert">
            {meError} <button className="small" onClick={loadMe}>Tentar de novo</button>
          </div>
        ) : (
          <div role="status">Carregando…</div>
        )}
      </div>
    );
  }
  if (me === null) return <LoginPage onLogin={(m) => setMe(m)} />;

  const tabs: [Page, string][] = [['painel', 'Painel']];
  tabs.push(['relatorio', 'Relatório / PDF']);
  if (me.permissions.administrar) tabs.push(['usuarios', 'Usuários']);
  if (IS_STATIC) tabs.push(['sobre', 'Sobre os dados']);
  if (me.permissions.importar) tabs.push(['dados', 'Atualizar dados']);
  if (me.permissions.manual) tabs.push(['manual', 'Visita sem captura']);

  return (
    <>
      {meError && (
        <div className="container" style={{ marginTop: 8 }}>
          <div className="notice erro" role="alert">
            {meError} <button className="small" onClick={loadMe}>Tentar de novo</button>
          </div>
        </div>
      )}
      <header className="top">
        <div className="container">
          <div className="brand">
            <h1>Triatomíneos – Croatá/CE</h1>
            <small>
              {version ? (IS_STATIC ? `Arquivo ${version.arquivo} · dados gerados em ${formatDateTime(version.ativadoEm)}` : `Versão ${version.numero} · ${version.arquivo} · ativada em ${formatDateTime(version.ativadoEm)}`) : 'Nenhum arquivo ativo'}
            </small>
          </div>
          <nav className="tabs" aria-label="Seções">
            {tabs.map(([k, label]) => (
              <button key={k} aria-current={page === k ? 'page' : undefined} onClick={() => setPage(k)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="userbox">
            {IS_STATIC ? (
              <span className="small muted">Painel compartilhado · somente leitura</span>
            ) : (
              <>
                <span className="small muted">
                  {me.username} ({me.role})
                </span>
                <button
                  onClick={async () => {
                    await api.post('/api/auth/logout').catch(() => undefined);
                    setMe(null);
                  }}
                >
                  Sair
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        {page === 'painel' && <DashboardPage me={me} epoch={dataEpoch} goImport={() => setPage('dados')} />}
        {page === 'usuarios' && me.permissions.administrar && <UsersPage me={me} />}
        {page === 'relatorio' && <ReportPage me={me} epoch={dataEpoch} />}
        {page === 'sobre' && IS_STATIC && <AboutPage snapshot={getSnapshot()} />}
        {page === 'dados' && me.permissions.importar && <ImportPage me={me} onChanged={refresh} />}
        {page === 'manual' && me.permissions.manual && <ManualPage onChanged={refresh} />}
      </main>
    </>
  );
}
