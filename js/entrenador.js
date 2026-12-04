// Revisión de sesiones: la pantalla del computador.
import { acciones, datos } from './almacen.js';
import { deTrabajo, desvios, dobleProgresion, mejorMaximo, numero } from './calculo.js';
import { avisoRespaldo } from './respaldo.js';
import { estadoDia } from './fichas.js';
import { miniatura, resumen } from './figuras.js';
import { barra, conEsfuerzo, fechaCompleta, fechaCorta, indicacion, indicacionSerie, marcaSerie, minutos, texto } from './util.js';

const programadas = (dia) => dia.prescripciones.reduce((n, p) => n + p.series, 0);
const conDesvio = (dia) =>
  dia.prescripciones.flatMap((p) => datos.series(dia.id, p.id).filter((s) => desvios(p, s).length)).length;

export function vistaEntrenador(diaId) {
  const dia = datos.dia(diaId);
  return dia ? detalle(dia) : panel();
}

function panel() {
  const todas = datos.alumnos.flatMap((alumno) => datos.diasDe(alumno.id).map((dia) => ({ alumno, dia, sesion: datos.sesion(dia.id) })))
    .sort((a, b) => (b.sesion.inicio ?? 0) - (a.sesion.inicio ?? 0));
  const terminadas = todas.filter(({ sesion }) => sesion.terminada);
  return `
    ${barra('Sesiones', 'entrenador')}
    <main class="panel">
      ${avisoRespaldo()}
      ${lista('Para revisar', terminadas.filter(({ sesion }) => !sesion.revisada), 'Nada pendiente de revisar.')}
      ${lista('A medias', todas.filter(({ sesion }) => sesion.estado === 'en curso').slice(0, 10))}
      ${datos.alumnos.length ? `<section><h2>Lo que sigue</h2><ul class="filas">${datos.alumnos.map(siguiente).join('')}</ul></section>` : ''}
      ${lista('Últimas revisadas', terminadas.filter(({ sesion }) => sesion.revisada).slice(0, 10))}
    </main>`;
}

const nombreDia = (dia) => `Día ${datos.numeroDia(dia)}: ${texto(dia.foco)}`;

// El próximo día de un alumno. Como nadie tiene fechas, sirve para ver quién se está quedando sin rutina.
function siguiente(alumno) {
  const { semanas, actual } = datos.rutina(alumno.id);
  const dia = semanas.slice(actual).flat().find((d) => datos.sesion(d.id).estado === 'pendiente');
  const ultimo = datos.entrenados(alumno.id).find(({ id }) => datos.series(id).length);
  return `
    <li><a href="#/${dia ? `entrenador/${dia.id}` : `ficha/${alumno.id}`}"><span class="mini">${texto(alumno.nombre[0])}</span>
      <b>${texto(alumno.nombre)}</b>
      <span>${dia ? nombreDia(dia) : '<mark>Sin días pendientes</mark>'}</span>
      <span>${dia ? `${texto(dia.bloque)}, semana ${dia.semana}` : ''}</span>
      <span>${ultimo ? `Último entrenamiento: ${fechaCorta(ultimo.fecha)}` : 'Todavía no entrena'}</span></a></li>`;
}

function lista(titulo, filas, siVacia) {
  if (!filas.length && !siVacia) return '';
  return `
    <section>
      <h2>${titulo}</h2>
      ${filas.length ? `<ul class="filas">${filas.map(({ alumno, dia, sesion }) => {
        const n = conDesvio(dia);
        return `
          <li><a href="#/entrenador/${dia.id}"><span class="mini">${texto(alumno.nombre[0])}</span>
            <b>${texto(alumno.nombre)}</b>
            <span>${nombreDia(dia)}${sesion.inicio ? `, ${fechaCorta(sesion.inicio)}` : ''}</span>
            <span>${datos.series(dia.id).length} de ${programadas(dia)} series</span>
            <span>${n ? `<mark>${n} ${n === 1 ? 'serie distinta' : 'series distintas'} al plan</mark>` : ''}
              ${sesion.nota ? `«${texto(sesion.nota)}»` : ''}</span>
          </a></li>`;
      }).join('')}</ul>` : `<p>${siVacia}</p>`}
    </section>`;
}

function detalle(dia) {
  const alumno = datos.alumno(dia.alumnoId);
  const sesion = datos.sesion(dia.id);
  const boton = sesion.estado === 'pendiente' ? `<a class="principal" href="#/editar/${dia.id}">Editar día</a>`
    : sesion.estado === 'terminada' && !sesion.revisada ? `<button class="principal" data-accion="revisar" data-dia="${dia.id}">Marcar como revisada</button>` : '';
  return `
    ${barra(`${alumno.nombre}: ${dia.foco}`, 'entrenador', boton)}
    <main class="panel dos">
      <div class="columna">
        <p>${texto(dia.bloque)}, semana ${dia.semana}, día ${datos.numeroDia(dia)}. ${estadoDia(dia)}. <a href="#/ficha/${alumno.id}">Ver sus semanas</a></p>
        ${sesion.nota ? `<section><h2>Nota de ${texto(alumno.nombre.split(' ')[0])}</h2><p class="comentario">${texto(sesion.nota)}</p></section>` : ''}
        ${dia.prescripciones.map((p) => ejercicio(dia, p, sesion)).join('')}
      </div>
      <aside class="lado">
        ${resumen(dia.prescripciones.map((p) => [datos.ejercicios[p.ejercicioId], deTrabajo(p).length]))}
        <section>
          <h2>Series de toda la semana</h2>
          <table class="volumen">
            <thead><tr><th>Grupo</th><th>Plan</th><th>Hechas</th></tr></thead>
            <tbody>${volumen(dia).map(([grupo, v]) => `<tr><th>${texto(grupo)}</th><td>${v.plan}</td><td>${v.hechas}</td></tr>`).join('')}</tbody>
          </table>
          <p>Cada serie cuenta solo para el grupo principal del ejercicio.</p>
        </section>
      </aside>
    </main>`;
}

function ejercicio(dia, p, sesion) {
  const series = datos.series(dia.id, p.id);
  const usado = series.at(-1)?.ejercicioId ?? datos.ejercicioEnUso(dia.id, p);
  const antes = datos.ultimaVez(dia, usado, p.tipo);
  const ej = datos.ejercicios[p.ejercicioId];
  const anterior = (n) => antes?.series.find((s) => s.numero === n);
  const hecha = (n) => {
    const s = series.find((x) => x.numero === n);
    if (!s) return sesion.terminada ? '<mark>Sin registrar</mark>' : '';
    const avisos = desvios(p, s);
    return `<b>${conEsfuerzo(s, p.unidad)}</b>${avisos.length ? ` <mark>${avisos.join(', ')}</mark>` : ''}`;
  };
  return `
    <section class="tarjeta">
      <header>${miniatura(ej)}<div><h2>${texto(ej.nombre)}${p.tipo === 'descarga' ? ', back-off' : ''}</h2>
        <p>${indicacion(p)}${p.descanso ? `. Descanso ${minutos(p.descanso)}` : ''}</p></div></header>
      ${p.nota ? `<p class="nota">${texto(p.nota)}</p>` : ''}
      ${sesion.estado === 'pendiente'
        ? (antes ? `<p>Última vez (${fechaCorta(antes.fecha)}): ${antes.series.map((s) => conEsfuerzo(s, p.unidad)).join(' / ')}</p>` : '')
        : `<table>
            <thead><tr><th>Serie</th><th>Programado</th><th>Hecho</th><th>${antes ? `Última vez, ${fechaCorta(antes.fecha)}` : ''}</th></tr></thead>
            <tbody>${Array.from({ length: p.series }, (_, i) => i + 1).map((n) => `
              <tr><th>${marcaSerie(p, n)}</th><td>${indicacionSerie(p, n)}</td><td>${hecha(n)}</td><td>${anterior(n) ? conEsfuerzo(anterior(n), p.unidad) : ''}</td></tr>`).join('')}</tbody>
          </table>
          ${lectura(dia, p, series, usado)}`}
    </section>`;
}

function lectura(dia, p, series, usado) {
  if (!series.length) return '';
  const frases = [];
  if (usado !== p.ejercicioId) frases.push(`Cambió a ${texto(datos.ejercicios[usado].nombre.toLowerCase())}.`);
  if (p.escala === 'rpe' && p.tipo !== 'descarga') {
    const hoy = mejorMaximo(series);
    const previo = datos.maximoPrevio(dia.alumnoId, usado, dia);
    const probado = datos.marcas(dia.alumnoId).find((m) => m.ejercicioId === usado);
    if (hoy) frases.push(`Máximo estimado: ${Math.round(hoy)} kg${previo ? ` (antes ${Math.round(previo)})` : ''}.`);
    if (probado) frases.push(`1RM probado: ${numero(probado.kg)} kg (${fechaCompleta(probado.fecha)}).`);
  }
  const progreso = dobleProgresion(p, series);
  if (progreso) {
    frases.push(progreso.subir
      ? `Las ${progreso.total} series llegaron a ${progreso.tope} reps: puede subir la carga.`
      : `${progreso.enTope} de ${progreso.total} series en ${progreso.tope} reps: mantener la carga.`);
  }
  return frases.map((f) => `<p>${f}</p>`).join('');
}

function volumen(dia) {
  const grupos = new Map();
  const de = (ejercicioId) => {
    const { grupo } = datos.ejercicios[ejercicioId];
    if (!grupos.has(grupo)) grupos.set(grupo, { plan: 0, hechas: 0 });
    return grupos.get(grupo);
  };
  for (const d of datos.semanaDe(dia)) {
    for (const p of d.prescripciones) de(p.ejercicioId).plan += deTrabajo(p).length;
    for (const s of datos.series(d.id)) if (s.reps > 0 && s.tipo !== 'calentamiento') de(s.ejercicioId).hechas += 1;
  }
  return [...grupos];
}

export const accionesEntrenador = {
  revisar: ({ dia }) => acciones.marcarRevisada(dia),
};
