import React from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

export interface AdminTabItem {
  id: string;
  label: string;
  icon: LucideIcon;
  component: React.ComponentType;
}

interface AdminTabShellProps {
  title: string;
  subtitle: string;
  tabs: AdminTabItem[];
}

export function AdminTabShell({ title, subtitle, tabs }: AdminTabShellProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab = tabs.find((t) => t.id === requestedTab) ?? tabs[0];
  const ActiveComponent = activeTab.component;

  const handleSelect = (id: string) => {
    setSearchParams({ tab: id }, { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Başlık + Sekme Çubuğu */}
      <div
        className="p-5 sm:p-6 rounded-xl border space-y-4"
        style={{
          backgroundColor: 'var(--color-paper-2)',
          borderColor: 'var(--color-rule)',
        }}
      >
        <div>
          <h1
            className="text-2xl font-serif font-normal tracking-tight"
            style={{ color: 'var(--color-ink)', fontFamily: 'var(--font-display)' }}
          >
            {title}
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
            {subtitle}
          </p>
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto pt-3 border-t"
          style={{ borderColor: 'var(--color-rule)' }}
          role="tablist"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelect(tab.id)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border"
                style={{
                  backgroundColor: isActive ? 'var(--color-accent)' : 'var(--color-paper)',
                  borderColor: isActive ? 'var(--color-accent)' : 'var(--color-rule)',
                  color: isActive ? 'var(--color-paper)' : 'var(--color-ink)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Aktif Sekme İçeriği */}
      <div>
        <ActiveComponent />
      </div>
    </div>
  );
}
