import type { FeatureModule } from '../types';
import { IconBox } from '../../ui/icons';
import { InventoryPage } from './InventoryPage';

/** Lagerverwaltung: Bestände, Zugänge, Entnahmen, Inventur. */
export const inventoryFeature: FeatureModule = {
  id: 'inventory',
  tab: { label: 'Lager', path: '/lager', icon: IconBox, activePrefix: '/lager', order: 35 },
  routes: [{ pattern: '/lager', render: () => <InventoryPage /> }],
};
