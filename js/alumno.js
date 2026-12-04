// La rutina del alumno y su entrenamiento: las pantallas del celular.
import { acciones, claveSerie, datos, desde } from './almacen.js';
import { deTrabajo, esfuerzoObjetivo, leerNumero, mejora, numero, pedido, sugerirCarga, tiempoEstimado, tipoSerie } from './calculo.js';
import { descansar } from './descanso.js';
import { CREDITOS, miniatura, resumen as musculosDelDia } from './figuras.js';
import { botonMenu, conEsfuerzo, duracion, estadoNube, fechaCorta, icono, indicacion, minutos, nombreSerie, nombreUnidad, pestanas, rango, resultado, texto } from './util.js';

// Qué está abierto en pantalla. Lo registrado vive en el almacén, no aquí.
const abierto = { ejercicio: {}, serie: null, terminando: false };

const faltantes = (dia, p) => {
  const hechas = new Set(datos.series(dia.id, p.id).map((s) => s.numero));
  return Array.from({ length: p.series }, (_, i) => i + 1).filter((n) => !hechas.has(n));
};

// Segundos que lleva la sesión, hasta la última serie o hasta ahora.
const entrenado = (t) => Object.values(t.ejercicios).reduce((a, b) => a + b, 0) / 1000;
const reloj = (t) => minutos(Math.floor(entrenado(t) + desde(t.ultima) / 1000));
setInterval(() => {
  const r = document.getElementById('reloj');
  if (r) r.textContent = reloj(datos.tiempo(r.dataset.dia));
}, 1000);

// ---------- La rutina ----------

const seccionesDe = (dia) => [...new Set(dia.prescripciones.map((p) => p.seccion))];
const tiempoDe = (dia) => duracion(Math.ceil(dia.prescripciones.reduce((t, p) => t + tiempoEstimado(p), 0) / 300) * 300);

// Los días van numerados y sin fecha: el alumno hace el que quiera, cuando pueda.
export function vistaRutina(alumnoId) {
  const { semanas, actual } = datos.rutina(alumnoId);
  const dias = semanas[actual] ?? [];
  const listos = dias.filter((d) => datos.sesion(d.id).terminada).length;
  const toca = dias.find((d) => !datos.sesion(d.id).terminada);
  // Una semana es una carpeta. Tocar la tarjeta muestra el plan y el botón parte de inmediato.
  const carpeta = (semana, titulo) => (semana ? `
    <details class="semana-rutina" data-semana="rutina-${semana[0].bloque}-${semana[0].semana}" ${titulo ? '' : 'open'}>
      <summary>${texto(semana[0].bloque)}, semana ${semana[0].semana} (${semana.length})${titulo ? `<span>${titulo}</span>` : ''}</summary>
      <ol class="dias">${semana.map((d, i) => {
        const { estado } = datos.sesion(d.id);
        if (estado === 'terminada') return `<li><a href="#/dia/${d.id}"><span>Día ${i + 1}. <mark>Listo</mark></span><b>${texto(d.foco)}</b></a></li>`;
        const nombres = [...new Set(d.prescripciones.map((p) => datos.ejercicios[p.ejercicioId].nombre))];
        return `
          <li>
            <a href="#/dia/${d.id}"><span>Día ${i + 1}, ${tiempoDe(d)}</span><b>${texto(d.foco)}</b><span>${nombres.map(texto).join(', ')}</span></a>
            <button class="${d === toca ? 'principal' : 'secundario'}" data-accion="empezar" data-dia="${d.id}">${estado === 'pendiente' ? 'Empezar' : 'Seguir'} rutina</button>
          </li>`;
      }).join('')}</ol>
    </details>` : '');
  return `
    <header class="cabecera">
      ${datos.esDemo ? '<a href="#/" aria-label="Salir"><img src="img/icono-192.png" alt="" width="44" height="44"></a>' : botonMenu()}
      <div>
        <h1>Entrenamiento</h1>
      </div>
      ${dias.length ? `
      <p class="avance"><b>${listos}</b> de ${dias.length}<br>días listos</p>
      <progress max="${dias.length}" value="${listos}" aria-label="Días listos"></progress>` : ''}
    </header>
    <main class="sesion">
      ${estadoNube()}
      ${!dias.length ? '<p>Todavía no tienes rutina. Aparecerá aquí cuando tu entrenador la arme.</p>'
        : toca ? '' : '<p>Completaste todo lo programado. Avísale a tu entrenador para que arme lo que sigue.</p>'}
      ${carpeta(semanas[actual])}
      ${carpeta(semanas[actual + 1], 'Siguiente')}
      ${carpeta(semanas[actual - 1], 'Anterior')}
      ${CREDITOS}
    </main>
    ${pestanas('')}`;
}

// ---------- Un día ----------

const aRutina = (dia) => (datos.esDemo ? `#/alumno/${dia.alumnoId}` : '#/');

export function vistaDia(dia) {
  const sesion = datos.sesion(dia.id);
  const tiempo = datos.tiempo(dia.id);
  const entrenando = !sesion.terminada && datos.entrenando(dia.id);
  // Puede estar haciendo el día completo o solo una parte.
  const todas = seccionesDe(dia);
  const secciones = entrenando && todas.includes(tiempo.seccion) ? [tiempo.seccion] : todas;
  const lista = dia.prescripciones.filter((p) => secciones.includes(p.seccion));
  const total = lista.reduce((n, p) => n + p.series, 0);
  const hechas = lista.reduce((n, p) => n + datos.series(dia.id, p.id).length, 0);
  const actual = abierto.ejercicio[dia.id] ?? lista.find((p) => faltantes(dia, p).length)?.id;

  return `
    <header class="cabecera">
      <a class="volver" href="${aRutina(dia)}" aria-label="Volver a tu rutina">${icono('M15 5l-7 7 7 7')}</a>
      <div>
        <h1>${texto(dia.foco)}</h1>
        <p>${entrenando ? `Llevas <b id="reloj" role="timer" data-dia="${dia.id}">${reloj(tiempo)}</b>`
          : `Día ${datos.numeroDia(dia)}, semana ${dia.semana}`}</p>
      </div>
      <p class="avance"><b>${hechas}</b> de ${total}<br>series</p>
      <progress max="${total}" value="${hechas}" aria-label="Series registradas"></progress>
    </header>
    <main class="sesion">
      ${estadoNube()}
      ${sesion.terminada ? resumen(dia, sesion, hechas, total) : !entrenando ? plan(dia, todas, sesion) : `
        ${secciones.map((s) => `
          <section>
            <h2>${texto(s)}</h2>
            ${lista.filter((p) => p.seccion === s).map((p) => ejercicio(dia, p, p.id === actual)).join('')}
          </section>`).join('')}
        ${secciones === todas ? '' : `<button class="secundario" data-accion="empezar" data-dia="${dia.id}">Ver el día completo</button>`}
        ${cierre(dia, sesion)}`}
    </main>`;
}

// Todo lo del día, antes de empezar o de seguir con lo que falta.
function plan(dia, secciones, sesion) {
  const falta = (s) => dia.prescripciones.some((p) => p.seccion === s && faltantes(dia, p).length);
  return `
    ${musculosDelDia(dia.prescripciones.map((p) => [datos.ejercicios[p.ejercicioId], deTrabajo(p).length]), 'Lo que vas a trabajar',
      `<div><dt>Tiempo</dt><dd>${tiempoDe(dia)}</dd></div>`)}
    ${secciones.map((s) => `
      <section class="plan">
        <h2>${texto(s)}</h2>
        <ol>${dia.prescripciones.filter((p) => p.seccion === s).map((p) => `
          <li>${miniatura(datos.ejercicios[p.ejercicioId])}<span><b>${texto(datos.ejercicios[p.ejercicioId].nombre)}</b>${indicacion(p)}<br>${
            faltantes(dia, p).length ? `Cerca de ${duracion(tiempoEstimado(p))}` : '<mark>Listo</mark>'}</span></li>`).join('')}</ol>
        ${secciones.length > 1 && falta(s) ? `<button class="secundario" data-accion="empezar" data-dia="${dia.id}" data-seccion="${texto(s)}">Hacer solo esta parte</button>` : ''}
      </section>`).join('')}
    <p class="empezar"><button class="principal" data-accion="empezar" data-dia="${dia.id}">${sesion.estado === 'pendiente' ? 'Empezar' : 'Seguir'} entrenamiento</button></p>`;
}

function ejercicio(dia, p, estaAbierto) {
  const id = datos.ejercicioEnUso(dia.id, p);
  const ej = datos.ejercicios[id];
  const hechas = datos.series(dia.id, p.id);
  const pendientes = faltantes(dia, p);
  const detalle = p.tipo === 'principal' ? 'Serie principal' : p.tipo === 'descarga' ? 'Back-off' : '';

  return `
    <article class="ejercicio ${estaAbierto ? 'abierto' : ''} ${pendientes.length ? '' : 'listo'}">
      <button class="titulo" id="ej-${p.id}" data-accion="abrir" data-dia="${dia.id}" data-presc="${p.id}" aria-expanded="${estaAbierto}">
        ${miniatura(ej)}
        <span><b>${texto(ej.nombre)}</b>${detalle ? ` <i>${detalle}</i>` : ''}<br>${indicacion(p)}</span>
        <span class="cuenta">${pendientes.length ? `${hechas.length}/${p.series}` : 'Listo'}</span>
      </button>
      ${estaAbierto ? cuerpo(dia, p, id, ej, hechas, pendientes) : ''}
    </article>`;
}

function cuerpo(dia, p, ejercicioId, ej, hechas, pendientes) {
  const anterior = datos.ultimaVez(dia, ejercicioId, p.tipo);
  const editando = abierto.serie?.startsWith(`${dia.id}|${p.id}|`) ? Number(abierto.serie.split('|')[2]) : null;
  const activa = editando ?? pendientes[0];
  const opciones = datos.ejercicios[p.ejercicioId].alternativas?.filter((o) => !datos.ejercicios[o].archivado);

  return `
    <div class="cuerpo">
      ${p.nota ? `<p class="nota">${texto(p.nota)}</p>` : ''}
      ${p.descanso ? `<p class="anterior">Descansa ${minutos(p.descanso)} entre series.</p>` : ''}
      <p class="anterior">${anterior
        ? `Última vez (${fechaCorta(anterior.fecha)}): ${anterior.series.map((s) => `<b>${conEsfuerzo(s, p.unidad)}</b>`).join(' / ')}`
        : 'Primera vez que registras este ejercicio.'}</p>
      <ol class="series">
        ${Array.from({ length: p.series }, (_, i) => i + 1).map((n) => {
          const s = hechas.find((x) => x.numero === n);
          if (n === activa) return `<li class="activa">${formulario(dia, p, n, ejercicioId, ej, hechas, anterior, s)}</li>`;
          if (s) return `
            <li><button class="hecha" data-accion="editar" data-clave="${claveSerie(dia.id, p.id, n)}">
              <span>${nombreSerie(p, n)}</span> <b>${resultado(s, p.unidad)}</b>
              <span>${s.esfuerzo === null ? '' : `${s.escala.toUpperCase()} ${numero(s.esfuerzo)}`}</span> <u>Corregir</u>
            </button></li>`;
          return `<li class="espera">${nombreSerie(p, n)}</li>`;
        }).join('')}
      </ol>
      ${opciones?.length && pendientes.length ? `
        <label class="cambio">¿No está disponible? Cambiar por
          <select data-accion="cambiar" data-dia="${dia.id}" data-presc="${p.id}">
            ${[p.ejercicioId, ...opciones].map((o) => `<option value="${o}" ${o === ejercicioId ? 'selected' : ''}>${texto(datos.ejercicios[o].nombre)}</option>`).join('')}
          </select>
        </label>` : ''}
    </div>`;
}

function formulario(dia, p, n, ejercicioId, ej, hechas, anterior, guardada) {
  const clave = claveSerie(dia.id, p.id, n);
  const tipo = tipoSerie(p, n);
  const calienta = tipo === 'W';
  if (calienta) anterior = datos.ultimaVez(dia, ejercicioId, 'calentamiento');
  const sugerencia = sugerirCarga({
    prescripcion: p, numero: n, paso: ej.paso,
    principalHoy: p.principalId && datos.series(dia.id, p.principalId).findLast((s) => s.tipo !== 'calentamiento'),
    maximoPrevio: datos.maximoPrevio(dia.alumnoId, ejercicioId, dia),
    anteriores: anterior?.series || [],
    hechasHoy: hechas.filter((s) => s.ejercicioId === ejercicioId && s.numero < n && s.tipo !== 'calentamiento'),
  });
  const { reps: pedidas } = pedido(p, n);
  const borrador = datos.borrador(clave);
  const kg = borrador.kg ?? guardada?.kg ?? sugerencia.kg ?? (ej.medida ? 0 : '');
  const previa = anterior?.series.find((s) => s.numero === n);
  const reps = borrador.reps ?? guardada?.reps ?? (pedidas[0] === pedidas[1] ? pedidas[0] : previa?.reps ?? pedidas[0]);
  const objetivo = esfuerzoObjetivo(p, n);
  const escala = p.escala.toUpperCase();
  const niveles = p.escala === 'rir' ? [0, 1, 2, 3, 4]
    : objetivo !== null && objetivo < 6 ? [3, 4, 5, 6, 6.5, 7, 7.5, 8, 9, 10]
      : [5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
  const comun = `data-clave="${clave}"`;
  const campo = (nombre, valor, etiqueta, paso) => `
    <div class="campo">
      <button id="menos-${nombre}" data-accion="ajustar" ${comun} data-campo="${nombre}" data-paso="-${paso}" aria-label="Bajar ${etiqueta}">−</button>
      <label><input data-accion="escribir" ${comun} data-campo="${nombre}" id="${nombre}" inputmode="decimal" autocomplete="off" value="${valor === '' ? '' : numero(valor)}"> ${etiqueta}</label>
      <button id="mas-${nombre}" data-accion="ajustar" ${comun} data-campo="${nombre}" data-paso="${paso}" aria-label="Subir ${etiqueta}">+</button>
    </div>`;

  return `
    <h3 id="serie-activa" tabindex="-1">${nombreSerie(p, n)}: ${rango(pedidas)} ${nombreUnidad(p.unidad, pedidas[1])}${objetivo !== null && tipo !== 'F' ? ` a ${escala} ${numero(objetivo)}` : ''}</h3>
    ${p.unidad === 'min' && !kg ? '' : campo('kg', kg, 'kg', ej.paso)}
    ${campo('reps', reps, nombreUnidad(p.unidad), p.unidad === 'seg' ? 5 : 1)}
    ${sugerencia.motivo && sugerencia.kg !== 0 && !guardada ? `<p class="motivo">${sugerencia.kg ? `Sugerido: ${numero(sugerencia.kg)} kg. ` : ''}${sugerencia.motivo}</p>` : ''}
    ${calienta ? `<button class="principal" data-accion="guardar" ${comun}>Guardar</button>` : `
    <fieldset class="niveles ${p.escala}">
      <legend>${p.escala === 'rpe' ? '¿Qué RPE fue?' : p.unidad === 'reps' ? '¿Cuántas reps te quedaban?' : '¿Cuánto te quedaba? 0 es nada.'} Al tocar se guarda.</legend>
      ${niveles.map((v) => `
        <button data-accion="guardar" ${comun} data-esfuerzo="${v}" ${v === objetivo ? 'class="objetivo"' : ''}
          aria-label="Guardar con ${escala} ${numero(v)}${v === objetivo ? ', el objetivo' : ''}">${numero(v)}${p.escala === 'rir' && v === 4 ? '+' : ''}</button>`).join('')}
    </fieldset>`}
    ${guardada ? `<p class="edicion"><button class="enlace" data-accion="dejar" ${comun}>Dejar como estaba</button>
      <button class="enlace" data-accion="borrar" ${comun}>Borrar serie</button></p>` : ''}`;
}

function cierre(dia, sesion) {
  const faltan = dia.prescripciones.reduce((n, p) => n + faltantes(dia, p).length, 0);
  return `
    <section class="cierre">
      <label>Nota para tu entrenador
        <textarea id="nota" rows="2" data-accion="anotar" data-dia="${dia.id}" placeholder="Molestias, sensaciones, dudas">${texto(sesion.nota)}</textarea>
      </label>
      ${abierto.terminando && faltan ? `
        <p>Te ${faltan === 1 ? 'falta 1 serie' : `faltan ${faltan} series`} de este día. Lo que registraste ya está guardado.</p>
        <button class="principal" data-accion="terminar" data-dia="${dia.id}" data-faltan="0">Terminar igual</button>
        <button class="secundario" data-accion="pausar" data-dia="${dia.id}">Hacer el resto otro día</button>
        <button class="enlace" data-accion="seguir">Seguir entrenando</button>`
      : `<button class="principal" data-accion="terminar" data-dia="${dia.id}" data-faltan="${faltan}">Terminar sesión</button>`}
    </section>`;
}

function avance(dia, p, series) {
  const m = series.length && mejora(series, datos.ultimaVez(dia, series[0].ejercicioId, p.tipo)?.series ?? []);
  if (!m) return '';
  return `<mark>${m.kg ? `${numero(m.kg)} kg` : `${m.reps} ${nombreUnidad(p.unidad, m.reps)}`} más que la última vez</mark>`;
}

function resumen(dia, sesion, hechas, total) {
  const tiempo = datos.tiempo(dia.id);
  const semana = datos.semanaDe(dia);
  return `
    <section class="fin">
      <h2>Sesión terminada</h2>
      <p>Registraste ${hechas} de ${total} series${tiempo && hechas ? ` en ${duracion(entrenado(tiempo))}` : ''}. Tu entrenador ya puede revisarla.</p>
      <p>Llevas <b>${semana.filter((d) => datos.sesion(d.id).terminada).length} de ${semana.length}</b> días de la semana ${dia.semana}.</p>
      <ul>
        ${dia.prescripciones.map((p) => {
          const series = datos.series(dia.id, p.id);
          const ej = datos.ejercicios[series[0]?.ejercicioId || p.ejercicioId];
          return `<li>${miniatura(ej)}<span>${texto(ej.nombre)} <b>${series.map((s) => resultado(s, p.unidad)).join(' / ') || 'Sin registrar'}</b>
            ${tiempo?.ejercicios[p.id] ? `${duracion(tiempo.ejercicios[p.id] / 1000)}.` : ''} ${avance(dia, p, series)}</span></li>`;
        }).join('')}
      </ul>
      ${sesion.nota ? `<p class="nota">${texto(sesion.nota)}</p>` : ''}
      <a class="principal" href="${aRutina(dia)}">Volver a tu rutina</a>
      <button class="enlace" data-accion="reabrir" data-dia="${dia.id}">Volver a abrir para corregir</button>
    </section>`;
}

// Lee lo que está escrito en el formulario visible.
const valorDe = (campo) => leerNumero(document.getElementById(campo).value);

export const accionesAlumno = {
  empezar({ dia, seccion }) {
    delete abierto.ejercicio[dia];
    abierto.terminando = false;
    location.hash = `#/dia/${dia}`;
    setTimeout(() => scrollTo(0, 0));
    return acciones.empezar(dia, seccion);
  },
  pausar({ dia }) {
    abierto.terminando = false;
    location.hash = aRutina(datos.dia(dia));
    return acciones.pausar(dia) && { aviso: 'Quedó a medias. Síguelo cuando quieras.' };
  },
  abrir({ dia, presc }, boton) {
    const estaba = boton.getAttribute('aria-expanded') === 'true';
    abierto.ejercicio[dia] = estaba ? '' : presc;
    abierto.serie = null;
  },
  escribir({ clave, campo }, entrada) {
    const valor = leerNumero(entrada.value);
    entrada.setAttribute('aria-invalid', valor === null);
    return valor === null ? true : acciones.guardarBorrador(clave, { [campo]: valor });
  },
  ajustar({ clave, campo, paso }) {
    return acciones.guardarBorrador(clave, { [campo]: Math.max(0, (valorDe(campo) ?? 0) + Number(paso)) });
  },
  guardar({ clave, esfuerzo }) {
    const kg = document.getElementById('kg') ? valorDe('kg') : 0; // el cardio no lleva peso
    const reps = valorDe('reps');
    if (kg === null) return 'Escribe el peso en kilos. Si fue sin peso, pon 0.';
    if (!Number.isInteger(reps)) return 'Escribe las repeticiones o el tiempo con un número entero.';
    const [diaId, prescripcionId, n] = clave.split('|');
    const p = datos.dia(diaId).prescripciones.find((x) => x.id === prescripcionId);
    const ok = acciones.guardarSerie({
      diaId, prescripcionId, numero: Number(n), kg, reps, esfuerzo: esfuerzo ? Number(esfuerzo) : null,
      escala: p.escala, tipo: tipoSerie(p, Number(n)) === 'W' ? 'calentamiento' : p.tipo,
      // Al corregir una serie se mantiene el ejercicio con que se hizo.
      ejercicioId: datos.series(diaId, p.id).find((s) => s.numero === Number(n))?.ejercicioId ?? datos.ejercicioEnUso(diaId, p),
    });
    if (p.descanso && !abierto.serie) descansar(p.descanso);
    abierto.serie = null;
    abierto.terminando = false;
    // Al completar un ejercicio se abre solo el siguiente pendiente.
    if (!faltantes(datos.dia(diaId), p).length) delete abierto.ejercicio[diaId];
    return ok;
  },
  editar({ clave }) { abierto.serie = clave; },
  dejar({ clave }) {
    abierto.serie = null;
    return acciones.borrarBorrador(clave);
  },
  borrar({ clave }) {
    abierto.serie = null;
    return acciones.borrarSerie(clave);
  },
  cambiar({ dia, presc }, lista) { return acciones.cambiarEjercicio(dia, presc, lista.value); },
  anotar({ dia }, area) { return acciones.guardarSesion(dia, { nota: area.value }); },
  terminar({ dia, faltan }) {
    if (Number(faltan)) {
      abierto.terminando = true;
      return true;
    }
    abierto.terminando = false;
    return acciones.guardarSesion(dia, { terminada: true, revisada: false });
  },
  seguir() { abierto.terminando = false; },
  reabrir({ dia }) { return acciones.empezar(dia) && acciones.guardarSesion(dia, { terminada: false, revisada: false }); },
};
