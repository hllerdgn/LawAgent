import React, { useState, useEffect, useCallback } from 'react';
import { Mail, MailOpen, Trash2, Reply, RefreshCw, AlertCircle } from 'lucide-react';
import {
  fetchMessages,
  markMessageRead,
  deleteMessage,
  type ContactMessage,
} from '../../../api/contentApi';

function formatDate(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Az önce';
    if (mins < 60) return `${mins} dakika önce`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} saat önce`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} gün önce`;
    return d.toLocaleDateString('tr-TR');
  } catch {
    return isoStr;
  }
}

export function AdminMessages() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMessages();
      setMessages(data.messages);
    } catch (e: any) {
      setError(e.message ?? 'Mesajlar yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleRead = async (msg: ContactMessage) => {
    try {
      const updated = await markMessageRead(msg.id, !msg.read);
      setMessages(prev => prev.map(m => m.id === updated.id ? updated : m));
    } catch (e: any) {
      alert('Güncelleme hatası: ' + e.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bu mesajı silmek istediğinize emin misiniz?')) return;
    try {
      await deleteMessage(id);
      setMessages(prev => prev.filter(m => m.id !== id));
    } catch (e: any) {
      alert('Silme hatası: ' + e.message);
    }
  };

  const unreadCount = messages.filter(m => !m.read).length;

  return (
    <div className="space-y-6">
      <div className="admin-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="admin-heading text-2xl font-normal">Müşteri Mesajları & Talepler</h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            İletişim formundan gelen müşteri mesajlarını görüntüleyin, okundu işaretleyin ve yanıtlayın.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={load}
            className="admin-btn-secondary text-xs py-1.5 px-3"
            disabled={loading}
            title="Yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <div className="admin-badge admin-badge-accent text-xs py-1.5 px-3">
            <span>Okunmamış: {unreadCount} Mesaj</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="admin-card p-4 flex items-center gap-3" style={{ borderColor: '#ef4444' }}>
          <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#ef4444' }} />
          <p className="text-sm" style={{ color: '#ef4444' }}>{error}</p>
        </div>
      )}

      {loading && !messages.length ? (
        <div className="admin-card p-12 text-center">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3" style={{ color: 'var(--color-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Mesajlar yükleniyor…</p>
        </div>
      ) : messages.length === 0 ? (
        <div className="admin-card p-12 text-center">
          <Mail className="w-8 h-8 mx-auto mb-3" style={{ color: 'var(--color-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Henüz mesaj yok.</p>
        </div>
      ) : (
        <div className="admin-card overflow-hidden">
          <div className="divide-y" style={{ borderColor: 'var(--color-rule-2)' }}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="p-4 sm:p-6 transition-colors"
                style={{
                  backgroundColor: !msg.read
                    ? 'color-mix(in oklch, var(--color-accent) 4%, transparent)'
                    : 'transparent',
                }}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <button
                    onClick={() => toggleRead(msg)}
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer border"
                    style={{
                      backgroundColor: msg.read
                        ? 'var(--color-paper)'
                        : 'color-mix(in oklch, var(--color-accent) 12%, transparent)',
                      color: msg.read ? 'var(--color-muted)' : 'var(--color-accent)',
                      borderColor: msg.read
                        ? 'var(--color-rule)'
                        : 'color-mix(in oklch, var(--color-accent) 30%, transparent)',
                    }}
                    title={msg.read ? 'Okunmadı İşaretle' : 'Okundu İşaretle'}
                  >
                    {msg.read
                      ? <MailOpen className="w-4 h-4 sm:w-5 sm:h-5" />
                      : <Mail className="w-4 h-4 sm:w-5 sm:h-5" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-4 mb-1">
                      <div className="min-w-0">
                        <span className="font-semibold text-sm" style={{ color: 'var(--color-ink)', textTransform: 'none' }}>{msg.name}</span>
                        <span className="text-xs sm:ml-2 font-mono block sm:inline truncate" style={{ color: 'var(--color-muted)' }}>({msg.email})</span>
                      </div>
                      <span className="text-xs font-mono self-start sm:self-auto flex-shrink-0" style={{ color: 'var(--color-muted)' }}>
                        {formatDate(msg.created_at)}
                      </span>
                    </div>

                    <h4 className="font-semibold text-xs mb-2 break-words" style={{ color: 'var(--color-ink)', textTransform: 'none' }}>{msg.subject}</h4>
                    <p className="text-xs leading-relaxed mb-4 break-words whitespace-pre-wrap" style={{ color: 'var(--color-ink-2)', textTransform: 'none' }}>{msg.message}</p>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <a
                        href={`mailto:${msg.email}?subject=RE: ${encodeURIComponent(msg.subject)}`}
                        className="admin-btn-secondary text-xs py-1.5 px-3 no-underline"
                      >
                        <Reply className="w-3.5 h-3.5" />
                        <span>E-Posta İle Yanıtla</span>
                      </a>
                      <button
                        onClick={() => handleDelete(msg.id)}
                        className="p-1.5 rounded-lg transition-colors cursor-pointer"
                        style={{ color: '#ef4444' }}
                        title="Mesajı Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
