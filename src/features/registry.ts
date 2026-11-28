import type { FeatureModule, FeatureTab } from './types';
import { recipesFeature } from './recipes';
import { weekplanFeature } from './weekplan';
import { shoppingFeature } from './shopping';
import { settingsFeature } from './settings';
import { inventoryFeature } from './inventory';

/**
 * Alle Feature-Module der App. Neue Module werden nur hier eingetragen
 * (Tab-Reihenfolge über `tab.order`).
 */
export const FEATURES: FeatureModule[] = [recipesFeature, weekplanFeature, shoppingFeature, inventoryFeature, settingsFeature];

export const TABS: FeatureTab[] = FEATURES.flatMap((f) => (f.tab ? [f.tab] : [])).sort((a, b) => a.order - b.order);
