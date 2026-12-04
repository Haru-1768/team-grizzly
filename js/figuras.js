// El dibujo de cada ejercicio y el mapa de músculos.
import { CUERPO } from './cuerpo.js';
import { texto } from './util.js';

// Se usa el primero que calce con el nombre, así que un ejercicio nuevo encuentra su dibujo solo.
const DIBUJOS = [
  [/menton|cabeza|muneca|patada|goblet|crunch en maquina|pantorrilla sentad/, ''], // ninguno se les parece
  [/femoral.*sentad/, 'seated-leg-curl'], [/femoral/, 'lying-leg-curl'],
  [/abductor/, 'hip-abduction-machine'], [/aductor/, 'hip-adduction-machine'],
  [/hip thrust|puente/, 'hip-thrust'], [/hiperext|lumbar/, 'back-extension'],
  [/bulgar/, 'bulgarian-split-squat'], [/zancada|estocada|desplante|lunge/, 'walking-lunge'],
  [/pantorrilla|gemelo|talon/, 'standing-calf-raise'], [/extension.*(cuadriceps|pierna)/, 'leg-extension'],
  [/prensa/, 'leg-press'], [/jaca|hack/, 'hack-squat'],
  [/rack pull/, 'rack-pull'], [/rdl|rumano/, 'romanian-deadlift'], [/sumo/, 'sumo-deadlift'], [/\bdl\b|peso muerto|deadlift/, 'deadlift'],
  [/(sentadilla|squat) frontal|front squat/, 'front-squat'], [/low ?bar|high ?bar|sentadilla|squat|\bsq\b/, 'squat'],
  [/plancha/, 'plank'], [/rueda/, 'ab-wheel'], [/elevacion.*pierna/, 'hanging-leg-raise'], [/abdominal|crunch/, 'cable-crunch'],
  [/face pull/, 'face-pull'], [/posterior|pajaro/, 'reverse-pec-deck'], [/lateral.*polea/, 'cable-lateral-raise'], [/lateral/, 'lateral-raise'],
  [/jalon/, 'lat-pulldown'], [/dominada/, 'pull-up'],
  [/remo.*barra/, 'barbell-row'], [/remo.*mancuerna/, 'one-arm-dumbbell-row'], [/remo/, 'seated-row'],
  [/scott|predicador/, 'preacher-curl'], [/martillo/, 'hammer-curl'], [/curl|biceps/, 'bicep-curl'],
  [/apertura|cruce/, 'dumbbell-fly'], [/fondos/, 'dip'],
  [/inclinado.*mancuerna/, 'incline-dumbbell-press'], [/inclinado/, 'incline-bench-press'],
  [/(militar|hombro).*mancuerna/, 'seated-dumbbell-press'], [/militar|press de hombro/, 'overhead-press'],
  [/(plano|banca).*mancuerna/, 'dumbbell-bench-press'],
  [/close grip|cerrado|floor press/, 'close-grip-bench-press'], [/\bbp\b|banca|press plano|larsen|spotto|block press/, 'bench-press'],
  [/rompecraneo|frances/, 'skull-crusher'], [/triceps/, 'tricep-pushdown'],
];
export const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// El que eligió el entrenador o, si no eligió ninguno, el que calce con el nombre.
export const dibujo = (e) => e.dibujo || DIBUJOS.find(([patron]) => patron.test(sinTildes(e.nombre)))?.[1];
export const imagen = (d) => `<img class="mini" src="img/ejercicios/${texto(d)}.svg" alt="" width="56" height="56" loading="lazy">`;

// Si no hay dibujo para ese ejercicio, se muestra su primera letra.
export const miniatura = (e) =>
  (dibujo(e) ? imagen(dibujo(e)) : `<span class="mini" aria-hidden="true">${texto(e.nombre.trim()[0] ?? '')}</span>`);

// Esa licencia pide nombrar a los autores donde se vean los dibujos.
export const CREDITOS = '<p class="creditos"><a href="img/ejercicios/LICENCIA.txt">Dibujos de Everkinetic y Workout Guide, CC BY-SA 4.0</a></p>';

// «Hombro lateral» se pinta como hombro, y «Core» como abdomen.
const musculo = (grupo) => {
  const n = sinTildes(grupo).split(' ')[0];
  return { core: 'abdomen', abdominales: 'abdomen', pantorrillas: 'pantorrilla', gluteos: 'gluteo' }[n] ?? n;
};

// Los otros músculos que trabaja un ejercicio se pintan a la mitad.
function mapa(lista) {
  const cuenta = {};
  const sumar = (grupo, n) => { cuenta[musculo(grupo)] = (cuenta[musculo(grupo)] ?? 0) + n; };
  for (const [e, n] of lista) {
    sumar(e.grupo, n);
    for (const g of e.otros ?? []) sumar(g, n / 2);
  }
  // El cardio no es un músculo, así que no cuenta para los colores.
  const mayor = Math.max(...Object.keys({ ...CUERPO.frente, ...CUERPO.espalda }).map((m) => cuenta[m] ?? 0));
  const lado = (cual, x) => `
    <svg viewBox="${x} 120 724 1260" role="img" aria-label="Cuerpo de ${cual}">${Object.entries(CUERPO[cual]).map(([m, d]) => {
      const parte = (cuenta[m] ?? 0) / mayor;
      return `<path d="${d}" ${parte ? `class="trabajado" fill-opacity="${parte > 0.66 ? 1 : parte > 0.33 ? 0.7 : 0.4}"` : ''}/>`;
    }).join('')}</svg>`;
  return `<div class="mapa">${lado('frente', 0)}${lado('espalda', 724)}</div>`;
}

// Lo que trabaja un día. Recibe cuántas series lleva cada ejercicio: [[ejercicio, series], …]
export function resumen(lista, titulo = 'Resumen', otroDato = '') {
  const grupos = new Map();
  for (const [e, n] of lista) grupos.set(e.grupo, (grupos.get(e.grupo) ?? 0) + n);
  const orden = [...grupos].sort(([, a], [, b]) => b - a);
  return `
    <section class="resumen">
      <h2>${titulo}</h2>
      <dl><div><dt>Ejercicios</dt><dd>${new Set(lista.map(([e]) => e)).size}</dd></div>
        <div><dt>Series</dt><dd>${lista.reduce((t, [, n]) => t + n, 0)}</dd></div>${otroDato}</dl>
      ${orden.length ? `${mapa(lista)}
        <ul class="musculos">${orden.map(([g, n]) => `
          <li><span>${texto(g)}</span><progress max="${orden[0][1]}" value="${n}" aria-hidden="true"></progress><b>${n}</b></li>`).join('')}</ul>` : ''}
    </section>`;
}
