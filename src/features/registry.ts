import type { FeatureModule, FeatureTab } from './types';
import { recipesFeature } from './recipes';
import { weekplanFeature } from './weekplan';
import { shoppingFeature } from './shopping';
import { settingsFeature } from './settings';

/**
 * Alle Feature-Module der App. Die spätere Lagerverwaltung wird hier ergänzt:
 *   import { inventoryFeature } from './inventory';
 * und in die Liste eingetragen (Tab-Reihenfolge über `tab.order`, z. B. 40).
 */
export const FEATURES: FeatureModule[] = [recipesFeature, weekplanFeature, shoppingFeature, settingsFeature];

export const TABS: FeatureTab[] = FEATURES.flatMap((f) => (f.tab ? [f.tab] : [])).sort((a, b) => a.order - b.order);
