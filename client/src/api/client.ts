export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

// authenticated=true → un 401 significa sesión expirada, no credenciales inválidas
export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  authenticated = false,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, options);
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor');
  }

  if (res.status === 401 && authenticated) {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new ApiError(res.status, data.error ?? 'Error inesperado');
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function authFetch<T>(
  url: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  return apiFetch<T>(
    url,
    {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers ?? {}),
      },
    },
    true,
  );
}
