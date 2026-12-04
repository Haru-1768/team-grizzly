// El menú lateral. Entra desde la izquierda siguiendo el dedo, y la página se queda donde estaba.
import { datos } from './almacen.js';
import { ajustes, avatar, cuantos, enlaces, entrenamiento, miNombre, paginas, personales, racha, salida, texto } from './util.js';

const app = document.querySelector('#app');
export const cajon = document.createElement('div');
cajon.className = 'cajon';
cajon.innerHTML = '<div></div><nav id="cajon" aria-label="Menú" tabindex="-1"></nav>';
const [velo, hoja] = cajon.children;
document.body.append(cajon);

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
let abierto = false;
let parte = 0; // cuánto se ve: 0 es cerrado y 1 es abierto
let dedo = null;
let vigia = null;

// ---------- Contenido ----------

let anterior;
export function pintarCajon(disponible, ruta) {
  const { yo } = datos.personal;
  const entrenador = datos.esDemo || datos.yo?.rol === 'entrenador';
  const html = !disponible ? '' : `
    <header>
      ${datos.esDemo ? '<span></span>' : `<a href="#/perfil" aria-label="Tu perfil">${avatar(miNombre())}</a>`}
      <img src="img/icono-192.png" alt="Team Grizzly" width="96" height="96">
      <button class="cerrar" aria-label="Cerrar el menú">×</button>
    </header>
    ${datos.esDemo ? '' : `
      <p class="quien"><b>${texto(miNombre())}</b>${yo.apodo ? `<span>${texto(datos.yo.nombre)}</span>` : '<a href="#/perfil/editar">Elige tu nickname</a>'}${entrenador ? '' : racha(yo.racha)}</p>
      <p class="siguen">${cuantos()}</p>`}
    ${enlaces([...(entrenador ? paginas : [entrenamiento]), ...(datos.esDemo ? [] : [...personales, ajustes])], ruta || (entrenador ? 'entrenador' : ''))}
    ${datos.esDemo ? `<a href="#/">${salida}Volver</a>` : `<button data-accion="salir">${salida}Cerrar sesión</button>`}`;
  if (html !== anterior) hoja.innerHTML = html;
  anterior = html;
  if (!html && abierto) terminar(false);
}

// ---------- Movimiento ----------

function mover(a, ms = 0) {
  parte = a;
  for (const e of [velo, hoja]) e.style.transitionDuration = `${ms}ms`;
  cajon.style.transitionDuration = `${a ? 0 : ms}ms`; // aparece de inmediato y se oculta al terminar de salir
  hoja.style.transform = `translateX(${(a - 1) * 100}%)`;
  velo.style.opacity = a / 2;
  cajon.style.visibility = a ? 'visible' : 'hidden';
}

// Termina de abrir o de cerrar. Parte a la velocidad que llevaba el dedo, para que no se note el cambio.
function terminar(abrir, velocidad = 0) {
  const falta = Math.abs(abrir - parte) * hoja.offsetWidth;
  mover(Number(abrir), sinMovimiento.matches ? 0 : Math.max(150, Math.min(300, velocidad ? (3 * falta) / Math.abs(velocidad) : 300)));
  if (abrir === abierto) return;
  abierto = abrir;
  app.inert = abrir;
  vigia?.destroy();
  vigia = null;
  if (abrir && 'CloseWatcher' in window) { // el botón «atrás» de Android cierra el menú en vez de salir de la página
    vigia = new CloseWatcher();
    vigia.onclose = () => terminar(false);
  }
  if (!abrir && hoja.contains(document.activeElement)) document.getElementById('abrir-menu')?.focus({ preventScroll: true });
}

app.addEventListener('click', (e) => {
  if (!e.target.closest('#abrir-menu')) return;
  terminar(true);
  hoja.focus({ preventScroll: true });
});
cajon.addEventListener('click', (e) => { if (e.target === velo || e.target.closest('a, button')) terminar(false); });
addEventListener('hashchange', () => { if (abierto) terminar(false); });
// En una pantalla ancha, el entrenador tiene su menú a la vista y este desaparece.
addEventListener('resize', () => { if (abierto && !hoja.offsetWidth) terminar(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto) terminar(false); });

// ---------- El dedo ----------

// Dónde va la hoja de verdad, por si el dedo la agarra en medio de la animación.
const visible = () => 1 + new DOMMatrix(getComputedStyle(hoja).transform).m41 / hoja.offsetWidth;

document.addEventListener('pointerdown', (e) => {
  if (dedo?.arrastra) return;
  dedo = null;
  const escribe = e.target === document.activeElement && e.target.matches('input, textarea');
  if (e.pointerType === 'mouse' || !e.isPrimary || escribe || !anterior || !hoja.offsetWidth || visualViewport.scale > 1.01) return;
  dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, huellas: [] };
});

document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dedo?.id) return;
  if (!dedo.arrastra) {
    const [dx, dy] = [e.clientX - dedo.x, e.clientY - dedo.y];
    if (Math.hypot(dx, dy) < 10) return;
    // Solo cuenta si va claramente de lado, y hacia donde el menú se puede mover. Si no, la página baja como siempre.
    if (Math.abs(dx) < Math.abs(dy) * 1.2 || (dx > 0) === abierto) { dedo = null; return; }
    Object.assign(dedo, { arrastra: true, x: e.clientX, desde: visible() });
    hoja.setPointerCapture(e.pointerId);
  }
  dedo.huellas = [...dedo.huellas.filter((h) => e.timeStamp - h.t < 100), { t: e.timeStamp, x: e.clientX }];
  mover(Math.min(1, Math.max(0, dedo.desde + (e.clientX - dedo.x) / hoja.offsetWidth)));
});

function soltar(e) {
  if (e.pointerId !== dedo?.id) return;
  const { arrastra, huellas } = dedo;
  dedo = null;
  if (!arrastra) return;
  // Un movimiento rápido decide por su dirección. Si el dedo estaba quieto, decide cuánto se abrió.
  const [a, b] = [huellas.find((h) => e.timeStamp - h.t < 100), huellas.at(-1)];
  const velocidad = a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
  terminar(Math.abs(velocidad) > 0.3 ? velocidad > 0 : parte > 0.5, velocidad);
}
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);
