// src/admin/components/TextDiffPreview.tsx
// Generic two-panel metin karşılaştırma komponenti.
// DiffPreview'ın generikleştirilmiş sürümü: raw/clean JSON (scraping) yerine
// düz metin (left_text / right_text) çifti için çalışır.
// İki ayrı component yazmadan hem legal hem company preprocessing için kullanılır.

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, AlertCircle, CheckCircle2 } from 'lucide-react';

interface TextDiffPreviewProps {
  left_label: string;
  right_label: string;
  left_text: string | null | undefined;
  right_text: string | null | undefined;
  /** Sağ panelde gösterilecek uyarı rozeti için silinen satır sayısı */
  dropped_line_count?: number;
  merged_line_count?: number;
}

export function TextDiffPreview({
  left_label,
  right_label,
  left_text,
  right_text,
  dropped_line_count = 0,
  merged_line_count = 0,
}: TextDiffPreviewProps) {
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const isSyncing = useRef(false);

  const isBothOpen = leftOpen && rightOpen;
  const hasRightText = !!(right_text && right_text.trim());
  const totalFixed = dropped_line_count + merged_line_count;

  // Scroll senkronizasyonu — sadece ikisi de açıkken
  useEffect(() => {
    if (!leftOpen || !rightOpen) return;
    const leftEl = leftScrollRef.current;
    const rightEl = rightScrollRef.current;
    if (!leftEl || !rightEl) return;

    const syncRight = () => {
      if (isSyncing.current) return;
      isSyncing.current = true;
      const ratio = leftEl.scrollTop / Math.max(leftEl.scrollHeight - leftEl.clientHeight, 1);
      rightEl.scrollTop = ratio * (rightEl.scrollHeight - rightEl.clientHeight);
      requestAnimationFrame(() => { isSyncing.current = false; });
    };
    const syncLeft = () => {
      if (isSyncing.current) return;
      isSyncing.current = true;
      const ratio = rightEl.scrollTop / Math.max(rightEl.scrollHeight - rightEl.clientHeight, 1);
      leftEl.scrollTop = ratio * (leftEl.scrollHeight - leftEl.clientHeight);
      requestAnimationFrame(() => { isSyncing.current = false; });
    };

    leftEl.addEventListener('scroll', syncRight, { passive: true });
    rightEl.addEventListener('scroll', syncLeft, { passive: true });
    return () => {
      leftEl.removeEventListener('scroll', syncRight);
      rightEl.removeEventListener('scroll', syncLeft);
    };
  }, [leftOpen, rightOpen]);

  const panelTextStyle: React.CSSProperties = {
    fontFamily: '"JetBrains Mono", "Fira Code", ui-monospace, monospace',
    fontSize: '11px',
    lineHeight: '1.7',
    color: 'var(--color-ink)',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    margin: 0,
    padding: '14px 16px',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Uyarı rozeti */}
      {totalFixed > 0 && hasRightText && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'color-mix(in oklch, #f59e0b 10%, transparent)',
            border: '1px solid color-mix(in oklch, #f59e0b 28%, transparent)',
            fontSize: '12px',
            color: '#b45309',
          }}
        >
          <AlertCircle style={{ width: '14px', height: '14px', flexShrink: 0, marginTop: '1px' }} />
          <span>
            {merged_line_count > 0 && (
              <><strong>{merged_line_count}</strong> PDF satır sarması birleştirildi.{' '}</>
            )}
            {dropped_line_count > 0 && (
              <><strong>{dropped_line_count}</strong> tekrar satır temizlendi.</>
            )}
          </span>
        </div>
      )}
      {hasRightText && totalFixed === 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 14px',
            borderRadius: '10px',
            background: 'color-mix(in oklch, #10b981 8%, transparent)',
            border: '1px solid color-mix(in oklch, #10b981 22%, transparent)',
            fontSize: '12px',
            color: '#059669',
          }}
        >
          <CheckCircle2 style={{ width: '14px', height: '14px', flexShrink: 0 }} />
          <span>Otomatik düzeltme yapılmadı — metin temiz.</span>
        </div>
      )}

      {/* İki panel */}
      <div
        style={{
          display: isBothOpen ? 'grid' : 'flex',
          gridTemplateColumns: isBothOpen ? '1fr 1fr' : undefined,
          flexDirection: isBothOpen ? undefined : 'column',
          gap: '10px',
          alignItems: 'start',
        }}
      >
        {/* Sol panel — Ham Metin */}
        <div className="admin-card" style={{ overflow: 'hidden' }}>
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            className="w-full flex items-center justify-between px-5 py-4 transition-colors text-left select-none cursor-pointer"
            style={{ backgroundColor: 'var(--color-paper-2)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  backgroundColor: left_text ? 'var(--color-accent)' : 'var(--color-muted)',
                }}
              />
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)' }}>
                {left_label}
                {left_text && (
                  <span style={{ fontSize: '10px', color: 'var(--color-muted)', fontWeight: 400, marginLeft: '8px' }}>
                    {left_text.length.toLocaleString()} karakter
                  </span>
                )}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: 'var(--color-muted)' }}>{leftOpen ? 'Kapat' : 'Aç'}</span>
              <ChevronDown
                style={{
                  width: '14px', height: '14px',
                  transform: leftOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s',
                  color: leftOpen ? 'var(--color-accent)' : 'var(--color-muted)',
                }}
              />
            </div>
          </button>
          <AnimatePresence initial={false}>
            {leftOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                style={{ overflow: 'hidden', borderTop: '1px solid var(--color-rule)' }}
              >
                <div ref={leftScrollRef} style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                  {left_text ? (
                    <pre style={panelTextStyle}>{left_text}</pre>
                  ) : (
                    <div style={{ padding: '32px', textAlign: 'center', fontSize: '12px', color: 'var(--color-muted)' }}>
                      Ham metin bulunamadı. Belgeyi yeniden yükleyin.
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sağ panel — Preprocessed Metin */}
        <div className="admin-card" style={{ overflow: 'hidden' }}>
          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            className="w-full flex items-center justify-between px-5 py-4 transition-colors text-left select-none cursor-pointer"
            style={{ backgroundColor: 'var(--color-paper-2)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  backgroundColor: hasRightText ? '#10b981' : 'var(--color-muted)',
                }}
              />
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)' }}>
                {right_label}
                {right_text && (
                  <span style={{ fontSize: '10px', color: 'var(--color-muted)', fontWeight: 400, marginLeft: '8px' }}>
                    {right_text.length.toLocaleString()} karakter
                  </span>
                )}
              </span>
              {dropped_line_count > 0 && (
                <span
                  style={{
                    fontSize: '9px',
                    padding: '1px 7px',
                    borderRadius: '999px',
                    background: 'color-mix(in oklch, #f59e0b 15%, transparent)',
                    color: '#d97706',
                    border: '1px solid color-mix(in oklch, #f59e0b 28%, transparent)',
                    fontFamily: 'var(--font-label)',
                  }}
                >
                  ⚠ {dropped_line_count} satır temizlendi
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: 'var(--color-muted)' }}>{rightOpen ? 'Kapat' : 'Aç'}</span>
              <ChevronDown
                style={{
                  width: '14px', height: '14px',
                  transform: rightOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s',
                  color: rightOpen ? '#10b981' : 'var(--color-muted)',
                }}
              />
            </div>
          </button>
          <AnimatePresence initial={false}>
            {rightOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                style={{ overflow: 'hidden', borderTop: '1px solid var(--color-rule)' }}
              >
                <div ref={rightScrollRef} style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                  {hasRightText ? (
                    <pre style={panelTextStyle}>{right_text}</pre>
                  ) : (
                    <div style={{ padding: '32px', textAlign: 'center', fontSize: '12px', color: 'var(--color-muted)' }}>
                      Henüz preprocess edilmedi. "Preprocess Et" butonunu kullanın.
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
