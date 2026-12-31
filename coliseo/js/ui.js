// Menús y todo lo que se escribe en pantalla durante la partida.
import * as THREE from 'three';
import { MAPAS, JUEGOS, ARMAS, TIPOS_ARMA, TIPOS_COSA } from './sim/mapas.js';
import { MODOS as REGLAS, metaEquipo } from './sim/modos.js';
import { ALTO } from './sim/gladiador.js';
import { FL, PF } from './foto.js';
import { COLORES, EQUIPOS } from './partida.js';

const $ = (s) => document.querySelector(s), hex = (c) => '#' + (c & 0xffffff).toString(16).padStart(6, '0'), k = (...t) => t.map((x) => `<kbd>${x}</kbd>`).join('');
export const limpio = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BOTONES = {
  pad: { Espacio: 'A', W: '↑', Z: 'RB', F: 'Y', X: 'LB' },
  tacto: { Espacio: 'Saltar', W: '↑', Z: 'Agachar', F: 'Usar', X: 'Flojo' },
};
const accion = tecla => k(BOTONES[document.body.dataset.control]?.[tecla] || tecla);
const NIVELES = ['Fácil', 'Normal', 'Difícil'];
// los juegos del menú: el torneo primero, que los mezcla a todos
const LEMA = { torneo: 'Varios juegos seguidos, con tabla de puntos', subida: 'Trepá, que la lava sube', muralla: 'Esquivá barriles y tocá la campana', lianas: 'Colgate: el piso se hunde', torre: 'Ponete la corona y aguantá', foso: 'El último en pie gana', botin: 'Robate los cofres', papa: 'Pasala antes de que explote' };
const ARRE = { subida: '¡A trepar!', muralla: '¡A trepar!', lianas: '¡Aguanten!', botin: '¡Al botín!', papa: '¡Corran!' };
const seg = (id, ops, cual, no) => `<div class="seg" role="group">${ops.map(([v, t]) => `<button type="button" data-a="${id}" data-v="${v}" class="${String(v) === String(cual) ? 'si' : ''}" aria-pressed="${String(v) === String(cual)}" ${no ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;

export class Menu {
  constructor(hace) { this.el = $('#menu'); this.hace = hace; this.cual = ''; this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { this.alClic?.(); hace(b.dataset.a, b.dataset.v, b); } }); this.el.addEventListener('input', (e) => { const i = e.target; if (i.dataset.i) hace('escribe', i.value, i); }); this.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[data-ok]')) { e.preventDefault(); hace(e.target.dataset.ok); } }); }
  pon(cual, html, velo) { const foco = document.activeElement?.dataset?.i, misma = this.cual === cual, y = this.el.scrollTop; this.cual = cual; this.el.className = velo ? 'velo' : ''; document.body.classList.toggle('tapado', !!velo); this.el.innerHTML = html; if (!misma) this.el.scrollTop = 0; if (misma) { this.el.scrollTop = y; if (foco) { const i = this.el.querySelector(`[data-i="${foco}"]`); i?.focus(); } } this.alMostrar?.(); }
  cierra() { this.cual = ''; document.body.classList.remove('tapado'); this.el.innerHTML = ''; this.alMostrar?.(); }
  inicio(nom) { this.pon('inicio', `<h1>Escalada <br>del Caos</h1><p class="baja">Sos un gladiador de goma con dos manos que se agarran de todo. Trepá, colgate, pegá y revoleá a tus amigos.</p><div class="lista"><button class="b p" data-a="solo">Jugar contra bots</button>${window.CO_SOLO ? '' : '<button class="b" data-a="crear">Jugar con amigos<small>Creás una sala y les pasás el código</small></button><button class="b" data-a="unirse">Entrar con un código</button>'}<button class="b" data-a="entrena">Entrenamiento<small>Las mecánicas, una por una, en dos minutos</small></button></div>${window.CO_SOLO ? '<p class="nota">Versión de prueba: solo contra bots, sin sala online.</p>' : ''}<div class="fila"><button class="b m" data-a="ayuda">Controles</button><button class="b m" data-a="ajustes">Ajustes</button></div><p class="nota consejo-tacto">Mové el círculo izquierdo y deslizá por la zona libre para mirar. Si conectás un joystick, apretá un botón para usarlo.</p><div class="op"><label for="nom">Tu nombre</label><input type="text" id="nom" data-i="nom" maxlength="14" autocomplete="off" value="${limpio(nom)}"></div>`); }
  opciones(c, no) {
    return `<div class="mapas">${['torneo', ...JUEGOS].map((id) => `<button type="button" class="mapa ${id === 'torneo' ? 'todos' : ''} ${c.mapa === id ? 'si' : ''}" data-a="mapa" data-v="${id}" ${no ? 'disabled' : ''} aria-pressed="${c.mapa === id}" ${id === 'torneo' ? '' : `style="background-image:url(assets2/mapa-${id}.webp)"`}><span>${id === 'torneo' ? 'Torneo' : MAPAS[id].corto}<small>${LEMA[id]}</small></span></button>`).join('')}</div>
    <div class="op"><b>Gladiadores</b>${seg('total', [2, 3, 4, 5, 6].map((x) => [x, x]), c.total, no)}<b>Bots</b>${seg('nivel', NIVELES.map((x, i) => [i, x]), c.nivel, no)}<b>Modo</b>${seg('equipos', [[0, 'Todos contra todos'], [1, 'Equipos']], c.equipos ? 1 : 0, no)}<b>Duración</b>${seg('corto', c.mapa === 'torneo' ? [[1, '4 juegos'], [0, `Los ${JUEGOS.length}`]] : [[1, 'Corta'], [0, 'Larga']], c.corto ? 1 : 0, no)}</div>`;
  }
  solo(c) { this.pon('solo', `<h2>Contra bots</h2>${this.opciones(c)}<div class="fila"><button class="b p" data-a="dale">¡A la arena!</button><button class="b m" data-a="volver">Volver</button></div>`); }
  sala(s) {
    const c = s.cfg, mia = s.soyAnfitrion, n = s.personas.length, est = !s.anda ? '<span class="mal">Buscando los servicios de conexión…</span>' : mia ? (n < 2 ? 'Esperando que entre alguien. Los lugares vacíos los ocupan bots.' : 'Cuando estén todos, empezá.') : s.juega ? 'Entrando a la partida…' : 'Empieza cuando lo decida quien creó la sala.';
    this.pon('sala', `<h2>${mia ? 'Tu sala' : 'Sala'}</h2><div class="codigo"><b>${s.codigo}</b><button class="b m" data-a="copiar">Copiar invitación</button></div>
    <ul class="gente">${s.personas.map((p, i) => `<li><i style="background:${hex(c.equipos ? EQUIPOS[p.eq] : COLORES[i])}"></i>${limpio(p.nom)}${i === 0 ? ' <em>creó la sala</em>' : p.dir === false && !(p.id === s.id && s.directo) ? ' <em>conectando…</em>' : ''}</li>`).join('')}</ul>
    ${c.equipos ? `<div class="op"><b>Mi equipo</b>${seg('equipo', [[0, 'Rojo'], [1, 'Azul']], s.personas.find((p) => p.id === s.id)?.eq || 0)}</div>` : ''}${this.opciones(c, !mia)}<p class="nota">${est}</p><div class="fila">${mia ? `<button class="b p" data-a="dale" >¡A la arena!</button>` : ''}<button class="b m" data-a="salir">Salir de la sala</button></div>`);
  }
  unirse(cod = '', mal = '') { this.pon('unirse', `<h2>Entrar con un código</h2><p class="nota">Son 5 letras o números. Te los pasa quien creó la sala.</p><input class="cod" type="text" data-i="cod" data-ok="entrar" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Código de la sala" value="${limpio(cod)}">${mal ? `<p class="mal">${mal}</p>` : ''}<div class="fila"><button class="b p" data-a="entrar">Entrar</button><button class="b m" data-a="volver">Volver</button></div>`); if (document.body.dataset.control === 'teclas') this.el.querySelector('input').focus(); }
  esperando(cod, t) { this.pon('esperando', `<h2>Sala ${limpio(cod)}</h2><p class="baja">${t}</p><div class="fila"><button class="b m" data-a="salir">Cancelar</button></div>`); }
  problema(t) { this.pon('problema', `<h2>No se pudo seguir</h2><p class="baja">${t}</p><div class="fila"><button class="b p" data-a="salir">Volver al inicio</button></div>`, true); }
  ayuda(velo) { this.pon('ayuda', `<h2>Controles</h2>
    <section class="manual tacto"><h3>Pantalla táctil</h3>
      <dl class="teclas">
        <dt>Círculo</dt><dd>Movete con el pulgar izquierdo. Llevá el círculo hasta el borde para correr.</dd>
        <dt>Mirar</dt><dd>Deslizá en la zona libre. La mirada también mueve los brazos.</dd>
        <dt>Izq. y Der.</dt><dd>Un toque pega una piña. Mantené para agarrar con esa mano.</dd>
        <dt>Agarrar</dt><dd>Dejá las dos manos sujetas con un toque. Para trepar, mirá arriba, avanzá y alterná Izq. y Der. Cada toque sube una mano.</dd>
        <dt>Soltar</dt><dd>Lanzá lo que llevás. Si mirás al suelo, lo apoyás.</dd>
        <dt>Saltar</dt><dd>Saltá o soltate de la soga. Si te atrapan, tocá varias veces para zafar.</dd>
        <dt>Usar</dt><dd>Recogé un arma y pegá con Der. También sirve para tomar vino.</dd>
        <dt>Fijar</dt><dd>Seguí con la cámara a un rival. Volvé a tocar para mirar libremente.</dd>
        <dt>Flojo</dt><dd>Mantenelo para hacerte el muerto. Mantené Agachar para esquivar barras altas.</dd>
      </dl>
    </section>
    <section class="manual pad"><h3>Joystick</h3>
      <dl class="teclas">
        <dt>Palancas</dt><dd>Izquierda para caminar y derecha para mirar. Apretá la izquierda para correr y la derecha para fijar rival.</dd>
        <dt>LT y RT</dt><dd>Un toque pega. Mantené para agarrar. Con las dos manos levantás al rival y al soltarlas lo lanzás.</dd>
        <dt>Trepar</dt><dd>Saltá con los gatillos apretados. Mirá arriba, avanzá y soltá y apretá un gatillo por vez.</dd>
        <dt>A y B</dt><dd>Salto y planchazo. Tocá A varias veces para zafar.</dd>
        <dt>X e Y</dt><dd>Patada y usar arma o vino. Con arma, RT golpea.</dd>
        <dt>LB y RB</dt><dd>Hacete el muerto o agachate, mientras mantenés el botón.</dd>
        <dt>Start</dt><dd>Pausa. En entrenamiento, Back saltea un paso.</dd>
      </dl><p class="nota">En PlayStation, A corresponde a cruz, B a círculo, X a cuadrado e Y a triángulo. Los gatillos son L2 y R2.</p>
    </section>
    <section class="manual teclas-pc"><h3>Teclado y mouse</h3><dl class="teclas"><dt>${k('W')}${k('A')}${k('S')}${k('D')}</dt><dd>Caminar, según para dónde mirás.</dd><dt>${k('Mouse')}</dt><dd>Mirar. <b>Los brazos te siguen:</b> mirás arriba y suben, mirás abajo y bajan.</dd><dt>${k('Clic izq.')}${k('Clic der.')}</dt><dd><b>Un toque:</b> piña con esa mano. La tercera seguida voltea.</dd><dt>${k('Mantener clic')}</dt><dd><b>Estirás ese brazo</b> y se agarra de lo que toque: un rival, un barril, una pared o una soga.</dd><dt>${k('Espacio')}</dt><dd>Saltar. Si caés sobre una cabeza, la pisás y rebotás.</dd><dt>${k('Shift')}</dt><dd>Mantenelo para <b>correr</b>. Con envión saltás más lejos.</dd><dt>${k('Z')}</dt><dd>Agacharte. Así pasás el aceite y aguantás el terremoto.</dd><dt>${k('C')} ${k('Q')}</dt><dd>Patada y planchazo.</dd><dt>${k('F')}</dt><dd>Agarrar un arma o tomar vino. Otra vez, tirás el arma.</dd><dt>${k('X')}</dt><dd>Mantenelo para hacerte el muerto.</dd><dt>${k('Tab')}</dt><dd>Mirar siempre al rival más cercano.</dd></dl><h3>Según lo que agarres</h3><dl class="teclas"><dt>Pared o borde</dt><dd>Quedás colgado de las manos. Los brazos hacen fuerza con la mirada: mirás <b>arriba</b> y te estirás, mirás <b>abajo</b> y te levantás. Para trepar una pared alta vas <b>mano por mano</b>: hacé fuerza con ${k('W')}, soltá un clic, volvé a apretarlo y esa mano se agarra más arriba. Después la otra. Con ${k('A')} ${k('D')} la mano va al costado, con ${k('S')} más abajo, y ${k('Espacio')} salta.</dd><dt>Soga</dt><dd>${k('W')} va para donde mirás: <b>arriba</b> hacés fuerza y subís mano por mano, <b>derecho</b> te hamaca, <b>abajo</b> te deslizás. ${k('Espacio')} te suelta con el envión.</dd><dt>Rival o barril</dt><dd>Con <b>una mano</b> lo arrastrás, con <b>las dos</b> lo levantás, y sube o baja con la mirada. Soltás y vuela; si mirás <b>abajo</b>, lo apoyás.</dd></dl><p class="nota">También podés usar las flechas para mirar y J y L para las manos.</p></section><div class="fila"><button class="b m" data-a="${velo ? 'pausa' : 'volver'}">Volver</button></div>`, velo); }
  ajustes(a, velo) { const ra = (id, t, max = 1) => `<label for="aj-${id}">${t}</label><input type="range" id="aj-${id}" data-i="aj-${id}" min="${id === 'sens' ? 0.2 : 0}" max="${max}" step="0.05" value="${a[id]}">`; this.pon('ajustes', `<h2>Ajustes</h2><div class="op">${ra('efectos', 'Efectos')}${ra('tribuna', 'Tribuna')}${ra('musica', 'Tambores')}${ra('sens', 'Cámara', 3)}<b>Eje vertical</b>${seg('aj-invertir', [[0, 'Normal'], [1, 'Invertido']], a.invertir ? 1 : 0)}<b>Pantalla completa</b>${seg('aj-completa', [[1, 'Sí'], [0, 'No']], a.completa ? 1 : 0)}<b>Gráficos</b>${seg('aj-calidad', [[0, 'Rápidos'], [1, 'Medios'], [2, 'Lindos']], a.calidad)}</div><p class="nota">Con pantalla completa, Ctrl + W no te cierra la pestaña. Si el juego va a los saltos, bajá los gráficos.</p><div class="fila"><button class="b m" data-a="${velo ? 'pausa' : 'volver'}">Volver</button></div>`, velo); }
  pausa(linea, mia, entrena) { this.pon('pausa', `<h2>${linea ? 'La partida sigue' : 'Pausa'}</h2><div class="lista"><button class="b p" data-a="seguir">Seguir jugando</button><button class="b" data-a="ayuda-p">Controles</button><button class="b" data-a="ajustes-p">Ajustes</button>${mia && !entrena ? `<button class="b" data-a="alasala">${linea ? 'Volver todos a la sala' : 'Cambiar de juego'}</button>` : ''}<button class="b" data-a="salir">Salir</button></div>`, true); }
  // entre juego y juego del torneo: cómo va la tabla y qué viene
  tabla(filas, titulo, jugado, sigue, T, mia) {
    this.pon('tabla', `<h2>${titulo}</h2><p class="nota">Juego ${T.i + 1} de ${T.lista.length}: ${jugado.nombre}</p><div class="podio tabla">${filas.map((f, i) => `<div class="${f.yo ? 'yo' : ''}"><b>${i + 1}.º</b><i style="background:${hex(f.color)}"></i><b>${limpio(f.nom)}</b><em>${f.mas ? '+' + f.mas : ''}</em><b>${f.p}</b></div>`).join('')}</div>
    <div class="viene" style="background-image:url(assets2/mapa-${sigue.id}.webp)"><span><small>Ahora viene, en <b id="falta">11</b></small>${sigue.nombre}<small>${sigue.objetivo}</small></span></div>${mia ? `<button class="b p" data-a="sigue">Siguiente juego</button>` : ''}`, true);
  }
  cuenta(s) { const e = $('#falta'), t = String(Math.max(0, Math.ceil(s))); if (e && e.textContent !== t) e.textContent = t; }
  fin(filas, titulo, mia, linea, otra = 'Revancha') { this.pon('fin', `<h1>${titulo}</h1><div class="podio">${filas.map((f, i) => `<div><b>${i + 1}.º</b><i style="background:${hex(f.color)}"></i><b>${limpio(f.nom)}</b><span>${f.dato}</span></div>`).join('')}</div><div class="fila">${mia ? `<button class="b p" data-a="dale">${otra}</button><button class="b m" data-a="alasala">${linea ? 'Volver a la sala' : 'Cambiar de juego'}</button>` : '<p class="nota">Quien creó la sala decide si hay revancha.</p>'}<button class="b m" data-a="salir">Salir</button></div>`, true); }
}

export class Hud {
  constructor() { this.el = $('#hud'); this.nombres = []; this.v = new THREE.Vector3(); this.cache = {}; this.gT = 0; }
  ve(si) { this.el.hidden = !si; $('#nombres').hidden = !si; if (!si) this.grande(''); }
  arma(gente, mapa, yo, meta, tiempo = 300, torneo = null) {
    this.R = REGLAS[mapa.modo]; this.tiempo = tiempo; this.torneo = torneo; this.avisoPiso = this.avisoSoga = false; this.metaE = metaEquipo(mapa.modo, meta, gente[0].eq < 0 ? 0 : gente.filter((g) => g.eq === gente[Math.max(0, yo)].eq).length);
    this.gente = gente; this.mapa = mapa; this.yo = yo; this.meta = meta; this.cache = {}; $('#noticias').innerHTML = ''; const n = $('#nombres'); n.innerHTML = gente.map((g) => `<div style="--c:${hex(g.color)}">${limpio(g.nom)}<u><i></i></u></div>`).join(''); this.nombres = [...n.children]; this.barras = this.nombres.map((x) => x.querySelector('u i')); this.nuevo = true;
  }
  html(sel, h) { if (this.cache[sel] === h) return; this.cache[sel] = h; $(sel).innerHTML = h; }
  est(sel, p, v) { const q = sel + p; if (this.cache[q] === v) return; this.cache[q] = v; $(sel).style[p] = v; }
  grande(t, chico = '', dura = 1.6) { const g = $('#grande'); g.innerHTML = t ? t + (chico ? `<small>${chico}</small>` : '') : ''; this.gT = t ? dura : 0; if (t) { g.classList.remove('pum'); void g.offsetWidth; g.classList.add('pum'); } }
  // las teclas a la vista, y cambian solas según lo que estés haciendo. H las guarda
  chuleta(si) { this.verTeclas = si; this.cache.modo = null; if (!si) $('#chuleta').innerHTML = `<div><span>${k('H')}</span>teclas</div>`; }
  // un cartel mediano, para lo que te pasa a vos
  dicho(t, chico = '', malo = false) { const d = $('#dicho'); d.innerHTML = t + (chico ? `<small>${chico}</small>` : ''); d.className = malo ? 'malo' : ''; void d.offsetWidth; d.classList.add('pum'); this.dT = 1.7; }
  noticia(t) { const p = document.createElement('p'); p.innerHTML = t; const n = $('#noticias'); n.append(p); while (n.children.length > 5) n.firstChild.remove(); setTimeout(() => p.classList.add('va'), 4200); setTimeout(() => p.remove(), 4800); }
  quien(i) { const g = this.gente[i]; return g ? `<span style="color:${claro(g.color)}">${i === this.yo ? 'Vos' : limpio(g.nom)}</span>` : 'Alguien'; }
  suceso(e, f) {
    const yo = this.yo, a = e.a, b = e.b, Q = (i) => this.quien(i), vos = a === yo;
    if (e.k === 'tic') this.grande(String(e.v), '', 0.9); else if (e.k === 'empieza') this.grande(ARRE[this.mapa.modo] || '¡Peleen!', '', 1);
    else if (e.k === 'cuenta') { const r1 = (e.v || 1) < 2, T = this.torneo; this.grande(r1 ? this.mapa.nombre : `Ronda ${e.v}`, (r1 && T ? `<em>Juego ${T.i + 1} de ${T.lista.length}</em>` : '') + this.mapa.objetivo, r1 ? 5 : 2.2); }
    else if (e.k === 'nocaut') this.noticia(a >= 0 && a !== b ? `${Q(a)} ${vos ? 'desmayaste' : 'desmayó'} a ${Q(b)}` : `${Q(b)} ${b === yo ? 'te desmayaste' : 'se desmayó'}`);
    else if (e.k === 'lava' && b >= 0) this.noticia(a >= 0 && a !== b ? `${Q(a)} ${vos ? 'tiraste' : 'tiró'} a ${Q(b)} ${LAVA(this.mapa) ? 'a la lava' : 'al vacío'}` : this.mapa.lava ? `La lava ${b === yo ? 'te alcanzó' : `alcanzó a ${Q(b)}`}` : `${Q(b)} ${b === yo ? 'te caíste' : 'se cayó'} ${LAVA(this.mapa) ? 'a la lava' : 'al vacío'}`);
    else if (e.k === 'corona') { this.noticia(`${Q(a)} ${vos ? 'tenés' : 'tiene'} la corona`); if (vos) this.grande('¡Tenés la corona!', 'Quedate en la cima para sumar', 1.7); } else if (e.k === 'coronaCae') this.noticia('¡La corona anda suelta!');
    else if (e.k === 'exploto') { this.noticia(`${b === yo ? 'Te' : 'A ' + Q(b) + ' le'} explotó la bomba`); if (b === yo) this.grande('¡Bum!', 'Te explotó en las manos', 1.6); }
    else if (e.k === 'pasaBomba') { if (b === yo) this.grande('¡La bomba!', 'Tocá a otro para pasarla', 1.3); else if (vos) this.dicho(`¡Que la disfrute ${limpio(this.gente[b]?.nom)}!`, 'Ahora rajá'); else this.noticia(`${Q(b)} tiene la bomba`); }
    else if (e.k === 'campana') { this.noticia(`${Q(a)} ${vos ? 'tocaste' : 'tocó'} la campana`); if (vos && !this.R.rondas) this.dicho('¡Campanazo!', 'De vuelta abajo: ¡otra vez!'); }
    else if (e.k === 'lavaSube') this.grande('¡Sube la lava!', '', 1.4); else if (e.k === 'entrega') { this.noticia(`${Q(a)} ${vos ? 'guardaste' : 'guardó'} un cofre`); if (vos) this.dicho('¡Cofre guardado!'); }
    else if (e.k === 'sogaArde' && !this.avisoSoga) { this.avisoSoga = true; this.noticia('¡Se están quemando las sogas!'); }
    else if (e.k === 'troncoAviso') this.noticia('¡Viene un tronco!'); else if (e.k === 'sismoAviso') this.dicho('¡Terremoto!', `Quedate quieto o agachate con ${accion('Z')}`, true);
    else if (e.k === 'furia') { if (vos) this.dicho('¡Furia del campeón!', '¡Gloria a Roma! Pegás más fuerte y corrés más'); else this.noticia(`${Q(a)} está con toda la furia`); }
    else if (e.k === 'cesar' && vos) this.dicho('¡Regalo del César!', `Cayó cerca tuyo: agarralo con ${accion('F')}`); else if (e.k === 'bebe' && vos) this.dicho('¡Salud!', 'Te curás y pegás más fuerte, pero caminás torcido');
    else if (e.k === 'pisoton' && vos) this.dicho('¡Le pisaste la cabeza!'); else if (b === yo && DICHOS[e.k]) this.dicho(...DICHOS[e.k](e));
    else if (e.k === 'ronda') this.grande(a === yo ? '¡Ronda tuya!' : `Ronda de ${limpio(this.gente[a]?.nom)}`, '', 2.6); else if (e.k === 'tiembla' && !this.avisoPiso) { this.avisoPiso = true; this.grande('', ''); this.noticia(this.mapa.columnas ? '¡Las columnas rojas se hunden!' : '¡Ojo, el piso rojo se cae!'); }
  }
  // cada cuadro
  pone(f, cam, dt, E, linea, pausa, falta) {
    const M = this.mapa, yo = f.g[this.yo], torre = M.modo === 'corona', ron = !!this.R.rondas, meta = eqs0(this) ? this.metaE : this.meta, puntitos = ron || (!torre && meta < 7), eqs = this.gente.some((g) => g.eq >= 0); if (this.gT > 0) { this.gT -= dt; if (this.gT <= 0) $('#grande').innerHTML = ''; } if (this.dT > 0) { this.dT -= dt; if (this.dT <= 0) $('#dicho').innerHTML = ''; }
    const db = f.barra - (this.aB ?? f.barra), dtb = f.t - (this.tB ?? f.t); if (dtb > 0.001) { const v = db / dtb; if (v >= 0 && v < 6) this.vB = (this.vB || 0) * 0.8 + v * 0.2; this.aB = f.barra; this.tB = f.t; } else if (this.aB == null || dtb < 0) { this.aB = f.barra; this.tB = f.t; }
    // marcador: por jugador, o por equipo
    const filas = eqs ? [0, 1].map((q) => { const l = f.g.map((g, i) => [g, i]).filter(([, i]) => this.gente[i].eq === q); return { nom: q ? 'Azul' : 'Rojo', c: EQUIPOS[q], p: !ron ? l.reduce((s, [g]) => s + g.puntos, 0) : Math.max(0, ...l.map(([g]) => g.rondas)), yo: this.gente[this.yo]?.eq === q, fuera: ron && l.every(([g]) => g.fl & 1), rey: l.some(([g, i]) => g.fl & FL.corona || f.bomba?.de === i) }; }) : f.g.map((g, i) => ({ nom: this.gente[i].nom, c: this.gente[i].color, p: ron ? g.rondas : g.puntos, yo: i === this.yo, fuera: g.fl & 1, rey: g.fl & FL.corona || f.bomba?.de === i }));
    const rel = Math.max(0, this.tiempo - Math.max(0, f.jugado)), mm = filas.map((x) => `<div class="pt ${x.yo ? 'yo' : ''} ${x.fuera ? 'fuera' : ''} ${x.rey ? 'rey' : ''}" style="--c:${hex(x.c)}"><b>${limpio(x.nom)}</b>${!puntitos ? `<u><i style="width:${Math.round(Math.min(1, x.p / meta) * 100)}%"></i></u>` : `<s>${Array.from({ length: Math.min(6, meta) }, (_, k2) => `<i class="${k2 < x.p ? 'si' : ''}"></i>`).join('')}</s>`}</div>`); if (!ron && this.meta < 900) mm.splice(Math.ceil(mm.length / 2), 0, `<div id="reloj">${rel ? `${Math.floor(rel / 60)}:${String(Math.floor(rel % 60)).padStart(2, '0')}` : 'Final'}</div>`); this.html('#marcador', this.meta < 900 ? mm.join('') : '');
    // qué tengo que hacer ahora
    let obj = ''; const c = f.corona; if (torre && c && this.meta < 900) { if (c.en === 1) { const mia = c.de === this.yo, arriba = f.g[c.de].fl & FL.cima; obj = mia ? (arriba ? 'Aguantá en la cima: estás sumando' : 'Tenés la corona. ¡Subí a la cima!') : eqs && this.gente[c.de].eq === this.gente[this.yo]?.eq ? `Cuidá a ${limpio(this.gente[c.de].nom)}` : `Bajá a ${limpio(this.gente[c.de].nom)} de la cima`; } else obj = c.en === 2 ? 'La corona está suelta: ¡agarrala!' : 'Subí y ponete la corona'; } else if (!torre) obj = yo && yo.fl & 1 ? 'Quedaste afuera de esta ronda' : this.meta < 900 ? this.queHago(f, yo) : ''; this.html('#objetivo', f.fase === 'juego' ? obj : '');
    if (yo) { this.est('#yo', 'visibility', yo.fl & 1 ? 'hidden' : 'visible'); this.est('.vida i', 'transform', `scaleX(${(Math.max(0, yo.vida) / 100).toFixed(2)})`); this.cuerpo(f, yo, pausa); this.est('.favor i', 'transform', `scaleX(${((yo.favor || 0) / 100).toFixed(2)})`); this.clase('.favor', yo.pf & PF.furia ? 'barra favor furia' : 'barra favor'); this.est('.agarre', 'display', yo.agarre < 99 && !(yo.fl & 1) ? 'block' : 'none'); this.est('.agarre i', 'transform', `scaleX(${(yo.agarre / 100).toFixed(2)})`); this.html('#arma', yo.arma >= 0 ? `${ARMAS[TIPOS_ARMA[yo.arma]].nombre} <em>${'●'.repeat(yo.usos)}</em>` : ''); this.html('#pista', pausa ? '' : falta ? '<b>Hacé clic</b> para empezar a jugar' : f.fase !== 'juego' ? '' : this.pista(f, yo)); }
    // nombres
    const W = innerWidth, H = innerHeight; f.g.forEach((g, i) => { const d = this.nombres[i]; if (!d) return; if (i === this.yo || g.fl & 1) { d.style.opacity = 0; return; } this.v.set(g.x, g.y + (g.fl & (FL.ko | FL.cargado) ? 0.7 : 1.18) + (f.bomba?.de === i ? 0.85 : 0), g.z); const l = this.v.distanceTo(cam.position); this.v.project(cam); if (this.v.z > 1 || l > 26) { d.style.opacity = 0; return; } d.style.opacity = l > 20 ? (26 - l) / 6 : 1; d.style.transform = `translate(${((this.v.x + 1) / 2 * W).toFixed(1)}px,${((1 - this.v.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%) scale(${Math.max(0.72, 1.05 - l * 0.018).toFixed(2)})`; this.barras[i].style.width = Math.max(0, g.vida) + '%'; });
    // flecha a lo que importa: la corona, la campana, un cofre, tu círculo o el de la bomba
    const fl = $('#flecha'), p = yo && !(yo.fl & 1) && this.meta < 900 && f.fase === 'juego' ? E.mundo.meta(f, this.yo) : null; if (p) { const d = Math.hypot(p.x - yo.x, p.y - yo.y, p.z - yo.z); this.v.set(p.x, p.y + 0.55, p.z).project(cam); let x = this.v.x, y = this.v.y; const atras = this.v.z > 1; if (atras) { x = -x; y = -1; } const fuera = atras || Math.abs(x) > 0.92 || y > 0.56 || y < -0.8; if (fuera) { const m = Math.max(Math.abs(x) / 0.92, Math.abs(y) / (y > 0 ? 0.56 : 0.72), 1e-3); x /= m; y /= m; } fl.style.opacity = d < 3 ? 0 : 1; fl.style.transform = `translate(${((x + 1) / 2 * W).toFixed(0)}px,${((1 - y) / 2 * H - 40).toFixed(0)}px)`; fl.lastElementChild.textContent = Math.round(d) + ' m'; } else fl.style.opacity = 0;
    this.html('#red', linea);
  }
  queHago(f, yo) {
    const m = this.mapa.modo, n = f.g.filter((g) => !(g.fl & 1)).length, B = f.bomba;
    if (m === 'subida') { const d = yo && f.lava > -1 ? Math.max(0, Math.round(yo.y - ALTO - f.lava)) : null; return d == null ? 'Tocá la campana de la punta' : d < 4 ? `¡Trepá! La lava está a ${d} m` : `La lava está a ${d} m`; }
    if (m === 'muralla') return 'Trepá hasta la campana'; if (m === 'botin') return yo && llevaCofre(f, yo) ? 'Llevalo a tu círculo' : 'Traé un cofre a tu círculo';
    if (m === 'papa') return !B ? `Quedan ${n}` : B.de === this.yo ? '¡Tenés la bomba! Tocá a otro' : `Rajá de ${limpio(this.gente[B.de]?.nom)}`; if (m === 'lianas') return `Quedan ${n}. El rojo se hunde`; return `Quedan ${n} en pie`;
  }
  fijo(i) { if (this.cache.fijo === i) return; this.cache.fijo = i; this.nombres.forEach((d, k2) => d.classList.toggle('fijo', k2 === i)); }
  clase(sel, c) { const q = sel + '.'; if (this.cache[q] === c) return; this.cache[q] = c; $(sel).className = c; }
  // el cartel de abajo: en qué anda cada mano, y en qué modo estás
  cuerpo(f, g, pausa) {
    const fl = g.fl, fuera = fl & 1 || pausa; this.est('#cuerpo', 'visibility', fuera ? 'hidden' : 'visible'); if (fuera) return;
    const m = fl & (FL.flojo | FL.ko | FL.cargado) ? (g.pf & PF.muerto ? 'muerto' : 'piso') : fl & (FL.trepa | FL.muro) ? (g.pf & PF.soga ? 'soga' : 'pared') : fl & FL.carga ? 'carga' : fl & (FL.agarraI | FL.agarraD) ? 'rival' : fl & FL.corre ? 'corre' : 'pie';
    for (const [id, bit, n, va] of [['mi', FL.agarraI, 'izq.', fl & FL.tocaI], ['md', FL.agarraD, 'der.', fl & FL.tocaD]]) { const si = fl & bit || m === 'carga', arma = id === 'md' && g.arma >= 0; this.clase('#c-' + id, 'cj' + (va ? ' va' : si ? ' bien' : arma ? ' arma' : '')); this.html(`#c-${id} span`, va ? (si ? '¡Subila!' : '¡Agarrá!') : si ? (m === 'soga' || m === 'pared' ? 'Agarrada' : '¡Lo tenés!') : arma ? ARMAS[TIPOS_ARMA[g.arma]].nombre : 'Mano ' + n); }
    if (m === 'soga') this.colgo = (this.colgo || 0) + 1 / 60; if (m === 'pared') this.trepo = (this.trepo || 0) + 1 / 60;
    if (this.cache.modo === m) return; this.cache.modo = m; const M = MODOS[m], pad = document.body.dataset.control === 'pad';
    $('#c-mi kbd').textContent = pad ? 'LT' : 'clic izq.';
    $('#c-md kbd').textContent = pad ? 'RT' : 'clic der.';
    const ayuda = pad && { pie: 'Gatillos para pegar o agarrar', soga: 'Avanzá hacia donde mirás', carga: 'Soltá los gatillos para lanzar', piso: 'A para levantarte', muerto: 'Soltá LB para levantarte' }[m];
    this.clase('#modo', m); $('#modo').innerHTML = `<b>${M[0]}</b><span>${ayuda || M[1]}</span>`;
    if (pad && this.verTeclas) {
      const guia = [['A', 'saltar'], ['B', 'plancha'], ['X', 'patada'], ['Y', 'usar'], ['LT · RT', 'manos'], ['LB', 'flojo'], ['RB', 'agachar'], ['L3', 'correr'], ['R3', 'fijar'], ['Start', 'pausa']];
      $('#chuleta').innerHTML = guia.map(([a, b]) => `<div><span>${k(a)}</span>${b}</div>`).join('');
    } else if (this.verTeclas) $('#chuleta').innerHTML = `<h4>${M[0]}</h4>` + [...M[2], [k('H'), 'esconder esto']].map(([a, b]) => `<div><span>${a}</span>${b}</div>`).join('');
  }
  // el consejo del momento: siempre uno solo, el más urgente
  pista(f, g) {
    const modo = document.body.dataset.control, tacto = modo === 'tacto';
    const manos = modo === 'pad' ? 'los gatillos' : 'los dos clics';
    const agarrar = tacto ? 'Tocá Agarrar' : 'Mantené ' + manos;
    const soltar = tacto ? 'Tocá Soltar' : 'Soltá ' + manos;
    const paso = tacto ? 'Alterná Izq. y Der. para subir' : 'Soltá y volvé a apretar ' + (modo === 'pad' ? 'un gatillo' : 'un clic') + ' por vez para subir';
    const barra = (v) => `<u><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></u>`; if (g.fl & 1) return ''; if (g.fl & FL.cargado) return `${accion('Espacio')} sin parar para zafarte${barra(g.escape)}`; if (g.fl & FL.ko) return `${accion('Espacio')} sin parar para despertarte${barra(g.escape)}`; if (g.pf & PF.muerto) return `Soltá ${accion('X')} para levantarte`; if (g.fl & FL.flojo) return `${accion('Espacio')} para levantarte más rápido`; if (g.pf & PF.arde) return '¡Te prendiste fuego! Salí de las llamas'; if (g.fl & FL.carga && llevaCofre(f, g)) return 'Llevalo a tu círculo sin soltarlo'; if (g.fl & FL.carga) return `<b>${soltar}</b> para lanzarlo. Mirando abajo, lo apoyás`; if (g.fl & FL.trepa) { if (g.agarre < 35) return '¡Se te acaba el agarre!'; const so = g.pf & PF.soga; if ((so ? this.colgo : this.trepo) > 25) return ''; return so ? `Mirá <b>arriba</b> y ${accion('W')} para hacer fuerza. ${paso}` : `${accion('W')} para hacer fuerza. ${paso}`; }
    const T = this.mapa.tronco, z = f.tronco; if (z) { if (z.est === 1) this.trD = -Math.sign(z.z); if (Math.abs(g.x - z.x) < T.largo + 0.5 && g.y < 2 && (g.z - z.z) * (this.trD || 1) > -0.2) return `¡Tronco! <b>Saltalo</b> con ${accion('Espacio')} cuando llegue`; }
    if (g.fl & (FL.agarraI | FL.agarraD) && !(g.fl & FL.muro)) return 'Agarralo también con la <b>otra mano</b> para levantarlo'; let m = null, md = 1.7; if (g.arma < 0) for (const c of f.cosas) if (c.arma >= 0) { const d = Math.hypot(c.x - g.x, c.z - g.z); if (d < md && Math.abs(c.y - g.y) < 1.4) { md = d; m = c; } } if (m) return `${accion('F')} ${ARMAS[TIPOS_ARMA[m.arma]].nombre}`; for (const c of f.cosas) if (TIPOS_COSA[c.tipo] === 'tesoro' && Math.hypot(c.x - g.x, c.z - g.z) < 1.35 && Math.abs(c.y - g.y) < 1.4) return `<b>${agarrar}</b> para levantar el cofre`; for (const c of f.cosas) if (TIPOS_COSA[c.tipo] === 'vino' && Math.hypot(c.x - g.x, c.z - g.z) < 1.5 && Math.abs(c.y - g.y) < 1.4) return `${accion('F')} Tomarte el vino`;
    const B = this.mapa.barra; if (B?.altos && f.jugado > B.desde && this.vB > 0.2 && Math.hypot(g.x, g.z) < B.r1 && !(g.fl & FL.trepa)) { const v = this.vB, da = (o) => ((Math.atan2(g.x, g.z) - f.barra - o) % 6.2832 + 6.2832) % 6.2832 / v; for (let k2 = 0; k2 < B.brazos; k2++) if (da(k2 / B.brazos * 6.2832) < 1) return B.altos[k2] ? `Barra alta: <b>agachate</b> con ${accion('Z')}` : `Barra baja: <b>saltala</b> con ${accion('Espacio')}`; }
    for (const o of f.cosas) if (o.mecha > 0 && Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z) < 3.4) return '¡Va a explotar! <b>Corré</b>'; for (let i = 0; i < f.g.length; i++) { const o = f.g[i]; if (i === this.yo || o.fl & 1 || !(o.fl & FL.ko) || (this.gente[i].eq >= 0 && this.gente[i].eq === this.gente[this.yo].eq)) continue; if (Math.hypot(o.x - g.x, o.z - g.z) < 1.8 && Math.abs(o.y - g.y) < 1.4) return `¡Está desmayado! <b>${agarrar}</b> y revolealo`; }
    const n = this.mapa.niveles, pie = g.y - ALTO; if (n && !(g.fl & FL.corona) && !(this.trepo > 5)) { for (const [y, r] of [[n.N1, n.R1], [n.N2, n.R2], [n.N3, n.R3]]) { const d = Math.max(Math.abs(g.x), Math.abs(g.z)) - r; if (pie < y - 0.6 && pie > y - 2.4 && d > 0 && d < 0.95) return `${agarrar}, saltá con ${accion('Espacio')} y avanzá para subir`; } } else if (!n && !(this.trepo > 5) && !f.bomba && this.pared(g, pie)) return `${agarrar} y saltá con ${accion('Espacio')} para colgarte`; for (const [i, [x, , z]] of (this.mapa.sogas || []).entries()) if (!(this.colgo > 3) && f.sogas?.[i]?.[3] !== 2 && !(g.fl & FL.corona) && Math.hypot(g.x - x, g.z - z) < 1.3) return `${agarrar}, mirá arriba y saltá para colgarte de la soga`; for (const c of this.mapa.catapultas) if (Math.hypot(g.x - c.p.x, g.z - c.p.z) < 1.9) return this.mapa.modo === 'corona' ? 'Subite a la tabla: te lanza a la cima' : 'Subite a la tabla: te lanza para arriba'; return '';
  }
  // ¿hay adelante una pared que da para treparse?
  pared(g, pie) { return this.mapa.piezas.some((z) => { if (z.t !== 'caja' || z.rx || z.ry) return false; const y = z.p.y + z.h.y - pie, d = Math.hypot(Math.max(0, Math.abs(g.x - z.p.x) - z.h.x), Math.max(0, Math.abs(g.z - z.p.z) - z.h.z)); return y > 0.9 && y < 6 && d > 0.01 && d < 0.95; }); }
}
const DICHOS = {
  tropieza: (e) => [['¡Te enredaste los pies!', '¡De cara a la arena!', '¡De espaldas al piso!'][e.v] || '¡Al piso!', '', true], patina: () => ['¡Aceite de oliva!', `Agachado con ${accion('Z')} no patinás`, true],
  tronco: () => ['¡Tronco a los tobillos!', `Se salta con ${accion('Espacio')}`, true], saltaTronco: () => ['¡Saltaste el tronco!'], aguanto: () => ['¡Aguantaste el terremoto!'], arde: () => ['¡Te prendiste fuego!', '', true], pisoton: () => ['¡Te pisaron la cabeza!', '', true], zancadilla: () => ['¡Zancadilla!', 'Te agarraron corriendo', true],
};
// cada modo: título, qué es lo importante, y sus teclas
const MODOS = {
  pie: ['A pie', 'Mantené un clic para estirar ese brazo', [[k('W') + k('A') + k('S') + k('D'), 'caminar'], [k('Shift'), 'correr'], [k('Espacio'), 'saltar'], [k('Z'), 'agacharte'], ['Clics', 'toque: piña'], ['Clics', 'mantener: agarrar'], [k('C'), 'patada'], [k('Q'), 'planchazo'], [k('F'), 'arma o vino'], [k('X'), 'hacerte el muerto'], [k('Tab'), 'fijar rival']]],
  corre: ['Corriendo', 'Con envión saltás más lejos', null],
  pared: ['Trepando', 'Una mano por vez, como de verdad', [[k('W'), 'hacer fuerza'], ['Un clic por vez', 'soltá y apretá: esa mano sube'], [k('A') + k('D') + ' y clic', 'mano al costado'], [k('S') + ' y clic', 'mano más abajo'], ['Mirar abajo', 'también hace fuerza'], [k('Espacio'), 'saltar'], ['Soltar los dos', 'dejarte caer']]],
  soga: ['En la soga', 'W va para donde mirás', [['Arriba + ' + k('W'), 'hacer fuerza'], ['Un clic por vez', 'soltá y apretá: esa mano sube'], ['Derecho + ' + k('W'), 'hamacarte'], ['Abajo + ' + k('W'), 'deslizarte'], [k('A') + k('D'), 'hamacarte de costado'], [k('Espacio'), 'saltar con envión'], ['Soltar los dos', 'dejarte caer']]],
  carga: ['Cargando', 'Soltá los clics para lanzar', [['Mirar arriba', 'subirlo'], ['Mirar abajo', 'bajarlo'], ['Soltar clics', 'lanzarlo'], ['Abajo y soltar', 'apoyarlo'], ['Girar y soltar', 'sale con más envión']]],
  rival: ['Lo tenés agarrado', 'Con las dos manos lo levantás', [['Los dos clics', 'levantarlo'], ['Caminar', 'arrastrarlo'], [k('Z'), 'agacharte']]],
  piso: ['En el piso', 'Dale a Espacio para levantarte', [[k('Espacio'), 'sin parar: levantarte']]],
  muerto: ['Haciéndote el muerto', 'Soltá X para levantarte', [[k('X'), 'soltalo para levantarte']]],
};
MODOS.corre[2] = MODOS.pie[2];
const LAVA = (m) => m.piso < 0 || m.lava, eqs0 = (h) => h.gente[0].eq >= 0, llevaCofre = (f, g) => g.fl & FL.carga && f.cosas.some((c) => TIPOS_COSA[c.tipo] === 'tesoro' && Math.hypot(c.x - g.x, c.z - g.z) < 1.2 && Math.abs(c.y - g.y) < 2.2);
const claro = (c) => { const h = new THREE.Color(c); h.offsetHSL(0, 0, 0.14); return '#' + h.getHexString(); };
