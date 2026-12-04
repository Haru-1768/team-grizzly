// «Mi entrenamiento de hoy»: la pantalla del celular.
import { acciones, claveSerie, datos, desde } from './almacen.js';
import { deTrabajo, esfuerzoObjetivo, leerNumero, mejora, numero, pedido, sugerirCarga, tiempoEstimado, tipoSerie } from './calculo.js';
import { descansar } from './descanso.js';
import { CREDITOS, miniatura, resumen as musculosDelDia } from './figuras.js';
import { conEsfuerzo, duracion, estadoNube, fechaCorta, fechaLarga, indicacion, minutos, nombreSerie, rango, resultado, texto } from './util.js';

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

export function vistaAlumno(alumnoId, diaId) {
  const dia = diaId ? datos.dia(diaId) : datos.hoy(alumnoId);
  if (!dia) {
    return `
      <main class="sesion">
        ${estadoNube()}
        <section><h1>Hoy no tienes entrenamiento</h1></section>
        ${otrosDias(alumnoId)}
      </main>`;
  }
  const total = dia.prescripciones.reduce((n, p) => n + p.series, 0);
  const hechas = datos.series(dia.id).length;
  const sesion = datos.sesion(dia.id);
  const secciones = [...new Set(dia.prescripciones.map((p) => p.seccion))];
  const tiempo = datos.tiempo(dia.id);
  const actual = abierto.ejercicio[dia.id] ?? dia.prescripciones.find((p) => faltantes(dia, p).length)?.id;

  return `
    <header class="cabecera">
      <a href="#/" aria-label="Salir"><img src="img/icono-192.png" alt="" width="44" height="44"></a>
      <div>
        <h1>${texto(dia.foco)}</h1>
        <p>${tiempo && sesion.estado !== 'terminada' ? `Llevas <b id="reloj" role="timer" data-dia="${dia.id}">${reloj(tiempo)}</b>`
          : `${fechaLarga(dia.fecha)}, semana ${dia.semana}`}</p>
      </div>
      <p class="avance"><b>${hechas}</b> de ${total}<br>series</p>
      <progress max="${total}" value="${hechas}" aria-label="Series registradas"></progress>
    </header>
    <main class="sesion">
      ${estadoNube()}
      ${sesion.estado === 'terminada' ? resumen(dia, sesion, hechas, total) : sesion.estado === 'pendiente' && !tiempo ? rutina(dia, secciones) : `
        ${secciones.map((s) => `
          <section>
            <h2>${texto(s)}</h2>
            ${dia.prescripciones.filter((p) => p.seccion === s).map((p) => ejercicio(dia, p, p.id === actual)).join('')}
          </section>`).join('')}
        ${cierre(dia, sesion, total - hechas)}`}
      ${otrosDias(alumnoId, dia.id)}
    </main>`;
}

// Todo lo del día, antes de empezar.
function rutina(dia, secciones) {
  const total = dia.prescripciones.reduce((t, p) => t + tiempoEstimado(p), 0);
  return `
    ${musculosDelDia(dia.prescripciones.map((p) => [datos.ejercicios[p.ejercicioId], deTrabajo(p).length]), 'Lo que vas a trabajar',
      `<div><dt>Tiempo</dt><dd>${duracion(Math.ceil(total / 300) * 300)}</dd></div>`)}
    ${secciones.map((s) => `
      <section class="plan">
        <h2>${texto(s)}</h2>
        <ol>${dia.prescripciones.filter((p) => p.seccion === s).map((p) => `
          <li>${miniatura(datos.ejercicios[p.ejercicioId])}<span><b>${texto(datos.ejercicios[p.ejercicioId].nombre)}</b>${indicacion(p)}<br>Cerca de ${duracion(tiempoEstimado(p))}</span></li>`).join('')}</ol>
      </section>`).join('')}
    <p class="empezar"><button class="principal" data-accion="empezar" data-dia="${dia.id}">Empezar entrenamiento</button></p>`;
}

// Por si se entrena en un día distinto al programado.
function otrosDias(alumnoId, actual) {
  const semana = 7 * 24 * 3600 * 1000;
  const dias = datos.diasDe(alumnoId).filter((d) => d.id !== actual && Math.abs(d.fecha - Date.now()) < semana);
  const estados = { terminada: 'Terminada', 'en curso': 'A medias', pendiente: '' };
  return `
    <section class="otros">
      ${dias.length ? `<h2>Otros días</h2><ul>${dias.map((d) => `
        <li><a href="#/dia/${d.id}"><b>${texto(d.foco)}</b> ${fechaLarga(d.fecha)} <span>${estados[datos.sesion(d.id).estado]}</span></a></li>`).join('')}</ul>` : ''}
      ${datos.esDemo ? '' : '<a class="enlace" href="#/datos">Mis datos</a><button class="enlace" data-accion="salir">Cerrar sesión</button>'}
      ${CREDITOS}
    </section>`;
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
    maximoPrevio: datos.maximoPrevio(dia, ejercicioId),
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
    <h3 id="serie-activa" tabindex="-1">${nombreSerie(p, n)}: ${rango(pedidas)} ${p.unidad === 'seg' ? 'segundos' : pedidas[1] === 1 ? 'rep' : 'reps'}${objetivo !== null && tipo !== 'F' ? ` a ${escala} ${numero(objetivo)}` : ''}</h3>
    ${campo('kg', kg, 'kg', ej.paso)}
    ${campo('reps', reps, p.unidad === 'seg' ? 'segundos' : 'reps', p.unidad === 'seg' ? 5 : 1)}
    ${sugerencia.motivo && sugerencia.kg !== 0 && !guardada ? `<p class="motivo">${sugerencia.kg ? `Sugerido: ${numero(sugerencia.kg)} kg. ` : ''}${sugerencia.motivo}</p>` : ''}
    ${calienta ? `<button class="principal" data-accion="guardar" ${comun}>Guardar</button>` : `
    <fieldset class="niveles ${p.escala}">
      <legend>${p.escala === 'rpe' ? '¿Qué RPE fue?' : p.unidad === 'seg' ? '¿Cuánto te quedaba? 0 es nada.' : '¿Cuántas reps te quedaban?'} Al tocar se guarda.</legend>
      ${niveles.map((v) => `
        <button data-accion="guardar" ${comun} data-esfuerzo="${v}" ${v === objetivo ? 'class="objetivo"' : ''}
          aria-label="Guardar con ${escala} ${numero(v)}${v === objetivo ? ', el objetivo' : ''}">${numero(v)}${p.escala === 'rir' && v === 4 ? '+' : ''}</button>`).join('')}
    </fieldset>`}
    ${guardada ? `<p class="edicion"><button class="enlace" data-accion="dejar" ${comun}>Dejar como estaba</button>
      <button class="enlace" data-accion="borrar" ${comun}>Borrar serie</button></p>` : ''}`;
}

function cierre(dia, sesion, faltan) {
  return `
    <section class="cierre">
      <label>Nota para tu entrenador
        <textarea id="nota" rows="2" data-accion="anotar" data-dia="${dia.id}" placeholder="Molestias, sensaciones, dudas">${texto(sesion.nota)}</textarea>
      </label>
      ${abierto.terminando && faltan ? `
        <p>Te faltan ${faltan} ${faltan === 1 ? 'serie' : 'series'}. Lo que registraste ya está guardado.</p>
        <button class="principal" data-accion="terminar" data-dia="${dia.id}" data-faltan="0">Terminar igual</button>
        <button class="enlace" data-accion="seguir">Seguir entrenando</button>`
      : `<button class="principal" data-accion="terminar" data-dia="${dia.id}" data-faltan="${faltan}">Terminar sesión</button>`}
    </section>`;
}

function avance(dia, p, series) {
  const m = series.length && mejora(series, datos.ultimaVez(dia, series[0].ejercicioId, p.tipo)?.series ?? []);
  if (!m) return '';
  return `<mark>${m.kg ? `${numero(m.kg)} kg` : `${m.reps} ${p.unidad === 'seg' ? 's' : m.reps === 1 ? 'rep' : 'reps'}`} más que la última vez</mark>`;
}

function resumen(dia, sesion, hechas, total) {
  const tiempo = datos.tiempo(dia.id);
  const semana = datos.diasDe(dia.alumnoId).filter((d) => d.bloque === dia.bloque && d.semana === dia.semana);
  return `
    <section class="fin">
      <h2>Sesión terminada</h2>
      <p>Registraste ${hechas} de ${total} series${tiempo && hechas ? ` en ${duracion(entrenado(tiempo))}` : ''}. Tu entrenador ya puede revisarla.</p>
      <p>Esta semana llevas <b>${semana.filter((d) => datos.sesion(d.id).terminada).length} de ${semana.length}</b> entrenamientos.</p>
      <ul>
        ${dia.prescripciones.map((p) => {
          const series = datos.series(dia.id, p.id);
          const ej = datos.ejercicios[series[0]?.ejercicioId || p.ejercicioId];
          return `<li>${miniatura(ej)}<span>${texto(ej.nombre)} <b>${series.map((s) => resultado(s, p.unidad)).join(' / ') || 'Sin registrar'}</b>
            ${tiempo?.ejercicios[p.id] ? `${duracion(tiempo.ejercicios[p.id] / 1000)}.` : ''} ${avance(dia, p, series)}</span></li>`;
        }).join('')}
      </ul>
      ${sesion.nota ? `<p class="nota">${texto(sesion.nota)}</p>` : ''}
      <button class="enlace" data-accion="reabrir" data-dia="${dia.id}">Volver a abrir para corregir</button>
    </section>`;
}

// Lee lo que está escrito en el formulario visible.
const valorDe = (campo) => leerNumero(document.getElementById(campo).value);

export const accionesAlumno = {
  empezar({ dia }) {
    setTimeout(() => scrollTo(0, 0));
    return acciones.empezar(dia);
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
    const kg = valorDe('kg');
    const reps = valorDe('reps');
    if (kg === null) return 'Escribe el peso en kilos. Si fue sin peso, pon 0.';
    if (!Number.isInteger(reps)) return 'Escribe las repeticiones con un número entero.';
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
  reabrir({ dia }) { return acciones.guardarSesion(dia, { terminada: false, revisada: false }); },
};
