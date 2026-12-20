import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit, Trash2, Save, X, RefreshCw, AlertCircle } from 'lucide-react';
import {
  fetchPracticeAreas,
  createPracticeArea,
  updatePracticeArea,
  deletePracticeArea,
  type PracticeArea,
} from '../../../api/contentApi';

export function AdminPracticeAreas() {
  const [areas, setAreas] = useState<PracticeArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: '', description: '', slug: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPracticeAreas();
      setAreas(data.areas);
    } catch (e: any) {
      setError(e.message ?? 'Çalışma alanları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleEdit = (area: PracticeArea) => {
    setIsEditing(area.id);
    setEditForm({ title: area.title, description: area.description, slug: area.slug });
  };

  const handleSave = async (id: string) => {
    setSaving(true);
    try {
      const updated = await updatePracticeArea(id, editForm);
      setAreas(prev => prev.map(a => a.id === id ? updated : a));
      setIsEditing(null);
      window.dispatchEvent(new CustomEvent('lawagent_practice_areas_updated'));
    } catch (e: any) {
      alert('Güncelleme hatası: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bu çalışma alanını silmek istediğinizden emin misiniz?')) return;
    try {
      await deletePracticeArea(id);
      setAreas(prev => prev.filter(a => a.id !== id));
      window.dispatchEvent(new CustomEvent('lawagent_practice_areas_updated'));
    } catch (e: any) {
      alert('Silme hatası: ' + e.message);
    }
  };

  const handleAdd = async () => {
    const ts = Date.now();
    try {
      const created = await createPracticeArea({
        title: 'Yeni Çalışma Alanı',
        slug: `yeni-alan-${ts}`,
        description: 'Açıklama giriniz...',
        sort_order: areas.length + 1,
      });
      setAreas(prev => [...prev, created]);
      handleEdit(created);
      window.dispatchEvent(new CustomEvent('lawagent_practice_areas_updated'));
    } catch (e: any) {
      alert('Oluşturma hatası: ' + e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="admin-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="admin-heading text-2xl font-normal">Çalışma Alanları Yönetimi</h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            Sitede gösterilen ve AI tarafından desteklenen uzmanlık disiplinlerini yönetin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="admin-btn-secondary text-xs py-2 px-3" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={handleAdd} className="admin-btn-primary text-xs py-2.5 px-4 cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Yeni Alan Ekle</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-card p-4 flex items-center gap-3" style={{ borderColor: '#ef4444' }}>
          <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#ef4444' }} />
          <p className="text-sm" style={{ color: '#ef4444' }}>{error}</p>
        </div>
      )}

      {loading && !areas.length ? (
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
                  <th>Çalışma Alanı</th>
                  <th>Açıklama</th>
                  <th>Slug (URL)</th>
                  <th style={{ textAlign: 'right' }}>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((area) => (
                  <tr key={area.id}>
                    {isEditing === area.id ? (
                      <>
                        <td>
                          <input
                            type="text"
                            value={editForm.title}
                            onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                            className="admin-input text-xs py-1.5 px-2.5"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={editForm.description}
                            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                            className="admin-input text-xs py-1.5 px-2.5"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={editForm.slug}
                            onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
                            className="admin-input text-xs py-1.5 px-2.5 font-mono"
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleSave(area.id)}
                              disabled={saving}
                              className="p-1.5 rounded-lg transition-colors cursor-pointer"
                              style={{ backgroundColor: 'var(--color-accent)', color: '#ffffff' }}
                              title="Kaydet"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setIsEditing(null)}
                              className="p-1.5 rounded-lg border transition-colors cursor-pointer"
                              style={{ borderColor: 'var(--color-rule)', color: 'var(--color-muted)' }}
                              title="İptal"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="font-semibold" style={{ color: 'var(--color-ink)' }}>{area.title}</td>
                        <td className="max-w-xs truncate" style={{ color: 'var(--color-ink-2)' }}>{area.description}</td>
                        <td className="font-mono text-xs" style={{ color: 'var(--color-muted)' }}>{area.slug}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEdit(area)}
                              className="p-1.5 rounded-lg transition-colors cursor-pointer"
                              style={{ color: 'var(--color-ink-2)' }}
                              title="Düzenle"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(area.id)}
                              className="p-1.5 rounded-lg transition-colors cursor-pointer"
                              style={{ color: '#ef4444' }}
                              title="Sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
