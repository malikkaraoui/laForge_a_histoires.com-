import { HardDrive, PlugZap, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils/cn';

interface DeviceStory {
  uuid: string;
  name: string;
  path?: string;
}

interface DeviceStorageInfo {
  total: number;
  used: number;
  free: number;
}

interface DeviceInfo {
  connected: boolean;
  mount: string | null;
  storage: DeviceStorageInfo | null;
  stories: DeviceStory[];
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(1)} Go`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(0)} Mo`;
  return `${(bytes / 1024).toFixed(0)} Ko`;
}

interface DeviceCardProps {
  device: DeviceInfo;
  recentlyAddedUuids: Set<string>;
  onDeleteRequest: (uuid: string, name: string) => void;
}

export function DeviceCard({ device, recentlyAddedUuids, onDeleteRequest }: DeviceCardProps) {
  const [expanded, setExpanded] = useState(false);

  const storagePercent = device.storage
    ? Math.round((device.storage.used / device.storage.total) * 100)
    : 0;

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{ border: '1px solid hsl(174 52% 52% / 0.3)' }}
    >
      {/* Header */}
      <div
        className="flex items-start gap-3 px-4 py-3"
        style={{ background: 'hsl(174 52% 52% / 0.1)' }}
      >
        <PlugZap className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(174 52% 52%)' }} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold" style={{ color: 'hsl(174 52% 38%)' }}>
            Boîte Lunii connectée ✓
          </p>
          {device.mount && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{device.mount}</p>
          )}
        </div>
        {device.storage && (
          <div className="text-right shrink-0 min-w-[96px]">
            <p className="text-xs font-medium text-foreground">{formatBytes(device.storage.free)} libres</p>
            <Progress
              value={storagePercent}
              className={cn('mt-1.5 h-1.5', storagePercent > 85 ? '[&>div]:bg-destructive' : '')}
            />
            <p className="text-[10px] text-muted-foreground mt-0.5">{storagePercent}% utilisé</p>
          </div>
        )}
      </div>

      {/* Toggle stories */}
      {device.stories.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-4 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors flex items-center gap-2 border-t border-border/50"
        >
          <HardDrive className="w-3 h-3" />
          {expanded ? 'Masquer' : 'Voir'} les {device.stories.length} histoire
          {device.stories.length !== 1 ? 's' : ''} sur la boîte
        </button>
      )}

      {/* Story list */}
      {expanded && device.stories.length > 0 && (
        <div className="px-3 pb-3 pt-2 space-y-1.5 max-h-72 overflow-y-auto border-t border-border/50">
          {device.stories.map((s) => {
            const isRecent = recentlyAddedUuids.has(s.uuid);
            const shortUuid = s.uuid.slice(0, 8);
            return (
              <div
                key={s.uuid}
                className="group flex items-center gap-2.5 px-3 py-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: 'hsl(42 90% 62%)' }}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{s.name}</p>
                  <p className="text-[10px] text-muted-foreground font-mono">{shortUuid}…</p>
                </div>
                {isRecent && (
                  <Badge
                    variant="secondary"
                    className="text-[9px] px-1.5 py-0 shrink-0"
                    style={{
                      background: 'hsl(174 52% 52% / 0.15)',
                      color: 'hsl(174 52% 38%)',
                      border: '1px solid hsl(174 52% 52% / 0.3)',
                    }}
                  >
                    Récemment ajouté
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteRequest(s.uuid, s.name)}
                  className="shrink-0 w-6 h-6 flex items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-destructive focus-visible:outline-none transition-all"
                  title="Supprimer de la boîte"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
