// Códigos de sala, identificadores al azar y paso de binario a texto.
export const alAzar = (n) => crypto.getRandomValues(new Uint8Array(n));
export const aHex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const nuevoId = () => aHex(alAzar(8));

export function aBase64(b) {
  let s = '';
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s);
}
export const deBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// sin las letras y números que se confunden al dictarlos
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const nuevoCodigo = () => [...Array(5)].map(() => LETRAS[alAzar(1)[0] % LETRAS.length]).join('');
// lo que escribió alguien, corregido
export const limpiaCodigo = (s) =>
  (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IL1]/g, 'J').replace(/[O0]/g, 'Q').slice(0, 5);
