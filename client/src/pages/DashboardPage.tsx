import { useCallback, useEffect, useState } from 'react';
import { getDashboard } from '../api/urls';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import UrlForm from '../components/UrlForm';
import UrlList from '../components/UrlList';
import type { DashboardData } from '../types/urls';

export default function DashboardPage() {
  const { user, token, logout } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getDashboard(token);
      setData(result);
    } catch {
      setError('No se pudieron cargar los datos. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="dashboard">
      <header className="dash-header">
        <h1 className="dash-logo">Snap</h1>
        <div className="dash-header-right">
          <span className="user-name">Hola, {user?.name}</span>
          <button className="btn-secondary" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {loading && !data && (
        <div className="loading-state">Cargando...</div>
      )}

      {error && (
        <div className="error-message">{error}</div>
      )}

      {data && (
        <>
          <div className="stat-cards">
            <StatCard label="URLs creadas" value={data.summary.total_urls} />
            <StatCard label="Clicks totales" value={data.summary.total_clicks} />
          </div>

          <UrlForm token={token!} onCreated={load} />

          <section className="url-section">
            <h2 className="section-title">Mis URLs</h2>
            <UrlList urls={data.urls} token={token!} onDeleted={load} />
          </section>
        </>
      )}
    </div>
  );
}
