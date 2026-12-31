// Los mensajes pasan por servicios públicos, así que van cifrados con una clave que sale del código de la sala.
import { aHex, alAzar } from './codigos.js';

const { subtle } = crypto;
const aBytes = new TextEncoder();
const aTexto = new TextDecoder();
const BYTES_IV = 12;

// devuelve { tema (dónde se escribe), clave }
export async function clavesDeSala(codigo) {
  const base = await subtle.importKey('raw', aBytes.encode(codigo), 'PBKDF2', false, ['deriveBits']);
  const sal = aBytes.encode('coliseo/1/sala');
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 120000 }, base, 384);
  const b = new Uint8Array(bits);
  return {
    tema: 'coliseo1/' + aHex(b.slice(0, 16)),
    clave: await subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
export async function cifra(clave, objeto) {
  const iv = alAzar(BYTES_IV);
  const datos = aBytes.encode(JSON.stringify(objeto));
  const cifrado = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos));
  const r = new Uint8Array(BYTES_IV + cifrado.length);
  r.set(iv);
  r.set(cifrado, BYTES_IV);
  return r;
}
export async function descifra(clave, b) {
  const datos = await subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, BYTES_IV) }, clave, b.slice(BYTES_IV));
  return JSON.parse(aTexto.decode(datos));
}
