// Relojes que siguen andando con la pestaña tapada: el navegador frena los de la página, pero no los de un worker.
const tareas = new Map();
let numero = 0;

function late() {
  const t = Date.now();
  for (const [id, tarea] of [...tareas]) {
    if (t < tarea.toca || !tareas.has(id)) continue;
    if (tarea.cada) tarea.toca = t + tarea.cada;
    else tareas.delete(id);
    tarea.hace();
  }
}
try {
  const codigo = new Blob(['setInterval(()=>postMessage(0),100)'], { type: 'text/javascript' });
  const worker = new Worker(URL.createObjectURL(codigo));
  worker.onmessage = late;
  worker.onerror = () => setInterval(late, 100);
} catch {
  setInterval(late, 100);
}

function agenda(ms, hace, cada) {
  tareas.set(++numero, { cada, hace, toca: Date.now() + ms });
  return numero;
}
export const Latido = {
  cada: (ms, hace) => agenda(ms, hace, ms),
  una: (ms, hace) => agenda(ms, hace, 0),
  no: (id) => tareas.delete(id),
};
