import { useState } from 'preact/hooks';
import { formatPosition, type EinkaufsKategorie } from '../../domain/shopping';
import type { Zusatzposition } from '../../domain/types';
import { Sheet } from '../../ui/components';
import { toast } from '../../ui/dialogs';
import { IconCheck, IconCopy, IconPlay, IconShare } from '../../ui/icons';

const KURZBEFEHL_KEY = 'einkauf.kurzbefehlName';
const STANDARD_KURZBEFEHL = 'BM Einkauf';

/**
 * Offene Positionen als Text, eine Zeile je Position („Kartoffeln 9,38 kg“).
 * Abgehakte, eingelagerte und erledigte Positionen fehlen – es geht um das, was noch gekauft werden muss.
 */
export function einkaufAlsZeilen(gruppen: readonly EinkaufsKategorie[], abgehakt: ReadonlySet<string>, zusatz: readonly Zusatzposition[]): string[] {
  const zeilen: string[] = [];
  for (const g of gruppen) {
    for (const p of g.positionen) {
      if (abgehakt.has(p.key) || p.eingelagert) continue;
      zeilen.push(`${p.name} ${formatPosition(p)}`);
    }
  }
  for (const z of zusatz) if (!z.erledigt) zeilen.push(z.text);
  return zeilen;
}

function ladeKurzbefehl(): string {
  try {
    return localStorage.getItem(KURZBEFEHL_KEY) || STANDARD_KURZBEFEHL;
  } catch {
    return STANDARD_KURZBEFEHL;
  }
}

async function inZwischenablage(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback für ältere iOS-Versionen
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Einkaufsliste in die Erinnerungen-App (z. B. gemeinsame Einkaufsliste) übertragen. */
export function RemindersSheet(props: { zeilen: string[]; titel: string; onClose: () => void }) {
  const text = props.zeilen.join('\n');
  const [kopiert, setKopiert] = useState(false);
  const [kurzbefehl, setKurzbefehl] = useState(ladeKurzbefehl);
  const [anleitung, setAnleitung] = useState(false);

  const kopieren = async () => {
    if (await inZwischenablage(text)) {
      setKopiert(true);
      toast(`${props.zeilen.length} Positionen kopiert – jetzt in Erinnerungen einfügen`);
    } else {
      toast('Kopieren nicht möglich – bitte „Als Text teilen“ verwenden');
    }
  };

  const kurzbefehlStarten = () => {
    const name = kurzbefehl.trim() || STANDARD_KURZBEFEHL;
    try {
      localStorage.setItem(KURZBEFEHL_KEY, name);
    } catch {
      /* egal */
    }
    window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(text)}`;
  };

  const teilen = async () => {
    if (typeof navigator.share !== 'function') {
      await kopieren();
      return;
    }
    try {
      await navigator.share({ title: props.titel, text });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await kopieren();
    }
  };

  return (
    <Sheet title="In Erinnerungen übernehmen" onClose={props.onClose} testId="reminders-sheet">
      <p class="small muted mb-4">
        {props.zeilen.length} offene {props.zeilen.length === 1 ? 'Position' : 'Positionen'} (ohne Abgehaktes, Eingelagertes und Vorrätiges).
      </p>
      <pre class="reminders-preview" data-testid="reminders-text">{text}</pre>

      <h3 class="section-title" style={{ paddingLeft: 0 }}>Variante 1: Kopieren &amp; einfügen</h3>
      <button type="button" class="btn btn-primary btn-block mb-2" onClick={() => void kopieren()} data-testid="reminders-copy">
        {kopiert ? <IconCheck /> : <IconCopy />} {kopiert ? 'Kopiert' : 'Liste kopieren'}
      </button>
      <ol class="small steps-plain mb-4">
        <li>App <strong>Erinnerungen</strong> öffnen und eure gemeinsame Einkaufsliste wählen.</li>
        <li>
          Unten auf <strong>„+ Neue Erinnerung“</strong> tippen.
        </li>
        <li>
          In das leere Feld tippen und <strong>Einfügen</strong> wählen – jede Zeile wird automatisch eine eigene Erinnerung.
        </li>
      </ol>

      <h3 class="section-title" style={{ paddingLeft: 0 }}>Variante 2: Ein Tipp per Kurzbefehl</h3>
      <button type="button" class="btn btn-block mb-2" onClick={kurzbefehlStarten} data-testid="reminders-shortcut">
        <IconPlay /> Mit Kurzbefehl „{kurzbefehl.trim() || STANDARD_KURZBEFEHL}“ übertragen
      </button>
      <button type="button" class="btn btn-plain mb-2" onClick={() => setAnleitung(!anleitung)} aria-expanded={anleitung}>
        {anleitung ? 'Anleitung ausblenden' : 'Kurzbefehl einmalig einrichten …'}
      </button>
      {anleitung && (
        <div class="card mb-4" style={{ padding: 'var(--space-3) var(--space-4)' }}>
          <ol class="small steps-plain">
            <li>
              App <strong>Kurzbefehle</strong> öffnen → <strong>+</strong> (neuer Kurzbefehl).
            </li>
            <li>
              Aktion <strong>„Text teilen“</strong> hinzufügen: Eingabe = <em>Kurzbefehleingabe</em>, teilen bei <em>Neue Zeilen</em>.
            </li>
            <li>
              Aktion <strong>„Wiederholen mit jedem Objekt“</strong> hinzufügen (für das Ergebnis von „Text teilen“).
            </li>
            <li>
              Darin die Aktion <strong>„Erinnerung hinzufügen“</strong>: Text = <em>Wiederholungsobjekt</em>, Liste = eure gemeinsame Einkaufsliste.
            </li>
            <li>
              Oben auf den Namen tippen und den Kurzbefehl genau so nennen wie im Feld unten. In den Details „Eingabe empfangen“ auf <em>Text</em>
              stellen.
            </li>
          </ol>
          <p class="small muted" style={{ margin: 'var(--space-2) 0' }}>Je nach iOS-Version heißen die Aktionen leicht anders.</p>
          <label class="field" style={{ marginBottom: 0 }}>
            <span class="field-label">Name des Kurzbefehls</span>
            <input class="input" value={kurzbefehl} onInput={(e) => setKurzbefehl((e.currentTarget as HTMLInputElement).value)} />
          </label>
        </div>
      )}

      <h3 class="section-title" style={{ paddingLeft: 0 }}>Variante 3: Als Text teilen</h3>
      <button type="button" class="btn btn-block" onClick={() => void teilen()} data-testid="reminders-share">
        <IconShare /> Als Text teilen (z. B. Nachrichten, WhatsApp)
      </button>
    </Sheet>
  );
}
