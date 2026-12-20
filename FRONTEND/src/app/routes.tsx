import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/layout/Layout';
import { AdminLayout } from './components/layout/AdminLayout';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { PracticeAreasPage } from './pages/PracticeAreasPage';
import { PracticeAreaDetailPage } from './pages/PracticeAreaDetailPage';
import { BlogPage } from './pages/BlogPage';
import { BlogPostPage } from './pages/BlogPostPage';
import { WorkPrinciplesPage } from './pages/WorkPrinciplesPage';
import { ContactPage } from './pages/ContactPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminPracticeAreas } from './pages/admin/AdminPracticeAreas';
import { AdminBlog } from './pages/admin/AdminBlog';
import { AdminMessages } from './pages/admin/AdminMessages';
import { AdminSettings } from './pages/admin/AdminSettings';
import { AdminLogin } from './pages/admin/AdminLogin';
import { DocumentsDashboard } from '../admin/pages/DocumentsDashboard';
import { AdminDocuments } from './pages/admin/AdminDocuments';
import { AdminRagConfig } from './pages/admin/AdminRagConfig';
import { AdminEvaluation } from './pages/admin/AdminEvaluation';
import { AdminAiRagHub, AdminKnowledgeHub, AdminContentHub } from './pages/admin/AdminHubs';
import { AdminRagTrace } from './pages/admin/AdminRagTrace';
import { ScrapeDashboard } from '../admin/pages/ScrapeDashboard';
import { JobDetail } from '../admin/pages/JobDetail';
import { NotFound } from './pages/NotFound';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: HomePage },
      { path: 'about', Component: AboutPage },
      { path: 'practice-areas', Component: PracticeAreasPage },
      { path: 'practice-areas/:slug', Component: PracticeAreaDetailPage },
      { path: 'blog', Component: BlogPage },
      { path: 'blog/:slug', Component: BlogPostPage },
      { path: 'work-principles', Component: WorkPrinciplesPage },
      { path: 'contact', Component: ContactPage },
    ],
  },
  {
    path: '/admin',
    children: [
      { index: true, Component: AdminLogin },
      {
        path: 'dashboard',
        Component: AdminLayout,
        children: [
          { index: true, Component: AdminDashboard },
          { path: 'ai-rag', Component: AdminAiRagHub },
          { path: 'knowledge', Component: AdminKnowledgeHub },
          { path: 'content', Component: AdminContentHub },
          { path: 'settings', Component: AdminSettings },
          { path: 'scrape/:jobId', Component: JobDetail },
          // Geriye dönük uyumluluk yönlendirmeleri
          { path: 'rag-config', element: <Navigate to="/admin/dashboard/ai-rag?tab=rag" replace /> },
          { path: 'embedding', element: <Navigate to="/admin/dashboard/ai-rag?tab=embedding" replace /> },
          { path: 'rag-traces', element: <Navigate to="/admin/dashboard/ai-rag?tab=traces" replace /> },
          { path: 'evaluation', element: <Navigate to="/admin/dashboard/ai-rag?tab=evaluation" replace /> },
          { path: 'documents', element: <Navigate to="/admin/dashboard/knowledge?tab=documents" replace /> },
          { path: 'scrape', element: <Navigate to="/admin/dashboard/knowledge?tab=scrape" replace /> },
          { path: 'practice-areas', element: <Navigate to="/admin/dashboard/content?tab=practice-areas" replace /> },
          { path: 'blog', element: <Navigate to="/admin/dashboard/content?tab=blog" replace /> },
          { path: 'messages', element: <Navigate to="/admin/dashboard/content?tab=messages" replace /> },
          { path: 'rag-traces', Component: AdminRagTrace },
        ],
      },
    ],
  },
  {
    path: '*',
    Component: NotFound,
  },
]);
