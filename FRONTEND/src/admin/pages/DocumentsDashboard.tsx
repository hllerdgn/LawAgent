// src/admin/pages/DocumentsDashboard.tsx
import React from 'react';
import { FolderOpen, Cpu, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DocumentUploadForm } from '../components/DocumentUploadForm';
import { DocumentTable } from '../components/DocumentTable';

export function DocumentsDashboard() {
  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div 
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{
              backgroundColor: 'color-mix(in oklch, var(--color-accent) 12%, transparent)',
              border: '1px solid color-mix(in oklch, var(--color-accent) 25%, transparent)',
            }}
          >
            <FolderOpen className="w-5 h-5" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div>
            <h1 className="admin-heading text-2xl font-normal">Şirket / Büro / Avukat Belgeleri</h1>
            <p className="admin-eyebrow text-xs mt-0.5">
              Özel dokümanların (PDF, DOCX, TXT) ayrıştırılması, temizlenmesi ve yönetimi
            </p>
          </div>
        </div>

        <Link
          to="/admin/dashboard/embedding"
          className="admin-btn-primary flex items-center gap-2 text-xs py-2 px-4 rounded-xl w-fit"
          style={{ textDecoration: 'none' }}
        >
          <Cpu className="w-4 h-4" />
          <span>Embedding & Vektör Paneli</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Embedding Bilgi Banner'ı */}
      <div 
        className="p-4 rounded-2xl border flex items-center justify-between gap-4 flex-wrap"
        style={{
          background: 'color-mix(in oklch, var(--color-accent) 8%, transparent)',
          borderColor: 'color-mix(in oklch, var(--color-accent) 22%, transparent)',
        }}
      >
        <div className="flex items-center gap-3">
          <div 
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'color-mix(in oklch, var(--color-accent) 18%, transparent)' }}
          >
            <Cpu className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          </div>
          <div>
            <p className="text-xs font-semibold" style={{ color: 'var(--color-ink)' }}>
              Aktif Embedding Modeli: <span style={{ color: 'var(--color-accent)' }}>Mürşit-Base-TR-Retrieval</span> (768d, ModernBERT)
            </p>
            <p className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
              Koleksiyon durumları, canlı vektör metrikleri ve doğrudan embedding işlemleri için ayrılmış paneli kullanabilirsiniz.
            </p>
          </div>
        </div>
        <Link
          to="/admin/dashboard/embedding"
          className="text-xs font-semibold hover:underline flex items-center gap-1"
          style={{ color: 'var(--color-accent)' }}
        >
          Embedding Yönetimini Aç →
        </Link>
      </div>

      {/* Belge Yükleme Formu */}
      <DocumentUploadForm />

      {/* Belge Listesi */}
      <div>
        <h2 className="admin-eyebrow text-xs mb-3">
          Yüklü Belgeler
        </h2>
        <DocumentTable />
      </div>
    </div>
  );
}
