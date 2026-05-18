import { useState, useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, Play, Loader2, RotateCcw, FileJson, ChevronLeft } from 'lucide-react';
import { useServerStore } from '@/stores/serverStore';
import { cn } from '@/lib/utils/cn';

const TEAL = 'hsl(174 52% 52%)';
const TEAL_BG = 'hsl(174 52% 52% / 0.12)';
const TEAL_BORDER = 'hsl(174 52% 52% / 0.35)';

interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    repliques: number;
    personnages: string[];
    dureeEstimeeMin: number;
    caracteresTotal: number;
  } | null;
}

interface ScenarioJsonProps {
  embedded?: boolean;
  initialScenario?: unknown;
  initialTitle?: string;
  onBack?: () => void;
}

function validateScenario(json: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof json !== 'object' || json === null) {
    return { ok: false, errors: ['JSON invalide — objet attendu'], warnings, stats: null };
  }

  const data = json as Record<string, unknown>;

  if (!data.script || !Array.isArray(data.script)) {
    errors.push('Champ "script" manquant ou non-tableau');
  }

  const script = Array.isArray(data.script) ? data.script : [];
  const repliques = script.filter((l: unknown) => {
    const line = l as Record<string, unknown>;
    return typeof line.text === 'string' && line.text.trim();
  });

  if (repliques.length === 0) errors.push('Aucune réplique avec du texte');

  const missingVoice = repliques.filter((l: unknown) => !(l as Record<string, unknown>).voice_profile_id);
  if (missingVoice.length > 0) {
    errors.push(`${missingVoice.length} réplique(s) sans voice_profile_id`);
  }

  const personnages = [...new Set(repliques.map((l: unknown) => (l as Record<string, unknown>).role as string))];
  const caracteresTotal = repliques.reduce((acc: number, l: unknown) => acc + ((l as Record<string, unknown>).text as string).length, 0);

  // Estimation : ~10s par réplique en moyenne
  const dureeEstimeeMin = Math.round((repliques.length * 10) / 60);

  const meta = data.meta as Record<string, unknown> | undefined;
  if (meta?.duree_estimee_minutes) {
    const requested = Number(meta.duree_estimee_minutes);
    if (repliques.length < requested * 5 * 0.6) {
      warnings.push(
        `Seulement ${repliques.length} répliques pour ${requested} min demandées — attendu ≥ ${Math.round(requested * 5)}. L'audio sera plus court.`
      );
    }
  }

  if (!data.meta) warnings.push('Champ "meta" absent — titre et durée non définis');
  if (!data.synopsis) warnings.push('Champ "synopsis" absent');
  if (!data.personnages || !(data.personnages as unknown[]).length) warnings.push('Champ "personnages" absent ou vide');

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: { repliques: repliques.length, personnages, dureeEstimeeMin, caracteresTotal },
  };
}

export function ScenarioJson({ embedded = false, initialScenario, initialTitle = '', onBack }: ScenarioJsonProps = {}) {
  const { serverUrl } = useServerStore();
  const [jsonText, setJsonText] = useState('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [launching, setLaunching] = useState(false);
  const [launchResult, setLaunchResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [title, setTitle] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Charger le JSON injecté par /ecrire ou partagé depuis l'ancien flux autonome.
  useEffect(() => {
    if (initialScenario) {
      setJsonText(JSON.stringify(initialScenario, null, 2));
      if (initialTitle) setTitle(initialTitle);
      return;
    }

    try {
      const shared = localStorage.getItem('scenario_json_shared');
      if (shared) {
        setJsonText(JSON.stringify(JSON.parse(shared), null, 2));
        localStorage.removeItem('scenario_json_shared');
      }
    } catch { /**/ }
  }, [initialScenario, initialTitle]);

  // Validate on every change
  useEffect(() => {
    if (!jsonText.trim()) { setValidation(null); return; }
    try {
      const parsed = JSON.parse(jsonText);
      const result = validateScenario(parsed);
      setValidation(result);
      // Auto-fill title from meta
      if (parsed?.meta?.titre && !title) setTitle(parsed.meta.titre);
    } catch {
      setValidation({ ok: false, errors: ['JSON malformé — erreur de syntaxe'], warnings: [], stats: null });
    }
  }, [jsonText]);

  const handleLaunch = async () => {
    if (!validation?.ok) return;
    setLaunching(true);
    setLaunchResult(null);
    try {
      const parsed = JSON.parse(jsonText);
      const storyTitle = title || parsed?.meta?.titre || 'Histoire sans titre';
      const resp = await fetch(`${serverUrl}/stories/run-pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_title: storyTitle, script: { ...parsed, script: parsed.script } }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: 'Erreur inconnue' }));
        throw new Error(err.detail ?? 'Erreur pipeline');
      }
      const data = await resp.json();
      setLaunchResult({ ok: true, message: `Audio généré ! ${data.segments} segments, ${Math.round(data.duration_seconds / 60)}min${Math.round(data.duration_seconds % 60)}s` });
    } catch (e) {
      setLaunchResult({ ok: false, message: e instanceof Error ? e.message : 'Erreur inconnue' });
    } finally {
      setLaunching(false);
    }
  };

  const loadExample = async () => {
    try {
      const resp = await fetch(`${serverUrl}/scenarios/mia-et-nael-au-mont-blanc`);
      if (resp.ok) {
        const data = await resp.json();
        setJsonText(JSON.stringify(data, null, 2));
      }
    } catch {
      // Fallback: propose de coller le JSON
    }
  };

  return (
    <div className={cn('h-full flex flex-col overflow-hidden', embedded && 'min-h-[60vh]')}>
      {/* Header */}
      {!embedded && (
      <div className="sticky top-0 z-10 bg-background border-b border-border pt-8 pb-5 px-6">
        <div className="flex items-center gap-3 mb-1">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: TEAL_BG, border: `1px solid ${TEAL_BORDER}` }}
          >
            <FileJson className="w-5 h-5" style={{ color: TEAL }} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">Scénario JSON</h1>
            <p className="text-xs text-muted-foreground">Colle, valide et lance la génération audio depuis un JSON scénario</p>
          </div>
        </div>
      </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {embedded && (
          <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: TEAL_BORDER, background: TEAL_BG }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Étape 5 — scénario JSON</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Contrôle le JSON final, colle un scénario externe si besoin, puis lance ou relance la génération audio.
                </p>
              </div>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-background/60 text-xs font-semibold text-foreground hover:bg-background transition-all"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Audio
                </button>
              )}
            </div>
          </div>
        )}

        {/* Titre */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Titre de l'histoire</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Rempli automatiquement depuis meta.titre…"
            className="w-full rounded-xl bg-muted/40 border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1"
            style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
          />
        </div>

        {/* JSON Editor */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground">JSON scénario</label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={loadExample}
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
              >
                <FileJson className="w-3 h-3" /> Charger un exemple
              </button>
              <button
                type="button"
                onClick={() => setJsonText('')}
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Effacer
              </button>
            </div>
          </div>
          <textarea
            ref={textareaRef}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder={`Colle ton JSON scénario ici…\n\nFormat attendu :\n{\n  "meta": { "titre": "...", "duree_estimee_minutes": 10 },\n  "script": [\n    { "id": 1, "role": "NARRATEUR", "text": "...", "voice_profile_id": "..." },\n    ...\n  ]\n}`}
            rows={20}
            className="w-full rounded-xl bg-muted/40 border border-border px-4 py-3 text-xs text-foreground font-mono placeholder:text-muted-foreground focus:outline-none focus:ring-1 resize-none transition-all"
            style={{ '--tw-ring-color': TEAL } as React.CSSProperties}
            spellCheck={false}
          />
        </div>

        {/* Validation */}
        {validation && (
          <div className={cn(
            'rounded-xl border p-4 space-y-3',
            validation.ok ? 'border-teal-500/30 bg-teal-500/5' : 'border-destructive/30 bg-destructive/5'
          )}>
            <div className="flex items-center gap-2 font-semibold text-sm">
              {validation.ok
                ? <CheckCircle2 className="w-4 h-4 text-teal-500" />
                : <AlertCircle className="w-4 h-4 text-destructive" />
              }
              <span>{validation.ok ? 'JSON valide ✓' : 'Erreurs détectées'}</span>
            </div>

            {/* Stats */}
            {validation.stats && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-background/60 px-3 py-2">
                  <div className="text-muted-foreground">Répliques</div>
                  <div className="font-bold text-foreground text-base">{validation.stats.repliques}</div>
                </div>
                <div className="rounded-lg bg-background/60 px-3 py-2">
                  <div className="text-muted-foreground">Durée estimée</div>
                  <div className="font-bold text-foreground text-base">~{validation.stats.dureeEstimeeMin} min</div>
                </div>
                <div className="rounded-lg bg-background/60 px-3 py-2">
                  <div className="text-muted-foreground">Caractères total</div>
                  <div className="font-bold text-foreground text-base">{validation.stats.caracteresTotal.toLocaleString()}</div>
                </div>
                <div className="rounded-lg bg-background/60 px-3 py-2">
                  <div className="text-muted-foreground">Personnages</div>
                  <div className="font-bold text-foreground text-sm leading-tight">{validation.stats.personnages.join(', ')}</div>
                </div>
              </div>
            )}

            {/* Errors */}
            {validation.errors.map((e, i) => (
              <p key={i} className="text-xs text-destructive flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {e}
              </p>
            ))}

            {/* Warnings */}
            {validation.warnings.map((w, i) => (
              <p key={i} className="text-xs text-amber-500 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {w}
              </p>
            ))}
          </div>
        )}

        {/* Launch result */}
        {launchResult && (
          <div className={cn(
            'rounded-xl border p-4 text-sm',
            launchResult.ok ? 'border-teal-500/30 bg-teal-500/5 text-teal-600' : 'border-destructive/30 bg-destructive/5 text-destructive'
          )}>
            {launchResult.ok ? <CheckCircle2 className="w-4 h-4 inline mr-2" /> : <AlertCircle className="w-4 h-4 inline mr-2" />}
            {launchResult.message}
          </div>
        )}

        {/* CTA */}
        <button
          type="button"
          onClick={handleLaunch}
          disabled={!validation?.ok || launching}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-background disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:opacity-90"
          style={{ background: TEAL }}
        >
          {launching
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Génération en cours…</>
            : <><Play className="w-4 h-4" /> Lancer la génération audio</>
          }
        </button>
      </div>
    </div>
  );
}
