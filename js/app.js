import { abrir, acciones, alCambiar, datos } from './almacen.js';
import { accionesAlumno, vistaAlumno } from './alumno.js';
import { accionesCuenta, vistaClave, vistaEntrar, vistaInvitacion } from './cuenta.js';
import { accionesEntrenador, vistaEntrenador } from './entrenador.js';
import { accionesExcel, vistaExcel } from './excel.js';
import { vistaHistorial } from './historial.js';
import { accionesMarcas, vistaMarcas } from './marcas.js';
import { accionesProgramar, vistaAlumnos, vistaEditar, vistaEjercicios, vistaFicha } from './programar.js';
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
  ejercicios: (id) => vistaEjercicios(id),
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
    return delEntrenador[ruta]?.(id) || vistaDemo();
  }
  if (!datos.yo) return vistaCargando();
  if (datos.yo.rol === 'entrenador') return delEntrenador[ruta]?.(id, otro) || vistaEntrenador();
  return vistaAlumno(datos.yo.id, ruta === 'dia' && datos.dia(id) ? id : undefined);
}

function dibujar() {
  const [, ruta, id, otro] = location.hash.split('/');
  const foco = document.activeElement?.id;
  const deslizado = app.querySelector('.biblioteca ul')?.scrollTop;
  app.innerHTML = vista(ruta, id, otro);
  document.body.className = app.querySelector('.panel') ? 'claro' : '';
  if (deslizado) app.querySelector('.biblioteca ul')?.scrollTo(0, deslizado);
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}

let temporizador;
function avisar(mensaje) {
  aviso.textContent = mensaje;
  aviso.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { aviso.hidden = true; }, 5000);
}

const manejadores = {
  reiniciar: () => {
    const guardado = acciones.reiniciar();
    avisar('Demostración reiniciada.');
    return guardado;
  },
  ...accionesAlumno,
  ...accionesEntrenador,
  ...accionesProgramar,
  ...accionesMarcas,
  ...accionesExcel,
  ...accionesCuenta,
  ...accionesRespaldo,
};

// Cada acción devuelve false si no se pudo guardar, o un texto para mostrar sin redibujar.
async function ejecutar(elemento, redibujar) {
  let resultado = manejadores[elemento.dataset.accion](elemento.dataset, elemento);
  if (resultado instanceof Promise) {
    const boton = elemento.querySelector('button') ?? elemento;
    boton.disabled = true;
    resultado = await resultado.finally(() => { boton.disabled = false; });
  }
  if (resultado === false) avisar('No se pudo guardar en este dispositivo. Anota lo que hiciste antes de cerrar la página.');
  else if (typeof resultado === 'string') return avisar(resultado);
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
  if (e.target.matches('[data-accion]:not(select)')) ejecutar(e.target, e.target.type === 'file');
});
app.addEventListener('change', (e) => {
  if (e.target.matches('select[data-accion]')) ejecutar(e.target, true);
});

addEventListener('hashchange', () => { dibujar(); scrollTo(0, 0); });
alCambiar(() => {
  // No se redibuja mientras alguien escribe, para no borrarle el texto.
  if (!document.activeElement?.matches('input, textarea, select')) dibujar();
});
abrir();
dibujar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
