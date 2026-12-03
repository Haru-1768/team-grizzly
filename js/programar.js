// Lo que el entrenador prepara: alumnos, semanas y ejercicios.
import { acciones, datos, sincronizar } from './almacen.js';
import { escribirSeries, leerNumero, leerSeries, numero } from './calculo.js';
import { CREDITOS, miniatura, resumen, sinTildes } from './figuras.js';
import { rpc } from './nube.js';
import { seccionRespaldo } from './respaldo.js';
import { barra, fechaCorta, fechaLarga, isoLocal, texto } from './util.js';

const nuevoId = () => crypto.randomUUID();

// ---------- Alumnos ----------

function compartir(mensaje, ruta) {
  const enlace = `${location.origin}${location.pathname}#/${ruta}`;
  return `
    <a href="https://wa.me/?text=${encodeURIComponent(`${mensaje} ${enlace}`)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
    <button class="enlace" data-accion="copiarEnlace" data-enlace="${enlace}">Copiar enlace</button>`;
}

export const vistaAlumnos = () => `
  ${barra('Alumnos', 'alumnos')}
  <main class="panel">
    <section>
      ${datos.alumnos.length ? `<ul class="filas">${datos.alumnos.map((a) => {
        const dias = datos.diasDe(a.id);
        return `<li><a href="#/ficha/${a.id}"><span class="mini">${texto(a.nombre[0])}</span><b>${texto(a.nombre)}</b><span>${texto(a.disciplina)}</span>
          <span>${dias.length ? `Programado hasta el ${fechaCorta(dias.at(-1).fecha)}` : 'Sin programación'}</span></a></li>`;
      }).join('')}</ul>` : '<p>Todavía no hay alumnos. Invita al primero.</p>'}
    </section>
    ${datos.esDemo ? '' : `
    <section>
      <h2>Invitar a un alumno</h2>
      <form class="linea" data-accion="invitar">
        <label>Nombre <input name="nombre" required></label>
        <label>Disciplina <select name="disciplina"><option>Powerlifting</option><option>Fisicoculturismo</option><option>Powerbuilding</option></select></label>
        <button class="principal">Crear invitación</button>
      </form>
      ${datos.invitaciones.map((i) => `
        <p class="invitacion"><b>${texto(i.nombre)}</b> todavía no crea su cuenta.
          ${compartir(`Hola ${i.nombre}, crea tu cuenta de Team Grizzly aquí:`, `invitacion/${i.codigo}`)}</p>`).join('')}
      <p>Cada enlace sirve para una sola cuenta y dura 7 días.</p>
    </section>`}
    ${seccionRespaldo()}
  </main>`;

// ---------- Ficha: las semanas de un alumno ----------

function semanas(alumnoId) {
  const grupos = new Map();
  for (const d of datos.diasDe(alumnoId)) {
    const llave = `${d.bloque}|${d.semana}`;
    if (!grupos.has(llave)) grupos.set(llave, []);
    grupos.get(llave).push(d);
  }
  return [...grupos.values()];
}

const estados = { terminada: 'Terminada', 'en curso': 'En curso', pendiente: 'Sin empezar' };

const carpeta = (dias, abierta) => `
  <details class="carpeta" ${abierta ? 'open' : ''}>
    <summary><b>${texto(dias[0].bloque)}, semana ${dias[0].semana}</b> ${fechaCorta(dias[0].fecha)} al ${fechaCorta(dias.at(-1).fecha)}</summary>
    <div class="rutinas">${dias.map((d) => `
      <a href="#/entrenador/${d.id}"><b>${texto(d.foco)}</b><span>${fechaLarga(d.fecha)}. ${estados[datos.sesion(d.id).estado]}</span>
        <span>${[...new Set(d.prescripciones.map((p) => texto(datos.ejercicios[p.ejercicioId].nombre)))].join(', ')}</span></a>`).join('')}</div>
  </details>`;

export function vistaFicha(alumnoId) {
  const alumno = datos.alumno(alumnoId);
  const lista = semanas(alumnoId);
  const hoy = new Date().setHours(0, 0, 0, 0);
  const vigentes = lista.filter((dias) => dias.at(-1).fecha >= hoy);
  const anteriores = lista.filter((dias) => dias.at(-1).fecha < hoy).reverse();
  const ultima = lista.at(-1)?.[0].semana;
  return `
    ${barra(alumno.nombre, 'alumnos')}
    <main class="panel dos">
      <div class="columna">
        ${vigentes.map((dias, i) => carpeta(dias, !i)).join('')}
        ${anteriores.length ? `<h2>Semanas anteriores</h2>${anteriores.map((dias, i) => carpeta(dias, !i && !vigentes.length)).join('')}` : ''}
        ${lista.length ? '' : '<section><p>Este alumno todavía no tiene programación. Agrega su primer día.</p></section>'}
      </div>
      <aside class="lado">
        <section class="opciones">
          <a class="principal" href="#/nuevo/${alumnoId}">Agregar día</a>
          ${lista.length ? `<button class="secundario" data-accion="copiarSemana" data-alumno="${alumnoId}">Copiar la semana ${ultima} como semana ${ultima + 1}</button>` : ''}
          <a class="secundario" href="#/marcas/${alumnoId}">1RM probados</a>
          ${datos.esDemo ? '' : `<a class="secundario" href="#/historial/${alumnoId}">Historial de movimientos</a>
          <a class="secundario" href="#/excel/${alumnoId}">Excel</a>${claveOlvidada(alumno)}`}
        </section>
      </aside>
    </main>`;
}

let recuperacion = null; // el último enlace creado para cambiar una contraseña

const claveOlvidada = (alumno) => (recuperacion?.alumno === alumno.id
  ? `<p class="invitacion">Este enlace sirve una vez y dura 24 horas.
      ${compartir(`Hola ${alumno.nombre}, elige tu contraseña nueva de Team Grizzly aquí:`, `clave/${recuperacion.codigo}`)}</p>`
  : `<p><button class="enlace" data-accion="recuperar" data-alumno="${alumno.id}">Crear enlace para cambiar su contraseña</button></p>`);

// ---------- Editor de un día ----------

let edicion = null; // lo que se está escribiendo, hasta guardarlo

const filaVacia = (ejercicioId, seccion = 'Fuerza') => ({
  id: nuevoId(), seccion, ejercicioId, escala: seccion === 'Fuerza' ? 'rpe' : 'rir', nota: '', series: [serieVacia(), serieVacia(), serieVacia()],
});
const serieVacia = () => ({ kg: '', reps: '', esfuerzo: '' });

export const aFila = (p) => ({
  id: p.id, seccion: p.seccion, ejercicioId: p.ejercicioId, escala: p.porcentaje ? '%' : p.escala, nota: p.nota, series: escribirSeries(p),
});

function abrirEdicion(ruta, id) {
  const dia = ruta === 'editar' ? datos.dia(id) : null;
  const ultimo = datos.diasDe(dia?.alumnoId ?? id).at(-1);
  edicion = {
    de: `${ruta}/${id}`, id: dia?.id ?? nuevoId(), alumnoId: dia?.alumnoId ?? id, existe: Boolean(dia),
    foco: dia?.foco ?? '', fecha: isoLocal(dia?.fecha ?? new Date()),
    bloque: dia?.bloque ?? ultimo?.bloque ?? 'Bloque 1', semana: String(dia?.semana ?? ultimo?.semana ?? 1),
    filas: dia ? dia.prescripciones.map(aFila) : [],
  };
}

export function vistaEditar(ruta, id) {
  if (edicion?.de !== `${ruta}/${id}`) abrirEdicion(ruta, id);
  const e = edicion;
  const general = (campo, etiqueta, tipo = 'text') => `
    <label>${etiqueta} <input id="dia-${campo}" type="${tipo}" data-accion="campoDia" data-campo="${campo}" value="${texto(e[campo])}"></label>`;
  return `
    ${barra(`${datos.alumno(e.alumnoId).nombre}: ${e.existe ? 'editar día' : 'día nuevo'}`, 'alumnos', '<button class="principal" data-accion="guardarDia">Guardar día</button>')}
    <main class="panel dos editor">
      <div class="columna">
        <section class="linea">${general('foco', 'Nombre del día')}${general('fecha', 'Fecha', 'date')}${general('bloque', 'Bloque')}${general('semana', 'Semana', 'number')}</section>
        ${e.filas.map((f, i) => tarjeta(f, i, e.filas.length)).join('') || '<section><p>Toca un ejercicio de la biblioteca para agregarlo.</p></section>'}
        <datalist id="lista-secciones"><option value="Fuerza"><option value="Complementario"><option value="Hipertrofia"></datalist>
        ${e.filas.length ? `<p>Una casilla vacía vale lo mismo que la de arriba. En reps puedes poner <b>5</b>, <b>12-15</b> o <b>40 s</b>.
          Con <b>%</b>, el peso sale de lo que el alumno haga ese día en la tarjeta anterior del mismo ejercicio.</p>` : ''}
        ${e.existe ? `<p><button class="enlace" data-accion="borrarDia">${e.borrar ? 'Sí, borrar este día' : 'Borrar día'}</button></p>` : ''}
      </div>
      <aside class="lado">
        ${resumen(e.filas.map((f) => [datos.ejercicios[f.ejercicioId], f.series.length]))}
        ${biblioteca((id, x) => `<button data-accion="agregarFila" data-id="${id}" aria-label="Agregar ${texto(x.nombre)}">${enBiblioteca(x)}<i aria-hidden="true">+</i></button>`)}
      </aside>
    </main>`;
}

// Lo que muestra cada casilla mientras está vacía.
function heredado(series, campo) {
  let arriba = campo === 'kg' ? 'Libre' : '';
  return series.map((s) => {
    const valor = arriba;
    arriba = s[campo].trim() || arriba;
    return valor;
  });
}

function tarjeta(f, i, total) {
  const { nombre } = datos.ejercicios[f.ejercicioId];
  const comun = `data-accion="campoFila" data-fila="${i}"`;
  const columnas = [['kg', 'Kg'], ['reps', 'Reps'], ['esfuerzo', f.escala.toUpperCase()]].map(([c, t]) => [c, t, heredado(f.series, c)]);
  return `
    <section class="tarjeta">
      <header>${miniatura(nombre)}<h2>${texto(nombre)}</h2>
        <input id="f${i}-seccion" ${comun} data-campo="seccion" list="lista-secciones" aria-label="Sección" value="${texto(f.seccion)}">
        <span class="mover"><button data-accion="subirFila" data-fila="${i}" aria-label="Subir ${texto(nombre)}" ${i ? '' : 'disabled'}>↑</button>
          <button data-accion="quitarFila" data-fila="${i}" aria-label="Quitar ${texto(nombre)}">×</button></span></header>
      <input class="nota" id="f${i}-nota" ${comun} data-campo="nota" aria-label="Nota para el alumno" placeholder="Nota para el alumno" value="${texto(f.nota)}">
      <table>
        <thead><tr><th>Serie</th><th>Kg</th><th>Reps</th><th><select id="f${i}-escala" ${comun} data-campo="escala" aria-label="Intensidad">
          ${[['rpe', 'RPE'], ['rir', 'RIR'], ['%', '%']].map(([v, t]) => `<option value="${v}" ${v === f.escala ? 'selected' : ''}>${t}</option>`).join('')}</select></th><th></th></tr></thead>
        <tbody>${f.series.map((s, n) => `
          <tr><th>${n + 1}</th>${columnas.map(([c, t, vacias]) => `
            <td><input id="s${i}-${n}-${c}" data-accion="campoSerie" data-fila="${i}" data-serie="${n}" data-campo="${c}" autocomplete="off"
              ${c === 'reps' ? '' : 'inputmode="decimal"'} aria-label="${t}, serie ${n + 1}" placeholder="${texto(vacias[n])}" value="${texto(s[c])}"></td>`).join('')}
            <td class="mover"><button data-accion="quitarSerie" data-fila="${i}" data-serie="${n}" aria-label="Quitar serie ${n + 1}" ${f.series.length > 1 ? '' : 'disabled'}>×</button></td></tr>`).join('')}</tbody>
      </table>
      <button class="secundario" data-accion="agregarSerie" data-fila="${i}">Agregar serie</button>
    </section>`;
}

const buscarEjercicio = (nombre) =>
  Object.entries(datos.ejercicios).find(([, e]) => e.nombre.toLowerCase() === nombre.toLowerCase())?.[0];

// Pasa una tarjeta a una indicación. Si algo no se entiende, lanza el mensaje que verá el entrenador.
export function interpretar(f, anteriores) {
  let leidas;
  try {
    leidas = leerSeries(f.series, f.escala);
  } catch (error) {
    throw new Error(`${datos.ejercicios[f.ejercicioId].nombre}: ${error.message}`);
  }
  const p = {
    id: f.id, seccion: f.seccion.trim() || 'Fuerza', ejercicioId: f.ejercicioId, ...leidas, nota: f.nota.trim(),
    escala: f.escala === '%' ? 'rpe' : f.escala, principalId: null, tipo: f.escala === '%' ? 'descarga' : 'normal',
  };
  const principal = p.porcentaje && anteriores.findLast((x) => x.ejercicioId === p.ejercicioId && !x.porcentaje);
  if (principal) {
    principal.tipo = 'principal';
    p.principalId = principal.id;
  }
  return p;
}

function copiarSemana(alumnoId) {
  const dias = semanas(alumnoId).at(-1);
  return dias.map((d) => {
    const ids = new Map(d.prescripciones.map((p) => [p.id, nuevoId()]));
    const fecha = new Date(d.fecha);
    fecha.setDate(fecha.getDate() + 7);
    return acciones.guardarDia({
      ...d, id: nuevoId(), semana: d.semana + 1, fecha: isoLocal(fecha),
      prescripciones: d.prescripciones.map((p) => ({ ...p, id: ids.get(p.id), principalId: ids.get(p.principalId) ?? null })),
    });
  }).every(Boolean);
}

// ---------- Biblioteca de ejercicios ----------

const filtro = { grupo: '', busca: '' };
const calza = (e) => (!filtro.grupo || e.grupo === filtro.grupo) && sinTildes(e.nombre).includes(sinTildes(filtro.busca.trim()));
const enBiblioteca = (e) => `${miniatura(e.nombre)}<span><b>${texto(e.nombre)}</b>${texto(e.grupo)}</span>`;
const catalogo = () => Object.entries(datos.ejercicios).sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre));
const grupos = () => [...new Set(Object.values(datos.ejercicios).map((e) => e.grupo))].sort((a, b) => a.localeCompare(b));

const biblioteca = (mostrar) => `
  <section class="biblioteca">
    <h2>Biblioteca</h2>
    <select data-accion="filtrar" data-campo="grupo" aria-label="Grupo muscular"><option value="">Todos los músculos</option>
      ${grupos().map((g) => `<option ${g === filtro.grupo ? 'selected' : ''}>${texto(g)}</option>`).join('')}</select>
    <input type="search" id="busca" data-accion="filtrar" data-campo="busca" aria-label="Buscar ejercicio" placeholder="Buscar ejercicio" value="${texto(filtro.busca)}">
    <ul>${catalogo().map(([id, e]) => `<li data-id="${id}" ${calza(e) ? '' : 'hidden'}>${mostrar(id, e)}</li>`).join('')}</ul>
    <button class="enlace" data-accion="crearEjercicio">Crear ejercicio nuevo</button>
  </section>`;

export function vistaEjercicios(id) {
  const e = datos.ejercicios[id];
  const lista = biblioteca((x, j) => `<a href="#/ejercicios/${x}" ${x === id ? 'aria-current="page"' : ''}>${enBiblioteca(j)}</a>`);
  if (!e) return `${barra('Ejercicios', 'ejercicios')}<main class="panel catalogo">${lista}${CREDITOS}</main>`;
  const parecidos = catalogo().filter(([x, j]) => x !== id && (j.grupo === e.grupo || e.alternativas?.includes(x)));
  return `
    ${barra(e.nombre, 'ejercicios')}
    <main class="panel dos">
      <div class="columna">
        <section>
          <form class="ficha" data-accion="guardarEjercicio" data-id="${id}">
            ${miniatura(e.nombre)}
            <label>Nombre <input name="nombre" value="${texto(e.nombre)}" required></label>
            <label>Grupo muscular <input name="grupo" list="lista-grupos" value="${texto(e.grupo)}" required></label>
            <datalist id="lista-grupos">${grupos().map((g) => `<option value="${texto(g)}">`).join('')}</datalist>
            <label>Los botones + y − cambian el peso de a (kg) <input name="paso" inputmode="decimal" value="${numero(e.paso)}" required></label>
            ${parecidos.length ? `<fieldset><legend>El alumno puede cambiarlo por</legend>${parecidos.map(([x, j]) => `
              <label><input type="checkbox" name="alternativas" value="${x}" ${e.alternativas?.includes(x) ? 'checked' : ''}> ${texto(j.nombre)}</label>`).join('')}</fieldset>` : ''}
            <button class="principal">Guardar ejercicio</button>
          </form>
        </section>
      </div>
      <aside class="lado">${lista}</aside>
    </main>`;
}

export const accionesProgramar = {
  async invitar(_, f) {
    try {
      await rpc('invitar', { nombre: f.nombre.value, disciplina: f.disciplina.value });
    } catch (error) {
      return error.message;
    }
    await sincronizar();
    return true;
  },
  async copiarEnlace({ enlace }) {
    await navigator.clipboard.writeText(enlace);
    return 'Enlace copiado.';
  },
  async recuperar({ alumno }) {
    try {
      recuperacion = { alumno, codigo: await rpc('recuperar', { alumnoId: alumno }) };
    } catch (error) {
      return error.message;
    }
    return true;
  },
  copiarSemana: ({ alumno }) => copiarSemana(alumno),
  campoDia({ campo }, entrada) { edicion[campo] = entrada.value; },
  campoFila({ fila: i, campo }, entrada) { edicion.filas[i][campo] = entrada.value; },
  campoSerie({ fila: i, serie, campo }, entrada) {
    const { series } = edicion.filas[i];
    series[serie][campo] = entrada.value;
    heredado(series, campo).forEach((valor, n) => { document.getElementById(`s${i}-${n}-${campo}`).placeholder = valor; });
  },
  agregarFila({ id }) {
    edicion.filas.push(filaVacia(id, edicion.filas.at(-1)?.seccion));
    setTimeout(() => document.getElementById(`s${edicion.filas.length - 1}-0-reps`)?.focus());
  },
  quitarFila({ fila: i }) { edicion.filas.splice(i, 1); },
  agregarSerie({ fila: i }) { edicion.filas[i].series.push(serieVacia()); },
  quitarSerie({ fila: i, serie }) {
    const { series } = edicion.filas[i];
    const [quitada] = series.splice(serie, 1);
    // La siguiente conserva lo que estaba heredando.
    const siguiente = series[serie];
    if (siguiente) for (const c of Object.keys(quitada)) siguiente[c] ||= quitada[c];
  },
  filtrar({ campo }, entrada) {
    filtro[campo] = entrada.value;
    document.querySelectorAll('.biblioteca li').forEach((li) => { li.hidden = !calza(datos.ejercicios[li.dataset.id]); });
  },
  crearEjercicio() {
    const nombre = filtro.busca.trim();
    if (!nombre) return 'Escribe el nombre en el buscador y vuelve a tocar «Crear ejercicio nuevo».';
    if (buscarEjercicio(nombre)) return 'Ya existe un ejercicio con ese nombre.';
    const id = nuevoId();
    const guardado = acciones.guardarEjercicio({ id, nombre, grupo: filtro.grupo || 'Sin grupo', paso: 2.5, alternativas: [] });
    filtro.busca = '';
    if (location.hash.startsWith('#/ejercicios')) location.hash = `#/ejercicios/${id}`;
    else accionesProgramar.agregarFila({ id });
    return guardado;
  },
  subirFila({ fila: i }) { edicion.filas.splice(i - 1, 0, ...edicion.filas.splice(i, 1)); },
  guardarDia() {
    const e = edicion;
    const prescripciones = [];
    const semana = leerNumero(e.semana);
    if (!e.foco.trim()) return 'Ponle un nombre al día, por ejemplo «Lunes SBD».';
    if (!e.fecha) return 'Elige la fecha.';
    if (!Number.isInteger(semana) || semana < 1) return 'Escribe el número de semana.';
    if (!e.filas.length) return 'Agrega al menos un ejercicio.';
    try {
      for (const f of e.filas) prescripciones.push(interpretar(f, prescripciones));
    } catch (error) {
      return error.message;
    }
    const guardado = acciones.guardarDia({
      id: e.id, alumnoId: e.alumnoId, bloque: e.bloque.trim() || 'Bloque 1', semana, foco: e.foco.trim(), fecha: e.fecha, prescripciones,
    });
    if (guardado) {
      edicion = null;
      location.hash = `#/ficha/${e.alumnoId}`;
    }
    return guardado;
  },
  borrarDia() {
    if (!edicion.borrar) {
      edicion.borrar = true;
      return true;
    }
    const { id, alumnoId } = edicion;
    edicion = null;
    location.hash = `#/ficha/${alumnoId}`;
    return acciones.borrarDia(id);
  },
  guardarEjercicio({ id }, f) {
    const paso = leerNumero(f.paso.value);
    if (!paso) return 'Escribe de a cuántos kilos cambia el peso, por ejemplo 2,5.';
    const repetido = buscarEjercicio(f.nombre.value.trim());
    if (repetido && repetido !== id) return 'Ya existe un ejercicio con ese nombre.';
    const guardado = acciones.guardarEjercicio({
      id, nombre: f.nombre.value.trim(), grupo: f.grupo.value.trim(), paso,
      alternativas: new FormData(f).getAll('alternativas'),
    });
    if (guardado) location.hash = '#/ejercicios';
    return guardado;
  },
};
