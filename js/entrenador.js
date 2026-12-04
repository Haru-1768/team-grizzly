// El inicio del entrenador, con la pizarra del equipo, y la revisión de una sesión.
import { acciones, datos } from './almacen.js';
import { deTrabajo, desvios, dobleProgresion, mejorMaximo, numero } from './calculo.js';
import { avisoRespaldo } from './respaldo.js';
import { estadoDia } from './fichas.js';
import { miniatura, resumen } from './figuras.js';
import { cifras, entreno, tarjeta } from './progreso.js';
import { avatar, barra, conEsfuerzo, diaSemana, dias, fechaCompleta, fechaCorta, fechaLarga, indicacion, indicacionSerie, isoLocal, llama, marcaSerie, minutos, texto } from './util.js';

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
    ${barra('Tu equipo', 'entrenador')}
    <main class="panel">
      ${datos.alumnos.length ? pizarra() : '<section><p>Todavía no hay alumnos.</p><p><a class="principal" href="#/alumnos">Invitar al primero</a></p></section>'}
      ${porRevisar(terminadas.filter(({ sesion }) => !sesion.revisada))}
      ${lista('A medias', todas.filter(({ sesion }) => sesion.estado === 'en curso').slice(0, 10))}
      ${lista('Últimas revisadas', terminadas.filter(({ sesion }) => sesion.revisada).slice(0, 10))}
      ${avisoRespaldo()}
    </main>`;
}

// ---------- La pizarra ----------

const LUGARES = { terminada: 'Por revisar', 'en curso': 'A medias', revisada: 'Revisado' };
const lugar = (sesion) => (sesion.revisada ? 'revisada' : sesion.estado);

// Las últimas dos semanas: quién entrenó, qué falta revisar y a quién se le acaba la rutina.
function pizarra() {
  const hoy = new Date();
  const fechas = Array.from({ length: 14 }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 13 + i));
  return `
    <section class="pizarra">
      <header><h2>Últimos días</h2><p>${Object.entries(LUGARES).map(([clase, t]) => `<span><i class="${clase.replace(' ', '-')}"></i>${t}</span>`).join('')}</p></header>
      <table>
        <thead><tr><th>Alumno</th>${fechas.map((f) => `<th ${f.getDate() === hoy.getDate() ? 'aria-current="date"' : ''}>${'LMMJVSD'[diaSemana(f)]}<b>${f.getDate()}</b></th>`).join('')}<th>Le queda</th></tr></thead>
        <tbody>${datos.alumnos.map((a) => enPizarra(a, fechas)).join('')}</tbody>
      </table>
    </section>`;
}

function enPizarra(alumno, fechas) {
  const { semanas, actual } = datos.rutina(alumno.id);
  const quedan = semanas.slice(actual).flat().filter((d) => datos.sesion(d.id).estado === 'pendiente');
  const hechos = new Map(datos.entrenados(alumno.id).filter(({ id, fecha }) => fecha >= fechas[0] && datos.series(id).length).reverse().map(({ id, fecha }) => [isoLocal(fecha), id]));
  const racha = datos.personal.alumnos[alumno.id]?.racha;
  return `
    <tr>
      <th><a class="persona" href="#/ficha/${alumno.id}">${avatar(alumno.nombre)}<span><b>${texto(alumno.nombre)}</b>${
        quedan.length ? `Sigue ${texto(quedan[0].foco)}` : 'Sin días pendientes'}</span>${racha ? `<span class="racha" title="${dias(racha)} de racha">${llama(racha)}${racha}</span>` : ''}</a></th>
      ${fechas.map((f) => {
        const id = hechos.get(isoLocal(f));
        if (!id) return '<td><i></i></td>';
        const clase = lugar(datos.sesion(id));
        return `<td><a class="${clase.replace(' ', '-')}" href="#/entrenador/${id}" aria-label="${fechaLarga(f)}: ${texto(datos.dia(id).foco)}, ${LUGARES[clase].toLowerCase()}" title="${texto(datos.dia(id).foco)}">${datos.series(id).length}</a></td>`;
      }).join('')}
      <td>${quedan.length ? dias(quedan.length) : '<mark>Nada</mark>'}</td>
    </tr>`;
}

function porRevisar(filas) {
  const [primeras, resto] = [filas.slice(0, 6), filas.slice(6)];
  return `
    <section class="entrenos">
      <h2>Para revisar${filas.length ? ` <span class="nuevas">${filas.length}</span>` : ''}</h2>
      ${filas.length ? `<ol>${primeras.map(({ alumno, dia, sesion }) => tarjeta(entreno({ id: dia.id, fecha: sesion.inicio ?? new Date() }), alumno, faltaron(dia) + detalles(dia, sesion))).join('')}</ol>` : '<p>Estás al día. Cuando un alumno termine un entrenamiento, aparece aquí.</p>'}
      ${resto.length ? `<details data-semana="por-revisar"><summary>Ver ${resto.length} más</summary>${lista('', resto)}</details>` : ''}
    </section>`;
}

function faltaron(dia) {
  const n = programadas(dia) - datos.series(dia.id).length;
  return n > 0 ? `<span>${n === 1 ? 'Le faltó 1 serie' : `Le faltaron ${n} series`}</span>` : '';
}

// Lo que conviene mirar de una sesión antes de abrirla.
function detalles(dia, sesion) {
  const n = conDesvio(dia);
  return [
    n && `<mark>${n} ${n === 1 ? 'serie distinta' : 'series distintas'} al plan</mark>`,
    sesion.nota && `<span>«${texto(sesion.nota)}»</span>`,
  ].filter(Boolean).join('');
}

function lista(titulo, filas) {
  if (!filas.length) return '';
  return `
    <section>
      ${titulo ? `<h2>${titulo}</h2>` : ''}
      <ul class="filas">${filas.map(({ alumno, dia, sesion }) => `
        <li><a href="#/entrenador/${dia.id}">${avatar(alumno.nombre)}
          <b>${texto(alumno.nombre)}</b>
          <span>Día ${datos.numeroDia(dia)}: ${texto(dia.foco)}${sesion.inicio ? `, ${fechaCorta(sesion.inicio)}` : ''}</span>
          <span>${datos.series(dia.id).length} de ${programadas(dia)} series</span>
          <span>${detalles(dia, sesion)}</span>
        </a></li>`).join('')}</ul>
    </section>`;
}

// ---------- Una sesión ----------

function detalle(dia) {
  const alumno = datos.alumno(dia.alumnoId);
  const sesion = datos.sesion(dia.id);
  const boton = sesion.estado === 'pendiente' ? `<a class="principal" href="#/editar/${dia.id}">Editar día</a>`
    : sesion.estado === 'terminada' && !sesion.revisada ? `<button class="principal" data-accion="revisar" data-dia="${dia.id}">Marcar como revisada</button>` : '';
  return `
    ${barra(dia.foco, 'entrenador', boton, 'entrenador')}
    <main class="panel dos">
      <div class="columna">
        <section class="de-quien">
          <a class="persona" href="#/ficha/${alumno.id}">${avatar(alumno.nombre)}<span><b>${texto(alumno.nombre)}</b>${texto(dia.bloque)}, semana ${dia.semana}, día ${datos.numeroDia(dia)}. ${estadoDia(dia)}</span></a>
          ${sesion.estado === 'pendiente' ? '' : cifras(entreno({ id: dia.id, fecha: sesion.inicio }))}
        </section>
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
