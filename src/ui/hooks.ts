import { useEffect, useRef, useState } from 'preact/hooks';
import { repos, type DataTopic } from '../data';

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  reload: () => void;
}

/**
 * Lädt Daten über die Repositories und lädt automatisch neu,
 * sobald sich eines der angegebenen Themen ändert.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[], topics: DataTopic[]): QueryState<T> {
  const [state, setState] = useState<{ data: T | undefined; loading: boolean; error: Error | undefined }>({
    data: undefined,
    loading: true,
    error: undefined,
  });
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    fnRef.current().then(
      (data) => active && setState({ data, loading: false, error: undefined }),
      (error: unknown) =>
        active && setState({ data: undefined, loading: false, error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const topicKey = topics.join(',');
  useEffect(() => {
    const wanted = new Set(topicKey.split(','));
    return repos().changes.subscribe((changed) => {
      for (const t of changed) {
        if (wanted.has(t)) {
          setTick((x) => x + 1);
          return;
        }
      }
    });
  }, [topicKey]);

  return { ...state, reload: () => setTick((x) => x + 1) };
}

/** Objekt-URL für ein gespeichertes Foto (Thumbnail oder Original), wird automatisch freigegeben. */
export function useFotoUrl(fotoId: string | undefined, variante: 'thumb' | 'full'): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!fotoId) {
      setUrl(undefined);
      return;
    }
    let objectUrl: string | undefined;
    let active = true;
    void repos()
      .fotos.get(fotoId)
      .then((f) => {
        if (!active || !f) return;
        objectUrl = URL.createObjectURL(variante === 'thumb' ? f.thumbnailBlob : f.blob);
        setUrl(objectUrl);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fotoId, variante]);
  return url;
}

/** Objekt-URL für einen lokalen Blob (z. B. Vorschau vor dem Speichern). */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    // addListener: Fallback für Safari < 14
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onChange);
    else mql.addListener(onChange);
    onChange();
    return () => {
      if (typeof mql.removeEventListener === 'function') mql.removeEventListener('change', onChange);
      else mql.removeListener(onChange);
    };
  }, [query]);
  return matches;
}
