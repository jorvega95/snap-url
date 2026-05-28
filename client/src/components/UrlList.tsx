import { useState } from 'react';
import { deleteUrl } from '../api/urls';
import type { UrlWithClicks } from '../types/urls';

const BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:3000'
  : window.location.origin;

function truncate(str: string, max = 50): string {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface Props {
  urls: UrlWithClicks[];
  token: string;
  onDeleted: () => void;
}

export default function UrlList({ urls, token, onDeleted }: Props) {
  const [deleting, setDeleting] = useState<number | null>(null);

  if (urls.length === 0) {
    return <p className="empty-state">Aún no tienes URLs. ¡Crea la primera arriba!</p>;
  }

  async function handleDelete(id: number) {
    setDeleting(id);
    try {
      await deleteUrl(token, id);
      onDeleted();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="url-table-wrapper">
      <table className="url-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>URL original</th>
            <th>Clicks</th>
            <th>Creado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {urls.map((u) => (
            <tr key={u.id}>
              <td>
                <a
                  href={`${BASE}/${u.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="code-link"
                >
                  {u.code}
                </a>
              </td>
              <td className="original-url" title={u.original_url}>
                {truncate(u.original_url)}
              </td>
              <td className="clicks-cell">{u.total_clicks}</td>
              <td className="date-cell">{formatDate(u.created_at)}</td>
              <td>
                <button
                  className="btn-danger"
                  onClick={() => handleDelete(u.id)}
                  disabled={deleting === u.id}
                >
                  {deleting === u.id ? '...' : 'Eliminar'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
