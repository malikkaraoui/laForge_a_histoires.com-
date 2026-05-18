import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Plus,
  Minus,
  Loader2,
  CheckCircle2,
  Download,
  Send,
  RotateCcw,
  FileJson,
  Music2,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useServerStore } from '@/stores/serverStore';
import { ScenarioJson } from '@/components/ScenarioJson/ScenarioJson';

// ── Types ──────────────────────────────────────────────────────────────────────

interface VoiceProfile {
  id: string;
  name: string;
}

interface Character {
  name: string;
  role: string;
  voice_profile_id: string;
}

interface ScriptLine {
  character?: string;
  role?: string;
  text: string;
}

interface GeneratedScript {
  title: string;
  script: ScriptLine[];
  duration_estimate_minutes: number;
}

interface PipelineProgress {
  story_id: string;
  title: string;
  phase?: 'tts' | 'assembly' | 'completed' | string;
  current: number;
  completed?: number;
  total: number;
  status: string;
  current_text?: string;
  percent: number;
  tts_percent?: number;
  elapsed_seconds?: number;
  eta_seconds?: number | null;
  eta_label?: string | null;
  average_segment_seconds?: number | null;
  assembly_estimate_seconds?: number;
}

type Step = 1 | 2 | 3 | 4 | 5;
type SendToBoxStatus = 'idle' | 'sending' | 'success' | 'error';

// ~5 répliques/min × ~120 caractères/réplique
const DURATIONS = [
  { label: '5 min',  value: 5,  hint: '~65 répliques' },
  { label: '10 min', value: 10, hint: '~130 répliques' },
  { label: '15 min', value: 15, hint: '~195 répliques' },
  { label: '20 min', value: 20, hint: '~260 répliques' },
  { label: '30 min', value: 30, hint: '~390 répliques' },
  { label: '1 h',   value: 60, hint: '~780 répliques' },
];

const GENRES = [
  { emoji: '😄', label: 'Humoristique', value: 'humoristique' },
  { emoji: '🎭', label: 'Dramatique', value: 'dramatique' },
  { emoji: '⚡', label: 'Hilarant', value: 'hilarant' },
  { emoji: '🔍', label: 'Suspense', value: 'suspense' },
  { emoji: '🏕️', label: 'Aventure', value: 'aventure' },
  { emoji: '🔎', label: 'Policier', value: 'policier' },
];

const CONTENT_TYPES = [
  { emoji: '📖', label: 'Histoire', value: 'histoire', desc: 'Conte & fiction pour enfants' },
  { emoji: '🎙️', label: 'Podcast', value: 'podcast', desc: 'Tech, sport, actu, bien-être…' },
  { emoji: '🎓', label: 'Leçon', value: 'leçon', desc: 'Apprendre en écoutant' },
] as const;
type ContentType = 'histoire' | 'podcast' | 'leçon';

const PODCAST_CATEGORIES = [
  { emoji: '💻', label: 'Tech', value: 'technologie' },
  { emoji: '📰', label: 'Actualité', value: 'actualité' },
  { emoji: '🏃', label: 'Forme & bien-être', value: 'forme et bien-être' },
  { emoji: '⚽', label: 'Sport', value: 'sport' },
  { emoji: '🚗', label: 'Auto / Moto', value: 'automobile' },
  { emoji: '🏛️', label: 'Politique', value: 'politique' },
  { emoji: '💰', label: 'Économie', value: 'économie' },
  { emoji: '🎬', label: 'Culture', value: 'culture et cinéma' },
];

const PODCAST_FORMATS = [
  { emoji: '🎤', label: 'Débrief solo', value: 'débrief solo', desc: '1 voix, tour d\'horizon' },
  { emoji: '💬', label: 'Échange', value: 'échange', desc: '2 personnes, sujet brûlant' },
  { emoji: '⚔️', label: 'Débat', value: 'débat', desc: 'Points de vue opposés' },
  { emoji: '📋', label: 'Revue', value: 'revue hebdo', desc: 'Récap de la semaine' },
];

const LESSON_SUBJECTS = [
  { emoji: '🌍', label: 'Géographie', value: 'géographie' },
  { emoji: '📜', label: 'Histoire', value: 'histoire-géo' },
  { emoji: '🔬', label: 'Sciences', value: 'sciences' },
  { emoji: '📝', label: 'Français', value: 'français' },
  { emoji: '🔢', label: 'Maths', value: 'mathématiques' },
  { emoji: '🎨', label: 'Art & Culture', value: 'art et culture' },
];

const LESSON_LEVELS = [
  { label: 'Maternelle', value: 'maternelle', desc: '3–5 ans' },
  { label: 'CP–CE1', value: 'CP-CE1', desc: '6–7 ans' },
  { label: 'CE2–CM1', value: 'CE2-CM1', desc: '8–9 ans' },
  { label: 'CM2–6e', value: 'CM2-6ème', desc: '10–11 ans' },
  { label: 'Collège', value: 'collège', desc: '12–14 ans' },
  { label: 'Lycée+', value: 'lycée', desc: '15 ans et +' },
];

const TEAL = 'hsl(174 52% 52%)';
const TEAL_BG = 'hsl(174 52% 52% / 0.12)';
const TEAL_BORDER = 'hsl(174 52% 52% / 0.35)';

function formatEtaSeconds(seconds?: number | null) {
  if (seconds == null) return null;
  const safeSeconds = Math.max(0, Math.round(seconds));
  if (safeSeconds < 20) return 'quelques secondes';
  if (safeSeconds < 60) return 'moins d’une minute';
  const minutes = Math.round(safeSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} h ${String(remainingMinutes).padStart(2, '0')}` : `${hours} h`;
}

// ── Stepper ───────────────────────────────────────────────────────────────────

function Stepper({ current }: { current: Step }) {
  const steps = [
    { n: 1, label: 'Idée' },
    { n: 2, label: 'Voix' },
    { n: 3, label: 'Script' },
    { n: 4, label: 'Audio' },
    { n: 5, label: 'JSON' },
  ];
  return (
    <div className="flex items-center gap-0 mb-8">
      {steps.map((s, i) => {
        const done = current > s.n;
        const active = current === s.n;
        return (
          <div key={s.n} className="flex items-center">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all',
                  done
                    ? 'bg-teal-500/20 text-teal-400 border border-teal-500/40'
                    : active
                      ? 'text-background font-bold'
                      : 'bg-muted/50 text-muted-foreground border border-border',
                )}
                style={active ? { background: TEAL, border: `1px solid ${TEAL}` } : undefined}
              >
                {done ? <CheckCircle2 className="w-4 h-4" /> : s.n}
              </div>
              <span
                className={cn(
                  'text-[11px] font-medium whitespace-nowrap',
                  active ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div
                className={cn('h-px w-16 mx-2 mb-4 transition-all', done ? 'bg-teal-500/40' : 'bg-border')}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// Static pre-generated narrator preview audio paths
const NARRATOR_PREVIEWS = {
  homme: '/narrator-preview-homme.wav',
  femme: '/narrator-preview-femme.wav',
} as const;

// ── Step 1 ────────────────────────────────────────────────────────────────────

function Step1({
  narratorGender,
  setNarratorGender,
  contentType,
  setContentType,
  theme,
  setTheme,
  setting,
  setSetting,
  plot,
  setPlot,
  toneGuidance,
  setToneGuidance,
  duration,
  setDuration,
  genre,
  setGenre,
  podcastCategory,
  setPodcastCategory,
  podcastFormat,
  setPodcastFormat,
  lessonSubject,
  setLessonSubject,
  lessonLevel,
  setLessonLevel,
  onUseExample,
  onNext,
}: {
  narratorGender: 'homme' | 'femme' | '';
  setNarratorGender: (v: 'homme' | 'femme') => void;
  contentType: ContentType;
  setContentType: (v: ContentType) => void;
  theme: string;
  setTheme: (v: string) => void;
  setting: string;
  setSetting: (v: string) => void;
  plot: string;
  setPlot: (v: string) => void;
  toneGuidance: string;
  setToneGuidance: (v: string) => void;
  duration: number;
  setDuration: (v: number) => void;
  genre: string;
  setGenre: (v: string) => void;
  podcastCategory: string;
  setPodcastCategory: (v: string) => void;
  podcastFormat: string;
  setPodcastFormat: (v: string) => void;
  lessonSubject: string;
  setLessonSubject: (v: string) => void;
  lessonLevel: string;
  setLessonLevel: (v: string) => void;
  onUseExample: () => void;
  onNext: () => void;
}) {
  const [previewing, setPreviewing] = useState<'homme' | 'femme' | null>(null);
  const ctxRef = React.useRef<AudioContext | null>(null);
  const sourceRef = React.useRef<AudioBufferSourceNode | null>(null);

  const preview = async (g: 'homme' | 'femme') => {
    // Stopper lecture en cours
    sourceRef.current?.stop();
    sourceRef.current = null;
    if (previewing === g) { setPreviewing(null); return; }

    setPreviewing(g);
    try {
      // Web Audio API — fonctionne dans Safari depuis un geste utilisateur
      if (!ctxRef.current || ctxRef.current.state === 'closed') {
        ctxRef.current = new AudioContext();
      }
      await ctxRef.current.resume();
      const url = NARRATOR_PREVIEWS[g];
      const buf = await fetch(url).then(r => r.arrayBuffer());
      const decoded = await ctxRef.current.decodeAudioData(buf);
      const src = ctxRef.current.createBufferSource();
      src.buffer = decoded;
      src.connect(ctxRef.current.destination);
      src.onended = () => setPreviewing(null);
      sourceRef.current = src;
      src.start(0);
    } catch {
      setPreviewing(null);
    }
  };

  const canProceed =
    !!narratorGender &&
    (contentType === 'histoire'
      ? !!theme.trim() && !!setting.trim() && !!plot.trim() && !!toneGuidance.trim() && !!genre
      : contentType === 'podcast'
      ? !!podcastCategory && !!podcastFormat && !!theme.trim()
      : !!lessonSubject && !!lessonLevel && !!theme.trim());

  return (
    <div className="space-y-8">

      {/* Cap MVP */}
      <div className="rounded-2xl border p-4 space-y-3" style={{ borderColor: TEAL_BORDER, background: TEAL_BG }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Mode MVP — histoire audio prête à montrer</p>
            <p className="text-xs text-muted-foreground mt-1">
              Chemin simple : idée claire → voix → script → audio → écoute/export.
            </p>
          </div>
          <button
            type="button"
            onClick={onUseExample}
            className="shrink-0 px-3 py-1.5 rounded-xl border border-border bg-background/60 text-xs font-semibold text-foreground hover:bg-background transition-all"
          >
            Remplir un exemple
          </button>
        </div>
      </div>

      {/* Type de contenu */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">Format de création</label>
        <div className="grid grid-cols-3 gap-3">
          {CONTENT_TYPES.map((ct) => {
            const active = contentType === ct.value;
            return (
              <button
                key={ct.value}
                type="button"
                onClick={() => setContentType(ct.value)}
                className={cn(
                  'flex flex-col items-center gap-1.5 py-4 rounded-2xl border text-sm font-semibold transition-all',
                  active ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
                style={active ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
              >
                <span className="text-2xl">{ct.emoji}</span>
                <span>{ct.label}</span>
                <span className="text-[10px] font-normal opacity-70">{ct.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Voix du narrateur */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">Voix principale</label>
        <div className="grid grid-cols-2 gap-3">
          {(['femme', 'homme'] as const).map((g) => {
            const active = narratorGender === g;
            const isPlaying = previewing === g;
            return (
              <div key={g} className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setNarratorGender(g)}
                  className={cn(
                    'flex flex-col items-center gap-2 py-5 rounded-2xl border text-sm font-semibold transition-all',
                    active ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                  )}
                  style={active ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
                >
                  <span className="text-3xl">{g === 'femme' ? '👩' : '👨'}</span>
                  <span className="capitalize">{g}</span>
                </button>
                <button
                  type="button"
                  onClick={() => preview(g)}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
                >
                  {isPlaying
                    ? <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
                    : <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  }
                  {isPlaying ? '▐▐  En cours...' : '▶  Écouter un extrait'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── HISTOIRE ── */}
      {contentType === 'histoire' && (
        <>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Sujet de l’histoire</label>
            <textarea
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              placeholder="Ex : Mia, Nael, Papi Éric et Malik partent voir le Mont Blanc en famille."
              rows={3}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Ambiance / décor</label>
            <textarea
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder="Ex : Chamonix, le téléphérique, un sentier enneigé, un refuge avec vue sur le Mont Blanc. Ajoute météo, sons, objets, ambiance."
              rows={2}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Ce qui doit arriver</label>
            <textarea
              value={plot}
              onChange={(e) => setPlot(e.target.value)}
              placeholder="Ex : Le brouillard arrive, Papi Éric perd le chemin, Mia remarque des cairns dans la neige, Nael veut aider trop vite, Malik panique un peu. Ensemble ils retrouvent le refuge."
              rows={3}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Ambiance émotionnelle</label>
            <textarea
              value={toneGuidance}
              onChange={(e) => setToneGuidance(e.target.value)}
              placeholder="Ex : aventure familiale réaliste, drôle par moments, rassurante, pédagogique sur la montagne, sans magie gratuite."
              rows={2}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
            <p className="text-[11px] text-muted-foreground">
              MVP : sujet + décor + action + émotion = une histoire moins générique.
            </p>
          </div>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">Genre</label>
            <div className="grid grid-cols-3 gap-2">
              {GENRES.map((g) => (
                <button key={g.value} type="button" onClick={() => setGenre(g.value)}
                  className={cn('flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border text-sm font-medium transition-all',
                    genre === g.value ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground')}
                  style={genre === g.value ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
                >
                  <span className="text-xl">{g.emoji}</span>
                  <span className="text-xs">{g.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ── PODCAST ── */}
      {contentType === 'podcast' && (
        <>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">Catégorie</label>
            <div className="grid grid-cols-4 gap-2">
              {PODCAST_CATEGORIES.map((c) => (
                <button key={c.value} type="button" onClick={() => setPodcastCategory(c.value)}
                  className={cn('flex flex-col items-center gap-1 py-3 px-1 rounded-xl border text-xs font-medium transition-all',
                    podcastCategory === c.value ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground')}
                  style={podcastCategory === c.value ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
                >
                  <span className="text-lg">{c.emoji}</span>
                  <span className="text-center leading-tight">{c.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">Format</label>
            <div className="grid grid-cols-2 gap-2">
              {PODCAST_FORMATS.map((f) => (
                <button key={f.value} type="button" onClick={() => setPodcastFormat(f.value)}
                  className={cn('flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium transition-all text-left',
                    podcastFormat === f.value ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground')}
                  style={podcastFormat === f.value ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
                >
                  <span className="text-xl shrink-0">{f.emoji}</span>
                  <div>
                    <div>{f.label}</div>
                    <div className="text-[10px] opacity-70">{f.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Sujet / angle</label>
            <textarea
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              placeholder="L'IA va-t-elle remplacer les développeurs ? Les enjeux en 2026..."
              rows={2}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
          </div>
        </>
      )}

      {/* ── LEÇON ── */}
      {contentType === 'leçon' && (
        <>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">Matière</label>
            <div className="grid grid-cols-3 gap-2">
              {LESSON_SUBJECTS.map((s) => (
                <button key={s.value} type="button" onClick={() => setLessonSubject(s.value)}
                  className={cn('flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border text-sm font-medium transition-all',
                    lessonSubject === s.value ? 'text-foreground' : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground')}
                  style={lessonSubject === s.value ? { background: TEAL_BG, borderColor: TEAL_BORDER, color: 'hsl(174 52% 65%)' } : undefined}
                >
                  <span className="text-xl">{s.emoji}</span>
                  <span className="text-xs">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">Niveau</label>
            <div className="flex flex-wrap gap-2">
              {LESSON_LEVELS.map((l) => (
                <button key={l.value} type="button" onClick={() => setLessonLevel(l.value)}
                  className={cn('flex flex-col items-center px-4 py-2 rounded-full border text-sm font-medium transition-all',
                    lessonLevel === l.value ? 'text-background border-transparent' : 'bg-muted/40 border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40')}
                  style={lessonLevel === l.value ? { background: TEAL, borderColor: TEAL } : undefined}
                >
                  <span>{l.label}</span>
                  <span className="text-[10px] opacity-75">{l.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Notion à enseigner</label>
            <textarea
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              placeholder="Les volcans : comment ça fonctionne et pourquoi ils entrent en éruption..."
              rows={2}
              className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
              style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            />
          </div>
        </>
      )}

      {/* Durée — commune à tous */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">Durée souhaitée</label>
        <div className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <button key={d.value} type="button" onClick={() => setDuration(d.value)}
              className={cn('flex flex-col items-center px-4 py-2 rounded-xl border transition-all',
                duration === d.value ? 'text-background border-transparent' : 'bg-muted/40 border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40')}
              style={duration === d.value ? { background: TEAL, borderColor: TEAL } : undefined}
            >
              <span className="text-sm font-semibold">{d.label}</span>
              <span className={cn('text-[10px] font-normal', duration === d.value ? 'text-white/70' : 'opacity-60')}>{d.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={onNext}
          disabled={!canProceed}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-background disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:opacity-90"
          style={{ background: TEAL }}
        >
          Choisir les voix <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ── Step 2 ────────────────────────────────────────────────────────────────────

function Step2({
  characters,
  setCharacters,
  voices,
  onBack,
  onGenerate,
  generating,
}: {
  characters: Character[];
  setCharacters: (v: Character[]) => void;
  voices: VoiceProfile[];
  onBack: () => void;
  onGenerate: () => void;
  generating: boolean;
}) {
  const update = (i: number, field: keyof Character, value: string) => {
    const next = characters.map((c, idx) => (idx === i ? { ...c, [field]: value } : c));
    setCharacters(next);
  };

  const addChar = () => {
    if (characters.length >= 5) return;
    setCharacters([...characters, { name: '', role: '', voice_profile_id: '' }]);
  };

  const removeChar = (i: number) => {
    if (characters.length <= 2) return;
    setCharacters(characters.filter((_, idx) => idx !== i));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-foreground mb-1">Qui parle dans l’histoire ?</h2>
        <p className="text-xs text-muted-foreground mb-4">
          Donne un rôle clair à chaque voix : le script sera plus vivant et plus facile à écouter.
        </p>
        <div className="space-y-3">
          {characters.map((char, i) => (
            <div
              key={i}
              className="flex items-start gap-3 p-4 rounded-xl bg-muted/30 border border-border"
            >
              <div className="flex-1 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Nom</label>
                  <input
                    type="text"
                    value={char.name}
                    onChange={(e) => update(i, 'name', e.target.value)}
                    placeholder="Léa"
                    className="w-full rounded-lg bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 transition-all"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Rôle</label>
                  <input
                    type="text"
                    value={char.role}
                    onChange={(e) => update(i, 'role', e.target.value)}
                    placeholder="enfant curieux, grand-père sage..."
                    className="w-full rounded-lg bg-background border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 transition-all"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs text-muted-foreground mb-1 block">Voix</label>
                  <select
                    value={char.voice_profile_id}
                    onChange={(e) => update(i, 'voice_profile_id', e.target.value)}
                    className="w-full rounded-lg bg-background border border-border px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 transition-all"
                  >
                    <option value="">Choisir une voix...</option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeChar(i)}
                disabled={characters.length <= 2}
                className="mt-6 w-7 h-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                title="Retirer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {characters.length < 5 && (
          <button
            type="button"
            onClick={addChar}
            className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all border border-dashed border-border"
          >
            <Plus className="w-4 h-4" /> Ajouter un personnage
          </button>
        )}
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
        >
          <ChevronLeft className="w-4 h-4" /> Retour
        </button>
        <button
          type="button"
          onClick={onGenerate}
          disabled={generating || characters.some((c) => !c.name.trim() || !c.voice_profile_id)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-background disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:opacity-90"
          style={{ background: TEAL }}
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Génération...
            </>
          ) : (
            <>
              Préparer le script <ChevronRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ── Step 3 — Sélecteur LLM puis Scénario ──────────────────────────────────────

interface LLMOption {
  id: string;
  label: string;
  type: string;
  group?: string;
  group_label?: string;
  description?: string;
  disabled?: boolean;
}

function Step3({
  result,
  generating,
  generationProgress,
  editableTitle,
  setEditableTitle,
  llmMode,
  setLlmMode,
  promptText,
  pastedResult,
  setPastedResult,
  onGenerate,
  onValidate,
  onReset,
  serverUrl,
}: {
  result: GeneratedScript | null;
  generating: boolean;
  generationProgress: number;
  editableTitle: string;
  setEditableTitle: (v: string) => void;
  llmMode: string;
  setLlmMode: (v: string) => void;
  promptText: string;
  pastedResult: string;
  setPastedResult: (v: string) => void;
  onGenerate: () => void;
  onValidate: () => void;
  onReset: () => void;
  serverUrl: string;
}) {
  const [llmOptions, setLlmOptions] = React.useState<LLMOption[]>([]);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    fetch(`${serverUrl}/stories/llm-options`)
      .then(r => r.json())
      .then(setLlmOptions)
      .catch(() => setLlmOptions([
        { id: 'builtin_4B',   label: 'Qwen3 4B — LLM intégré', type: 'builtin' },
        { id: 'export_prompt', label: 'Exporter le prompt → coller dans Claude / ChatGPT', type: 'export' },
      ]));
  }, [serverUrl]);

  const copyPrompt = () => {
    navigator.clipboard.writeText(promptText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // ── Phase A : pas encore de résultat → sélecteur LLM ────────────────────────
  if (!result && !generating) {
    const isExport = llmMode === 'export_prompt';

    return (
      <div className="space-y-6">
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 block">
            Choisir le moteur du script
          </label>
          {/* Grouper par group_label */}
          {(() => {
            const groups: { label: string; opts: LLMOption[] }[] = [];
            for (const opt of llmOptions) {
              const gl = opt.group_label ?? 'Autre';
              const g = groups.find((x) => x.label === gl);
              if (g) g.opts.push(opt); else groups.push({ label: gl, opts: [opt] });
            }
            const ICON: Record<string, string> = {
              builtin: '🤖', ollama: '🦙', ollama_cloud: '☁️',
              ollama_offline: '🦙', claude: '◆', openai: '⬡', export: '📋',
            };
            return (
              <div className="space-y-4">
                {groups.map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest px-1">
                      {group.label}
                    </p>
                    {group.opts.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => !opt.disabled && setLlmMode(opt.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-medium text-left transition-all',
                          opt.disabled
                            ? 'border-border/50 text-muted-foreground/40 cursor-not-allowed opacity-50'
                            : llmMode === opt.id
                              ? 'text-foreground'
                              : 'border-border text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                        )}
                        style={!opt.disabled && llmMode === opt.id
                          ? { borderColor: TEAL_BORDER, background: TEAL_BG, color: 'hsl(174 52% 52%)' }
                          : undefined}
                      >
                        <span className="text-base shrink-0">{ICON[opt.type] ?? '🔧'}</span>
                        <span className="flex-1 truncate">{opt.label}</span>
                        {opt.description && (
                          <span className="text-[10px] text-muted-foreground/60 shrink-0">{opt.description}</span>
                        )}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Mode export : prompt à copier + textarea pour coller le résultat */}
        {isExport && promptText && (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-muted/20 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-muted-foreground">Prompt à copier</span>
                <button
                  type="button"
                  onClick={copyPrompt}
                  className="text-xs px-3 py-1 rounded-lg border border-border hover:bg-muted/50 transition-all"
                  style={copied ? { borderColor: TEAL_BORDER, color: TEAL } : undefined}
                >
                  {copied ? '✓ Copié !' : 'Copier'}
                </button>
              </div>
              <pre className="text-[10px] font-mono text-muted-foreground max-h-32 overflow-y-auto whitespace-pre-wrap">
                {promptText.slice(0, 500)}…
              </pre>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground mb-1 block">
                Colle ici la réponse de ton LLM (format ROLE: texte)
              </label>
              <textarea
                rows={8}
                value={pastedResult}
                onChange={e => setPastedResult(e.target.value)}
                placeholder={"NARRATEUR: Il était une fois…\nMia: Je veux voir la montagne !\n…"}
                className="w-full rounded-xl bg-muted/40 border border-border px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none"
                style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onGenerate}
          disabled={isExport && !pastedResult.trim()}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-background disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:opacity-90"
          style={{ background: TEAL }}
        >
          {isExport ? <><FileJson className="w-4 h-4" /> Importer le résultat</> : <><ChevronRight className="w-4 h-4" /> Forger le script</>}
        </button>

        <button type="button" onClick={onReset}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 block mx-auto">
          Recommencer
        </button>
      </div>
    );
  }

  // ── Phase B : génération en cours ────────────────────────────────────────────
  if (generating) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ background: TEAL_BG, border: `1px solid ${TEAL_BORDER}` }}>
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: TEAL }} />
        </div>
        <div className="text-center">
          <p className="text-base font-semibold text-foreground">Génération du scénario…</p>
          <p className="text-sm text-muted-foreground mt-1">
            {llmMode.startsWith('builtin') ? `Qwen3 ${llmMode.replace('builtin_', '')} en cours` : llmMode}
          </p>
        </div>
        <div className="w-64 h-1.5 bg-muted rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width: `${generationProgress}%`, background: TEAL }} />
        </div>
      </div>
    );
  }

  // ── Phase C : résultat affiché ────────────────────────────────────────────────
  if (!result) return null;

  return (
    <div className="space-y-5">
      <div>
        <label className="text-xs text-muted-foreground mb-1 block uppercase tracking-wider">Titre</label>
        <input type="text" value={editableTitle} onChange={(e) => setEditableTitle(e.target.value)}
          className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-lg font-semibold text-foreground focus:outline-none focus:ring-1 transition-all"
          style={{ '--tw-ring-color': TEAL } as React.CSSProperties} />
      </div>

      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">{result.script.length}</span> répliques
        <span>·</span>
        <span className="font-semibold text-foreground">~{result.duration_estimate_minutes} min</span> estimées
      </div>

      <div>
        <label className="text-xs text-muted-foreground mb-2 block uppercase tracking-wider">Scénario</label>
        <div className="max-h-[50vh] overflow-y-auto rounded-xl bg-muted/20 border border-border divide-y divide-border/50">
          {result.script.map((line, i) => (
            <div key={i} className="px-4 py-2.5 flex gap-3">
              <span className="text-xs font-bold shrink-0 pt-0.5 w-24 truncate" style={{ color: TEAL }}>
                {line.role ?? line.character}
              </span>
              <p className="text-sm text-foreground/80 leading-relaxed">{line.text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-3 pt-1">
        <button type="button" onClick={() => { setLlmMode(llmMode); onGenerate(); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-border text-foreground hover:bg-muted/50 transition-all">
          <RotateCcw className="w-4 h-4" /> Relancer
        </button>
        <button type="button" onClick={onValidate}
          className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-background transition-all hover:opacity-90"
          style={{ background: TEAL }}>
          <FileJson className="w-4 h-4" /> Valider → Générer l’audio
        </button>
      </div>

      <button type="button" onClick={onReset}
        className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 block mx-auto">
        Recommencer une nouvelle histoire
      </button>
    </div>
  );
}

// ── Step 4 — JSON & Génération audio ──────────────────────────────────────────

function Step4({
  result,
  editableTitle,
  audioGenerating,
  audioProgress,
  audioDoneCount,
  audioReady,
  audioError,
  assembledAudioUrl,
  assembledAudioPath,
  sendToBoxStatus,
  sendToBoxMessage,
  onGenerateAudio,
  onDownload,
  onSendToBox,
  onOpenJson,
  onReset,
  onBack,
}: {
  result: GeneratedScript;
  editableTitle: string;
  audioGenerating: boolean;
  audioProgress: number;
  audioDoneCount: number;
  audioReady: boolean;
  audioError: boolean;
  assembledAudioUrl: string;
  assembledAudioPath: string;
  sendToBoxStatus: SendToBoxStatus;
  sendToBoxMessage: string;
  onGenerateAudio: () => void;
  onDownload: () => void;
  onSendToBox: () => void;
  onOpenJson: () => void;
  onReset: () => void;
  onBack: () => void;
}) {
  const [showJson, setShowJson] = useState(false);
  const jsonText = JSON.stringify(result, null, 2);
  const totalSegments = result.script.filter((s) => s.text?.trim()).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> Retour au scénario
        </button>
      </div>

      <div className="rounded-xl border p-4 space-y-1" style={{ borderColor: TEAL_BORDER, background: TEAL_BG }}>
        <p className="text-sm font-semibold text-foreground">{editableTitle || result.title}</p>
        <p className="text-xs text-muted-foreground">{result.script.length} répliques · ~{result.duration_estimate_minutes} min</p>
      </div>

      {/* JSON détaillé */}
      <div>
        <button
          type="button"
          onClick={() => setShowJson((v) => !v)}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          <FileJson className="w-3.5 h-3.5" />
          {showJson ? 'Masquer le JSON' : 'Voir le JSON détaillé'}
          <ChevronRight className={cn('w-3.5 h-3.5 transition-transform', showJson && 'rotate-90')} />
        </button>
        {showJson && (
          <pre className="max-h-64 overflow-auto rounded-xl bg-muted/30 border border-border px-4 py-3 text-[11px] font-mono text-foreground/70 leading-relaxed whitespace-pre-wrap">
            {jsonText}
          </pre>
        )}
      </div>

      {/* Génération audio */}
      {audioError && (
        <p className="text-sm text-destructive text-center">
          Erreur lors de la génération audio. Veuillez réessayer.
        </p>
      )}

      {!audioReady && !audioGenerating && (
        <button
          type="button"
          onClick={onGenerateAudio}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-background transition-all hover:opacity-90"
          style={{ background: TEAL }}
        >
          🎙️ {audioError ? 'Réessayer la génération audio' : 'Générer l\'audio'}
        </button>
      )}

      {(audioGenerating || audioReady) && (
        <div className="space-y-3">
          {/* Jauge principale */}
          <div className="rounded-xl border border-border bg-muted/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                {audioGenerating
                  ? <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: TEAL }} />
                  : <span className="text-base">✅</span>
                }
                <span>{audioGenerating ? 'Génération en cours…' : 'Génération terminée'}</span>
              </div>
              <span className="font-mono text-sm font-bold" style={{ color: TEAL }}>
                {audioReady ? totalSegments : audioDoneCount} / {totalSegments}
              </span>
            </div>
            <div className="h-2.5 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${audioReady ? 100 : audioProgress}%`, background: TEAL }}
              />
            </div>
          </div>

          {/* Liste des répliques avec statut */}
          <div className="rounded-xl border border-border divide-y divide-border/40 max-h-72 overflow-y-auto">
            {result.script.filter((s) => s.text?.trim()).map((line, i) => {
              const isDone = i < audioDoneCount || audioReady;
              const isActive = i === audioDoneCount && audioGenerating;
              const isPending = !isDone && !isActive;
              return (
                <div
                  key={i}
                  className={cn(
                    'flex items-start gap-3 px-3 py-2 text-xs transition-colors',
                    isDone && 'opacity-60',
                    isActive && 'bg-teal-500/5',
                  )}
                >
                  <span className="shrink-0 mt-0.5 w-4 text-center">
                    {isDone
                      ? <span className="text-emerald-500">✓</span>
                      : isActive
                        ? <Loader2 className="w-3 h-3 animate-spin inline" style={{ color: TEAL }} />
                        : <span className="text-muted-foreground/40">○</span>
                    }
                  </span>
                  <span className="font-semibold shrink-0 w-20 truncate" style={{ color: TEAL }}>
                    {line.role ?? line.character}
                  </span>
                  <span className={cn('flex-1 truncate', isPending ? 'text-muted-foreground/40' : 'text-foreground/70')}>
                    {line.text}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {audioReady && (
        <div className="space-y-3">
          {assembledAudioUrl && (
            <div className="rounded-xl border border-border bg-muted/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Music2 className="w-4 h-4" style={{ color: TEAL }} />
                Histoire assemblée prête à écouter
              </div>
              <audio controls className="w-full" src={assembledAudioUrl} preload="metadata" />
              {assembledAudioPath && (
                <p className="text-[10px] text-muted-foreground truncate" title={assembledAudioPath}>
                  {assembledAudioPath}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onDownload}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-muted/50 transition-all"
            >
              <Download className="w-4 h-4" /> Télécharger MP3
            </button>
            <button
              type="button"
              onClick={onSendToBox}
              disabled={sendToBoxStatus === 'sending'}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-background transition-all hover:opacity-90 disabled:opacity-60 disabled:cursor-wait"
              style={{ background: TEAL }}
            >
              {sendToBoxStatus === 'sending' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : sendToBoxStatus === 'success' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {sendToBoxStatus === 'sending' ? 'Envoi vers la boîte…' : 'Envoyer sur la boîte'}
            </button>
          </div>

          {sendToBoxMessage && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                'rounded-xl border px-3 py-2 text-xs leading-relaxed',
                sendToBoxStatus === 'success' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
                sendToBoxStatus === 'error' && 'border-destructive/30 bg-destructive/10 text-destructive',
                sendToBoxStatus === 'sending' && 'border-border bg-muted/20 text-muted-foreground',
              )}
            >
              {sendToBoxMessage}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenJson}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-muted/50 transition-all"
          >
            <FileJson className="w-4 h-4" /> Étape suivante : contrôler le JSON
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onReset}
        className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 block mx-auto"
      >
        Recommencer une nouvelle histoire
      </button>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export function StoryWriter() {
  const serverUrl = useServerStore((s) => s.serverUrl);

  // ── Draft persistence ──────────────────────────────────────────────────────
  const DRAFT_KEY = 'story_writer_draft';
  const loadDraft = () => {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'); } catch { return null; }
  };
  const saveDraft = (patch: object) => {
    try {
      const prev = loadDraft() ?? {};
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...prev, ...patch }));
    } catch { /**/ }
  };
  const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /**/ } };

  const draft = loadDraft();

  // Step
  const [step, setStep] = useState<Step>(1);

  // Step 1 state
  const [contentType, setContentType] = useState<ContentType>(draft?.contentType ?? 'histoire');
  const [narratorGender, setNarratorGender] = useState<'homme' | 'femme' | ''>(draft?.narratorGender ?? '');
  const [theme, setTheme] = useState(draft?.theme ?? '');
  const [setting, setSetting] = useState(draft?.setting ?? '');
  const [plot, setPlot] = useState(draft?.plot ?? '');
  const [toneGuidance, setToneGuidance] = useState(draft?.toneGuidance ?? '');
  const [duration, setDuration] = useState(draft?.duration ?? 10);
  const [genre, setGenre] = useState(draft?.genre ?? '');
  const [podcastCategory, setPodcastCategory] = useState(draft?.podcastCategory ?? '');
  const [podcastFormat, setPodcastFormat] = useState(draft?.podcastFormat ?? '');
  const [lessonSubject, setLessonSubject] = useState(draft?.lessonSubject ?? '');
  const [lessonLevel, setLessonLevel] = useState(draft?.lessonLevel ?? '');

  // Step 2 state
  const [characters, setCharacters] = useState<Character[]>(draft?.characters ?? [
    { name: '', role: '', voice_profile_id: '' },
    { name: '', role: '', voice_profile_id: '' },
  ]);
  const [narratorVoiceId, setNarratorVoiceId] = useState('');
  const [voices, setVoices] = useState<VoiceProfile[]>([]);

  // Step 3 state
  const [llmMode, setLlmMode] = useState('builtin_4B');
  const [promptText, setPromptText] = useState('');
  const [pastedResult, setPastedResult] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [result, setResult] = useState<GeneratedScript | null>(null);
  const [editableTitle, setEditableTitle] = useState('');
  const [storyId, setStoryId] = useState<string | null>(null);
  const [audioGenerating, setAudioGenerating] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDoneCount, setAudioDoneCount] = useState(0);
  const [audioReady, setAudioReady] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [activePipeline, setActivePipeline] = useState<PipelineProgress | null>(null);
  const [assembledAudioUrl, setAssembledAudioUrl] = useState('');
  const [assembledAudioPath, setAssembledAudioPath] = useState('');
  const [sendToBoxStatus, setSendToBoxStatus] = useState<SendToBoxStatus>('idle');
  const [sendToBoxMessage, setSendToBoxMessage] = useState('');

  // Load voices
  useEffect(() => {
    fetch(`${serverUrl}/profiles`)
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data.voices ?? []);
        setVoices(list);
      })
      .catch(() => setVoices([]));
  }, [serverUrl]);

  // Auto-select narrator voice based on gender chosen in step 1
  useEffect(() => {
    if (!narratorGender || !voices.length) return;
    const keywords = narratorGender === 'femme'
      ? ['victoria', 'femme', 'female', 'f']
      : ['sid', 'homme', 'male', 'm'];
    const match = voices.find((v) => keywords.some((k) => v.name.toLowerCase().includes(k)));
    setNarratorVoiceId(match?.id ?? voices[0]?.id ?? '');
  }, [narratorGender, voices]);

  // Save draft on state changes
  useEffect(() => {
    saveDraft({ contentType, narratorGender, theme, setting, plot, toneGuidance, duration, genre, podcastCategory, podcastFormat, lessonSubject, lessonLevel, characters });
  }, [contentType, narratorGender, theme, setting, plot, toneGuidance, duration, genre, podcastCategory, podcastFormat, lessonSubject, lessonLevel, characters]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suivi global des pipelines audio, même si elles ont été lancées hors du front
  useEffect(() => {
    let cancelled = false;

    const fetchPipelineProgress = async () => {
      try {
        const resp = await fetch(`${serverUrl}/stories/pipeline-progress`);
        if (!resp.ok) return;
        const pipelines: PipelineProgress[] = await resp.json();
        if (cancelled) return;
        const running = pipelines.find((p) => p.phase !== 'completed' && p.status.toLowerCase() !== 'terminé') ?? pipelines[0] ?? null;
        setActivePipeline(running);
      } catch {
        if (!cancelled) setActivePipeline(null);
      }
    };

    fetchPipelineProgress();
    const interval = setInterval(fetchPipelineProgress, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [serverUrl]);

  // Fake progress during generation
  useEffect(() => {
    if (!generating) return;
    setGenerationProgress(0);
    const interval = setInterval(() => {
      setGenerationProgress((p) => {
        if (p >= 90) { clearInterval(interval); return 90; }
        return p + Math.random() * 8;
      });
    }, 400);
    return () => clearInterval(interval);
  }, [generating]);

  const _buildRequestBody = () => ({
    content_type: contentType,
    theme,
    setting,
    plot,
    tone_guidance: toneGuidance,
    duration_minutes: duration,
    genre: contentType === 'histoire' ? genre : contentType === 'podcast' ? podcastFormat : 'éducatif',
    podcast_category: podcastCategory || undefined,
    podcast_format: podcastFormat || undefined,
    lesson_subject: lessonSubject || undefined,
    lesson_level: lessonLevel || undefined,
    characters,
    narrator_voice_id: narratorVoiceId || undefined,
    llm_mode: llmMode,
  });

  // Passage à l'étape 3 depuis étape 2 : affiche le sélecteur LLM (sans générer)
  const handleGoToStep3 = async () => {
    setResult(null);
    setStep(3);
    // Pré-charger le prompt pour le mode export
    try {
      const resp = await fetch(`${serverUrl}/stories/export-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(_buildRequestBody()),
      });
      if (resp.ok) { const d = await resp.json(); setPromptText(d.prompt ?? ''); }
    } catch { /**/ }
  };

  // Génération effective (après choix du LLM)
  const handleGenerate = async () => {
    // Mode export avec résultat collé
    if (llmMode === 'export_prompt' && pastedResult.trim()) {
      setGenerating(true);
      setStep(3);
      try {
        const resp = await fetch(`${serverUrl}/stories/parse-pasted`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ..._buildRequestBody(), pasted_text: pastedResult }),
        });
        if (!resp.ok) throw new Error('Parsing échoué');
        const data = await resp.json();
        setResult(data);
        if (data.title) setEditableTitle(data.title);
        try { localStorage.setItem('scenario_json_shared', JSON.stringify(data)); } catch { /**/ }
      } catch (err) {
        alert(`Erreur : ${err instanceof Error ? err.message : 'Parsing échoué'}`);
      } finally {
        setGenerationProgress(100);
        setGenerating(false);
      }
      return;
    }

    setResult(null);
    setGenerating(true);
    try {
      const resp = await fetch(`${serverUrl}/stories/generate-script`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(_buildRequestBody()),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: 'Échec génération' }));
        throw new Error(err.detail ?? 'Échec génération');
      }
      const data = await resp.json();
      setResult(data);
      if (data.title) setEditableTitle(data.title);
      if (data.story_id) setStoryId(data.story_id);
      try { localStorage.setItem('scenario_json_shared', JSON.stringify(data)); } catch { /**/ }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      setResult({
        title: 'Erreur de génération',
        script: [{ character: 'Narrateur', text: `Erreur : ${message}. Veuillez réessayer.` }],
        duration_estimate_minutes: 0,
      });
    } finally {
      setGenerationProgress(100);
      setGenerating(false);
    }
  };

  const handleGenerateAudio = async () => {
    if (!result) return;
    const totalSegments = (result.script ?? []).filter((s: { text?: string }) => s.text?.trim()).length;
    setAudioGenerating(true);
    setAudioProgress(0);
    setAudioDoneCount(0);
    setAudioError(false);
    setSendToBoxStatus('idle');
    setSendToBoxMessage('');

    // Poll GET /stories/{id} item_count — works with any backend version
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const startPolling = (sid: string) => {
      pollInterval = setInterval(async () => {
        try {
          const r = await fetch(`${serverUrl}/stories/${sid}`);
          if (!r.ok) return;
          const s: { item_count?: number; items?: unknown[] } = await r.json();
          const done = s.item_count ?? (s.items?.length ?? 0);
          const pct = Math.min(99, Math.round((done / totalSegments) * 100));
          setAudioProgress(pct);
          setAudioDoneCount(done);
        } catch { /* ignore */ }
      }, 2000);
    };

    let hasError = false;
    let resolvedStoryId = storyId;
    try {
      const pipelinePromise = fetch(`${serverUrl}/stories/run-pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script: result, story_title: editableTitle, story_id: storyId }),
      });

      // Découvrir le story_id dès que le backend crée l'entrée (en cherchant par titre)
      if (!resolvedStoryId) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          const all = await fetch(`${serverUrl}/stories`).then((r) => r.json());
          const title = (editableTitle || result?.title || '').toLowerCase();
          const match = (all as Array<{ id: string; name: string; item_count: number }>)
            .filter((s) => s.name.toLowerCase().includes(title.slice(0, 20)))
            .sort((a, b) => b.item_count - a.item_count)[0];
          if (match) { resolvedStoryId = match.id; setStoryId(match.id); }
        } catch { /* ignore */ }
      } else {
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (resolvedStoryId) startPolling(resolvedStoryId);

      const resp = await pipelinePromise;
      if (!resp.ok) throw new Error('Échec audio');
      const data = await resp.json();
      if (data.story_id) { resolvedStoryId = data.story_id; setStoryId(data.story_id); }
      if (data.mp3_url) setAssembledAudioUrl(`${serverUrl}${data.mp3_url}`);
      if (data.mp3_path) setAssembledAudioPath(data.mp3_path);
    } catch {
      hasError = true;
      setAudioError(true);
    } finally {
      if (pollInterval) clearInterval(pollInterval);
      setAudioProgress(hasError ? 0 : 100);
      setAudioGenerating(false);
      if (!hasError) setAudioReady(true);
    }
  };

  const handleDownload = async () => {
    if (!assembledAudioUrl && !storyId) return;
    const a = document.createElement('a');
    a.href = assembledAudioUrl || `${serverUrl}/stories/${storyId}/export-audio`;
    a.download = `${editableTitle || result?.title || 'histoire'}.mp3`;
    a.click();
  };

  const handleSendToBox = async () => {
    if (!storyId) {
      setSendToBoxStatus('error');
      setSendToBoxMessage('Envoi impossible : identifiant d’histoire introuvable. Régénère l’audio puis réessaie.');
      return;
    }

    setSendToBoxStatus('sending');
    setSendToBoxMessage('Envoi en cours vers la boîte. Ne débranche pas l’appareil pendant le transfert.');

    const readResponseMessage = async (resp: Response) => {
      const text = await resp.text().catch(() => '');
      if (!text) return '';
      try {
        const data = JSON.parse(text) as { detail?: unknown; message?: unknown; error?: unknown };
        const message = data.detail ?? data.message ?? data.error;
        return typeof message === 'string' ? message : text;
      } catch {
        return text;
      }
    };

    try {
      const resp = await fetch(`${serverUrl}/device/lunii/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_id: storyId, story_name: editableTitle || result?.title || 'Histoire' }),
      });
      const backendMessage = await readResponseMessage(resp);
      if (!resp.ok) throw new Error(backendMessage || `Erreur ${resp.status}`);
      setSendToBoxStatus('success');
      setSendToBoxMessage(backendMessage || 'Histoire envoyée vers la boîte. Tu peux vérifier sur l’appareil avant de débrancher.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      setSendToBoxStatus('error');
      setSendToBoxMessage(`Envoi impossible : ${message}`);
    }
  };

  const handleUseExample = () => {
    setContentType('histoire');
    setNarratorGender('femme');
    setTheme('Mia et Nael partent avec Papi Éric observer le Mont Blanc, mais une petite tempête les oblige à coopérer.');
    setSetting('Chamonix, un téléphérique, un sentier enneigé, un refuge chaleureux et le bruit du vent dans les sapins.');
    setPlot('Le brouillard tombe très vite. Mia repère des cairns dans la neige, Nael veut courir devant, Papi Éric garde son calme. Ensemble ils retrouvent le refuge et apprennent à avancer en équipe.');
    setToneGuidance('Aventure familiale réaliste, drôle par petites touches, rassurante, avec une fin lumineuse.');
    setGenre('aventure');
    setDuration(5);
    setCharacters((prev) => [
      { name: 'Mia', role: 'enfant curieuse, attentive aux détails', voice_profile_id: prev[0]?.voice_profile_id ?? '' },
      { name: 'Nael', role: 'petit frère enthousiaste, parfois trop pressé', voice_profile_id: prev[1]?.voice_profile_id ?? '' },
      { name: 'Papi Éric', role: 'grand-père rassurant qui connaît la montagne', voice_profile_id: prev[2]?.voice_profile_id ?? '' },
    ]);
  };

  const handleReset = () => {
    clearDraft();
    setStep(1);
    setContentType('histoire');
    setTheme('');
    setSetting('');
    setPlot('');
    setToneGuidance('');
    setDuration(10);
    setGenre('');
    setNarratorGender('');
    setPodcastCategory('');
    setPodcastFormat('');
    setLessonSubject('');
    setLessonLevel('');
    setCharacters([
      { name: '', role: '', voice_profile_id: '' },
      { name: '', role: '', voice_profile_id: '' },
    ]);
    setNarratorVoiceId('');
    setResult(null);
    setEditableTitle('');
    setStoryId(null);
    setAudioReady(false);
    setAudioError(false);
    setAssembledAudioUrl('');
    setAssembledAudioPath('');
    setAudioProgress(0);
    setSendToBoxStatus('idle');
    setSendToBoxMessage('');
    setGenerationProgress(0);
    setPastedResult('');
    setPromptText('');
  };

  const activeEtaLabel = activePipeline
    ? activePipeline.eta_label ?? formatEtaSeconds(activePipeline.eta_seconds)
    : null;
  const activeCompleted = activePipeline
    ? activePipeline.completed ?? Math.min(activePipeline.current, activePipeline.total)
    : 0;
  const activeTtsPercent = activePipeline?.tts_percent
    ?? (activePipeline?.total ? Math.round((activeCompleted / activePipeline.total) * 100) : 0);
  const activePhaseLabel = activePipeline?.phase === 'assembly'
    ? 'Montage final en cours'
    : activeEtaLabel
      ? `Temps restant estimé : ~${activeEtaLabel} · montage inclus`
      : 'Calcul de l’estimation… montage inclus';

  return (
    <div className="h-full flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background border-b border-border pt-8 pb-5 px-1">
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: TEAL_BG, border: `1px solid ${TEAL_BORDER}` }}
          >
            <BookOpen className="w-5 h-5" style={{ color: TEAL }} />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-foreground">La Forge à histoires</h1>
            <p className="text-sm text-muted-foreground">Crée, écoute puis exporte une histoire audio.</p>
          </div>
        </div>
        <Stepper current={step} />
        {activePipeline && (
          <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">
                  🎙️ Audio en cours : {activePipeline.title}
                </p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {activePipeline.current_text || activePipeline.status}
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs font-bold" style={{ color: TEAL }}>
                {activePipeline.current} / {activePipeline.total}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg bg-background/40 px-2.5 py-1.5 text-[10px]">
              <span className="text-muted-foreground">{activePhaseLabel}</span>
              {activePipeline.average_segment_seconds && (
                <span className="shrink-0 text-muted-foreground">
                  ~{Math.round(activePipeline.average_segment_seconds)} s / segment
                </span>
              )}
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(0, activePipeline.percent))}%`, background: TEAL }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{activePipeline.percent}% total</span>
              <span>{activeTtsPercent}% voix · suivi automatique</span>
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 px-1 py-6 max-w-2xl">
        {step === 1 && (
          <Step1
            contentType={contentType}
            setContentType={setContentType}
            narratorGender={narratorGender}
            setNarratorGender={setNarratorGender}
            theme={theme}
            setTheme={setTheme}
            setting={setting}
            setSetting={setSetting}
            plot={plot}
            setPlot={setPlot}
            toneGuidance={toneGuidance}
            setToneGuidance={setToneGuidance}
            duration={duration}
            setDuration={setDuration}
            genre={genre}
            setGenre={setGenre}
            podcastCategory={podcastCategory}
            setPodcastCategory={setPodcastCategory}
            podcastFormat={podcastFormat}
            setPodcastFormat={setPodcastFormat}
            lessonSubject={lessonSubject}
            setLessonSubject={setLessonSubject}
            lessonLevel={lessonLevel}
            setLessonLevel={setLessonLevel}
            onUseExample={handleUseExample}
            onNext={() => setStep(2)}
          />
        )}
        {step === 2 && (
          <Step2
            characters={characters}
            setCharacters={setCharacters}
            voices={voices}
            onBack={() => setStep(1)}
            onGenerate={handleGoToStep3}
            generating={generating}
          />
        )}
        {step === 3 && (
          <Step3
            result={result}
            generating={generating}
            generationProgress={generationProgress}
            editableTitle={editableTitle}
            setEditableTitle={setEditableTitle}
            llmMode={llmMode}
            setLlmMode={setLlmMode}
            promptText={promptText}
            pastedResult={pastedResult}
            setPastedResult={setPastedResult}
            onGenerate={handleGenerate}
            onValidate={() => setStep(4)}
            onReset={handleReset}
            serverUrl={serverUrl}
          />
        )}
        {step === 4 && result && (
          <Step4
            result={result}
            editableTitle={editableTitle}
            audioGenerating={audioGenerating}
            audioProgress={audioProgress}
            audioDoneCount={audioDoneCount}
            audioReady={audioReady}
            audioError={audioError}
            assembledAudioUrl={assembledAudioUrl}
            assembledAudioPath={assembledAudioPath}
            sendToBoxStatus={sendToBoxStatus}
            sendToBoxMessage={sendToBoxMessage}
            onGenerateAudio={handleGenerateAudio}
            onDownload={handleDownload}
            onSendToBox={handleSendToBox}
            onOpenJson={() => setStep(5)}
            onReset={handleReset}
            onBack={() => setStep(3)}
          />
        )}
        {step === 5 && result && (
          <ScenarioJson
            embedded
            initialScenario={result}
            initialTitle={editableTitle || result.title}
            onBack={() => setStep(4)}
          />
        )}
      </div>
    </div>
  );
}
