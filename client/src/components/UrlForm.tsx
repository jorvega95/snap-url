import { useState } from 'react';
import type { FormEvent } from 'react';
import { createUrl } from '../api/urls';
import { ApiError } from '../api/client';

const ALIAS_RE = /^[a-zA-Z0-9-]+$/;

interface Props {
  token: string;
  onCreated: () => void;
}

export default function UrlForm({ token, onCreated }: Props) {
  const [url, setUrl] = useState('');
  const [alias, setAlias] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (alias && (alias.length < 3 || alias.length > 20 || !ALIAS_RE.test(alias))) {
      setError('El alias debe tener entre 3 y 20 caracteres (solo letras, números y guiones)');
      return;
    }

    setLoading(true);
    try {
      await createUrl(token, url, alias || undefined);
      setUrl('');
      setAlias('');
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="url-form-card">
      <h2 className="section-title">Nueva URL</h2>
      <form onSubmit={handleSubmit} noValidate>
        <div className="url-form-row">
          <input
            className="url-form-input"
            type="url"
            placeholder="https://ejemplo.com/url-larga"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <input
            className="url-form-alias"
            type="text"
            placeholder="alias (opcional)"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            maxLength={20}
          />
          <button type="submit" className="btn-primary url-form-btn" disabled={loading}>
            {loading ? 'Creando...' : 'Crear'}
          </button>
        </div>
        {error && <div className="error-message" style={{ marginTop: '0.75rem' }}>{error}</div>}
      </form>
    </div>
  );
}
