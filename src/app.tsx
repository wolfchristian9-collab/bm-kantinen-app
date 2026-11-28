import { useEffect } from 'preact/hooks';
import { FEATURES, TABS } from './features/registry';
import { match, useRoute } from './router';
import { DialogHost } from './ui/dialogs';
import { UpdatePrompt } from './pwa/pwa';
import { EmptyState, Page } from './ui/components';
import { IconInfo } from './ui/icons';

function resolve(path: string) {
  const [pathname = '', search = ''] = path.split('?');
  for (const f of FEATURES) {
    for (const r of f.routes) {
      const params = match(r.pattern, pathname);
      if (params) return { route: r, params, query: new URLSearchParams(search) };
    }
  }
  return null;
}

export function App() {
  const path = useRoute();
  const resolved = resolve(path);
  const fullscreen = resolved?.route.fullscreen ?? false;

  useEffect(() => {
    // beim Seitenwechsel nach oben scrollen
    document.querySelector('.scroll')?.scrollTo(0, 0);
  }, [path]);

  const nav = (
    <>
      {TABS.map((t) => {
        const active = path === t.activePrefix || path.startsWith(`${t.activePrefix}/`) || path.startsWith(`${t.activePrefix}?`);
        return (
          <a key={t.path} href={`#${t.path}`} aria-current={active ? 'page' : undefined} data-testid={`tab-${t.path.slice(1)}`}>
            <t.icon />
            <span>{t.label}</span>
          </a>
        );
      })}
    </>
  );

  return (
    <div class="app-shell">
      {!fullscreen && (
        <nav class="sidebar" aria-label="Bereiche">
          <div class="brand">BM Kantine</div>
          {nav}
        </nav>
      )}
      <main class="app-main">
        {resolved ? (
          resolved.route.render(resolved.params, resolved.query)
        ) : (
          <Page title="Nicht gefunden">
            <EmptyState icon={<IconInfo />} title="Seite nicht gefunden" action={<a class="btn" href="#/rezepte">Zu den Rezepten</a>} />
          </Page>
        )}
      </main>
      {!fullscreen && (
        <nav class="tabbar" aria-label="Bereiche">
          {nav}
        </nav>
      )}
      <DialogHost />
      <UpdatePrompt />
    </div>
  );
}
