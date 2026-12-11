// src/admin/components/DocumentTable.tsx
import React, { useState } from 'react';
import {
  FileText,
  Trash2,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  Calendar,
  AlertCircle,
  Wand2,
  ChevronDown,
} from 'lucide-react';
import { useDocuments, useDeleteDocument, useDocumentDetail, usePreprocess, useChunkDocument } from '../hooks/useDocuments';
import { ChunkViewer } from './ChunkViewer';
import { TextDiffPreview } from './TextDiffPreview';
import type { DocumentRecord } from '../types';

// ─── Status Badge ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  processing:   { label: 'İşleniyor',      cls: 'admin-badge-running', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  uploading:    { label: 'Yükleniyor',     cls: 'admin-badge-running', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  preprocessing:{ label: 'Temizleniyor',  cls: 'admin-badge-running', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  preprocessed: { label: 'Temizlendi',    cls: 'admin-badge-pending', icon: <Clock className="w-3 h-3" /> },
  chunking:     { label: 'Bölünüyor',     cls: 'admin-badge-running', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  indexed:      { label: 'İndekslendi',   cls: 'admin-badge-done',    icon: <CheckCircle2 className="w-3 h-3" /> },
  failed:       { label: 'Başarısız',     cls: 'admin-badge-failed',  icon: <XCircle className="w-3 h-3" /> },
};

function StatusBadge({ status, error }: { status: DocumentRecord['status']; error?: string | null }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.failed;
  return (
    <span title={error || undefined} className={`admin-badge ${cfg.cls} cursor-default`}>
      {cfg.icon}
      {cfg.label}
      {error && status === 'failed' && <AlertCircle className="w-3 h-3 ml-0.5 opacity-70" />}
    </span>
  );
}

function FileTypeBadge({ type }: { type: string }) {
  const colors: Record<string, { bg: string; color: string; border: string }> = {
    pdf:  { bg: 'color-mix(in oklch, #ef4444 12%, transparent)',             color: '#dc2626',              border: 'color-mix(in oklch, #ef4444 25%, transparent)' },
    docx: { bg: 'color-mix(in oklch, var(--color-accent) 12%, transparent)', color: 'var(--color-accent)',  border: 'color-mix(in oklch, var(--color-accent) 25%, transparent)' },
    txt:  { bg: 'color-mix(in oklch, var(--color-muted) 12%, transparent)',  color: 'var(--color-muted)',   border: 'color-mix(in oklch, var(--color-muted) 25%, transparent)' },
  };
  const style = colors[type.toLowerCase()] || colors.txt;
  return (
    <span
      className="admin-badge text-[9.5px]"
      style={{ backgroundColor: style.bg, color: style.color, borderColor: style.border }}
    >
      {type.toUpperCase()}
    </span>
  );
}

// ─── Hızlı Chunk Butonu ───────────────────────────────────────────────────────

function QuickChunkButton({ docId }: { docId: string }) {
  const { mutate: chunkDoc, isPending } = useChunkDocument(docId);
  return (
    <button
      onClick={() => chunkDoc()}
      disabled={isPending}
      className="admin-btn-primary"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '3px 8px',
        fontSize: '11px',
        cursor: isPending ? 'not-allowed' : 'pointer',
      }}
      title="Chunk'la ve İndexle"
    >
      {isPending ? (
        <Loader2 style={{ width: '11px', height: '11px', animation: 'spin 1s linear infinite' }} />
      ) : (
        <Layers style={{ width: '11px', height: '11px' }} />
      )}
      Chunk'la
    </button>
  );
}

// ─── Satır genişletme paneli ──────────────────────────────────────────────────

function DocumentExpandedRow({ doc }: { doc: DocumentRecord }) {
  const { data: detail, isLoading } = useDocumentDetail(doc.id);
  const { mutate: preprocess, isPending: isPreprocessing } = usePreprocess(doc.id);
  const { mutate: chunkDoc, isPending: isChunking } = useChunkDocument(doc.id);

  const canPreprocess = !!detail?.raw_text && !isPreprocessing;
  const hasPreprocessed = !!detail?.preprocessed_text;
  const canChunk = doc.status === 'preprocessed' && !isChunking;

  const handlePreprocessClick = () => {
    if (doc.status === 'indexed' && doc.chunk_count > 0) {
      if (
        !window.confirm(
          `"${doc.filename}" belgesi zaten indekslenmiş. Yeniden preprocess etmek mevcut tüm chunk'ları ve düzenlemeleri silecektir. Devam etmek istiyor musunuz?`
        )
      ) {
        return;
      }
      preprocess(true);
    } else {
      preprocess(false);
    }
  };

  return (
    <tr>
      <td colSpan={6} style={{ padding: '0 16px 16px', background: 'color-mix(in oklch, var(--color-paper-2) 40%, transparent)' }}>
        {isLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '16px 0', color: 'var(--color-muted)', fontSize: '12px' }}>
            <Loader2 style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />
            Belge detayı yükleniyor...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '12px' }}>
            {/* Butonlar Grubu */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {/* Preprocess Et butonu */}
              <button
                id={`preprocess-btn-${doc.id}`}
                onClick={handlePreprocessClick}
                disabled={!canPreprocess}
                className="admin-btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 16px',
                  fontSize: '12px',
                  opacity: canPreprocess ? 1 : 0.5,
                  cursor: canPreprocess ? 'pointer' : 'not-allowed',
                }}
                title={!detail?.raw_text ? 'Ham metin bulunamadı — belgeyi yeniden yükleyin' : 'Satır sarmalarını ve tekrarları temizle'}
              >
                {isPreprocessing ? (
                  <>
                    <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                    Temizleniyor...
                  </>
                ) : (
                  <>
                    <Wand2 style={{ width: '12px', height: '12px' }} />
                    {doc.status === 'indexed' ? 'Yeniden Preprocess Et' : 'Preprocess Et'}
                  </>
                )}
              </button>

              {/* Chunk'la ve İndexle butonu (preprocessed iken aktif) */}
              {doc.status === 'preprocessed' && (
                <button
                  id={`chunk-btn-${doc.id}`}
                  onClick={() => chunkDoc()}
                  disabled={!canChunk}
                  className="admin-btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 16px',
                    fontSize: '12px',
                    cursor: canChunk ? 'pointer' : 'not-allowed',
                    opacity: canChunk ? 1 : 0.6,
                  }}
                  title="Temizlenmiş metni cümle sınırlarında parçalara böl ve Qdrant'a indeksle"
                >
                  {isChunking || doc.status === 'chunking' ? (
                    <>
                      <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                      Bölünüyor & İndeksleniyor...
                    </>
                  ) : (
                    <>
                      <Layers style={{ width: '12px', height: '12px' }} />
                      Chunk'la ve İndexle
                    </>
                  )}
                </button>
              )}

              {hasPreprocessed && detail?.dropped_line_count !== undefined && detail.dropped_line_count > 0 && (
                <span
                  style={{
                    fontSize: '10px',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'color-mix(in oklch, #f59e0b 15%, transparent)',
                    color: '#d97706',
                    border: '1px solid color-mix(in oklch, #f59e0b 30%, transparent)',
                    fontFamily: 'var(--font-label)',
                  }}
                >
                  ⚠ {detail.dropped_line_count} satır temizlendi
                </span>
              )}
              {hasPreprocessed && (
                <span style={{ fontSize: '11px', color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>
                  Son preprocess: {new Date(doc.updated_at).toLocaleString('tr-TR')}
                </span>
              )}
            </div>

            {/* Metin karşılaştırma */}
            {detail?.raw_text && (
              <TextDiffPreview
                left_label="Ham Metin (Parse Çıktısı)"
                right_label="Temizlenmiş Metin (Preprocessed)"
                left_text={detail.raw_text}
                right_text={detail.preprocessed_text}
                dropped_line_count={detail.dropped_line_count}
              />
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

// ─── Ana Bileşen ──────────────────────────────────────────────────────────────

export function DocumentTable() {
  const { data, isLoading, isError } = useDocuments();
  const deleteMutation = useDeleteDocument();
  const [viewingChunksDoc, setViewingChunksDoc] = useState<DocumentRecord | null>(null);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  const documents = data?.documents ?? [];

  const handleDelete = (doc: DocumentRecord) => {
    if (
      window.confirm(
        `"${doc.filename}" belgesini ve Qdrant içindeki tüm vektörlerini kalıcı olarak silmek istediğinizden emin misiniz?`
      )
    ) {
      if (expandedDocId === doc.id) setExpandedDocId(null);
      deleteMutation.mutate(doc.id);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 admin-card">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--color-accent)' }} />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="p-6 rounded-2xl text-xs flex items-center gap-2 border"
        style={{
          backgroundColor: 'color-mix(in oklch, #ef4444 10%, transparent)',
          borderColor: 'color-mix(in oklch, #ef4444 30%, transparent)',
          color: '#dc2626',
        }}
      >
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>Belgeler yüklenirken bir sorun oluştu. Lütfen sayfayı yenileyin veya API bağlantınızı kontrol edin.</span>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="p-10 text-center admin-card">
        <FileText className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--color-muted)' }} />
        <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>Henüz yüklenmiş bir belge yok</p>
        <p className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
          Yukarıdaki form üzerinden şirket, büro veya avukat belgelerinizi yükleyebilirsiniz.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="admin-table-wrapper">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: '28px' }} />
                <th>Belge Adı</th>
                <th>Tür</th>
                <th>Durum</th>
                <th>Chunk</th>
                <th>Tarih</th>
                <th style={{ textAlign: 'right' }}>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => {
                const isExpanded = expandedDocId === doc.id;
                return (
                  <React.Fragment key={doc.id}>
                    <tr
                      style={{ cursor: 'pointer' }}
                      onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                    >
                      {/* Genişlet toggle */}
                      <td style={{ textAlign: 'center', paddingRight: 0 }}>
                        <ChevronDown
                          style={{
                            width: '13px', height: '13px',
                            color: 'var(--color-muted)',
                            transform: isExpanded ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.2s',
                          }}
                        />
                      </td>

                      {/* Belge Adı */}
                      <td className="font-medium" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2 max-w-xs md:max-w-md truncate" title={doc.filename}>
                          <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--color-muted)' }} />
                          <span className="truncate">{doc.filename}</span>
                        </div>
                        {doc.error && doc.status === 'failed' && (
                          <p className="text-[11px] mt-1 truncate max-w-sm" style={{ color: '#dc2626' }} title={doc.error}>
                            Hata: {doc.error}
                          </p>
                        )}
                      </td>

                      {/* Format */}
                      <td><FileTypeBadge type={doc.file_type} /></td>

                      {/* Durum */}
                      <td><StatusBadge status={doc.status} error={doc.error} /></td>

                      {/* Chunk Sayısı */}
                      <td className="font-mono text-xs">
                        <div className="flex items-center gap-1.5" style={{ color: 'var(--color-muted)' }}>
                          <Layers className="w-3.5 h-3.5" />
                          <span>{doc.chunk_count}</span>
                        </div>
                      </td>

                      {/* Tarih */}
                      <td className="text-xs">
                        <div className="flex items-center gap-1.5" style={{ color: 'var(--color-muted)' }}>
                          <Calendar className="w-3.5 h-3.5" />
                          <span>
                            {doc.created_at
                              ? new Date(doc.created_at).toLocaleDateString('tr-TR', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '-'}
                          </span>
                        </div>
                      </td>

                      {/* Eylemler */}
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {doc.status === 'preprocessed' && (
                            <QuickChunkButton docId={doc.id} />
                          )}

                          {/* Chunk Düzenle */}
                          <button
                            onClick={() => setViewingChunksDoc(doc)}
                            disabled={doc.status !== 'indexed' || doc.chunk_count === 0}
                            className="p-1.5 rounded-lg transition-colors cursor-pointer"
                            style={{
                              color: doc.status === 'indexed' && doc.chunk_count > 0
                                ? 'var(--color-accent)'
                                : 'var(--color-muted)',
                              opacity: doc.status !== 'indexed' || doc.chunk_count === 0 ? 0.4 : 1,
                              cursor: doc.status !== 'indexed' || doc.chunk_count === 0 ? 'not-allowed' : 'pointer',
                            }}
                            title={
                              doc.status !== 'indexed'
                                ? 'Belge henüz indekslenmedi'
                                : doc.chunk_count === 0
                                ? 'Chunk bulunamadı'
                                : `${doc.chunk_count} chunk'ı düzenle`
                            }
                          >
                            <Layers className="w-4 h-4" />
                          </button>

                          {/* Sil */}
                          <button
                            onClick={() => handleDelete(doc)}
                            disabled={deleteMutation.isPending && deleteMutation.variables === doc.id}
                            className="p-1.5 rounded-lg transition-colors cursor-pointer"
                            style={{ color: '#ef4444' }}
                            title="Belgeyi ve Vektörlerini Sil"
                          >
                            {deleteMutation.isPending && deleteMutation.variables === doc.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Genişletilmiş satır — preprocess + diff */}
                    {isExpanded && <DocumentExpandedRow doc={doc} />}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ChunkViewer Modal */}
      {viewingChunksDoc && (
        <ChunkViewer
          doc={viewingChunksDoc}
          onClose={() => setViewingChunksDoc(null)}
        />
      )}
    </>
  );
}
