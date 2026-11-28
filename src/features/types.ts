import type { JSX, SVGAttributes } from 'preact';

/**
 * Vertrag für Feature-Module. Ein neues Modul (z. B. „inventory“/Lager) wird nur in
 * `registry.ts` eingetragen – bestehende Module bleiben unverändert.
 */
export interface FeatureRoute {
  /** Pfad-Muster, z. B. "/rezepte/:id" */
  pattern: string;
  render: (params: Record<string, string>, query: URLSearchParams) => JSX.Element;
  /** Vollbild ohne Tab-Leiste (z. B. Kochmodus) */
  fullscreen?: boolean;
}

export interface FeatureTab {
  label: string;
  path: string;
  icon: (p: SVGAttributes<SVGSVGElement>) => JSX.Element;
  /** Pfad-Präfixe, für die der Tab als aktiv gilt */
  activePrefix: string;
  order: number;
}

export interface FeatureModule {
  id: string;
  tab?: FeatureTab;
  routes: FeatureRoute[];
}
