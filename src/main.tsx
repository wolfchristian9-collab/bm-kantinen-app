import './polyfills';
import { render } from 'preact';
import './ui/styles.css';
import { App } from './app';
import { repos } from './data';
import { seedIfNeeded } from './data/seed';
import { requestPersistentStorage } from './pwa/pwa';

async function start() {
  const root = document.getElementById('app');
  if (!root) return;
  try {
    // Beim allerersten Start Demo-Rezepte und Lebensmittel-Stammdaten anlegen
    await seedIfNeeded(repos());
  } catch (e) {
    console.error('Initialisierung fehlgeschlagen', e);
  }
  render(<App />, root);
  // Dauerhaften Speicher anfordern (wo verfügbar), ohne den Start zu blockieren
  void requestPersistentStorage();
}

void start();
