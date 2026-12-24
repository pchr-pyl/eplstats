'use client';

import { useI18n } from '@/i18n/I18nContext';
import type { CompGroup } from '@/lib/types';

const GROUPS: CompGroup[] = ['all', 'premier-league', 'fa-cup', 'efl-cup', 'europe'];

export function CompetitionTabs({
  group,
  onChange,
}: {
  group: CompGroup;
  onChange: (group: CompGroup) => void;
}) {
  const { t } = useI18n();

  return (
    <div className="relative min-w-0 w-full">
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 pr-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {GROUPS.map((g) => {
          const active = g === group;
          return (
            <button
              key={g}
              type="button"
              onClick={() => onChange(g)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4 sm:py-2 sm:text-sm ${
                active
                  ? 'bg-brand-soft text-brand'
                  : 'border border-border bg-surface text-secondary hover:text-primary'
              }`}
              aria-pressed={active}
            >
              {t(`competitions.${g}`)}
            </button>
          );
        })}
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-surface to-transparent sm:hidden"
      />
    </div>
  );
}
