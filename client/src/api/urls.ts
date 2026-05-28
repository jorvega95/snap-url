import { authFetch } from './client';
import type { DashboardData, ShortUrl } from '../types/urls';

export function getDashboard(token: string): Promise<DashboardData> {
  return authFetch<DashboardData>('/dashboard', token);
}

export function createUrl(
  token: string,
  url: string,
  alias?: string,
): Promise<ShortUrl> {
  return authFetch<ShortUrl>('/urls', token, {
    method: 'POST',
    body: JSON.stringify({ url, ...(alias ? { alias } : {}) }),
  });
}

export function deleteUrl(token: string, id: number): Promise<void> {
  return authFetch<void>(`/urls/${id}`, token, { method: 'DELETE' });
}
