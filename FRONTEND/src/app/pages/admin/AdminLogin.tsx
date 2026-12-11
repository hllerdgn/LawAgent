import React, { useState } from 'react';
import { Scale, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react';
import { API_BASE } from '../../../admin/api/adminClient';

export function AdminLogin() {
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleLogin = () => {
    setIsLoading(true);
    // OAuth akışı tam sayfa yönlendirmesi gerektirir
    window.location.href = `${API_BASE}/admin/auth/google/login`;
  };

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative overflow-hidden"
      style={{
        backgroundColor: 'var(--color-paper)',
        color: 'var(--color-ink)',
        fontFamily: 'var(--font-body)',
      }}
    >
      {/* Hallmark Ambient Glow */}
      <div 
        className="absolute top-1/4 left-1/3 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-40"
        style={{ backgroundColor: 'var(--color-glow)' }}
      />

      <div className="max-w-md w-full relative z-10">
        <div className="admin-card p-6 sm:p-8 lg:p-10 text-center">

          <div className="flex flex-col items-center mb-8">
            <div 
              className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 transition-transform hover:scale-105"
              style={{
                backgroundColor: 'color-mix(in oklch, var(--color-accent) 12%, transparent)',
                border: '1px solid color-mix(in oklch, var(--color-accent) 30%, transparent)',
              }}
            >
              <Scale className="w-7 h-7" style={{ color: 'var(--color-accent)' }} />
            </div>
            <h1 className="admin-heading text-2xl sm:text-3xl font-normal tracking-tight">yönetim portalı</h1>
            <p className="admin-eyebrow text-xs mt-2">LawAgent AI Karar Destek Sistemi</p>
          </div>

          <div className="space-y-6">
            <div 
              className="p-4 rounded-xl text-xs flex items-start gap-2.5 text-left border"
              style={{
                backgroundColor: 'color-mix(in oklch, var(--color-accent) 8%, transparent)',
                borderColor: 'color-mix(in oklch, var(--color-accent) 25%, transparent)',
                color: 'var(--color-ink-2)',
              }}
            >
              <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--color-accent)' }} />
              <div className="space-y-1">
                <span className="font-semibold block" style={{ color: 'var(--color-ink)' }}>Güvenli Admin Girişi</span>
                <p>Bu panel tek admin korumalıdır. Yalnızca sistemde tanımlı yetkili Google hesabıyla giriş yapılabilir.</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="admin-btn-primary w-full py-3.5 text-sm cursor-pointer shadow-md flex items-center justify-center gap-3 transition-all hover:brightness-105 active:scale-[0.99]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Google'a Yönlendiriliyor...
                </>
              ) : (
                <>
                  {/* Google G Logo SVG */}
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Google ile Giriş Yap</span>
                  <ArrowRight className="w-4 h-4 ml-auto" />
                </>
              )}
            </button>

            <p className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
              Oturumunuz güvenli HTTP-only çerezler ile korunmaktadır.
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
