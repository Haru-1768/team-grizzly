import { abrir, acciones, alCambiar, datos } from './almacen.js';
import { accionesAlumno, vistaAlumno } from './alumno.js';
import { accionesCuenta, vistaClave, vistaEntrar, vistaInvitacion, vistaRespuestas } from './cuenta.js';
import { accionesEntrenador, vistaEntrenador } from './entrenador.js';
import { accionesExcel, vistaExcel } from './excel.js';
import { accionesFichas, vistaAlumnos, vistaFicha } from './fichas.js';
import { vistaHistorial } from './historial.js';
import { accionesMarcas, vistaMarcas } from './marcas.js';
import { accionesProgramar, vistaEditar, vistaEjercicios } from './programar.js';
import { accionesRespaldo } from './respaldo.js';
import { texto } from './util.js';

const app = document.querySelector('#app');
const aviso = document.querySelector('#aviso');

const vistaDemo = () => `
  <main class="inicio">
    <img src="img/icono-512.png" alt="Team Grizzly" width="176" height="176">
    <h1>Demostración</h1>
    <p>Las personas son ficticias y lo que registres queda solo en este navegador.</p>
    <nav>
      ${datos.alumnos.filter((a) => datos.hoy(a.id)).map((a) => `
        <a href="#/alumno/${a.id}"><b>${texto(a.nombre)}</b> ${texto(a.disciplina)}</a>`).join('')}
      <a href="#/entrenador"><b>Entrenador</b> Revisar y programar</a>
    </nav>
    <button class="enlace" data-accion="reiniciar">Borrar lo registrado en la demostración</button>
    <button class="enlace" data-accion="demo" data-si="">Salir de la demostración</button>
  </main>`;

const vistaCargando = () => `
  <main class="inicio">
    <h1>${datos.problema ? 'No se pudo cargar' : 'Cargando…'}</h1>
    ${datos.problema ? `<p>${texto(datos.problema)}</p><button class="enlace" data-accion="salir">Salir</button>` : ''}
  </main>`;

const delEntrenador = {
  entrenador: (id) => vistaEntrenador(id),
  alumnos: () => vistaAlumnos(),
  ficha: (id) => datos.alumno(id) && vistaFicha(id),
  marcas: (id) => datos.alumno(id) && vistaMarcas(id),
  nuevo: (id) => datos.alumno(id) && vistaEditar('nuevo', id),
  editar: (id) => datos.dia(id) && vistaEditar('editar', id),
  ejercicios: (id, origen) => vistaEjercicios(id, origen),
  excel: (id) => !datos.esDemo && datos.alumno(id) && vistaExcel(id),
  historial: (id, ejercicioId) => !datos.esDemo && datos.alumno(id) && vistaHistorial(id, ejercicioId),
};

function vista(ruta, id, otro) {
  if (ruta === 'invitacion') return vistaInvitacion(id);
  if (ruta === 'clave') return vistaClave(id);
  if (!datos.quien) return vistaEntrar();
  if (datos.esDemo) {
    const alumno = ruta === 'dia' ? datos.dia(id)?.alumnoId : ruta === 'alumno' && datos.alumno(id)?.id;
    if (alumno) return vistaAlumno(alumno, ruta === 'dia' ? id : undefined);
    return delEntrenador[ruta]?.(id, otro) || vistaDemo();
  }
  if (!datos.yo) return vistaCargando();
  if (datos.yo.rol === 'entrenador') return delEntrenador[ruta]?.(id, otro) || vistaEntrenador();
  // Las preguntas aparecen hasta que las responda, pero nunca en medio de un entrenamiento ni encima de su informe.
  const alumno = datos.alumno(datos.yo.id);
  const hoy = datos.hoy(alumno.id);
  const ocupado = ruta === 'dia' || (hoy && datos.sesion(hoy.id).estado !== 'pendiente');
  if (ruta === 'datos' || (alumno.respuestas === null && !ocupado)) return vistaRespuestas(alumno);
  return vistaAlumno(datos.yo.id, ruta === 'dia' && datos.dia(id) ? id : undefined);
}

let escribiendo = false; // hay un formulario a medio llenar

// Las semanas quedan abiertas o cerradas como las dejó el entrenador.
const semanasAbiertas = new Map();
app.addEventListener('toggle', ({ target: t }) => {
  if (t.dataset.semana) semanasAbiertas.set(t.dataset.semana, t.open);
}, true);

function dibujar() {
  escribiendo = false;
  const [, ruta, id, otro] = location.hash.split('/');
  const foco = document.activeElement?.id;
  const deslizado = app.querySelector('.biblioteca ul')?.scrollTop;
  app.innerHTML = vista(ruta, id, otro);
  document.body.className = app.querySelector('.panel') ? 'claro' : '';
  for (const s of app.querySelectorAll('[data-semana]')) s.open = semanasAbiertas.get(s.dataset.semana) ?? s.open;
  if (deslizado) app.querySelector('.biblioteca ul')?.scrollTo(0, deslizado);
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}

const SIN_GUARDAR = 'No se pudo guardar en este dispositivo. Anota lo que hiciste antes de cerrar la página.';
let temporizador;
function avisar(mensaje, deshacer) {
  aviso.textContent = mensaje;
  aviso.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { aviso.hidden = true; }, deshacer ? 12000 : 5000);
  if (!deshacer) return;
  const boton = document.createElement('button');
  boton.textContent = 'Deshacer';
  boton.addEventListener('click', () => {
    aviso.hidden = true;
    if (deshacer() === false) avisar(SIN_GUARDAR);
    dibujar();
  });
  aviso.append(boton);
}

const manejadores = {
  reiniciar: () => {
    const guardado = acciones.reiniciar();
    avisar('Demostración reiniciada.');
    return guardado;
  },
  ...accionesAlumno,
  ...accionesEntrenador,
  ...accionesFichas,
  ...accionesProgramar,
  ...accionesMarcas,
  ...accionesExcel,
  ...accionesCuenta,
  ...accionesRespaldo,
};

// Cada acción devuelve false si no se pudo guardar, un texto para mostrar sin redibujar, o un aviso que se puede deshacer.
async function ejecutar(elemento, redibujar) {
  let resultado = manejadores[elemento.dataset.accion](elemento.dataset, elemento);
  if (resultado instanceof Promise) {
    const boton = elemento.querySelector('button') ?? elemento;
    boton.disabled = true;
    resultado = await resultado.finally(() => { boton.disabled = false; });
  }
  if (resultado === false) avisar(SIN_GUARDAR);
  else if (typeof resultado === 'string') return avisar(resultado);
  else if (resultado?.aviso) avisar(resultado.aviso, resultado.deshacer);
  if (redibujar) dibujar();
}

app.addEventListener('click', (e) => {
  const boton = e.target.closest('button[data-accion]');
  if (!boton) return;
  ejecutar(boton, true);
  if (boton.dataset.accion === 'guardar' || boton.dataset.accion === 'editar') {
    const serie = document.getElementById('serie-activa');
    serie?.focus({ preventScroll: true });
    serie?.closest('.ejercicio').scrollIntoView({ block: 'nearest' });
  }
});
app.addEventListener('submit', (e) => {
  e.preventDefault();
  ejecutar(e.target, true);
});
app.addEventListener('input', (e) => {
  if (e.target.form) escribiendo = true;
  if (e.target.matches('[data-accion]:not(select)')) ejecutar(e.target, e.target.type === 'file');
});
app.addEventListener('change', (e) => {
  if (e.target.matches('select[data-accion]')) ejecutar(e.target, true);
});

// Las tarjetas del editor se arrastran para cambiar su orden.
let arrastrada = null;
app.addEventListener('dragstart', (e) => {
  if (!e.target.matches?.('.asa')) return;
  arrastrada = e.target.closest('.tarjeta');
  arrastrada.classList.add('arrastrada');
  e.dataTransfer.setDragImage(arrastrada, 20, 20);
});
app.addEventListener('dragover', (e) => {
  if (!arrastrada) return;
  e.preventDefault();
  const otra = e.target.closest('.tarjeta');
  if (!otra || otra === arrastrada) return;
  const { top, height } = otra.getBoundingClientRect();
  otra[e.clientY > top + height / 2 ? 'after' : 'before'](arrastrada);
});
app.addEventListener('dragend', () => {
  if (!arrastrada) return;
  const tarjetas = [...app.querySelectorAll('.tarjeta')];
  manejadores.moverFila({ fila: arrastrada.querySelector('[data-fila]').dataset.fila, a: tarjetas.indexOf(arrastrada) });
  arrastrada = null;
  dibujar();
});

let hayNueva = false; // se publicó otra versión de la app

addEventListener('hashchange', () => {
  if (hayNueva) return location.reload();
  dibujar();
  scrollTo(0, 0);
});
alCambiar(() => {
  // No se redibuja mientras alguien escribe, para no borrarle el texto.
  if (!escribiendo && !arrastrada && !document.activeElement?.matches('input, textarea, select')) dibujar();
});
abrir();
dibujar();

// La versión nueva entra al cambiar de pantalla o al dejar la app, nunca en medio de una serie.
if ('serviceWorker' in navigator) {
  const trabajador = navigator.serviceWorker;
  const habia = trabajador.controller;
  trabajador.addEventListener('controllerchange', () => { hayNueva = Boolean(habia); });
  trabajador.register('sw.js').then((registro) => {
    const revisar = () => registro.update().catch(() => {});
    setInterval(revisar, 3600000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) revisar();
      else if (hayNueva && !escribiendo) location.reload();
    });
  }).catch(() => {});
}
