import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Waypoints,
} from 'lucide-react';
import { adminFetch } from '../../../admin/api/adminClient';

interface TraceListItem {
  id: string;
  created_at: string;
  finished_at: string | null;
  session_id: string;
  client_id: string;
  original_query: string;
  rewritten_query: string | null;
  route: string | null;
  intent: string | null;
  status: string;
  grounded: number | null;
  filtered: number;
  total_ms: number;
}

interface TraceStep {
  step_index: number;
  name: string;
  status: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  duration_ms: number;
}

interface TraceChunk {
  stage: string;
  rank: number;
  chunk_id: string;
  source: string;
  law: string;
  article_no: string;
  decision_id: string;
  filename: string;
  text: string;
  dense_score: number | null;
  bm25_score: number | null;
  hybrid_score: number | null;
  cross_score: number | null;
  final_score: number | null;
  boost_details: Record<string, unknown>;
  selected: boolean;
  rejection_reason: string;
}

interface TraceDetail extends TraceListItem {
  answer: string;
  metadata: Record<string, unknown>;
  steps: TraceStep[];
  chunks: TraceChunk[];
}

interface TraceListResponse {
  items: TraceListItem[];
  total: number;
  limit: number;
  offset: number;
}

const stepLabels: Record<string, string> = {
  greeting_check: 'Selamlama',
  ictihat_followup: 'İçtihat Takip Talebi',
  scope_and_route: 'Kapsam ve Rota',
  legal_intent: 'Hukuki Niyet',
  query_rewrite: 'Sorgu Yeniden Yazma',
  dense_retrieval: 'Dense Arama',
  sparse_bm25: 'Sparse BM25+',
  hybrid_fusion: 'Hibrit Füzyon',
  reranking_and_boosts: 'Reranking ve Boostlar',
  grounded_context: 'Kaynaklı Bağlam',
  company_document_retrieval: 'Şirket Belgesi Araması',
  citation_and_grounding_validation: 'Atıf ve Kaynak Doğrulama',
};

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString('tr-TR');
  } catch {
    return value;
  }
}

function formatJson(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  return JSON.stringify(value, null, 2);
}

function score(value: number | null): string {
  return typeof value === 'number' ? value.toFixed(4) : '—';
}

export function AdminRagTrace() {
  const [list, setList] = useState<TraceListResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TraceDetail | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [replay, setReplay] = useState<any>(null);
  const [chunksOpen, setChunksOpen] = useState(false);
  const [error, setError] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminFetch<TraceListResponse>('/admin/rag/traces?limit=100&offset=0');
      setList(data);
      if (!selectedId && data.items.length > 0) {
        setSelectedId(data.items[0].id);
      }
    } catch (e: any) {
      setError(e.message ?? 'RAG izleri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (traceId: string) => {
    setDetailLoading(true);
    setReplay(null);
    setError('');
    try {
      const data = await adminFetch<TraceDetail>(`/admin/rag/traces/${traceId}`);
      setDetail(data);
    } catch (e: any) {
      setError(e.message ?? 'Trace detayı yüklenemedi.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, []); // eslint-disable-line react-hooks/exhaustive-hooks

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return list?.items ?? [];
    return (list?.items ?? []).filter((item) =>
      [item.original_query, item.rewritten_query, item.route, item.intent, item.status]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [list, search]);

  const replayTrace = async () => {
    if (!selectedId) return;
    setReplaying(true);
    setError('');
    try {
      const data = await adminFetch<any>(`/admin/rag/traces/${selectedId}/replay`, { method: 'POST' });
      setReplay(data);
    } catch (e: any) {
      setError(e.message ?? 'Replay çalıştırılamadı.');
    } finally {
      setReplaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-semibold" style={{ color: 'var(--color-ink)' }}>
            RAG Pipeline İzleri
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            Sorgudan final kaynağa kadar her aşamayı inceleyin ve mevcut ayarla yeniden çalıştırın.
          </p>
        </div>
        <button
          onClick={loadList}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs border"
          style={{ background: 'var(--color-paper)', borderColor: 'var(--color-rule)', color: 'var(--color-ink)' }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Yenile
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl border flex items-center gap-3 text-sm" style={{ borderColor: '#ef4444', color: '#b91c1c' }}>
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-5">
        <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper-2)' }}>
          <div className="p-4 border-b" style={{ borderColor: 'var(--color-rule)' }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--color-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Sorgu, niyet veya durum ara"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm"
                style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)', color: 'var(--color-ink)' }}
              />
            </div>
          </div>
          <div className="max-h-[720px] overflow-y-auto">
            {loading ? (
              <div className="p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin" /></div>
            ) : filteredItems.length === 0 ? (
              <div className="p-8 text-sm text-center" style={{ color: 'var(--color-muted)' }}>Henüz RAG izi yok.</div>
            ) : filteredItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className="w-full text-left p-4 border-b transition-colors"
                style={{
                  borderColor: 'var(--color-rule)',
                  background: selectedId === item.id ? 'color-mix(in oklch, var(--color-accent) 8%, var(--color-paper))' : 'transparent',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold line-clamp-2" style={{ color: 'var(--color-ink)' }}>{item.original_query}</p>
                    <p className="text-[11px] mt-1" style={{ color: 'var(--color-muted)' }}>{formatDate(item.created_at)}</p>
                  </div>
                  {selectedId === item.id ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {item.route && <span className="text-[10px] px-2 py-1 rounded-full border" style={{ borderColor: 'var(--color-rule)' }}>{item.route}</span>}
                  {item.intent && <span className="text-[10px] px-2 py-1 rounded-full border" style={{ borderColor: 'var(--color-rule)' }}>{item.intent}</span>}
                  <span className="text-[10px] px-2 py-1 rounded-full border" style={{ borderColor: 'var(--color-rule)' }}>{item.total_ms} ms</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-5 min-w-0">
          {detailLoading ? (
            <div className="rounded-2xl border p-12 flex justify-center" style={{ borderColor: 'var(--color-rule)' }}>
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : detail ? (
            <>
              <div className="rounded-2xl border p-5" style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Orijinal sorgu</div>
                    <p className="mt-2 font-semibold" style={{ color: 'var(--color-ink)' }}>{detail.original_query}</p>
                    {detail.rewritten_query && (
                      <div className="mt-3">
                        <div className="text-xs uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Yeniden yazılmış sorgu</div>
                        <p className="mt-1 text-sm" style={{ color: 'var(--color-accent)' }}>{detail.rewritten_query}</p>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={replayTrace}
                    disabled={replaying}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs border shrink-0"
                    style={{ borderColor: 'var(--color-rule)', color: 'var(--color-ink)', background: 'var(--color-paper-2)' }}
                  >
                    {replaying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    Replay
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {detail.steps.map((step) => (
                  <details key={`${step.step_index}-${step.name}`} className="rounded-2xl border" style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}>
                    <summary className="list-none cursor-pointer px-5 py-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Waypoints className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
                        <div>
                          <div className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{stepLabels[step.name] ?? step.name}</div>
                          <div className="text-[10px] uppercase mt-0.5" style={{ color: 'var(--color-muted)' }}>{step.status} · {step.duration_ms} ms</div>
                        </div>
                      </div>
                      <ChevronDown className="w-4 h-4" />
                    </summary>
                    <div className="px-5 pb-5 grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div>
                        <div className="text-[10px] uppercase mb-2" style={{ color: 'var(--color-muted)' }}>Girdi</div>
                        <pre className="text-xs overflow-auto max-h-64 p-3 rounded-lg border" style={{ borderColor: 'var(--color-rule)', whiteSpace: 'pre-wrap' }}>{formatJson(step.input)}</pre>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase mb-2" style={{ color: 'var(--color-muted)' }}>Çıktı</div>
                        <pre className="text-xs overflow-auto max-h-64 p-3 rounded-lg border" style={{ borderColor: 'var(--color-rule)', whiteSpace: 'pre-wrap' }}>{formatJson(step.output)}</pre>
                      </div>
                    </div>
                  </details>
                ))}
              </div>

              {detail.chunks.length > 0 && (
                <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}>
                  <button
                    type="button"
                    onClick={() => setChunksOpen((prev) => !prev)}
                    aria-expanded={chunksOpen}
                    className={`w-full px-5 py-4 flex items-center justify-between text-left cursor-pointer transition-colors hover:opacity-85 ${chunksOpen ? 'border-b' : ''}`}
                    style={{ borderColor: 'var(--color-rule)' }}
                  >
                    <div className="flex items-center gap-3">
                      <h2 className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
                        Chunk Skorları
                      </h2>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-mono border"
                        style={{
                          borderColor: 'var(--color-rule)',
                          color: 'var(--color-muted)',
                          background: 'var(--color-paper-2)',
                        }}
                      >
                        {detail.chunks.length} kayıt · {detail.chunks.filter((c) => c.selected).length} seçildi
                      </span>
                    </div>
                    {chunksOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--color-muted)' }} />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--color-muted)' }} />
                    )}
                  </button>
                  {chunksOpen && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr style={{ color: 'var(--color-muted)' }}>
                          <th className="text-left p-3">Aşama</th>
                          <th className="text-left p-3">Kaynak</th>
                          <th className="text-right p-3">Dense</th>
                          <th className="text-right p-3">BM25</th>
                          <th className="text-right p-3">Hybrid</th>
                          <th className="text-right p-3">Cross</th>
                          <th className="text-center p-3">Seçildi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.chunks.map((chunk, index) => (
                          <tr key={`${chunk.stage}-${chunk.chunk_id}-${index}`} className="border-t" style={{ borderColor: 'var(--color-rule)' }}>
                            <td className="p-3">{chunk.stage}</td>
                            <td className="p-3 max-w-[280px]">
                              <div className="font-semibold" style={{ color: 'var(--color-ink)' }}>{chunk.law || chunk.filename || chunk.source}</div>
                              {chunk.article_no && <div style={{ color: 'var(--color-muted)' }}>Madde {chunk.article_no}</div>}
                            </td>
                            <td className="p-3 text-right font-mono">{score(chunk.dense_score)}</td>
                            <td className="p-3 text-right font-mono">{score(chunk.bm25_score)}</td>
                            <td className="p-3 text-right font-mono">{score(chunk.hybrid_score)}</td>
                            <td className="p-3 text-right font-mono">{score(chunk.cross_score)}</td>
                            <td className="p-3 text-center">{chunk.selected ? 'Evet' : 'Hayır'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  )}
                </div>
              )}

              {replay && (
                <div className="rounded-2xl border p-5" style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}>
                  <h2 className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>Replay Sonucu</h2>
                  <p className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>Sorgu: {replay.query} · {replay.chunks.length} chunk</p>
                  <pre className="text-xs mt-3 p-3 rounded-lg border overflow-auto max-h-80" style={{ borderColor: 'var(--color-rule)', whiteSpace: 'pre-wrap' }}>
                    {formatJson(replay.diagnostics)}
                  </pre>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border p-12 text-center text-sm" style={{ borderColor: 'var(--color-rule)', color: 'var(--color-muted)' }}>
              Bir sorgu seçin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
