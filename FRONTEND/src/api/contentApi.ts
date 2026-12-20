/**
 * src/api/contentApi.ts — İletişim, Blog ve Çalışma Alanları API İstemcisi
 * =========================================================================
 * Backend /admin/... endpoint'leriyle konuşan typed fetch yardımcıları.
 * Admin korumalı endpoint'ler credentials: 'include' ile httpOnly cookie gönderir.
 */

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:7860";

// ── Tip Tanımları ─────────────────────────────────────────────────────────────

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  read: boolean;
  created_at: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  category: string;
  status: "Yayında" | "Taslak";
  excerpt: string;
  content: string;
  views: number;
  created_at: string;
  updated_at: string;
}

export interface BlogPostCreate {
  title: string;
  slug: string;
  category?: string;
  status?: "Yayında" | "Taslak";
  excerpt?: string;
  content?: string;
}

export interface BlogPostUpdate extends Partial<BlogPostCreate> {}

export interface PracticeArea {
  id: string;
  title: string;
  description: string;
  slug: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PracticeAreaCreate {
  title: string;
  slug: string;
  description?: string;
  icon?: string;
  sort_order?: number;
}

export interface PracticeAreaUpdate extends Partial<PracticeAreaCreate> {}

// ── Yardımcı: JSON fetch (admin — cookie) ────────────────────────────────────

async function adminFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function publicFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ── İletişim Mesajları ────────────────────────────────────────────────────────

/** Herkese açık: iletişim formu gönder */
export async function submitContactForm(data: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  website?: string;
}): Promise<{ status: string; message: string; id?: string }> {
  const res = await fetch(`${API_BASE}/contact/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return res.json();
}

/** Admin: mesajları listele */
export async function fetchMessages(
  unreadOnly = false
): Promise<{ messages: ContactMessage[]; total: number; unread: number }> {
  return adminFetch(`/admin/messages?unread_only=${unreadOnly}`);
}

/** Admin: okundu/okunmadı işaretle */
export async function markMessageRead(
  id: string,
  read: boolean
): Promise<ContactMessage> {
  return adminFetch(`/admin/messages/${id}/read`, {
    method: "PATCH",
    body: JSON.stringify({ read }),
  });
}

/** Admin: mesaj sil */
export async function deleteMessage(id: string): Promise<void> {
  await adminFetch(`/admin/messages/${id}`, { method: "DELETE" });
}

// ── Blog ──────────────────────────────────────────────────────────────────────

/** Admin: tüm yazılar */
export async function fetchBlogPosts(
  status?: string
): Promise<{ posts: BlogPost[]; total: number }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return adminFetch(`/admin/blog${qs}`);
}

/** Herkese açık: yayındaki yazılar */
export async function fetchPublicBlogPosts(): Promise<{ posts: BlogPost[]; total: number }> {
  return publicFetch("/public/blog");
}

/** Herkese açık: tek yazı */
export async function fetchPublicBlogPost(slug: string): Promise<BlogPost> {
  return publicFetch(`/public/blog/${slug}`);
}

/** Admin: yeni yazı oluştur */
export async function createBlogPost(data: BlogPostCreate): Promise<BlogPost> {
  return adminFetch("/admin/blog", { method: "POST", body: JSON.stringify(data) });
}

/** Admin: yazı güncelle */
export async function updateBlogPost(
  id: string,
  data: BlogPostUpdate
): Promise<BlogPost> {
  return adminFetch(`/admin/blog/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

/** Admin: yazı sil */
export async function deleteBlogPost(id: string): Promise<void> {
  await adminFetch(`/admin/blog/${id}`, { method: "DELETE" });
}

// ── Çalışma Alanları ──────────────────────────────────────────────────────────

/** Admin: tüm alanlar */
export async function fetchPracticeAreas(): Promise<{
  areas: PracticeArea[];
  total: number;
}> {
  return adminFetch("/admin/practice-areas");
}

export interface PublicStats {
  practice_areas_count: number;
  indexed_articles: number;
  p50_latency_ms: number;
}

/** Herkese açık: canlı istatistikler */
export async function fetchPublicStats(): Promise<PublicStats> {
  return publicFetch("/public/stats");
}

/** Herkese açık: tüm alanlar */
export async function fetchPublicPracticeAreas(): Promise<{
  areas: PracticeArea[];
  total: number;
}> {
  return publicFetch("/public/practice-areas");
}

/** Admin: yeni alan oluştur */
export async function createPracticeArea(
  data: PracticeAreaCreate
): Promise<PracticeArea> {
  return adminFetch("/admin/practice-areas", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Admin: alan güncelle */
export async function updatePracticeArea(
  id: string,
  data: PracticeAreaUpdate
): Promise<PracticeArea> {
  return adminFetch(`/admin/practice-areas/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

/** Admin: alan sil */
export async function deletePracticeArea(id: string): Promise<void> {
  await adminFetch(`/admin/practice-areas/${id}`, { method: "DELETE" });
}
