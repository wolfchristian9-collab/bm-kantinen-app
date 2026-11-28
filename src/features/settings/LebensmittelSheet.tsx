import { useState } from 'preact/hooks';
import { repos } from '../../data';
import { uuid } from '../../domain/ids';
import { BASISEINHEITEN, LEBENSMITTEL_KATEGORIEN, type Basiseinheit, type Lebensmittel } from '../../domain/types';
import { Sheet } from '../../ui/components';
import { toast } from '../../ui/dialogs';

/** Anlegen/Bearbeiten eines Lebensmittels (Stammdaten). */
export function LebensmittelSheet(props: {
  initial?: Partial<Lebensmittel>;
  onClose: () => void;
  onSaved?: (lm: Lebensmittel) => void;
}) {
  const [name, setName] = useState(props.initial?.name ?? '');
  const [kategorie, setKategorie] = useState(props.initial?.kategorie ?? 'Sonstiges');
  const [basiseinheit, setBasiseinheit] = useState<Basiseinheit>(props.initial?.basiseinheit ?? 'g');
  const [notiz, setNotiz] = useState(props.initial?.notiz ?? '');
  const [fehler, setFehler] = useState('');

  const kategorien: string[] = [...LEBENSMITTEL_KATEGORIEN];
  if (kategorie && !kategorien.includes(kategorie)) kategorien.push(kategorie);

  const speichern = async () => {
    const n = name.trim();
    if (!n) {
      setFehler('Bitte einen Namen eingeben.');
      return;
    }
    const vorhanden = await repos().lebensmittel.findByName(n);
    if (vorhanden && vorhanden.id !== props.initial?.id) {
      setFehler(`„${vorhanden.name}“ gibt es bereits.`);
      return;
    }
    const lm: Lebensmittel = { id: props.initial?.id ?? uuid(), name: n, kategorie, basiseinheit };
    if (notiz.trim()) lm.notiz = notiz.trim();
    await repos().lebensmittel.save(lm);
    toast(props.initial?.id ? 'Lebensmittel gespeichert' : `„${n}“ angelegt`);
    props.onSaved?.(lm);
    props.onClose();
  };

  return (
    <Sheet
      title={props.initial?.id ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'}
      onClose={props.onClose}
      testId="lebensmittel-sheet"
      footer={
        <>
          <button type="button" class="btn" onClick={props.onClose}>
            Abbrechen
          </button>
          <button type="button" class="btn btn-primary" onClick={() => void speichern()} data-testid="lebensmittel-save">
            Speichern
          </button>
        </>
      }
    >
      <label class="field">
        <span class="field-label">Name</span>
        <input
          class={`input ${fehler ? 'input-invalid' : ''}`}
          value={name}
          autoCapitalize="sentences"
          onInput={(e) => {
            setName((e.currentTarget as HTMLInputElement).value);
            setFehler('');
          }}
        />
        {fehler && <div class="field-error">{fehler}</div>}
      </label>
      <div class="form-grid">
        <label class="field">
          <span class="field-label">Kategorie</span>
          <select class="select" value={kategorie} onChange={(e) => setKategorie((e.currentTarget as HTMLSelectElement).value)}>
            {kategorien.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span class="field-label">Basiseinheit</span>
          <select
            class="select"
            value={basiseinheit}
            onChange={(e) => setBasiseinheit((e.currentTarget as HTMLSelectElement).value as Basiseinheit)}
          >
            {BASISEINHEITEN.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label class="field">
        <span class="field-label">Notiz (optional)</span>
        <input class="input" value={notiz} onInput={(e) => setNotiz((e.currentTarget as HTMLInputElement).value)} />
      </label>
    </Sheet>
  );
}
