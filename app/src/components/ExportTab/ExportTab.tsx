import { useEffect, useRef, useState } from 'react';
import { BookOpen, Loader2, Plug, RefreshCw, SmilePlus, Upload } from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import type { StoryResponse } from '@/lib/api/types';
import { useServerStore } from '@/stores/serverStore';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils/cn';
import { DeleteDeviceDialog } from './DeleteDeviceDialog';
import { DeviceCard } from './DeviceCard';
import { StoryExportCard, type ExportState } from './StoryExportCard';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DeviceStory { uuid: string; name: string; path?: string; }
interface DeviceInfo {
  connected: boolean;
  mount: string | null;
  storage: { total: number; used: number; free: number } | null;
  stories: DeviceStory[];
}

interface DeleteDeviceTarget {
  uuid: string;
  name: string;
}

// ── Recently-added localStorage helpers ──────────────────────────────────────

const LS_KEY = 'lunii_recently_added';
const TTL_MS = 24 * 60 * 60 * 1000; // 24 h

function loadRecentlyAdded(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    const pruned: Record<string, number> = {};
    for (const [uuid, ts] of Object.entries(parsed)) {
      if (now - ts < TTL_MS) pruned[uuid] = ts;
    }
    return pruned;
  } catch {
    return {};
  }
}

function saveRecentlyAdded(record: Record<string, number>) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(record)); } catch { /**/ }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ExportTab() {
  const [stories, setStories] = useState<StoryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exportStatus, setExportStatus] = useState<Record<string, ExportState>>({});
  const [exportError, setExportError] = useState<Record<string, string>>({});

  // Delete Studio story
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Import audio file
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Device state
  const [device, setDevice] = useState<DeviceInfo>({ connected: false, mount: null, storage: null, stories: [] });
  const [deleteDeviceTarget, setDeleteDeviceTarget] = useState<DeleteDeviceTarget | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<string | null>(null);

  // Recently added UUIDs (24h)
  const [recentlyAdded, setRecentlyAdded] = useState<Record<string, number>>(() => loadRecentlyAdded());

  const serverUrl = useServerStore((s) => s.serverUrl);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wasConnectedRef = useRef<boolean>(false);

  // ── Helpers ───────────────────────────────────────────────────────────────

  const markRecentlyAdded = (uuid: string) => {
    setRecentlyAdded((prev) => {
      const next = { ...prev, [uuid]: Date.now() };
      saveRecentlyAdded(next);
      return next;
    });
  };

  const recentlyAddedUuids = new Set(Object.keys(recentlyAdded));

  // ── Data loading ──────────────────────────────────────────────────────────

  const loadStories = async (silent = false) => {
    if (!silent) setLoading(true); else setRefreshing(true);
    try { setStories(await apiClient.listStories()); } catch { /**/ }
    finally { setLoading(false); setRefreshing(false); }
  };

  const checkDevice = async (prevUuids?: Set<string>) => {
    try {
      const resp = await fetch(`${serverUrl}/device/lunii`);
      if (!resp.ok) throw new Error('not ok');
      const data: DeviceInfo = await resp.json();

      setDevice(() => {
        const justConnected = !wasConnectedRef.current && data.connected;
        const justDisconnected = wasConnectedRef.current && !data.connected;

        if (justConnected) {
          toast({ title: 'Boîte Lunii connectée', description: data.mount ?? undefined });
        } else if (justDisconnected) {
          toast({ title: 'Boîte Lunii déconnectée', variant: 'destructive' });
        }

        wasConnectedRef.current = data.connected;

        // Detect newly-added UUID after a push
        if (prevUuids && data.connected) {
          const newUuids = data.stories
            .map((s) => s.uuid)
            .filter((u) => !prevUuids.has(u));
          if (newUuids.length > 0) {
            newUuids.forEach(markRecentlyAdded);
          }
        }

        return data;
      });

      return data;
    } catch {
      setDevice(() => {
        if (wasConnectedRef.current) {
          toast({ title: 'Boîte Lunii déconnectée', variant: 'destructive' });
        }
        wasConnectedRef.current = false;
        return { connected: false, mount: null, storage: null, stories: [] };
      });
      return null;
    }
  };

  useEffect(() => {
    loadStories();
    checkDevice();
    pollingRef.current = setInterval(() => checkDevice(), 5000);
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUrl]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadStories(true), checkDevice()]);
    setRefreshing(false);
  };

  // ── Push story to device ──────────────────────────────────────────────────

  const handlePush = async (story: StoryResponse) => {
    setExportStatus((p) => ({ ...p, [story.id]: 'pushing' }));

    // Snapshot UUIDs before push to detect the new one after
    const preUuids = new Set(device.stories.map((s) => s.uuid));

    try {
      const resp = await fetch(`${serverUrl}/device/lunii/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_id: story.id, story_name: story.name }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: 'Erreur inconnue' }));
        throw new Error(err.detail ?? 'Erreur');
      }

      // Refresh device — pass preUuids so we can mark the new UUID
      const updatedDevice = await checkDevice(preUuids);

      // Confirm the story actually landed on the device before showing success toast
      const storyOnDevice = updatedDevice?.stories.some(
        (s) => s.name.toLowerCase() === story.name.toLowerCase(),
      );

      setExportStatus((p) => ({ ...p, [story.id]: 'pushed' }));

      if (storyOnDevice) {
        toast({
          title: 'Transférée sur la boîte',
          description: `"${story.name}" est maintenant sur votre Lunii.`,
        });
      } else {
        toast({
          title: 'Transfert terminé',
          description: `"${story.name}" a été envoyée — vérifiez la boîte.`,
          variant: 'destructive',
        });
      }

      setTimeout(
        () => setExportStatus((p) => { const n = { ...p }; delete n[story.id]; return n; }),
        6000,
      );
    } catch (e) {
      setExportStatus((p) => ({ ...p, [story.id]: 'error' }));
      setExportError((p) => ({ ...p, [story.id]: String(e) }));
    }
  };

  // ── Export WAV ────────────────────────────────────────────────────────────

  const handleExport = async (story: StoryResponse) => {
    setExportStatus((p) => ({ ...p, [story.id]: 'exporting' }));
    try {
      const blob = await apiClient.exportStoryAudio(story.id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${story.name}.wav`;
      a.click();
      URL.revokeObjectURL(a.href);
      setExportStatus((p) => ({ ...p, [story.id]: 'done' }));
      setTimeout(
        () => setExportStatus((p) => { const n = { ...p }; delete n[story.id]; return n; }),
        5000,
      );
    } catch (e) {
      setExportStatus((p) => ({ ...p, [story.id]: 'error' }));
      setExportError((p) => ({ ...p, [story.id]: String(e) }));
    }
  };

  // ── Import audio file into library ───────────────────────────────────────

  const handleImportAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!fileInputRef.current) return;
    fileInputRef.current.value = '';
    if (!file) return;

    setImporting(true);
    try {
      // 1. Upload audio → génération
      const formData = new FormData();
      formData.append('file', file);
      const genResp = await fetch(`${serverUrl}/generate/import`, { method: 'POST', body: formData });
      if (!genResp.ok) {
        const err = await genResp.json().catch(() => ({ detail: 'Erreur upload' }));
        throw new Error(err.detail ?? 'Erreur upload');
      }
      const generation = await genResp.json();

      // 2. Créer une histoire avec le nom du fichier
      const storyName = file.name.replace(/\.[^.]+$/, '');
      const storyResp = await fetch(`${serverUrl}/stories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: storyName }),
      });
      if (!storyResp.ok) throw new Error('Erreur création histoire');
      const story = await storyResp.json();

      // 3. Ajouter la génération à l'histoire
      const itemResp = await fetch(`${serverUrl}/stories/${story.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generation_id: generation.id }),
      });
      if (!itemResp.ok) throw new Error('Erreur ajout piste');

      await loadStories(true);
      toast({ title: 'Importé dans la bibliothèque', description: `"${storyName}" est prêt à transférer.` });
    } catch (e) {
      toast({ title: 'Erreur import', description: String(e), variant: 'destructive' });
    } finally {
      setImporting(false);
    }
  };

  // ── Delete Studio story ───────────────────────────────────────────────────

  const handleDelete = async (storyId: string) => {
    try {
      await apiClient.deleteStory(storyId);
      setStories((p) => p.filter((s) => s.id !== storyId));
      setDeleteConfirm(null);
    } catch { /**/ }
  };

  // ── Delete device story ───────────────────────────────────────────────────

  const handleDeleteDeviceStory = async () => {
    if (!deleteDeviceTarget) return;
    const { uuid } = deleteDeviceTarget;
    setDeletingDevice(uuid);
    try {
      const resp = await fetch(`${serverUrl}/device/lunii/stories/${uuid}`, { method: 'DELETE' });
      if (!resp.ok) throw new Error('Erreur suppression');
      await checkDevice();
      setDeleteDeviceTarget(null);
    } catch { /**/ }
    finally { setDeletingDevice(null); }
  };

  // ── Device story names for "already on device" badge ─────────────────────

  const deviceStoryNames = new Set(device.stories.map((s) => s.name.toLowerCase()));

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background border-b border-border pt-8 pb-5 px-1">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'hsl(174 52% 52% / 0.15)', border: '1px solid hsl(174 52% 52% / 0.3)' }}
            >
              <BookOpen className="w-5 h-5" style={{ color: 'hsl(174 52% 52%)' }} />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-foreground">Boîte Lunii</h1>
              <p className="text-sm text-muted-foreground">
                {stories.length} histoire{stories.length !== 1 ? 's' : ''} prêtes à exporter
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.ogg,.flac"
              className="hidden"
              onChange={handleImportAudio}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-40"
              title="Importer un fichier audio dans la bibliothèque"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Importer
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-40"
              title="Rafraîchir"
            >
              <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
            </button>
          </div>
        </div>

        {/* Device banner */}
        {device.connected ? (
          <DeviceCard
            device={device}
            recentlyAddedUuids={recentlyAddedUuids}
            onDeleteRequest={(uuid, name) => setDeleteDeviceTarget({ uuid, name })}
          />
        ) : (
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-xl"
            style={{ background: 'hsl(42 90% 62% / 0.08)', border: '1px solid hsl(42 90% 62% / 0.25)' }}
          >
            <Plug className="w-4 h-4 shrink-0" style={{ color: 'hsl(42 88% 55%)' }} />
            <p className="text-sm">
              <span className="font-medium" style={{ color: 'hsl(42 88% 45%)' }}>
                Boîte Lunii non détectée
              </span>
              <span className="text-muted-foreground"> — branche-la pour voir le contenu.</span>
            </p>
          </div>
        )}
      </div>

      {/* Stories to export */}
      <div className="flex-1 px-1 py-5 space-y-2.5">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : stories.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
            <SmilePlus className="w-12 h-12 text-muted-foreground/30" />
            <p className="text-muted-foreground">Aucune histoire montée pour l'instant.</p>
            <p className="text-sm text-muted-foreground/60">
              Lance une génération depuis l'onglet principal.
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground px-1 pb-1">Histoires dans Lunii Studio</p>
            {stories.map((story) => {
              const state = exportStatus[story.id] ?? 'idle';
              const isOnDevice = deviceStoryNames.has(story.name.toLowerCase());

              if (deleteConfirm === story.id && state === 'idle') {
                return (
                  <div
                    key={story.id}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl border border-destructive/30 bg-destructive/5"
                  >
                    <p className="flex-1 text-sm font-medium text-foreground truncate">{story.name}</p>
                    <button
                      type="button"
                      onClick={() => handleDelete(story.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-destructive text-destructive-foreground hover:opacity-90 transition-opacity"
                    >
                      Supprimer
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-muted text-muted-foreground hover:bg-muted/70 transition-colors"
                    >
                      Annuler
                    </button>
                  </div>
                );
              }

              return (
                <StoryExportCard
                  key={story.id}
                  story={story}
                  state={state}
                  errorMessage={exportError[story.id]}
                  isOnDevice={isOnDevice}
                  deviceConnected={device.connected}
                  onPush={() => handlePush(story)}
                  onExport={() => handleExport(story)}
                  onDeleteRequest={() => setDeleteConfirm(story.id)}
                />
              );
            })}
          </>
        )}
      </div>

      {/* Delete device story dialog */}
      <DeleteDeviceDialog
        open={deleteDeviceTarget !== null}
        storyName={deleteDeviceTarget?.name ?? ''}
        isPending={deletingDevice !== null}
        onConfirm={handleDeleteDeviceStory}
        onCancel={() => setDeleteDeviceTarget(null)}
      />
    </div>
  );
}
