import React, { useState, useEffect, useCallback } from 'react';
import {
  SlidersHorizontal, Zap, FlaskConical, Save, RotateCcw,
  ChevronDown, ChevronUp, Loader2, CheckCircle2, AlertCircle,
  Play, Database, Cpu, Settings2, Info, RefreshCw
} from 'lucide-react';
import { adminFetch } from '../../../admin/api/adminClient';

// ── Types ──────────────────────────────────────────────────────────────────

interface RagConfig {
  top_k_dense: number;
  top_k_bm25: number;
  final_k: number;
  default_ask_k: number;
  alpha_default: number;
  alpha_exact: number;
  alpha_semantic: number;
  diversity_penalty: number;
  boost_madde: number;
  boost_ictihat: number;
  boost_kanun: number;
  min_relevance_score: number;
  reranker_top_k: number;
  enable_cross_rerank: boolean;
  enable_hyde: boolean;
  groq_model: string;
  llm_temperature: number;
  llm_max_tokens: number;
}

interface TestChunk {
  chunk_id: string;
  text: string;
  law: string;
  article_no: string;
  source: string;
  decision_id: string;
  skor: number;
  dense_score: number;
  bm25_score: number;
}

interface TestResult {
  query: string;
  k: number;
  chunks: TestChunk[];
  retrieval_ms: number;
  answer?: string;
  generation_ms?: number;
  model_used?: string;
}

interface ModelsInfo {
  active_model: string;
  candidate_models: string[];
  configured_model: string;
  allowlist?: string[];
}

interface EvalResult {
  n: number;
  k: number;
  hit_at_1: number;
  mrr: number;
  elapsed_ms: number;
  items: Array<{
    id: string;
    query: string;
    expected_law: string;
    expected_article: string;
    rank: number | null;
    hit_at_1: number;
    rr: number;
    top_law?: string;
    top_article?: string;
  }>;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function clamp(v: number, min: number, max: number) { return Math.min(Math.max(v, min), max); }
function pct(v: number) { return `${Math.round(v * 100)}%`; }

function Tooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex items-center ml-1">
      <Info
        className="w-3.5 h-3.5 cursor-help opacity-40 hover:opacity-80"
        style={{ color: 'var(--color-accent)' }}
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
      />
      {show && (
        <span
          className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 rounded-lg text-[11px] leading-snug whitespace-nowrap shadow-xl"
          style={{
            background: 'var(--color-ink)',
            color: 'var(--color-paper)',
            fontFamily: 'var(--font-body)',
            maxWidth: 260,
            whiteSpace: 'normal',
            width: 'max-content',
          }}
        >
          {text}
        </span>
      )}
    </span>
  );
}

function SliderField({
  label, value, min, max, step, onChange, tooltip, format
}: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; tooltip?: string; format?: (v: number) => string;
}) {
  const fmt = format ?? ((v: number) => String(v));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label
          className="text-[11px] font-semibold uppercase tracking-widest flex items-center"
          style={{ fontFamily: 'var(--font-label)', color: 'var(--color-muted)' }}
        >
          {label}
          {tooltip && <Tooltip text={tooltip} />}
        </label>
        <span
          className="text-sm font-bold tabular-nums"
          style={{ fontFamily: 'var(--font-label)', color: 'var(--color-accent)' }}
        >
          {fmt(value)}
        </span>
      </div>
      <div className="relative h-1.5 rounded-full overflow-visible" style={{ background: 'var(--color-rule)' }}>
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-all"
          style={{
            background: 'var(--color-accent)',
            width: `${((value - min) / (max - min)) * 100}%`,
          }}
        />
        <input
          type="range"
          min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <div className="flex justify-between text-[10px]" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>
        <span>{fmt(min)}</span>
        <span>{fmt(max)}</span>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-5 w-9 flex-shrink-0 rounded-full border-2 transition-colors duration-200 focus:outline-none"
      style={{
        background: checked ? 'var(--color-accent)' : 'var(--color-rule)',
        borderColor: checked ? 'var(--color-accent)' : 'var(--color-rule)',
      }}
    >
      <span
        className="pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full shadow-sm transition-transform duration-200 mt-[1px]"
        style={{
          background: 'var(--color-paper)',
          transform: checked ? 'translateX(16px)' : 'translateX(1px)',
        }}
      />
    </button>
  );
}

function Section({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: any; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper-2)' }}
    >
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-6 py-4 hover:opacity-80 transition-opacity"
      >
        <div className="flex items-center gap-3">
          <Icon className="w-4.5 h-4.5" style={{ color: 'var(--color-accent)' }} />
          <span
            className="font-semibold text-sm uppercase tracking-widest"
            style={{ fontFamily: 'var(--font-label)', color: 'var(--color-ink)' }}
          >
            {title}
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4" style={{ color: 'var(--color-muted)' }} />
               : <ChevronDown className="w-4 h-4" style={{ color: 'var(--color-muted)' }} />}
      </button>
      {open && (
        <div className="px-6 pb-6 pt-2 border-t" style={{ borderColor: 'var(--color-rule)' }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ── Source Badge ───────────────────────────────────────────────────────────

function SourceBadge({ source }: { source: string }) {
  const styles: Record<string, string> = {
    mevzuat: 'bg-blue-100 text-blue-800',
    yargitay: 'bg-purple-100 text-purple-800',
    company_document: 'bg-orange-100 text-orange-800',
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest ${styles[source] ?? 'bg-gray-100 text-gray-700'}`}>
      {source.replace('_', ' ')}
    </span>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────

export function AdminRagConfig() {
  const [config, setConfig] = useState<RagConfig | null>(null);
  const [draft, setDraft] = useState<RagConfig | null>(null);
  const [models, setModels] = useState<ModelsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [saveMsg, setSaveMsg] = useState('');

  // Test panel state
  const [testQuery, setTestQuery] = useState('');
  const [testK, setTestK] = useState(7);
  const [testGeneration, setTestGeneration] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testError, setTestError] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<EvalResult | null>(null);
  const [evalError, setEvalError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, mdl] = await Promise.all([
        adminFetch<RagConfig>('/admin/rag/config'),
        adminFetch<ModelsInfo>('/admin/rag/models'),
      ]);
      setConfig(cfg);
      setDraft({ ...cfg });
      setModels(mdl);
    } catch (e: any) {
      setSaveMsg(e.message ?? 'Ayarlar yuklenemedi.');
      setSaveStatus('error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = (key: keyof RagConfig, value: any) => {
    setDraft(prev => prev ? { ...prev, [key]: value } : prev);
  };

  const handleSave = async () => {
    if (!draft || !config) return;
    setSaving(true);
    setSaveStatus('idle');
    try {
      // Only send changed fields
      const patch: Partial<RagConfig> = {};
      (Object.keys(draft) as (keyof RagConfig)[]).forEach(k => {
        if ((draft as any)[k] !== (config as any)[k]) {
          (patch as any)[k] = (draft as any)[k];
        }
      });
      if (Object.keys(patch).length === 0) {
        setSaveMsg('Degisiklik yok.');
        setSaveStatus('ok');
        setSaving(false);
        return;
      }
      const res = await adminFetch<{ status: string; updated: any; config: RagConfig }>('/admin/rag/config', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setConfig(res.config);
      setDraft({ ...res.config });
      setSaveMsg(`${Object.keys(res.updated).length} ayar guncellendi.`);
      setSaveStatus('ok');
    } catch (e: any) {
      setSaveMsg(e.message ?? 'Kaydetme hatasi.');
      setSaveStatus('error');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveStatus('idle'), 4000);
    }
  };

  const handleReset = async () => {
    if (!confirm('Tum RAG ayarlari varsayilan degerlere dondurulecek. Emin misiniz?')) return;
    setResetting(true);
    try {
      const res = await adminFetch<{ config: RagConfig }>('/admin/rag/config/reset', { method: 'POST' });
      setConfig(res.config);
      setDraft({ ...res.config });
      setSaveMsg('Varsayilan ayarlara donuldu.');
      setSaveStatus('ok');
    } catch (e: any) {
      setSaveMsg(e.message ?? 'Sifirlama hatasi.');
      setSaveStatus('error');
    } finally {
      setResetting(false);
      setTimeout(() => setSaveStatus('idle'), 4000);
    }
  };

  const handleEval = async () => {
    setEvaluating(true);
    setEvalError('');
    setEvalResult(null);
    try {
      const res = await adminFetch<EvalResult>('/admin/rag/eval', { method: 'POST' });
      setEvalResult(res);
    } catch (e: any) {
      setEvalError(e.message ?? 'Eval hatasi.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleTest = async () => {
    if (!testQuery.trim()) return;
    setTesting(true);
    setTestError('');
    setTestResult(null);
    try {
      const res = await adminFetch<TestResult>('/admin/rag/test', {
        method: 'POST',
        body: JSON.stringify({ query: testQuery.trim(), k: testK, include_generation: testGeneration }),
      });
      setTestResult(res);
    } catch (e: any) {
      setTestError(e.message ?? 'Test hatasi.');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96 gap-3" style={{ color: 'var(--color-muted)' }}>
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm" style={{ fontFamily: 'var(--font-body)' }}>RAG ayarlari yukleniyor...</span>
      </div>
    );
  }

  if (!draft) return null;

  const isDirty = config && JSON.stringify(draft) !== JSON.stringify(config);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--color-ink)' }}
          >
            RAG Ayarlari
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-body)' }}>
            Retrieval ve Generation parametrelerini runtime'da ayarlayin, canli test edin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {models && (
            <span
              className="text-[11px] px-3 py-1.5 rounded-full border font-semibold uppercase tracking-widest"
              style={{ fontFamily: 'var(--font-label)', color: 'var(--color-accent)', borderColor: 'var(--color-accent)', background: 'transparent' }}
            >
              {models.active_model}
            </span>
          )}
          <button
            onClick={load}
            className="p-2 rounded-xl border hover:opacity-70 transition-opacity"
            style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper-2)' }}
            title="Yenile"
          >
            <RefreshCw className="w-4 h-4" style={{ color: 'var(--color-muted)' }} />
          </button>
        </div>
      </div>

      {/* Save status */}
      {saveStatus !== 'idle' && (
        <div
          className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm animate-fadeSlideIn"
          style={{
            background: saveStatus === 'ok' ? 'color-mix(in oklch, var(--color-accent) 10%, transparent)' : '#fef2f2',
            border: `1px solid ${saveStatus === 'ok' ? 'var(--color-accent)' : '#fca5a5'}`,
            color: saveStatus === 'ok' ? 'var(--color-accent)' : '#b91c1c',
          }}
        >
          {saveStatus === 'ok' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span style={{ fontFamily: 'var(--font-body)' }}>{saveMsg}</span>
        </div>
      )}

      {/* ── 1. Retrieval Parametreleri ── */}
      <Section title="Retrieval Parametreleri" icon={Database}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">

          {/* Alpha / Fusion */}
          <div className="space-y-5">
            <p className="text-[11px] uppercase tracking-widest font-bold" style={{ color: 'var(--color-accent)', fontFamily: 'var(--font-label)' }}>
              Hibrit Fusion (Dense / BM25)
            </p>
            <SliderField
              label="Alpha Default"
              value={draft.alpha_default}
              min={0} max={1} step={0.01}
              onChange={v => set('alpha_default', v)}
              tooltip="Dense (vektör) arama agirliği (0=tam BM25, 1=tam dense). Varsayilan: 0.68"
              format={pct}
            />
            <SliderField
              label="Alpha Exact (Madde)"
              value={draft.alpha_exact}
              min={0} max={1} step={0.01}
              onChange={v => set('alpha_exact', v)}
              tooltip="Madde numarasi icerdiginde BM25'e daha cok guvenmek icin daha dusuk alpha. Varsayilan: 0.45"
              format={pct}
            />
            <SliderField
              label="Alpha Semantic (Uzun Sorgu)"
              value={draft.alpha_semantic}
              min={0} max={1} step={0.01}
              onChange={v => set('alpha_semantic', v)}
              tooltip=">10 kelimeli sorgularda semantik anlamiyi on plana cikar. Varsayilan: 0.72"
              format={pct}
            />
            <SliderField
              label="Diversity Penalty"
              value={draft.diversity_penalty}
              min={0} max={0.3} step={0.005}
              onChange={v => set('diversity_penalty', v)}
              tooltip="Ayni kanuandan arka arkaya gelen maddelere uygulanan skor cezasi. Varsayilan: 0.05"
              format={v => v.toFixed(3)}
            />
          </div>

          {/* K Degerleri + Esikler */}
          <div className="space-y-5">
            <p className="text-[11px] uppercase tracking-widest font-bold" style={{ color: 'var(--color-accent)', fontFamily: 'var(--font-label)' }}>
              Aday Sayilari & Esikler
            </p>
            <SliderField
              label="Top-K Dense"
              value={draft.top_k_dense}
              min={1} max={500} step={10}
              onChange={v => set('top_k_dense', v)}
              tooltip="Qdrant vektör arama adaylarinin sayisi. Daha fazla = daha kapsayici ama daha yavas."
            />
            <SliderField
              label="Top-K BM25"
              value={draft.top_k_bm25}
              min={1} max={500} step={10}
              onChange={v => set('top_k_bm25', v)}
              tooltip="BM25 kelime eslesmesi adaylarinin sayisi."
            />
            <SliderField
              label="Final K (RAG girisi)"
              value={draft.final_k}
              min={3} max={30} step={1}
              onChange={v => set('final_k', v)}
              tooltip="Reranking sonrasi kac chunk LLM'e gonderilecek. Varsayilan: 15"
            />
            <SliderField
              label="Default Ask K"
              value={draft.default_ask_k}
              min={1} max={20} step={1}
              onChange={v => set('default_ask_k', v)}
              tooltip="Chat sorgularinda varsayilan k degeri. Frontend'den override edilebilir."
            />
            <SliderField
              label="Min Relevance Score"
              value={draft.min_relevance_score}
              min={0} max={0.8} step={0.01}
              onChange={v => set('min_relevance_score', v)}
              tooltip="Bu skorun altindaki chunk'lar sonuc setinden cikarilir. Varsayilan: 0.15"
              format={v => v.toFixed(2)}
            />
          </div>
        </div>

        {/* Boost */}
        <div className="mt-8 space-y-5">
          <p className="text-[11px] uppercase tracking-widest font-bold" style={{ color: 'var(--color-accent)', fontFamily: 'var(--font-label)' }}>
            Boost Carpanlari
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <SliderField label="Boost Madde" value={draft.boost_madde} min={1} max={100} step={0.5}
              onChange={v => set('boost_madde', v)}
              tooltip="Tam madde numarasi eslesmesinde skor carpani. Varsayilan: 35"
              format={v => `×${v}`} />
            <SliderField label="Boost Ictihat" value={draft.boost_ictihat} min={1} max={20} step={0.5}
              onChange={v => set('boost_ictihat', v)}
              tooltip="Ictihat talebi alindiginda Yargitay kaynaklarina uygulanan boost. Varsayilan: 6"
              format={v => `×${v}`} />
            <SliderField label="Boost Kanun" value={draft.boost_kanun} min={1} max={20} step={0.5}
              onChange={v => set('boost_kanun', v)}
              tooltip="Kanun tespitinde o kanunun chunk'larina uygulanan boost. Varsayilan: 6"
              format={v => `×${v}`} />
          </div>
        </div>

        {/* Toggle'lar */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            className="flex items-center justify-between px-4 py-3 rounded-xl border"
            style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}
          >
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-label)' }}>
                Cross-Encoder Reranker
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-muted)' }}>
                BAAI/bge-reranker-base ile aday yeniden siralama (Top-{draft.reranker_top_k})
              </p>
            </div>
            <Toggle checked={draft.enable_cross_rerank} onChange={v => set('enable_cross_rerank', v)} />
          </div>
          <div
            className="flex items-center justify-between px-4 py-3 rounded-xl border"
            style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}
          >
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-label)' }}>
                HyDE
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-muted)' }}>
                Hypothetical Document Embedding — LLM ile hipotetik madde uret, embed et
              </p>
            </div>
            <Toggle checked={draft.enable_hyde} onChange={v => set('enable_hyde', v)} />
          </div>
        </div>
        {draft.enable_cross_rerank && (
          <div className="mt-4">
            <SliderField
              label="Reranker Top-K"
              value={draft.reranker_top_k}
              min={5} max={100} step={5}
              onChange={v => set('reranker_top_k', v)}
              tooltip="Cross-encoder kaç adayi yeniden sıralayacak. Daha fazlası daha iyi ama yavaş."
            />
          </div>
        )}
      </Section>

      {/* ── 2. Generation Parametreleri ── */}
      <Section title="Generation Parametreleri" icon={Cpu}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
          <div className="space-y-5">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-widest block mb-2"
                style={{ fontFamily: 'var(--font-label)', color: 'var(--color-muted)' }}>
                Groq Modeli
              </label>
              <select
                value={draft.groq_model}
                onChange={e => set('groq_model', e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-all"
                style={{
                  borderColor: 'var(--color-rule)',
                  background: 'var(--color-paper)',
                  color: 'var(--color-ink)',
                  fontFamily: 'var(--font-body)',
                }}
              >
                {(models?.allowlist ?? models?.candidate_models ?? []).map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              {models?.active_model !== draft.groq_model && (
                <p className="text-[11px] mt-1" style={{ color: 'var(--color-muted)' }}>
                  Aktif model: <strong>{models?.active_model}</strong> — kaydetmeniz gerekiyor.
                </p>
              )}
            </div>
          </div>
          <div className="space-y-5">
            <SliderField
              label="Temperature"
              value={draft.llm_temperature}
              min={0} max={1} step={0.05}
              onChange={v => set('llm_temperature', clamp(v, 0, 1))}
              tooltip="LLM yaraticilik seviyesi. 0 = deterministik, 1 = maksimum cesaret. Varsayilan: 0.1"
              format={v => v.toFixed(2)}
            />
            <SliderField
              label="Max Tokens"
              value={draft.llm_max_tokens}
              min={256} max={8192} step={128}
              onChange={v => set('llm_max_tokens', v)}
              tooltip="LLM'in uretebilecegi maksimum token sayisi. Varsayilan: 2500"
            />
          </div>
        </div>
      </Section>

      {/* ── Save / Reset ── */}
      <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
        <button
          onClick={handleSave}
          disabled={saving || !isDirty}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40"
          style={{
            background: 'var(--color-accent)',
            color: 'var(--color-paper)',
            fontFamily: 'var(--font-label)',
          }}
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
          {isDirty && !saving && (
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold ml-0.5"
              style={{ background: 'rgba(255,255,255,0.25)' }}>!</span>
          )}
        </button>
        <button
          onClick={handleReset}
          disabled={resetting}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm border transition-all hover:opacity-80 disabled:opacity-40"
          style={{
            borderColor: 'var(--color-rule)',
            background: 'var(--color-paper-2)',
            color: 'var(--color-muted)',
            fontFamily: 'var(--font-label)',
          }}
        >
          {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
          Varsayilana Sifirla
        </button>
        {!isDirty && (
          <span className="text-[12px]" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-body)' }}>
            Kaydedilmis ayarlar aktif.
          </span>
        )}
      </div>

      {/* ── 3. Held-out olcum ── */}
      <Section title="Held-out Olcum (Hit@1 / MRR)" icon={Zap}>
        <div className="mt-4 space-y-4">
          <p className="text-sm" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-body)' }}>
            Mevcut ayarlarla gold/held-out setini calistirir. Tekil test sorgusu yerine retrieval kalitesini olcer.
          </p>
          <button
            onClick={handleEval}
            disabled={evaluating}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40"
            style={{ background: 'var(--color-accent)', color: 'var(--color-paper)', fontFamily: 'var(--font-label)' }}
          >
            {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
            {evaluating ? 'Olculuyor...' : 'Bu ayarla held-out seti calistir'}
          </button>
          {evalError && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm" style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fca5a5' }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span style={{ fontFamily: 'var(--font-body)' }}>{evalError}</span>
            </div>
          )}
          {evalResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-4 text-sm" style={{ fontFamily: 'var(--font-label)' }}>
                <span>n=<strong>{evalResult.n}</strong></span>
                <span>Hit@1=<strong style={{ color: 'var(--color-accent)' }}>{evalResult.hit_at_1}</strong></span>
                <span>MRR=<strong style={{ color: 'var(--color-accent)' }}>{evalResult.mrr}</strong></span>
                <span>{evalResult.elapsed_ms}ms</span>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {evalResult.items.map((item) => (
                  <div key={item.id} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--color-rule)' }}>
                    <p style={{ color: 'var(--color-ink)' }}>{item.query}</p>
                    <p style={{ color: 'var(--color-muted)' }}>
                      beklenen {item.expected_law} m.{item.expected_article}
                      {' · '}rank {item.rank ?? '—'}
                      {' · '}Hit@1 {item.hit_at_1}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* ── 4. Canli Test ── */}
      <Section title="Canli RAG Testi" icon={FlaskConical}>
        <div className="mt-4 space-y-4">
          <div className="flex gap-3">
            <input
              type="text"
              value={testQuery}
              onChange={e => setTestQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleTest()}
              placeholder="Ornek: Kira sozlesmesi nasil feshedilir?"
              className="flex-1 px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-all"
              style={{
                borderColor: 'var(--color-rule)',
                background: 'var(--color-paper)',
                color: 'var(--color-ink)',
                fontFamily: 'var(--font-body)',
              }}
            />
            <button
              onClick={handleTest}
              disabled={testing || !testQuery.trim()}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40"
              style={{ background: 'var(--color-accent)', color: 'var(--color-paper)', fontFamily: 'var(--font-label)' }}
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Test
            </button>
          </div>

          {/* Test options */}
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <label className="text-xs" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>K:</label>
              <input
                type="number" min={1} max={20} value={testK}
                onChange={e => setTestK(Number(e.target.value))}
                className="w-14 px-2 py-1 rounded-lg border text-sm text-center focus:outline-none"
                style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)', color: 'var(--color-ink)' }}
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs"
              style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>
              <Toggle checked={testGeneration} onChange={setTestGeneration} />
              LLM yaniti da uret
            </label>
          </div>

          {testError && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm" style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fca5a5' }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span style={{ fontFamily: 'var(--font-body)' }}>{testError}</span>
            </div>
          )}

          {testResult && (
            <div className="space-y-4 animate-fadeSlideIn">
              {/* Meta */}
              <div className="flex flex-wrap gap-4 text-sm" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>
                <span>
                  <strong style={{ color: 'var(--color-accent)' }}>{testResult.chunks.length}</strong> chunk bulundu
                </span>
                <span>Retrieval: <strong style={{ color: 'var(--color-ink)' }}>{testResult.retrieval_ms}ms</strong></span>
                {testResult.generation_ms && (
                  <span>Generation: <strong style={{ color: 'var(--color-ink)' }}>{testResult.generation_ms}ms</strong></span>
                )}
                {testResult.model_used && (
                  <span>Model: <strong style={{ color: 'var(--color-ink)' }}>{testResult.model_used}</strong></span>
                )}
              </div>

              {/* Chunks */}
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {testResult.chunks.map((c, i) => (
                  <div
                    key={c.chunk_id}
                    className="rounded-xl border p-4 space-y-2"
                    style={{ borderColor: 'var(--color-rule)', background: 'var(--color-paper)' }}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                        style={{ background: 'var(--color-paper-2)', color: 'var(--color-accent)', fontFamily: 'var(--font-label)' }}
                      >
                        #{i + 1} skor: {c.skor}
                      </span>
                      <SourceBadge source={c.source} />
                      {c.law && (
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-label)' }}>
                          {c.law}{c.article_no ? ` m.${c.article_no}` : ''}
                        </span>
                      )}
                      {c.decision_id && (
                        <span className="text-[11px]" style={{ color: 'var(--color-muted)' }}>{c.decision_id}</span>
                      )}
                      <span className="text-[10px] ml-auto" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-label)' }}>
                        dense:{c.dense_score} bm25:{c.bm25_score}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-2)', fontFamily: 'var(--font-body)' }}>
                      {c.text}{c.text.length >= 300 ? '...' : ''}
                    </p>
                  </div>
                ))}
              </div>

              {/* LLM Answer */}
              {testResult.answer && (
                <div
                  className="rounded-xl border p-4 space-y-2"
                  style={{ borderColor: 'var(--color-accent)', background: 'color-mix(in oklch, var(--color-accent) 5%, transparent)' }}
                >
                  <p
                    className="text-[11px] font-bold uppercase tracking-widest"
                    style={{ color: 'var(--color-accent)', fontFamily: 'var(--font-label)' }}
                  >
                    LLM Yaniti
                  </p>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-body)' }}>
                    {testResult.answer}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </Section>

    </div>
  );
}