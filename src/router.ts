import { useEffect, useState } from 'preact/hooks';

/**
 * Minimales Hash-Routing (#/pfad). Funktioniert auf GitHub Pages und offline
 * ohne Server-Rewrites. Unterstützt Navigations-Sperren für ungespeicherte Formulare.
 */

export const DEFAULT_PATH = '/rezepte';

export function currentPath(): string {
  const h = window.location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : DEFAULT_PATH;
}

/** Liefert true, wenn die Navigation erlaubt ist. */
type Blocker = () => boolean;
const blockers = new Set<Blocker>();
const listeners = new Set<(p: string) => void>();
let lastHash = typeof window !== 'undefined' ? window.location.hash : '';
let revertInProgress = false;
let bypassGuards = false;
/** Anzahl der Navigationsschritte innerhalb der App (für „Zurück“). */
let depth = 0;

function notify() {
  const p = currentPath();
  for (const l of listeners) l(p);
}

function guardsAllow(): boolean {
  if (bypassGuards) return true;
  for (const b of blockers) if (!b()) return false;
  return true;
}

function onHashChange() {
  if (revertInProgress) {
    revertInProgress = false;
    return;
  }
  if (!guardsAllow()) {
    revertInProgress = true;
    window.location.hash = lastHash;
    return;
  }
  bypassGuards = false;
  lastHash = window.location.hash;
  notify();
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', onHashChange);

export interface NavigateOptions {
  replace?: boolean;
  /** Ohne Rückfrage navigieren (z. B. direkt nach dem Speichern). */
  force?: boolean;
}

export function navigate(path: string, opts: NavigateOptions = {}): void {
  const target = `#${path}`;
  if (window.location.hash === target) return;
  if (opts.force) bypassGuards = true;
  if (opts.replace) {
    if (!guardsAllow()) return;
    bypassGuards = false;
    history.replaceState(null, '', target);
    lastHash = target;
    notify();
    return;
  }
  depth++;
  window.location.hash = target;
}

/** Zurück innerhalb der App, sonst zum Fallback-Pfad. */
export function goBack(fallback: string, opts: { force?: boolean } = {}): void {
  if (opts.force) bypassGuards = true;
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    navigate(fallback, { replace: true, force: opts.force ?? false });
  }
}

export function useRoute(): string {
  const [path, setPath] = useState(currentPath());
  useEffect(() => {
    const l = (p: string) => setPath(p);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return path;
}

/** Sperrt Navigation (Hash-Wechsel und Seite verlassen), solange `when` true ist. */
export function useNavigationGuard(when: boolean, message = 'Ungespeicherte Änderungen verwerfen?'): void {
  useEffect(() => {
    if (!when) return;
    const blocker: Blocker = () => window.confirm(message);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = message;
      return message;
    };
    blockers.add(blocker);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      blockers.delete(blocker);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [when, message]);
}

/** Pattern-Matching: "/rezepte/:id" → { id } */
export function match(pattern: string, path: string): Record<string, string> | null {
  const pp = pattern.split('/').filter(Boolean);
  const ap = (path.split('?')[0] ?? '').split('/').filter(Boolean);
  if (pp.length !== ap.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pp.length; i++) {
    const p = pp[i] ?? '';
    const a = ap[i] ?? '';
    if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(a);
    else if (p !== a) return null;
  }
  return params;
}
