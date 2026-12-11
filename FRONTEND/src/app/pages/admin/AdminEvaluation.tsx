import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { adminFetch } from '../../../admin/api/adminClient';

interface UsageSummary {
  total_queries: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_tokens: number;
  avg_latency_ms: number;
}

interface UsageItem {
  id: number;
  created_at: string;
  session_id: string;
  client_id: string;
  query: string;
  intent: string | null;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  latency_ms: number;
  llm_latency_ms: number;
  llm_calls: number;
  filtered: boolean;
}

interface UsageResponse {
  summary: UsageSummary;
  items: UsageItem[];
  limit: number;
  offset: number;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatNumber(n: number): string {
  return (n ?? 0).toLocaleString('tr-TR');
}

export function AdminEvaluation() {
  const [data, setData] = useState<UsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(50);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch<UsageResponse>(`/admin/rag/usage?limit=${limit}&offset=0`);
      setData(res);
    } catch (e: any) {
      setError(e.message ?? 'Metrikler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.items;
    return data.items.filter(
      (item) =>
        item.query.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q) ||
        (item.intent ?? '').toLowerCase().includes(q) ||
        item.client_id.toLowerCase().includes(q)
    );
  }, [data, search]);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-serif font-semibold tracking-tight"
            style={{ color: 'var(--color-ink)' }}
          >
            Değerlendirme &amp; Token Metrikleri
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            Her soru için kullanılan model, girdi/üretilen token sayısı ve gecikme süreleri (ms).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="px-3 py-2 rounded-lg text-xs font-mono border"
            style={{
              backgroundColor: 'var(--color-paper)',
              borderColor: 'var(--color-rule)',
              color: 'var(--color-ink)',
            }}
          >
            <option value={25}>Son 25 soru</option>
            <option value={50}>Son 50 soru</option>
            <option value={100}>Son 100 soru</option>
            <option value={200}>Son 200 soru</option>
          </select>

          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--color-paper)',
              borderColor: 'var(--color-rule)',
              color: 'var(--color-ink)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Yenile
          </button>
        </div>
      </div>

      {/* Hata banner */}
      {error && (
        <div
          className="p-4 rounded-xl border flex items-center gap-3 text-sm"
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.06)',
            borderColor: 'rgba(220, 38, 38, 0.25)',
            color: '#b91c1c',
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Özet KPI Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className="p-4 rounded-xl border"
          style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase" style={{ color: 'var(--color-muted)' }}>
              Toplam Soru
            </span>
            <MessageSquare className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div className="text-2xl font-semibold mt-2 font-mono" style={{ color: 'var(--color-ink)' }}>
            {summary ? formatNumber(summary.total_queries) : '—'}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
            Kayıtlı tüm etkileşimler
          </div>
        </div>

        <div
          className="p-4 rounded-xl border"
          style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase" style={{ color: 'var(--color-muted)' }}>
              Üretilen Token
            </span>
            <Sparkles className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div className="text-2xl font-semibold mt-2 font-mono" style={{ color: 'var(--color-ink)' }}>
            {summary ? formatNumber(summary.total_completion_tokens) : '—'}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
            completion_tokens toplamı
          </div>
        </div>

        <div
          className="p-4 rounded-xl border"
          style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase" style={{ color: 'var(--color-muted)' }}>
              Toplam Token
            </span>
            <Cpu className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div className="text-2xl font-semibold mt-2 font-mono" style={{ color: 'var(--color-ink)' }}>
            {summary ? formatNumber(summary.total_tokens) : '—'}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
            Girdi: {summary ? formatNumber(summary.total_prompt_tokens) : '—'}
          </div>
        </div>

        <div
          className="p-4 rounded-xl border"
          style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase" style={{ color: 'var(--color-muted)' }}>
              Ortalama Gecikme
            </span>
            <Clock className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div className="text-2xl font-semibold mt-2 font-mono" style={{ color: 'var(--color-ink)' }}>
            {summary ? `${formatNumber(Math.round(summary.avg_latency_ms))} ms` : '—'}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
            Uçtan uca yanıt süresi
          </div>
        </div>
      </div>

      {/* Arama Çubuğu */}
      <div
        className="p-3 rounded-xl border flex items-center gap-3"
        style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
      >
        <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--color-muted)' }} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Soru metni, model adı veya niyet (intent) ile filtrele..."
          className="w-full bg-transparent text-sm outline-none"
          style={{ color: 'var(--color-ink)' }}
        />
        <span className="text-xs font-mono shrink-0" style={{ color: 'var(--color-muted)' }}>
          {filteredItems.length} kayıt
        </span>
      </div>

      {/* Soru Bazlı Metrik Tablosu */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--color-paper)', borderColor: 'var(--color-rule)' }}
      >
        {loading && !data ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--color-accent)' }} />
            <span className="text-xs font-mono" style={{ color: 'var(--color-muted)' }}>
              Metrikler yükleniyor...
            </span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <Activity className="w-8 h-8 mx-auto mb-2 opacity-40" style={{ color: 'var(--color-muted)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
              Henüz kaydedilmiş soru metriği bulunmuyor
            </p>
            <p className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
              Chatbot üzerinden bir soru sorulduğunda token, model ve gecikme değerleri burada listelenecektir.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] font-mono uppercase"
                  style={{ borderColor: 'var(--color-rule)', color: 'var(--color-muted)' }}
                >
                  <th className="py-3 px-4">Tarih</th>
                  <th className="py-3 px-4">Soru</th>
                  <th className="py-3 px-4">Intent</th>
                  <th className="py-3 px-4">Model</th>
                  <th className="py-3 px-4 text-right">Prompt Token</th>
                  <th className="py-3 px-4 text-right">Üretilen Token</th>
                  <th className="py-3 px-4 text-right">Toplam Token</th>
                  <th className="py-3 px-4 text-right">Gecikme (ms)</th>
                  <th className="py-3 px-4 text-right">Çağrı</th>
                </tr>
              </thead>
              <tbody className="divide-y text-xs" style={{ borderColor: 'var(--color-rule)' }}>
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-black/[0.02] transition-colors">
                    <td
                      className="py-3 px-4 font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      {formatDate(item.created_at)}
                    </td>
                    <td className="py-3 px-4 max-w-xs" style={{ color: 'var(--color-ink)' }}>
                      <div className="line-clamp-2 font-medium" title={item.query}>
                        {item.query}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className="px-2 py-0.5 rounded text-[11px] font-mono border"
                        style={{
                          borderColor: 'var(--color-rule)',
                          color: 'var(--color-ink)',
                        }}
                      >
                        {item.intent || '—'}
                      </span>
                    </td>
                    <td
                      className="py-3 px-4 font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {item.model}
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      {formatNumber(item.prompt_tokens)}
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap"
                      style={{ color: 'var(--color-accent)' }}
                    >
                      {formatNumber(item.completion_tokens)}
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {formatNumber(item.total_tokens)}
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {formatNumber(item.latency_ms)} ms
                      {item.llm_latency_ms > 0 && (
                        <span className="block text-[10px]" style={{ color: 'var(--color-muted)' }}>
                          LLM: {formatNumber(item.llm_latency_ms)} ms
                        </span>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono whitespace-nowrap"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      {item.llm_calls}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
