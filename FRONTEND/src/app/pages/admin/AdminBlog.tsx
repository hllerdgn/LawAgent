import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit, Trash2, Eye, FileText, X, Save, RefreshCw, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchBlogPosts,
  createBlogPost,
  updateBlogPost,
  deleteBlogPost,
  type BlogPost,
} from '../../../api/contentApi';

function formatDate(isoStr: string): string {
  try {
    return new Date(isoStr).toLocaleDateString('tr-TR', {
      day: 'numeric', month: 'long', year: 'numeric',
    });
  } catch {
    return isoStr;
  }
}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

type FormState = {
  title: string;
  slug: string;
  category: string;
  status: 'Yayında' | 'Taslak';
  excerpt: string;
  content: string;
};

const EMPTY_FORM: FormState = {
  title: '', slug: '', category: 'TTK · TİCARET',
  status: 'Yayında', excerpt: '', content: '',
};

export function AdminBlog() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [formData, setFormData] = useState<FormState>(EMPTY_FORM);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBlogPosts();
      setPosts(data.posts);
    } catch (e: any) {
      setError(e.message ?? 'Blog yazıları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleOpenAdd = () => {
    setEditingPost(null);
    setFormData(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (post: BlogPost) => {
    setEditingPost(post);
    setFormData({
      title: post.title,
      slug: post.slug,
      category: post.category || 'TTK · TİCARET',
      status: post.status,
      excerpt: post.excerpt || '',
      content: post.content || '',
    });
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (post: BlogPost) => {
    const newStatus = post.status === 'Yayında' ? 'Taslak' : 'Yayında';
    try {
      const updated = await updateBlogPost(post.id, { status: newStatus });
      setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
    } catch (e: any) {
      alert('Durum güncellenemedi: ' + e.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bu makaleyi silmek istediğinizden emin misiniz?')) return;
    try {
      await deleteBlogPost(id);
      setPosts(prev => prev.filter(p => p.id !== id));
    } catch (e: any) {
      alert('Silme hatası: ' + e.message);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) return;
    setSaving(true);

    const slug = formData.slug.trim() || generateSlug(formData.title);
    const excerpt = formData.excerpt || formData.title + ' hakkında hukuki analiz.';
    const content = formData.content || `<p>${formData.title} makale içeriği.</p>`;

    try {
      if (editingPost) {
        const updated = await updateBlogPost(editingPost.id, {
          title: formData.title, slug, category: formData.category,
          status: formData.status, excerpt, content,
        });
        setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
      } else {
        const created = await createBlogPost({
          title: formData.title, slug, category: formData.category,
          status: formData.status, excerpt, content,
        });
        setPosts(prev => [created, ...prev]);
      }
      setIsModalOpen(false);
    } catch (e: any) {
      alert('Kayıt hatası: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="admin-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="admin-heading text-2xl font-normal">Blog & İçerik Yönetimi</h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            Sitede yayımlanan hukuki makaleleri ekleyin, içeriğini düzenleyin veya yayın durumunu değiştirin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="admin-btn-secondary text-xs py-2 px-3" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={handleOpenAdd} className="admin-btn-primary text-xs py-2.5 px-4 cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Yeni Makale Ekle</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-card p-4 flex items-center gap-3" style={{ borderColor: '#ef4444' }}>
          <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#ef4444' }} />
          <p className="text-sm" style={{ color: '#ef4444' }}>{error}</p>
        </div>
      )}

      {/* Posts Table */}
      {loading && !posts.length ? (
        <div className="admin-card p-12 text-center">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3" style={{ color: 'var(--color-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Yükleniyor…</p>
        </div>
      ) : (
        <div className="admin-table-wrapper">
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Makale Başlığı</th>
                  <th>Kategori</th>
                  <th>Yayın Durumu</th>
                  <th>Tarih</th>
                  <th style={{ textAlign: 'right' }}>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((post) => (
                  <tr key={post.id}>
                    <td>
                      <span className="font-semibold block" style={{ color: 'var(--color-ink)' }}>{post.title}</span>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--color-muted)' }}>/blog/{post.slug}</span>
                    </td>
                    <td>
                      <span className="admin-badge admin-badge-accent text-[10px]">
                        {post.category || 'Mevzuat'}
                      </span>
                    </td>
                    <td>
                      <button
                        onClick={() => handleToggleStatus(post)}
                        className={`admin-badge cursor-pointer transition-all ${
                          post.status === 'Yayında' ? 'admin-badge-done' : 'admin-badge-pending'
                        }`}
                        title="Yayın durumunu değiştirmek için tıklayın"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {post.status}
                      </button>
                    </td>
                    <td className="text-xs" style={{ color: 'var(--color-muted)' }}>
                      {formatDate(post.created_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/blog/${post.slug}`}
                          target="_blank"
                          className="p-1.5 rounded-lg transition-colors cursor-pointer"
                          style={{ color: 'var(--color-ink-2)' }}
                          title="Sitede Gör"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleOpenEdit(post)}
                          className="p-1.5 rounded-lg transition-colors cursor-pointer"
                          style={{ color: 'var(--color-accent)' }}
                          title="Düzenle"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(post.id)}
                          className="p-1.5 rounded-lg transition-colors cursor-pointer"
                          style={{ color: '#ef4444' }}
                          title="Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && posts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-sm" style={{ color: 'var(--color-muted)' }}>
                      Henüz makale yok. Yeni makale eklemek için butona tıklayın.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit / Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="admin-card max-w-2xl w-full p-6 lg:p-8 space-y-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--color-rule)' }}>
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5" style={{ color: 'var(--color-accent)' }} />
                <h3 className="admin-heading text-lg font-normal">
                  {editingPost ? 'Makaleyi Düzenle' : 'Yeni Makale Oluştur'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg border transition-colors cursor-pointer"
                style={{ borderColor: 'var(--color-rule)', color: 'var(--color-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--color-ink-2)' }}>
                  Makale Başlığı *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="örn. İş Sözleşmesi Feshi ve Kıdem Tazminatı Hakları"
                  className="admin-input text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--color-ink-2)' }}>
                    Kategori / Etiket
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="admin-select text-xs"
                  >
                    <option value="TTK · TİCARET">TTK · TİCARET</option>
                    <option value="TBK · İŞ">TBK · İŞ</option>
                    <option value="TKHK · TÜKETİCİ">TKHK · TÜKETİCİ</option>
                    <option value="MEVZUAT · REHBER">MEVZUAT · REHBER</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--color-ink-2)' }}>
                    Yayın Durumu
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as 'Yayında' | 'Taslak' })}
                    className="admin-select text-xs"
                  >
                    <option value="Yayında">Yayında</option>
                    <option value="Taslak">Taslak</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--color-ink-2)' }}>
                  Özet / Giriş Cümlesi
                </label>
                <input
                  type="text"
                  value={formData.excerpt}
                  onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
                  placeholder="Makalenin sitede görünen 1-2 cümlelik özeti"
                  className="admin-input text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--color-ink-2)' }}>
                  Makale Metni (HTML / Paragraflar)
                </label>
                <textarea
                  rows={6}
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="<p>Makale paragrafları ve içerik metni...</p>"
                  className="admin-textarea text-xs font-mono leading-relaxed"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--color-rule)' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="admin-btn-secondary text-xs py-2 px-4 cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-btn-primary text-xs py-2 px-5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Kaydediliyor…' : editingPost ? 'Değişiklikleri Kaydet' : 'Makaleyi Yayınla'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
