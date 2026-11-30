import type { FeatureModule } from '../types';
import { IconSettings } from '../../ui/icons';
import { SettingsPage } from './SettingsPage';
import { LebensmittelPage } from './LebensmittelPage';
import { KategorienPage } from './KategorienPage';

export const settingsFeature: FeatureModule = {
  id: 'settings',
  tab: { label: 'Einstellungen', path: '/einstellungen', icon: IconSettings, activePrefix: '/einstellungen', order: 90 },
  routes: [
    { pattern: '/einstellungen', render: () => <SettingsPage /> },
    { pattern: '/einstellungen/lebensmittel', render: () => <LebensmittelPage /> },
    { pattern: '/einstellungen/kategorien', render: () => <KategorienPage /> },
  ],
};
