import { datos } from './almacen.js';
import { deTrabajo, esfuerzoObjetivo, numero, pedido, sufijo, tipoSerie } from './calculo.js';

// Todo texto escrito por una persona pasa por aquí antes de mostrarse.
export const texto = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const largo = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
const corto = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' });
export const mayuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());
export const fechaLarga = (f) => mayuscula(largo.format(f));
export const fechaCorta = (f) => corto.format(f);
export const fechaCompleta = (f) => `${corto.format(f)} ${f.getFullYear()}`;

export const rango = ([min, max]) => (min === max ? `${min}` : `${min} a ${max}`);

export const TIPOS = { W: 'Calentamiento', '': 'Normal', F: 'Al fallo', D: 'Descendente' };

// El calentamiento no gasta número: W, 1, 2, F.
export const marcaSerie = (p, n) => tipoSerie(p, n) || deTrabajo(p).indexOf(n) + 1;
export function nombreSerie(p, n) {
  const tipo = tipoSerie(p, n);
  return tipo === 'W' ? TIPOS.W : `Serie ${deTrabajo(p).indexOf(n) + 1}${tipo ? `, ${TIPOS[tipo].toLowerCase()}` : ''}`;
}

// 90 segundos son «1:30»
export const minutos = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// 4320 segundos son «1 h 12 min»
export function duracion(segundos) {
  const m = Math.max(1, Math.round(segundos / 60));
  return [m >= 60 && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');
}

const unir = (lista) => (lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}` : lista[0]);
const conUnidad = (p, reps) => `${rango(reps)}${sufijo(p.unidad)}`;

const UNIDADES = { reps: ['rep', 'reps'], seg: ['segundo', 'segundos'], min: ['minuto', 'minutos'] };
export const nombreUnidad = (unidad, n) => UNIDADES[unidad][n === 1 ? 0 : 1];

// «3 × 5, RPE 6, 7 y 7,5», «3 × 12 a 15, RIR 2», «3 × 3 al 75 %», «100 kg × 5 y 90 kg × 8, RPE 8»
export function indicacion(p) {
  const cuentan = deTrabajo(p);
  const series = cuentan.map((n) => pedido(p, n));
  const reps = !series.length ? '' : series.some((s) => s.kg || `${s.reps}` !== `${series[0].reps}`)
    ? unir(series.map((s) => `${s.kg ? `${numero(s.kg)} kg × ` : ''}${conUnidad(p, s.reps)}`))
    : `${series.length} × ${conUnidad(p, series[0].reps)}`;
  const esfuerzo = p.esfuerzo.filter((e) => e !== null);
  const con = (tipo) => cuentan.filter((n) => tipoSerie(p, n) === tipo).length;
  return [
    p.porcentaje ? `${reps} al ${numero(p.porcentaje)} %` : reps,
    !p.porcentaje && esfuerzo.length && `${p.escala.toUpperCase()} ${unir(esfuerzo.map(numero))}`,
    con('F') && `${con('F')} al fallo`,
    con('D') && `${con('D')} ${con('D') === 1 ? 'descendente' : 'descendentes'}`,
    cuentan.length < p.series && `${cuentan.length ? 'más ' : ''}${p.series - cuentan.length} de calentamiento`,
  ].filter(Boolean).join(', ');
}

// Lo pedido en una sola serie: «5 reps, RPE 7» o «100 kg × 5 reps»
export function indicacionSerie(p, n) {
  const { reps, kg } = pedido(p, n);
  const esfuerzo = esfuerzoObjetivo(p, n);
  return `${kg ? `${numero(kg)} kg × ` : ''}${rango(reps)}${sufijo(p.unidad) || ` ${nombreUnidad('reps', reps[1])}`}${
    tipoSerie(p, n) === 'F' ? ', al fallo' : esfuerzo === null ? '' : p.porcentaje ? ` al ${numero(p.porcentaje)} %` : `, ${p.escala.toUpperCase()} ${numero(esfuerzo)}`}`;
}

export function resultado(s, unidad) {
  return `${s.kg ? `${numero(s.kg)} × ` : ''}${s.reps}${sufijo(unidad)}`;
}

// «160 × 3 @9» o «10 × 15 RIR 2». Lo que viene de una planilla puede no traer el RPE.
export const conEsfuerzo = (s, unidad) =>
  resultado(s, unidad) + (s.esfuerzo === null ? '' : ` ${s.escala === 'rpe' ? '@' : 'RIR '}${numero(s.esfuerzo)}`);

export const diaSemana = (f) => (f.getDay() + 6) % 7; // el lunes es el 0
export const lunesDe = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate() - diaSemana(f));

// Fecha como la guarda la base de datos: 2026-12-03
export const isoLocal = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

export function descargar(archivo, nombre) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

// Aviso cuando lo registrado todavía no sube, o la nube rechazó algo.
export function estadoNube() {
  const n = datos.pendientes;
  if (!datos.problema) return '';
  return `<p class="estado-nube" role="status">${texto(datos.problema)}${n ? ` ${n === 1 ? 'Hay 1 cambio guardado' : `Hay ${n} cambios guardados`} en este dispositivo, sin subir.` : ''}</p>`;
}

export const icono = (trazo) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${trazo}"/></svg>`;
export const paginas = [
  ['entrenador', 'Inicio', 'M4 11l8-7 8 7v9.5h-5.5V14h-5v6.5H4z'],
  ['alumnos', 'Alumnos', 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5c2 .8 3 2.6 3 5.5'],
  ['ejercicios', 'Ejercicios', 'M7 6v12M3.5 9v6M17 6v12M20.5 9v6M7 12h10'],
];
// Lo propio de cada persona, sea alumno o entrenador.
export const personales = [
  ['perfil', 'Perfil', 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7'],
  ['semana', 'Mi semana', 'M4 5h16v15H4zM4 10h16M8 2.5v5M16 2.5v5'],
  ['amigos', 'Amigos', 'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21c0-4.5 3-7 7-7s7 2.5 7 7M19 7v6M16 10h6'],
];
export const entrenamiento = ['', 'Entrenamiento', paginas.at(-1)[2]];
export const ajustes = ['ajustes', 'Ajustes', 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10.3 2.5h3.4l.6 2.7 1.9 1.1 2.6-.9 1.7 2.9-2 1.9v2.2l2 1.9-1.7 2.9-2.6-.9-1.9 1.1-.6 2.7h-3.4l-.6-2.7-1.9-1.1-2.6.9-1.7-2.9 2-1.9v-2.2l-2-1.9 1.7-2.9 2.6.9 1.9-1.1z'];
export const salida = icono('M14 4h6v16h-6M4 12h11M11 8l4 4-4 4');

export const miNombre = () => datos.personal.yo.apodo ?? datos.yo.nombre;
export const avatar = (nombre) => `<span class="avatar" aria-hidden="true">${texto([...nombre][0])}</span>`;
export function cuantos() {
  const { sigo, seguidores } = datos.personal;
  const [a, b] = [sigo, seguidores].map((lista) => lista.filter((x) => x.aceptado).length);
  return `<a href="#/amigos"><b>${a}</b> siguiendo</a> <a href="#/amigos"><b>${b}</b> ${b === 1 ? 'seguidor' : 'seguidores'}</a>`;
}

export const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
// La llama se llena mientras la racha sigue viva.
export const llama = (n) => icono('M13.5 2c0 4.6 6 6.6 6 12.5a7.5 7.5 0 0 1-15 0c0-3 1.3-5.2 3-7 0 2 .6 3.3 2 4.2-.2-4 .9-7.5 4-9.7z').replace('<svg', `<svg class="llama${n ? ' viva' : ''}"`);
export const racha = (n) => `<span class="racha">${llama(n)}${n ? `${dias(n)} de racha` : 'Sin racha'}</span>`;

const solicitudes = () => datos.personal.seguidores.filter((x) => !x.aceptado).length;

export const enlaces = (lista, activo) => lista.map(([ruta, t, trazo]) => `
  <a href="#/${ruta}" ${ruta === activo ? 'aria-current="page"' : ''}>${icono(trazo)}${t}${
    ruta === 'amigos' && solicitudes() ? `<b class="nuevas">${solicitudes()}<span class="oculto"> por responder</span></b>` : ''}</a>`).join('');

// La barra de abajo, como la de una app. El entrenador la ve solo en el celular.
export const pestanas = (activa) => (datos.esDemo ? '' : `
  <nav class="pestanas" aria-label="Secciones">${enlaces([...(datos.yo.rol === 'entrenador' ? paginas : [entrenamiento, ...personales.slice(1)]), personales[0]], activa)}</nav>`);

// Una fila que lleva a otra pantalla.
export const filaEnlace = (ruta, nombre, trazo, detalle = '') => `
  <li><a href="${ruta.includes(':') ? ruta : `#/${ruta}`}">${icono(trazo)}<span>${nombre}${detalle ? `<small>${texto(detalle)}</small>` : ''}</span>${icono('M9 5l7 7-7 7')}</a></li>`;

const botonVolver = (ruta) => `<a class="volver" href="#/${ruta}" aria-label="Volver">${icono('M15 5l-7 7 7 7')}</a>`;

// Una pantalla que sirve para el alumno y para el entrenador: cambia lo que la rodea.
export const marco = (titulo, ruta, contenido, volver, botones = '') => (datos.yo.rol === 'entrenador' ? `
  ${barra(titulo, ruta, botones, volver)}<main class="panel personal">${contenido}</main>` : `
  <header class="cabecera">
    ${volver ? botonVolver(volver) : botonMenu(ruta === 'perfil')}
    <h1>${texto(titulo)}</h1>
    ${botones}
  </header>
  <main class="sesion personal">${estadoNube()}${contenido}</main>
  ${pestanas(ruta)}`);

// Abre el menú lateral. El punto avisa que alguien quiere seguirte. En el perfil no repite la foto.
export const botonMenu = (sinFoto = datos.esDemo) => `
  <button class="abrir-menu" id="abrir-menu" aria-label="Abrir el menú${solicitudes() ? ', tienes solicitudes' : ''}" aria-controls="cajon" aria-expanded="false">${
    sinFoto ? icono('M4 6h16M4 12h16M4 18h16') : avatar(miNombre())}${solicitudes() ? '<i></i>' : ''}</button>`;

// El botón ⋮ con lo que se puede hacer.
export const masOpciones = (id, etiqueta, botones) => `
  <button class="mas" id="${id}" popovertarget="${id}-menu" aria-label="${texto(etiqueta)}">⋮</button>
  <div class="mas-menu" id="${id}-menu" popover>${botones}</div>`;

// Menú y encabezado de las pantallas del entrenador. En «botones» va lo que se puede hacer en esa pantalla.
export const barra = (titulo, activo, botones = '', volver = '') => `
  <nav class="menu">
    <img src="img/icono-192.png" alt="Team Grizzly" width="112" height="112">
    ${enlaces([...paginas, ...(datos.esDemo ? [] : [...personales, ajustes])], activo)}
    ${datos.esDemo ? `<a href="#/">${salida}Volver</a>` : `<button data-accion="salir">${salida}Salir</button>`}
  </nav>
  <header class="barra">
    ${volver ? botonVolver(volver) : botonMenu()}
    <h1>${texto(titulo)}</h1>
    ${botones}
    ${estadoNube()}
  </header>
  ${pestanas(activo)}`;
