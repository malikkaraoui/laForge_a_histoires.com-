import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { AppFrame } from '@/components/AppFrame/AppFrame';
import { CapturesTab } from '@/components/CapturesTab/CapturesTab';
import { EffectsTab } from '@/components/EffectsTab/EffectsTab';
import { MainEditor } from '@/components/MainEditor/MainEditor';
import { ExportTab } from '@/components/ExportTab/ExportTab';
import { ModelsTab } from '@/components/ModelsTab/ModelsTab';
import { AboutPage } from '@/components/ServerTab/AboutPage';
import { CapturesPage } from '@/components/ServerTab/CapturesPage';
import { ChangelogPage } from '@/components/ServerTab/ChangelogPage';
import { GeneralPage } from '@/components/ServerTab/GeneralPage';
import { GenerationPage } from '@/components/ServerTab/GenerationPage';
import { GpuPage } from '@/components/ServerTab/GpuPage';
import { LogsPage } from '@/components/ServerTab/LogsPage';
import { MCPPage } from '@/components/ServerTab/MCPPage';
import { SettingsLayout } from '@/components/ServerTab/ServerTab';
import { Sidebar } from '@/components/Sidebar';
import { StoriesTab } from '@/components/StoriesTab/StoriesTab';
import { Toaster } from '@/components/ui/toaster';
import { VoicesTab } from '@/components/VoicesTab/VoicesTab';
import { StoryWriter } from '@/components/StoryWriter/StoryWriter';
import { useGenerationProgress } from '@/lib/hooks/useGenerationProgress';
import { useModelDownloadToast } from '@/lib/hooks/useModelDownloadToast';
import { MODEL_DISPLAY_NAMES, useRestoreActiveTasks } from '@/lib/hooks/useRestoreActiveTasks';

// Simple platform check that works in both web and Tauri
const isMacOS = () => navigator.platform.toLowerCase().includes('mac');

// Root layout component
function RootLayout() {
  // Monitor active downloads/generations and show toasts for them
  const activeDownloads = useRestoreActiveTasks();

  // Subscribe to SSE for pending generations — handles completion, auto-play, and history refresh
  useGenerationProgress();

  return (
    <AppFrame>
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar isMacOS={isMacOS()} />

        <main className="flex-1 ml-20 overflow-hidden flex flex-col">
          <div className="container mx-auto px-8 max-w-[1800px] h-full overflow-hidden flex flex-col">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Show download toasts for any active downloads (from anywhere) */}
      {activeDownloads.map((download) => {
        const displayName = MODEL_DISPLAY_NAMES[download.model_name] || download.model_name;
        return (
          <DownloadToastRestorer
            key={download.model_name}
            modelName={download.model_name}
            displayName={displayName}
          />
        );
      })}

      <Toaster />
    </AppFrame>
  );
}

/**
 * Component that restores a download toast for a specific model.
 */
function DownloadToastRestorer({
  modelName,
  displayName,
}: {
  modelName: string;
  displayName: string;
}) {
  // Use the download toast hook to restore the toast
  useModelDownloadToast({
    modelName,
    displayName,
    enabled: true,
  });

  return null;
}

// Root route with layout
const rootRoute = createRootRoute({
  component: RootLayout,
});

// Index route (main/generate)
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: MainEditor,
});

// Stories route
const storiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/histoires',
  component: StoriesTab,
});

// Voices route
const voicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/voix',
  component: VoicesTab,
});

// Captures route
const capturesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures',
  component: CapturesTab,
});

// Story Writer route
const storyWriterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ecrire',
  component: StoryWriter,
});

const scenarioJsonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/scenario-json',
  beforeLoad: () => { throw redirect({ to: '/ecrire' }); },
});

// Effects route
const effectsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/effets',
  component: EffectsTab,
});

// Boîte Lunii route
const exportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/boite-lunii',
  component: ExportTab,
});

// Réglages layout route (parent for sub-tabs)
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reglages',
  component: SettingsLayout,
});

// Settings sub-routes
const settingsGeneralRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/',
  component: GeneralPage,
});

const settingsGenerationRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/generation',
  component: GenerationPage,
});

const settingsCapturesRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/captures',
  component: CapturesPage,
});

const settingsModelsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/modeles',
  component: ModelsTab,
});

const settingsMCPRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/mcp',
  component: MCPPage,
});

const settingsGpuRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/gpu',
  component: GpuPage,
});

const settingsChangelogRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/changelog',
  component: ChangelogPage,
});

const settingsLogsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/logs',
  component: LogsPage,
});

const settingsAboutRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/about',
  component: AboutPage,
});

// Redirect /settings/* vers /reglages/*
const settingsGeneralRedirect = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/',
  beforeLoad: () => { throw redirect({ to: '/reglages' }); },
});

// Redirects anciens chemins anglais
const serverRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/server',
  beforeLoad: () => { throw redirect({ to: '/reglages' }); },
});
const settingsRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  beforeLoad: () => { throw redirect({ to: '/reglages' }); },
});
const storiesRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/stories',
  beforeLoad: () => { throw redirect({ to: '/histoires' }); },
});
const voicesRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/voices',
  beforeLoad: () => { throw redirect({ to: '/voix' }); },
});
const modelsRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/models',
  beforeLoad: () => { throw redirect({ to: '/reglages/modeles' }); },
});
const modelesRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/modeles',
  beforeLoad: () => { throw redirect({ to: '/reglages/modeles' }); },
});
const exportRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/export',
  beforeLoad: () => { throw redirect({ to: '/boite-lunii' }); },
});
const storyWriterRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/story-writer',
  beforeLoad: () => { throw redirect({ to: '/ecrire' }); },
});
const effectsRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/effects',
  beforeLoad: () => { throw redirect({ to: '/effets' }); },
});

// Route tree
const routeTree = rootRoute.addChildren([
  indexRoute,
  storiesRoute,
  capturesRoute,
  voicesRoute,
  storyWriterRoute,
  scenarioJsonRoute,
  effectsRoute,
  exportRoute,
  settingsRoute.addChildren([
    settingsGeneralRoute,
    settingsGenerationRoute,
    settingsCapturesRoute,
    settingsModelsRoute,
    settingsMCPRoute,
    settingsGpuRoute,
    settingsLogsRoute,
    settingsChangelogRoute,
    settingsAboutRoute,
  ]),
  serverRedirectRoute,
  settingsRedirectRoute,
  storiesRedirectRoute,
  voicesRedirectRoute,
  modelsRedirectRoute,
  modelesRedirectRoute,
  exportRedirectRoute,
  storyWriterRedirectRoute,
  effectsRedirectRoute,
  settingsGeneralRedirect,
]);

// Create router
export const router = createRouter({ routeTree });

// Register router for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
