import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Cpu, Database, RefreshCw, Layers, Zap,
  BarChart3, Package, Info, ArrowRight, FolderOpen,
  CheckCircle2, AlertCircle, Loader2, Clock, CheckCircle
} from "lucide-react";
import { adminFetch } from "../../../admin/api/adminClient";

// ── Types ──────────────────────────────────────────────────────────────────────

interface DocumentRecord {
  id: string;
  filename: string;
  file_type: string;
  status: "uploading" | "preprocessing" | "preprocessed" | "indexing" | "indexed" | "failed";
  chunk_count: number | null;
  document_id: string;
  created_at: string;
  updated_at: string;
  error: string | null;
}

interface CollectionInfo {
  name: string;
  vector_count: number;
  status: "ready" | "unavailable";
  vector_size?: number;
  error?: string;
}

interface EmbeddingStatus {
  model_name: string;
  model_type: string;
  vector_dimension: number;
  distance_metric: string;
  max_sequence_length: number;
  collections: {
    law_corpus: CollectionInfo;
    company_corpus: CollectionInfo;
  };
}

// ── Main Component ─────────────────────────────────────────────────────────────

export function AdminDocuments() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  const [embStatus, setEmbStatus] = useState<EmbeddingStatus | null>(null);
  const [embLoading, setEmbLoading] = useState(false);

  const [indexingDocId, setIndexingDocId] = useState<string | null>(null);

  // ── Fetch helpers ──────────────────────────────────────────────────────────

  const fetchDocuments = useCallback(async () => {
    setDocsLoading(true);
    try {
      const data = await adminFetch<{ documents: DocumentRecord[]; total: number }>("/admin/documents");
      setDocuments(data.documents || []);
    } catch {
      setDocuments([]);
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const fetchEmbStatus = useCallback(async () => {
    setEmbLoading(true);
    try {
      const data = await adminFetch<EmbeddingStatus>("/admin/embedding/status");
      setEmbStatus(data);
    } catch {
      setEmbStatus(null);
    } finally {
      setEmbLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
    fetchEmbStatus();
  }, [fetchDocuments, fetchEmbStatus]);

  // ── Chunk & Index Action ───────────────────────────────────────────────────

  const handleChunkAndIndex = async (docId: string) => {
    setIndexingDocId(docId);
    try {
      await adminFetch(`/admin/documents/${docId}/chunk`, { method: "POST" });
      await fetchDocuments();
      await fetchEmbStatus();
    } catch (err: any) {
      alert(`İndeksleme hatası: ${err.message}`);
    } finally {
      setIndexingDocId(null);
      setTimeout(() => { fetchDocuments(); fetchEmbStatus(); }, 2000);
    }
  };

  const totalVectors = embStatus
    ? Object.values(embStatus.collections).reduce((s, c) => s + (c.vector_count || 0), 0)
    : 0;

  const collectionLabels: Record<string, string> = {
    law_corpus: "Kanun Korpusu",
    company_corpus: "Şirket Belgeleri",
  };

  const indexedDocs = documents.filter(d => d.status === "indexed");
  const pendingDocs = documents.filter(d => d.status === "preprocessed");
  const processingDocs = documents.filter(d => ["uploading", "preprocessing", "indexing"].includes(d.status));

  return (
    <div className="space-y-6">

      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <div className="admin-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1.5">
            <h1 className="admin-heading text-2xl font-normal">Embedding & Vektör Yönetimi</h1>
            <span className="admin-badge admin-badge-accent text-[10px]">Mursit-Base-TR</span>
          </div>
          <p className="text-xs sm:text-sm" style={{ color: "var(--color-muted)" }}>
            Vektör modelleri, Qdrant koleksiyon telemetrisi ve şirket belgelerinin embedding durumunu buradan izleyin.
          </p>
        </div>
        <button
          onClick={() => { fetchDocuments(); fetchEmbStatus(); }}
          className="admin-btn-secondary text-xs py-2 px-3.5 w-fit cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${(docsLoading || embLoading) ? "animate-spin" : ""}`} />
          <span>Telemetriyi Yenile</span>
        </button>
      </div>

      {/* ── Embedding Model & Qdrant Status ──────────────────────────────── */}
      <div className="admin-card p-6">
        <div className="flex items-center gap-2 mb-5">
          <Cpu className="w-4 h-4" style={{ color: "var(--color-accent)" }} />
          <h2 className="admin-heading text-base font-medium">Embedding Modeli & Vektör Veritabanı (Qdrant)</h2>
        </div>

        {embLoading && !embStatus ? (
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--color-muted)" }}>
            <Loader2 className="w-4 h-4 animate-spin" /> Yükleniyor...
          </div>
        ) : embStatus ? (
          <div className="space-y-5">

            {/* Model info cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Model",         value: embStatus.model_name.split("/")[1] || embStatus.model_name, icon: <Package className="w-3.5 h-3.5" /> },
                { label: "Mimari",        value: embStatus.model_type,                        icon: <Cpu className="w-3.5 h-3.5" /> },
                { label: "Vektör Boyutu", value: `${embStatus.vector_dimension}d`,            icon: <Layers className="w-3.5 h-3.5" /> },
                { label: "Toplam Vektör", value: totalVectors.toLocaleString("tr-TR"),        icon: <BarChart3 className="w-3.5 h-3.5" /> },
              ].map(({ label, value, icon }) => (
                <div
                  key={label}
                  className="rounded-xl p-3 border"
                  style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
                >
                  <div className="flex items-center gap-1.5 mb-1" style={{ color: "var(--color-accent)" }}>
                    {icon}
                    <span className="text-[10px] font-medium uppercase tracking-wide">{label}</span>
                  </div>
                  <p className="text-sm font-semibold truncate" style={{ color: "var(--color-ink)" }}>{value}</p>
                </div>
              ))}
            </div>

            {/* Collections */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Object.entries(embStatus.collections).map(([key, col]) => (
                <div
                  key={key}
                  className="rounded-xl p-4 border flex items-start gap-3.5"
                  style={{
                    background: "var(--color-paper)",
                    borderColor: col.status === "ready" ? "var(--color-rule)" : "#fca5a5",
                  }}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${col.status === "ready" ? "bg-emerald-100" : "bg-red-100"}`}>
                    <Database className={`w-5 h-5 ${col.status === "ready" ? "text-emerald-600" : "text-red-500"}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold" style={{ color: "var(--color-ink)" }}>
                        {collectionLabels[key] || key}
                      </p>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${col.status === "ready" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"}`}>
                        {col.status === "ready" ? "Aktif" : "Erişilemiyor"}
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5 font-mono" style={{ color: "var(--color-muted)" }}>{col.name}</p>
                    <div className="flex items-center gap-3 mt-2">
                      <div>
                        <span className="text-[10px] block" style={{ color: "var(--color-muted)" }}>Vektör Sayısı</span>
                        <span className="text-sm font-bold" style={{ color: "var(--color-accent)" }}>
                          {col.status === "ready" ? col.vector_count.toLocaleString("tr-TR") : "0"}
                        </span>
                      </div>
                      <div className="h-6 w-px bg-[var(--color-rule)]" />
                      <div>
                        <span className="text-[10px] block" style={{ color: "var(--color-muted)" }}>Mesafe Metriği</span>
                        <span className="text-xs font-semibold" style={{ color: "var(--color-ink)" }}>{embStatus.distance_metric}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Research note */}
            <div
              className="flex items-start gap-2 p-3.5 rounded-xl border text-xs"
              style={{
                background: "color-mix(in oklch, var(--color-accent) 5%, transparent)",
                borderColor: "color-mix(in oklch, var(--color-accent) 20%, transparent)",
                color: "var(--color-muted)",
              }}
            >
              <Info className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: "var(--color-accent)" }} />
              <span>
                <strong style={{ color: "var(--color-ink)" }}>Mursit-Base-TR-Retrieval</strong>{" "}
                MTEB Hukuk Değerlendirmesinde en yüksek skorlu Türkçe Retrieval modelidir. ModernBERT-base
                mimarisine sahip 155M parametreli bu model, 1024 token sekans penceresiyle kanun maddelerini
                bölünmeden tek seferde vektör uzayına yerleştirir.
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--color-muted)" }}>
            Embedding durum bilgisi alınamadı. Backend bağlantısı kontrol ediliyor...
          </p>
        )}
      </div>

      {/* ── Document Embedding Status & Quick Action ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Belge Embedding İstatistikleri */}
        <div className="lg:col-span-5 admin-card p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <FolderOpen className="w-4 h-4" style={{ color: "var(--color-accent)" }} />
              <h2 className="admin-heading text-base font-medium">Şirket Belgesi Embedding Durumu</h2>
            </div>
            
            <p className="text-xs leading-relaxed mb-5" style={{ color: "var(--color-muted)" }}>
              Şirket ve büro dokümanları önce metin ayıklama ve ön işlemeden geçer, ardından Mürşit modelimizle
              vektörleştirilerek Qdrant <code className="px-1.5 py-0.5 rounded bg-[var(--color-paper)] border border-[var(--color-rule)]">company_corpus</code> koleksiyonuna yazılır.
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl border" style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}>
                <span className="text-[10px] block font-medium" style={{ color: "var(--color-muted)" }}>Toplam Belge</span>
                <span className="text-base font-bold" style={{ color: "var(--color-ink)" }}>{documents.length}</span>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50">
                <span className="text-[10px] block font-medium text-emerald-800">İndeksli</span>
                <span className="text-base font-bold text-emerald-700">{indexedDocs.length}</span>
              </div>
              <div className="p-3 rounded-xl border border-purple-200 bg-purple-50">
                <span className="text-[10px] block font-medium text-purple-800">Bekleyen</span>
                <span className="text-base font-bold text-purple-700">{pendingDocs.length}</span>
              </div>
            </div>
          </div>

          {/* Yönlendirme butonu */}
          <Link
            to="/admin/dashboard/documents"
            className="admin-btn-primary flex items-center justify-between text-xs py-2.5 px-4 rounded-xl w-full"
            style={{ textDecoration: "none" }}
          >
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4" />
              <span>Belge Yükle, Chunk İncele & Sınır Kaydır</span>
            </div>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Bekleyen Belgeler / Hızlı İndeksleme Kartı */}
        <div className="lg:col-span-7 admin-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4" style={{ color: "var(--color-accent)" }} />
                <h2 className="admin-heading text-base font-medium">Embedding Bekleyen Belgeler</h2>
              </div>
              <span className="text-xs" style={{ color: "var(--color-muted)" }}>
                {pendingDocs.length} belge hazır
              </span>
            </div>

            {pendingDocs.length === 0 ? (
              <div className="p-8 text-center text-xs rounded-xl border border-dashed my-2" style={{ borderColor: "var(--color-rule)", color: "var(--color-muted)" }}>
                <CheckCircle2 className="w-7 h-7 mx-auto mb-2 text-emerald-600 opacity-80" />
                <p className="font-semibold text-slate-700">Tüm hazır belgeler indekslenmiş durumda</p>
                <p className="text-[11px] mt-1">
                  Yeni bir belge yüklemek veya mevcut chunk sınırlarını düzenlemek için Şirket Belgeleri panelini kullanabilirsiniz.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 my-2">
                {pendingDocs.map(doc => {
                  const isThisIndexing = indexingDocId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      className="p-3 rounded-xl border flex items-center justify-between gap-3"
                      style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: "var(--color-ink)" }}>
                          {doc.filename}
                        </p>
                        <p className="text-[10px] mt-0.5" style={{ color: "var(--color-muted)" }}>
                          Ön işleme tamamlandı · Embedding hazır
                        </p>
                      </div>
                      <button
                        onClick={() => handleChunkAndIndex(doc.id)}
                        disabled={isThisIndexing}
                        className="admin-btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 flex-shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {isThisIndexing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                        <span>{isThisIndexing ? "İndeksleniyor..." : "Embed & İndeksle"}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t flex items-center justify-between text-xs" style={{ borderColor: "var(--color-rule)", color: "var(--color-muted)" }}>
            <span>İşlenen aktif belge: {processingDocs.length}</span>
            <Link
              to="/admin/dashboard/documents"
              className="text-xs font-semibold hover:underline flex items-center gap-1"
              style={{ color: "var(--color-accent)" }}
            >
              Tüm Belgeleri Görüntüle →
            </Link>
          </div>
        </div>

      </div>

    </div>
  );
}
