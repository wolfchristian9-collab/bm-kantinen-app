/**
 * Kleine Polyfills für iOS/Safari 15.0–15.3. Vite transpiliert nur Syntax,
 * keine fehlenden Laufzeit-APIs. Abhängigkeiten könnten diese Methoden nutzen.
 */

if (!Array.prototype.at) {
  Object.defineProperty(Array.prototype, 'at', {
    configurable: true,
    writable: true,
    value: function at<T>(this: T[], n: number): T | undefined {
      const i = Math.trunc(n) || 0;
      return this[i < 0 ? this.length + i : i];
    },
  });
}

if (!String.prototype.at) {
  Object.defineProperty(String.prototype, 'at', {
    configurable: true,
    writable: true,
    value: function at(this: string, n: number): string | undefined {
      const i = Math.trunc(n) || 0;
      return this.charAt(i < 0 ? this.length + i : i) || undefined;
    },
  });
}

if (!Object.hasOwn) {
  Object.defineProperty(Object, 'hasOwn', {
    configurable: true,
    writable: true,
    value: (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k),
  });
}

export {};
