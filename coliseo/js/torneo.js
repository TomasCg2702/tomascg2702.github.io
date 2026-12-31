// Los Juegos: varios minijuegos seguidos, con puntos según el puesto en cada uno.
import { puestos } from './sim/modos.js';

const TREPAR = ['subida', 'muralla', 'lianas'], OTROS = ['torre', 'foso', 'botin', 'papa'];
const PREMIO = { 2: [3, 1], 3: [4, 2, 1], 4: [5, 3, 2, 1], 5: [6, 4, 3, 2, 1], 6: [7, 5, 4, 3, 2, 1] };
export const mezclados = (l, azar = Math.random) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(azar() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; };

// uno de trepar y uno de los otros, y así: nunca se repite un juego y siempre se arranca trepando
export function sortea(n, azar = Math.random) {
  const a = mezclados(TREPAR, azar), b = mezclados(OTROS, azar), r = [];
  while (r.length < n && a.length + b.length) { const x = (r.length % 2 ? b : a).shift() || b.shift() || a.shift(); r.push(x); } return r;
}
export const nuevoTorneo = (n, jugadores, azar) => ({ lista: sortea(n, azar), i: 0, puntos: Array(jugadores).fill(0), gano: null });
// terminó un juego: repartir puntos. Por equipos, los del que gana se llevan 3 cada uno
export function reparte(T, j) {
  if (T.gano) return T; const n = j.g.length, eq = j.g.some((g) => g.eq >= 0), l = puestos(j), g0 = j.g[l[0].i]; T.gano = Array(n).fill(0);
  for (const x of l) { const g = j.g[x.i]; T.gano[x.i] = eq ? (g.eq === g0.eq ? 3 : 0) : x.nada ? 0 : (PREMIO[n] || PREMIO[6])[x.lugar] || 0; T.puntos[x.i] += T.gano[x.i]; } return T;
}
export const ultimoJuego = (T) => T.i >= T.lista.length - 1;
// la tabla: por jugador o por equipo, del que más tiene al que menos. Si empatan, va primero el que ganó el último juego
export function tabla(T, gente) {
  const g = T.gano || [], f = gente.some((x) => x.eq >= 0) ? [0, 1].map((q) => { const l = gente.map((x, i) => i).filter((i) => gente[i].eq === q); return { eq: q, i: l[0] ?? -1, p: T.puntos[l[0]] || 0, mas: g[l[0]] || 0 }; }) : gente.map((x, i) => ({ eq: -1, i, p: T.puntos[i] || 0, mas: g[i] || 0 }));
  return f.sort((a, b) => b.p - a.p || b.mas - a.mas || a.i - b.i);
}
