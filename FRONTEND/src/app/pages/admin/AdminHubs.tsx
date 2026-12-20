import React from 'react';
import {
  SlidersHorizontal,
  Cpu,
  Activity,
  Waypoints,
  FolderOpen,
  Database,
  Briefcase,
  FileText,
  MessageSquare,
} from 'lucide-react';
import { AdminTabShell } from './AdminTabShell';
import { AdminRagConfig } from './AdminRagConfig';
import { AdminDocuments } from './AdminDocuments';
import { AdminEvaluation } from './AdminEvaluation';
import { AdminRagTrace } from './AdminRagTrace';
import { DocumentsDashboard } from '../../../admin/pages/DocumentsDashboard';
import { ScrapeDashboard } from '../../../admin/pages/ScrapeDashboard';
import { AdminPracticeAreas } from './AdminPracticeAreas';
import { AdminBlog } from './AdminBlog';
import { AdminMessages } from './AdminMessages';

export function AdminAiRagHub() {
  return (
    <AdminTabShell
      title="AI & RAG Merkezi"
      subtitle="RAG hiperparametreleri, Mürşit embedding yönetimi ve soru bazlı token/gecikme değerlendirmesi."
      tabs={[
        { id: 'rag', label: 'RAG Ayarları', icon: SlidersHorizontal, component: AdminRagConfig },
        { id: 'embedding', label: 'Embedding Yönetimi', icon: Cpu, component: AdminDocuments },
        { id: 'traces', label: 'RAG Pipeline İzleri', icon: Waypoints, component: AdminRagTrace },
        { id: 'evaluation', label: 'Değerlendirme & Metrikler', icon: Activity, component: AdminEvaluation },
      ]}
    />
  );
}

export function AdminKnowledgeHub() {
  return (
    <AdminTabShell
      title="Belgeler & Corpus"
      subtitle="Şirket/büro/avukat PDF belgelerini ve mevzuat scraping corpus'unu yönetin."
      tabs={[
        { id: 'documents', label: 'Büro/Avukat Belgeleri', icon: FolderOpen, component: DocumentsDashboard },
        { id: 'scrape', label: 'Corpus Yönetimi', icon: Database, component: ScrapeDashboard },
      ]}
    />
  );
}

export function AdminContentHub() {
  return (
    <AdminTabShell
      title="Site İçeriği & Mesajlar"
      subtitle="Çalışma alanları, blog yazıları ve iletişim formundan gelen müvekkil mesajları."
      tabs={[
        { id: 'practice-areas', label: 'Çalışma Alanları', icon: Briefcase, component: AdminPracticeAreas },
        { id: 'blog', label: 'Blog & İçerik', icon: FileText, component: AdminBlog },
        { id: 'messages', label: 'Müşteri Mesajları', icon: MessageSquare, component: AdminMessages },
      ]}
    />
  );
}
