// src/admin/api/adminClient.ts
// Tüm admin API isteklerinin tek çıkış noktası.
// Google OAuth ve httpOnly 'admin_session' cookie kullanır.
// Her istek credentials: 'include' ile cookie'yi backend'e taşır.
// 401 gelirse login sayfasına yönlendirir.

export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:7860';

function redirectToLogin() {
  window.location.href = '/admin';
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
}

export async function adminFetch<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include', // httpOnly admin_session cookie'sini otomatik gönder
    headers,
  });

  if (res.status === 401) {
    redirectToLogin();
    throw new Error('Yetkisiz erişim — giriş sayfasına yönlendiriliyor.');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    const message =
      typeof body.detail === 'string'
        ? body.detail
        : JSON.stringify(body.detail ?? body);
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

// ── Auth yardımcıları ─────────────────────────────────────────────────────────

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch(`${API_BASE}/admin/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch (e) {
    console.error('Logout hatası:', e);
  } finally {
    redirectToLogin();
  }
}

export async function checkAdminSession(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/admin/auth/me`, {
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Geriye dönük uyumluluk için alias'lar
export function clearAdminKey(): void {
  logoutAdmin();
}

export function saveAdminKey(_key: string): void {
  // OAuth'a geçildiği için artık API key saklanmaz
}

export function hasAdminKey(): boolean {
  // Session cookie httpOnly olduğu için JS okuyamaz; varsayılan izin verilir, 401 gelirse yönlendirilir
  return true;
}
