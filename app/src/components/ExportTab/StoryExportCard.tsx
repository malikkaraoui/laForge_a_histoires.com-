import { AlertCircle, CheckCircle2, Download, Loader2, SendToBack, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/cn';
import type { StoryResponse } from '@/lib/api/types';

export type ExportState = 'idle' | 'exporting' | 'done' | 'error' | 'pushing' | 'pushed';

interface StoryExportCardProps {
  story: StoryResponse;
  state: ExportState;
  errorMessage?: string;
  isOnDevice: boolean;
  deviceConnected: boolean;
  onPush: () => void;
  onExport: () => void;
  onDeleteRequest: () => void;
}

export function StoryExportCard({
  story,
  state,
  errorMessage,
  isOnDevice,
  deviceConnected,
  onPush,
  onExport,
  onDeleteRequest,
}: StoryExportCardProps) {
  const isPushing = state === 'pushing';
  const isExporting = state === 'exporting';
  const isBusy = isPushing || isExporting;

  return (
    <div
      className={cn(
        'group flex items-center gap-4 p-4 rounded-xl border transition-all duration-200',
        state === 'done' || state === 'pushed'
          ? 'border-[hsl(174_52%_52%/0.4)] bg-[hsl(174_52%_52%/0.06)]'
          : 'border-border bg-card hover:shadow-sm',
      )}
    >
      {/* Avatar initial */}
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-base font-bold"
        style={{ background: 'hsl(42 90% 62% / 0.15)', color: 'hsl(42 85% 40%)' }}
      >
        {story.name[0]?.toUpperCase() ?? '?'}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-medium text-foreground truncate">{story.name}</p>
          {isOnDevice && (
            <Badge
              variant="secondary"
              className="shrink-0 text-[10px] px-1.5 py-0"
              style={{
                background: 'hsl(174 52% 52% / 0.15)',
                color: 'hsl(174 52% 38%)',
                border: '1px solid hsl(174 52% 52% / 0.3)',
              }}
            >
              Déjà sur la boîte ✓
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {story.item_count} réplique{story.item_count !== 1 ? 's' : ''} ·{' '}
          {new Date(story.created_at).toLocaleDateString('fr-FR', {
            day: 'numeric',
            month: 'short',
          })}
        </p>
      </div>

      {/* Actions / states */}
      {state === 'pushed' ? (
        <div
          className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold shrink-0"
          style={{ background: 'hsl(174 52% 52% / 0.15)', color: 'hsl(174 52% 38%)' }}
        >
          <CheckCircle2 className="w-4 h-4" />
          Transférée !
        </div>
      ) : state === 'done' ? (
        <div
          className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold shrink-0"
          style={{ background: 'hsl(174 52% 52% / 0.15)', color: 'hsl(174 52% 38%)' }}
        >
          <CheckCircle2 className="w-4 h-4" />
          Exporté !
        </div>
      ) : isPushing ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground shrink-0">
          <Loader2 className="w-4 h-4 animate-spin" />
          Envoi sur la boîte…
        </div>
      ) : isExporting ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground shrink-0">
          <Loader2 className="w-4 h-4 animate-spin" />
          Export…
        </div>
      ) : state === 'error' ? (
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm cursor-help shrink-0"
          style={{ color: 'hsl(0 84% 60%)' }}
          title={errorMessage}
        >
          <AlertCircle className="w-4 h-4" />
          Erreur
        </div>
      ) : (
        <div className="flex items-center gap-2 shrink-0">
          {/* Delete — visible on hover */}
          <button
            type="button"
            onClick={onDeleteRequest}
            disabled={isBusy}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100 disabled:opacity-0"
            title="Supprimer l'histoire"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Export WAV */}
          <button
            type="button"
            onClick={onExport}
            disabled={isBusy}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150 hover:bg-muted/60 active:scale-95 border border-border disabled:opacity-40"
            title="Télécharger le WAV"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Push to device */}
          {deviceConnected && (
            <button
              type="button"
              onClick={onPush}
              disabled={isBusy || isOnDevice}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150 hover:brightness-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: 'hsl(174 52% 52%)',
                color: 'white',
                boxShadow: '0 2px 8px hsl(174 52% 52% / 0.3)',
              }}
            >
              <SendToBack className="w-4 h-4" />
              Envoyer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
