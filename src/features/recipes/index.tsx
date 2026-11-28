import type { FeatureModule } from '../types';
import { IconBook } from '../../ui/icons';
import { RecipeListPage } from './RecipeListPage';
import { RecipeDetailPage } from './RecipeDetailPage';
import { RecipeEditPage } from './RecipeEditPage';
import { CookMode } from './CookMode';

export const recipesFeature: FeatureModule = {
  id: 'recipes',
  tab: { label: 'Rezepte', path: '/rezepte', icon: IconBook, activePrefix: '/rezepte', order: 10 },
  routes: [
    { pattern: '/rezepte', render: () => <RecipeListPage /> },
    { pattern: '/rezepte/neu', render: () => <RecipeEditPage /> },
    { pattern: '/rezepte/:id', render: (p) => <RecipeDetailPage id={p.id ?? ''} /> },
    { pattern: '/rezepte/:id/bearbeiten', render: (p) => <RecipeEditPage id={p.id ?? ''} /> },
    {
      pattern: '/rezepte/:id/kochen',
      fullscreen: true,
      render: (p, q) => <CookMode id={p.id ?? ''} personen={Number(q.get('p')) || undefined} />,
    },
  ],
};
