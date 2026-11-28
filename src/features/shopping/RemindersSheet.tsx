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
              App <strong>Kurzbefehle</strong> öffnen → oben rechts <strong>+</strong>. Oben auf den Namen tippen und ihn genau so nennen wie im
              Feld unten (z. B. „BM Einkauf“).
            </li>
            <li>
              Unten ins Suchfeld <strong>„aufteilen“</strong> eingeben und die Aktion <strong>„Text aufteilen“</strong> wählen (engl. „Split
              Text“). Auf das blaue Feld vor „aufteilen“ tippen und <em>Kurzbefehleingabe</em> wählen; „bei“ auf <em>Neue Zeilen</em> lassen.
            </li>
            <li>
              Suchfeld: <strong>„wiederholen“</strong> → Aktion <strong>„Mit jedem wiederholen“</strong> (engl. „Repeat with Each“) darunter
              einfügen.
            </li>
            <li>
              Suchfeld: <strong>„Erinnerung“</strong> → <strong>„Neue Erinnerung hinzufügen“</strong> (engl. „Add New Reminder“) in die
              Wiederholung ziehen. Als Text <em>Wiederholungsobjekt</em> wählen, als Liste eure gemeinsame Einkaufsliste.
            </li>
            <li>
              Fragt der Kurzbefehl nach Eingabe-Typen: <em>Text</em> erlauben. Fertig – „Mit Kurzbefehl übertragen“ startet ihn mit der Liste.
            </li>
          </ol>
          <p class="small muted" style={{ margin: 'var(--space-2) 0' }}>Tipp: Aktionen lassen sich am einfachsten über das Suchfeld finden; je nach iOS-Version weichen die Namen leicht ab.</p>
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
