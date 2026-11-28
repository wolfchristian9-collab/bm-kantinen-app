import type { FeatureModule } from '../types';
import { IconCalendar } from '../../ui/icons';
import { WeekplanPage } from './WeekplanPage';
import { montagAusParam } from './WeekNav';

export const weekplanFeature: FeatureModule = {
  id: 'weekplan',
  tab: { label: 'Wochenplan', path: '/wochenplan', icon: IconCalendar, activePrefix: '/wochenplan', order: 20 },
  routes: [
    { pattern: '/wochenplan', render: () => <WeekplanPage montag={montagAusParam(undefined)} /> },
    { pattern: '/wochenplan/:montag', render: (p) => <WeekplanPage montag={montagAusParam(p.montag)} /> },
  ],
};
