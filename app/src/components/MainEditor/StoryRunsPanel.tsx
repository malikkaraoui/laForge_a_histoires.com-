import { useNavigate } from '@tanstack/react-router';
import { BookOpen, ChevronRight, Clock, Music, Pause, Play, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStories } from '@/lib/hooks/useStories';
import { useStoryStore } from '@/stores/storyStore';
import { apiClient } from '@/lib/api/client';
import type { StoryResponse } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';

const TEAL = 'hsl(174 52% 56%)';
const TEAL_BG = 'hsl(174 52% 56% / 0.07)';
const TEAL_BORDER = 'hsl(174 52% 56% / 0.25)';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

// Persistance locale favoris + pauses
function loadSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return new Set(); }
}
function saveSet(key: string, s: Set<string>) {
  localStorage.setItem(key, JSON.stringify([...s]));
}

function IconButton({
  onClick,
  title,
  active,
  danger,
  children,
}: {
  onClick: (e: React.MouseEvent) => void;
  title: string;
  active?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => { e.stopPropagation(); onClick(e); }}
      className={cn(
        'w-7 h-7 rounded-lg flex items-center justify-center transition-all shrink-0',
        'opacity-0 group-hover:opacity-100',
        active && !danger && 'opacity-100',
        danger
          ? 'hover:bg-destructive/10 hover:text-destructive text-muted-foreground/60'
          : active
            ? 'text-amber-400 hover:bg-amber-400/10'
            : 'text-muted-foreground/60 hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function StoryCard({
  story,
  isFav,
  isPaused,
  onOpen,
  onToggleFav,
  onTogglePause,
  onDelete,
}: {
  story: StoryResponse;
  isFav: boolean;
  isPaused: boolean;
  onOpen: () => void;
  onToggleFav: () => void;
  onTogglePause: () => void;
  onDelete: () => void;
}) {
  const count = story.item_count;

  return (
    <div
      className={cn(
        'rounded-2xl border transition-all group cursor-pointer',
        'bg-card hover:shadow-md hover:border-teal-500/30',
        isFav ? 'border-amber-400/40' : 'border-border',
        isPaused && 'opacity-60',
      )}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <div className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start gap-2">
          <div
            className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: TEAL_BG, border: `1px solid ${TEAL_BORDER}` }}
          >
            <BookOpen className="w-4 h-4" style={{ color: TEAL }} />
          </div>
          <p className="font-semibold text-sm text-foreground flex-1 truncate pt-1.5">
            {story.name || 'Sans titre'}
          </p>
          {/* Actions */}
          <div className="flex items-center gap-0.5 shrink-0">
            <IconButton title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={onToggleFav} active={isFav}>
              <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
            </IconButton>
            <IconButton title={isPaused ? 'Reprendre' : 'Mettre en pause'} onClick={onTogglePause} active={isPaused}>
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </IconButton>
            <IconButton title="Supprimer l'histoire" onClick={onDelete} danger>
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
            <ChevronRight className="w-4 h-4 text-muted-foreground/40 ml-1 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>

        {/* Meta */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Music className="w-3 h-3" />
            <strong className="text-foreground">{count}</strong> réplique{count !== 1 ? 's' : ''}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formatDate(story.created_at)}
          </span>
          {isPaused && (
            <span className="text-amber-500 font-medium">En pause</span>
          )}
          {isFav && (
            <span className="text-amber-400">★ Favori</span>
          )}
        </div>

        {/* Barre */}
        {count > 0 && (
          <div className="h-1 rounded-full overflow-hidden bg-muted">
            <div className="h-full rounded-full transition-all" style={{ width: '100%', background: TEAL }} />
          </div>
        )}
      </div>
    </div>
  );
}

export function StoryRunsPanel() {
  const { data: stories, isLoading } = useStories();
  const setSelectedStoryId = useStoryStore((s) => s.setSelectedStoryId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [favs, setFavs] = useState<Set<string>>(() => loadSet('story_favs'));
  const [paused, setPaused] = useState<Set<string>>(() => loadSet('story_paused'));
  const [confirmDelete, setConfirmDelete] = useState<StoryResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const toggleFav = (id: string) => {
    setFavs((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      saveSet('story_favs', next);
      return next;
    });
  };

  const togglePause = (id: string) => {
    setPaused((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      saveSet('story_paused', next);
      return next;
    });
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await apiClient.deleteStory(confirmDelete.id);
      queryClient.invalidateQueries({ queryKey: ['stories'] });
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
        Chargement…
      </div>
    );
  }

  const sorted = [...(stories ?? [])].sort((a, b) => {
    // Favoris en premier
    const fa = favs.has(a.id) ? 1 : 0;
    const fb = favs.has(b.id) ? 1 : 0;
    if (fb !== fa) return fb - fa;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  if (sorted.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center py-16">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: TEAL_BG, border: `1px solid ${TEAL_BORDER}` }}>
          <BookOpen className="w-6 h-6" style={{ color: TEAL }} />
        </div>
        <p className="text-sm font-medium text-foreground">Aucune histoire générée</p>
        <p className="text-xs text-muted-foreground">
          Utilise <strong>Écrire une histoire</strong> pour créer ton premier scénario audio.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <div className="flex items-center justify-between py-4 shrink-0">
        <h2 className="text-sm font-semibold text-foreground">Histoires générées</h2>
        <span className="text-xs text-muted-foreground">{sorted.length} histoire{sorted.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pb-6 pr-1">
        {sorted.map((story) => (
          <StoryCard
            key={story.id}
            story={story}
            isFav={favs.has(story.id)}
            isPaused={paused.has(story.id)}
            onOpen={() => { setSelectedStoryId(story.id); navigate({ to: '/histoires' }); }}
            onToggleFav={() => toggleFav(story.id)}
            onTogglePause={() => togglePause(story.id)}
            onDelete={() => setConfirmDelete(story)}
          />
        ))}
      </div>

      {/* Modale confirmation suppression */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
          onClick={() => !deleting && setConfirmDelete(null)}
        >
          <div
            className="bg-card border border-border rounded-2xl p-6 shadow-xl max-w-sm w-full mx-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Supprimer l'histoire ?</p>
              <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">"{confirmDelete.name}"</strong> et ses {confirmDelete.item_count} répliques audio seront supprimés définitivement.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="flex-1 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted/50 transition-colors"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2 rounded-xl bg-destructive text-destructive-foreground text-sm font-semibold hover:bg-destructive/90 transition-colors"
              >
                {deleting ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
