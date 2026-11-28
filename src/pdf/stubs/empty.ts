/**
 * Platzhalter für optionale jsPDF-Abhängigkeiten (html2canvas, canvg, dompurify).
 * Die App nutzt weder doc.html() noch SVG-Import – so bleibt das Offline-Paket klein.
 */
const unsupported = () => {
  throw new Error('Diese PDF-Funktion ist in der BM Kantinen App nicht enthalten.');
};
export default unsupported;
export const Canvg = { fromString: unsupported };
export const sanitize = unsupported;
