const API_BASE = import.meta.env.VITE_API_URL || '';

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? { ...(options.headers as Record<string, string> || {}) }
    : {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> || {}),
      };

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export function dashboardPathForRole(role?: string): string {
  switch (role) {
    case 'ADMIN':
      return '/dashboard/admin';
    case 'MUNICIPAL_AUTHORITY':
      return '/dashboard/municipal';
    case 'FIELD_WORKER':
      return '/dashboard/worker';
    case 'VERIFICATION_OFFICER':
      return '/dashboard/verification';
    default:
      return '/dashboard/citizen';
  }
}
