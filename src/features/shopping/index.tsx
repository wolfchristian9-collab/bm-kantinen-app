import type { FeatureModule } from '../types';
import { IconCart } from '../../ui/icons';
import { ShoppingPage } from './ShoppingPage';
import { montagAusParam } from '../weekplan/WeekNav';

export const shoppingFeature: FeatureModule = {
  id: 'shopping',
  tab: { label: 'Einkauf', path: '/einkauf', icon: IconCart, activePrefix: '/einkauf', order: 30 },
  routes: [
    { pattern: '/einkauf', render: () => <ShoppingPage montag={montagAusParam(undefined)} /> },
    { pattern: '/einkauf/:montag', render: (p) => <ShoppingPage montag={montagAusParam(p.montag)} /> },
  ],
};
