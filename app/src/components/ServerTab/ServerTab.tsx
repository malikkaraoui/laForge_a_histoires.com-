import { Link, Outlet, useMatchRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { BOTTOM_SAFE_AREA_PADDING } from '@/lib/constants/ui';
import { cn } from '@/lib/utils/cn';
import { usePlatform } from '@/platform/PlatformContext';
import { usePlayerStore } from '@/stores/playerStore';

interface SettingsTab {
  labelKey?: string;
  label?: string;
  path:
    | '/reglages'
    | '/reglages/generation'
    | '/reglages/captures'
    | '/reglages/modeles'
    | '/reglages/mcp'
    | '/reglages/gpu'
    | '/reglages/logs'
    | '/reglages/changelog'
    | '/reglages/about';
  tauriOnly?: boolean;
}

const tabs: SettingsTab[] = [
  { labelKey: 'settings.tabs.general', path: '/reglages' },
  { labelKey: 'settings.tabs.generation', path: '/reglages/generation' },
  { labelKey: 'settings.tabs.captures', path: '/reglages/captures' },
  { label: 'Modèles', path: '/reglages/modeles' },
  { labelKey: 'settings.tabs.mcp', path: '/reglages/mcp' },
  { labelKey: 'settings.tabs.gpu', path: '/reglages/gpu', tauriOnly: true },
  { labelKey: 'settings.tabs.logs', path: '/reglages/logs', tauriOnly: true },
  { labelKey: 'settings.tabs.changelog', path: '/reglages/changelog' },
  { labelKey: 'settings.tabs.about', path: '/reglages/about' },
];

export function SettingsLayout() {
  const { t } = useTranslation();
  const platform = usePlatform();
  const isPlayerVisible = !!usePlayerStore((state) => state.audioUrl);
  const matchRoute = useMatchRoute();

  return (
    <div className="flex flex-col h-full min-h-0">
      <nav className="flex gap-1 border-b shrink-0">
        {tabs.map((tab) => {
          if (tab.tauriOnly && !platform.metadata.isTauri) return null;

          const isActive =
            tab.path === '/reglages'
              ? matchRoute({ to: tab.path, fuzzy: false })
              : matchRoute({ to: tab.path });

          return (
            <Link
              key={tab.path}
              to={tab.path}
              className={cn(
                'px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px',
                isActive
                  ? 'border-accent text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/30',
              )}
            >
              {tab.label ?? (tab.labelKey ? t(tab.labelKey) : '')}
            </Link>
          );
        })}
      </nav>

      <div
        className={cn(
          'flex-1 overflow-y-auto pt-6 pb-6 px-2 -mx-2',
          isPlayerVisible && BOTTOM_SAFE_AREA_PADDING,
        )}
      >
        <Outlet />
      </div>
    </div>
  );
}
