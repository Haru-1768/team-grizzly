// El editor de un día y la biblioteca de ejercicios.
import { acciones, datos } from './almacen.js';
import { escribirSeries, heredado, leerNumero, leerSeries, llevaEsfuerzo, numero, ordenPara, sufijo } from './calculo.js';
import { CREDITOS, dibujo, imagen, miniatura, resumen, sinTildes } from './figuras.js';
import { barra, masOpciones, minutos, texto, TIPOS } from './util.js';

const nuevoId = () => crypto.randomUUID();
const opcion = (valor, nombre, elegido) => `<option value="${texto(valor)}" ${valor === elegido ? 'selected' : ''}>${texto(nombre)}</option>`;

// ---------- Editor de un día ----------

// Lo que se está escribiendo, hasta guardarlo. No se pierde si la página se vuelve a cargar.
let edicion = JSON.parse(sessionStorage.getItem('grizzly-edicion'));
addEventListener('pagehide', () => sessionStorage.setItem('grizzly-edicion', JSON.stringify(edicion)));

const serieVacia = () => ({ tipo: '', kg: '', reps: '', esfuerzo: '' });
const filaVacia = (ejercicioId, seccion = 'Fuerza') => ({
  id: nuevoId(), seccion, ejercicioId, escala: seccion === 'Fuerza' ? 'rpe' : 'rir', descanso: '', nota: '',
  series: datos.ejercicios[ejercicioId].medida === 'minutos' ? [serieVacia()] : [serieVacia(), serieVacia(), serieVacia()],
});

export const aFila = (p) => ({
  id: p.id, seccion: p.seccion, ejercicioId: p.ejercicioId, escala: p.porcentaje ? '%' : p.escala, descanso: p.descanso ?? '', nota: p.nota,
  series: escribirSeries(p),
});

function abrirEdicion(ruta, id) {
  const dia = ruta === 'editar' ? datos.dia(id) : null;
  const ultimo = datos.diasDe(dia?.alumnoId ?? id).at(-1);
  edicion = {
    de: `${ruta}/${id}`, id: dia?.id ?? nuevoId(), alumnoId: dia?.alumnoId ?? id, existe: Boolean(dia),
    foco: dia?.foco ?? '', numero: String(dia ? datos.numeroDia(dia) : ultimo ? datos.numeroDia(ultimo) + 1 : 1),
    bloque: dia?.bloque ?? ultimo?.bloque ?? 'Bloque 1', semana: String(dia?.semana ?? ultimo?.semana ?? 1),
    filas: dia ? dia.prescripciones.map(aFila) : [],
    cambiar: '', // la tarjeta a la que se le está cambiando el ejercicio
  };
}

export function vistaEditar(ruta, id) {
  if (edicion?.de !== `${ruta}/${id}`) abrirEdicion(ruta, id);
  const e = edicion;
  const cambiando = e.filas.find((f) => f.id === e.cambiar);
  const general = (campo, etiqueta, tipo = 'text') => `
    <label>${etiqueta} <input id="dia-${campo}" type="${tipo}" data-accion="campoDia" data-campo="${campo}" value="${texto(e[campo])}"></label>`;
  return `
    ${barra(`${datos.alumno(e.alumnoId).nombre}: ${e.existe ? 'editar día' : 'día nuevo'}`, 'alumnos', `
      ${masOpciones('opciones-dia', 'Opciones del día', `
        <button data-accion="descartar">Descartar cambios</button>
        ${e.existe ? `<button data-accion="borrarDias" data-dias="${e.id}">Eliminar día</button>` : ''}`)}
      <button class="principal" data-accion="guardarDia">Guardar día</button>`, `ficha/${e.alumnoId}`)}
    <main class="panel dos editor">
      <div class="columna">
        <section class="linea">${general('foco', 'Nombre del día')}${general('bloque', 'Bloque')}${general('semana', 'Semana', 'number')}${general('numero', 'Día', 'number')}</section>
        ${e.filas.map((f, i) => tarjeta(f, i, e.filas.length)).join('') || '<section><p>Toca un ejercicio de la biblioteca para agregarlo.</p></section>'}
        <datalist id="lista-secciones"><option value="Fuerza"><option value="Complementario"><option value="Hipertrofia"></datalist>
        ${e.filas.length ? `<p>Una casilla vacía vale lo mismo que la de arriba. En reps puedes poner <b>5</b>, <b>12-15</b>, <b>40 s</b> o <b>20 min</b>.
          Toca el número de una serie para marcarla como calentamiento, al fallo o descendente.
          Con <b>%</b>, el peso sale de lo que el alumno haga ese día en la tarjeta anterior del mismo ejercicio.</p>` : ''}
      </div>
      <aside class="lado">
        ${resumen(e.filas.map((f) => [datos.ejercicios[f.ejercicioId], f.series.filter((s) => s.tipo !== 'W').length]))}
        ${biblioteca(
          (x, j) => `<button data-accion="elegir" data-id="${x}" aria-label="${cambiando ? 'Cambiar por' : 'Agregar'} ${texto(j.nombre)}">${enBiblioteca(j)}<i aria-hidden="true">${cambiando ? '⇄' : '+'}</i></button>`,
          cambiando ? `Cambiar ${texto(datos.ejercicios[cambiando.ejercicioId].nombre)} por <button class="enlace" data-accion="cambiarFila" data-id="">Cancelar</button>` : 'Biblioteca',
          '/dia',
        )}
      </aside>
    </main>`;
}

const DESCANSOS = [30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360, 420, 480];

// Lo que muestra una casilla mientras está vacía.
const vacia = (f, n, campo) => heredado(f.series, n)[campo] || (campo === 'kg' ? 'Libre' : '');

function tarjeta(f, i, total) {
  const e = datos.ejercicios[f.ejercicioId];
  const nombre = texto(e.nombre);
  const comun = `data-accion="campoFila" data-fila="${i}"`;
  const columnas = [['kg', 'Kg'], ['reps', { tiempo: 'Segundos', minutos: 'Minutos' }[e.medida] ?? 'Reps'], ['esfuerzo', f.escala.toUpperCase()]];
  return `
    <section class="tarjeta">
      <header>
        <span class="asa" draggable="true" title="Arrastra para cambiar el orden" aria-hidden="true">⠿</span>
        ${miniatura(e)}<h2>${nombre}</h2>
        <label>Descanso <select id="f${i}-descanso" ${comun} data-campo="descanso">${opcion('', 'No', f.descanso)}
          ${[...new Set([...DESCANSOS, Number(f.descanso)])].filter(Boolean).sort((a, b) => a - b).map((s) => opcion(s, minutos(s), Number(f.descanso))).join('')}</select></label>
        ${masOpciones(`f${i}-opciones`, `Mover ${e.nombre}`, `
          <button data-accion="moverFila" data-fila="${i}" data-a="${i - 1}" ${i ? '' : 'disabled'}>Subir</button>
          <button data-accion="moverFila" data-fila="${i}" data-a="${i + 1}" ${i < total - 1 ? '' : 'disabled'}>Bajar</button>`)}
      </header>
      <div class="detalles">
        <textarea id="f${i}-nota" ${comun} data-campo="nota" rows="1" aria-label="Nota para el alumno" placeholder="Nota para el alumno">${texto(f.nota)}</textarea>
        <input id="f${i}-seccion" ${comun} data-campo="seccion" list="lista-secciones" aria-label="Sección" value="${texto(f.seccion)}">
      </div>
      <table>
        <thead><tr><th>Serie</th><th>Kg</th><th>${columnas[1][1]}</th><th><select id="f${i}-escala" ${comun} data-campo="escala" aria-label="Intensidad">
          ${[['rpe', 'RPE'], ['rir', 'RIR'], ['%', '%']].map(([v, t]) => opcion(v, t, f.escala)).join('')}</select></th><th></th></tr></thead>
        <tbody>${f.series.map((s, n) => {
          const serie = `data-accion="campoSerie" data-fila="${i}" data-serie="${n}"`;
          const normal = f.series.slice(0, n).filter((x) => x.tipo !== 'W').length + 1;
          return `
          <tr><th><select class="tipo" id="s${i}-${n}-tipo" ${serie} data-campo="tipo" data-tipo="${s.tipo}" aria-label="Tipo de la serie ${n + 1}">
              ${Object.entries(TIPOS).map(([t, x]) => opcion(t, `${t || normal}  ${x}`, s.tipo)).join('')}</select></th>
            ${columnas.map(([c, t]) => `
            <td><input id="s${i}-${n}-${c}" ${serie} data-campo="${c}" autocomplete="off" ${c === 'reps' ? '' : 'inputmode="decimal"'} aria-label="${t}, serie ${n + 1}"
              ${c === 'esfuerzo' && !llevaEsfuerzo(s.tipo) ? 'disabled' : `placeholder="${texto(vacia(f, n, c))}" value="${texto(s[c])}"`}></td>`).join('')}
            <td><button data-accion="quitarSerie" data-fila="${i}" data-serie="${n}" aria-label="Quitar serie ${n + 1}" ${f.series.length > 1 ? '' : 'disabled'}>×</button></td></tr>`;
        }).join('')}</tbody>
      </table>
      <div class="botones">
        <button class="secundario" data-accion="agregarSerie" data-fila="${i}">Agregar serie</button>
        <button class="secundario" data-accion="cambiarFila" data-id="${f.id}">Cambiar ejercicio</button>
        <button class="secundario" data-accion="quitarFila" data-fila="${i}">Quitar ejercicio</button>
      </div>
    </section>`;
}

// Cambia las series de una tarjeta sin que las demás pierdan lo que valían.
function conservar(f, cambio) {
  const valian = new Map(f.series.map((s, n) => [s, heredado(f.series, n)]));
  cambio();
  f.series.forEach((s, n) => {
    const ahora = heredado(f.series, n);
    const antes = valian.get(s);
    if (!s.kg && ahora.kg !== antes.kg) s.kg = antes.kg || '0';
    if (!s.reps && ahora.reps !== antes.reps) s.reps = antes.reps;
    if (!s.esfuerzo && ahora.esfuerzo !== antes.esfuerzo) s.esfuerzo = antes.esfuerzo;
  });
}

// Pasa una tarjeta a una indicación. Si algo no se entiende, lanza el mensaje que verá el entrenador.
export function interpretar(f, anteriores) {
  const e = datos.ejercicios[f.ejercicioId];
  let leidas;
  try {
    // En un ejercicio por tiempo, «40» son 40 segundos. En cardio, «20» son 20 minutos.
    const unidad = sufijo({ tiempo: 'seg', minutos: 'min' }[e.medida]);
    leidas = leerSeries(f.series.map((s) => ({ ...s, reps: s.reps.replace(/\d\s*$/, `$&${unidad}`) })), f.escala);
  } catch (error) {
    throw new Error(`${e.nombre}: ${error.message}`);
  }
  const p = {
    id: f.id, seccion: f.seccion.trim() || 'Fuerza', ejercicioId: f.ejercicioId, ...leidas, nota: f.nota.trim(), descanso: Number(f.descanso) || null,
    escala: f.escala === '%' ? 'rpe' : f.escala, principalId: null, tipo: f.escala === '%' ? 'descarga' : 'normal',
  };
  const principal = p.porcentaje && anteriores.findLast((x) => x.ejercicioId === p.ejercicioId && !x.porcentaje);
  if (principal) {
    principal.tipo = 'principal';
    p.principalId = principal.id;
  }
  return p;
}

// Agrega un ejercicio al día, o lo pone en la tarjeta que se está cambiando. Ahí las series y la nota se mantienen.
function elegir(id) {
  const { filas } = edicion;
  let i = filas.findIndex((f) => f.id === edicion.cambiar);
  if (i < 0) i = filas.push(filaVacia(id, filas.at(-1)?.seccion)) - 1;
  else {
    filas[i].ejercicioId = id;
    edicion.cambiar = '';
    filtro.grupo = '';
  }
  setTimeout(() => document.getElementById(`s${i}-0-reps`)?.focus());
}

// ---------- Biblioteca de ejercicios ----------

const MEDIDAS = { '': 'Peso y reps', reps: 'Solo reps', tiempo: 'Tiempo en segundos', minutos: 'Tiempo en minutos' };
const EQUIPOS = ['Barra', 'Mancuerna', 'Máquina', 'Polea', 'Smith', 'Disco', 'Kettlebell', 'Banda', 'TRX', 'Anillas', 'Peso corporal', 'Otro'];
export const MUSCULOS = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Antebrazo', 'Core', 'Lumbar', 'Cuádriceps', 'Femoral', 'Glúteo', 'Aductor', 'Pantorrilla'];

// Distintos nombres de lo mismo: se encuentra con cualquiera.
const SINONIMOS = [
  ['bp', 'press banca', 'press plano', 'bench press'], ['dl', 'peso muerto', 'deadlift'], ['rdl', 'peso muerto rumano'], ['sq', 'sentadilla', 'squat'],
  ['hip thrust', 'empuje cadera'], ['hack', 'jaca'], ['contractora', 'pec deck', 'mariposa'], ['polea', 'cable'], ['kettlebell', 'pesa rusa'],
  ['bulgara', 'sentadilla bulgara'], ['zancada', 'estocada', 'desplante', 'lunge'], ['pantorrilla', 'gemelo', 'elevacion talones'], ['curl femoral', 'curl pierna', 'isquio'],
  ['press militar', 'press hombro'], ['posterior', 'pajaro'], ['rompecraneo', 'press frances'], ['flexiones', 'lagartija', 'push up'], ['dominada', 'pull up'],
  ['fondo', 'dip'], ['abdominal', 'crunch'], ['rueda', 'ab wheel'], ['abductor', 'abduccion'], ['aductor', 'aduccion'], ['hiperextension', 'extension espalda'], ['trotadora', 'cinta correr', 'caminadora'],
].map((s) => [new RegExp(`\\b(${s.join('|')})`), s.join(' ')]);
const palabras = (t) => sinTildes(t).match(/[a-z0-9]+/g)?.filter((p) => !/^(de|del|con|en|a|al|la|el|y)$/.test(p)) ?? [];

// Busca cada palabra por separado, en cualquier orden, en el nombre, el equipo y el músculo.
export function calzaCon(e, busca) {
  const t = palabras(`${e.nombre} ${e.equipo} ${e.grupo}`).join(' ');
  const donde = ` ${t} ${SINONIMOS.filter(([patron]) => patron.test(t)).map(([, s]) => s).join(' ')}`;
  return palabras(busca).every((p) => donde.includes(` ${p.replace(/s$/, '')}`));
}

const filtro = { equipo: '', grupo: '', busca: '' };
const calza = (e) => (!filtro.equipo || e.equipo === filtro.equipo) && (!filtro.grupo || e.grupo === filtro.grupo)
  && (!filtro.busca || calzaCon(e, filtro.busca));
const enBiblioteca = (e) => `${miniatura(e)}<span><b>${texto(e.nombre)}</b>${texto([e.grupo, e.equipo].filter(Boolean).join(', '))}</span>`;
const catalogo = () => Object.entries(datos.ejercicios).filter(([, e]) => !e.archivado).sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre));
const musculos = () => [...new Set([...MUSCULOS, ...catalogo().map(([, e]) => e.grupo)])].sort((a, b) => a.localeCompare(b));
const buscarEjercicio = (nombre) => Object.entries(datos.ejercicios).find(([, e]) => e.nombre.toLowerCase() === nombre.toLowerCase())?.[0];

function biblioteca(mostrar, titulo = 'Biblioteca', origen = '') {
  const lista = (campo, todos, valores) => `
    <select id="filtro-${campo}" data-accion="filtrar" data-campo="${campo}" aria-label="${todos}">${opcion('', todos, filtro[campo])}${valores.map((v) => opcion(v, v, filtro[campo])).join('')}</select>`;
  return `
    <section class="biblioteca">
      <header><h2 id="biblioteca" tabindex="-1">${titulo}</h2><a href="#/ejercicios/nuevo${origen}">+ Ejercicio personalizado</a></header>
      <div class="filtros">${lista('equipo', 'Equipo', EQUIPOS)}${lista('grupo', 'Músculo', musculos())}</div>
      <input type="search" id="busca" data-accion="filtrar" data-campo="busca" aria-label="Buscar ejercicio" placeholder="Buscar ejercicio" value="${texto(filtro.busca)}">
      <ul>${catalogo().map(([id, e]) => `<li data-id="${id}" ${calza(e) ? '' : 'hidden'}>${mostrar(id, e)}</li>`).join('')}</ul>
    </section>`;
}

// «origen» es «dia» cuando se crea un ejercicio desde el editor de un día, y al guardarlo se vuelve ahí.
export function vistaEjercicios(id, origen) {
  const nuevo = id === 'nuevo';
  const e = nuevo ? { nombre: filtro.busca.trim(), grupo: filtro.grupo, equipo: filtro.equipo, medida: '', paso: 2.5 } : datos.ejercicios[id];
  const lista = biblioteca((x, j) => `<a href="#/ejercicios/${x}" ${x === id ? 'aria-current="page"' : ''}>${enBiblioteca(j)}</a>`);
  if (!e || e.archivado) return `${barra('Ejercicios', 'ejercicios')}<main class="panel catalogo">${lista}${CREDITOS}</main>`;
  const actual = dibujo(e);
  // Primero los dibujos de su mismo músculo.
  const dibujos = new Set([actual, ...catalogo().sort(([, a], [, b]) => (b.grupo === e.grupo) - (a.grupo === e.grupo)).map(([, j]) => dibujo(j))]);
  const parecidos = nuevo ? [] : catalogo().filter(([x, j]) => x !== id && (j.grupo === e.grupo || e.alternativas?.includes(x)))
    .sort(([a], [b]) => Boolean(e.alternativas?.includes(b)) - Boolean(e.alternativas?.includes(a))); // los marcados, arriba
  const casillas = (campo, titulo, opciones) => `
    <fieldset><legend>${titulo}</legend><div>${opciones.map(([v, t]) => `
      <label><input type="checkbox" name="${campo}" value="${texto(v)}" ${e[campo]?.includes(v) ? 'checked' : ''}> ${texto(t)}</label>`).join('')}</div></fieldset>`;
  return `
    ${barra(nuevo ? 'Ejercicio personalizado' : e.nombre, 'ejercicios', '', origen && edicion ? edicion.de : 'ejercicios')}
    <main class="panel dos">
      <div class="columna">
        <section>
          <form class="ficha" data-accion="guardarEjercicio" data-id="${id}" data-origen="${origen ?? ''}">
            <label>Nombre <input name="nombre" value="${texto(e.nombre)}" required></label>
            <fieldset class="dibujos"><legend>Dibujo</legend><div>${[...dibujos].filter(Boolean).map((d) => `
              <label><input type="radio" name="dibujo" value="${d}" aria-label="${d.replaceAll('-', ' ')}" ${d === actual ? 'checked' : ''}>${imagen(d)}</label>`).join('')}</div></fieldset>
            <label>Tipo <select name="medida">${Object.entries(MEDIDAS).map(([v, t]) => opcion(v, t, e.medida ?? '')).join('')}</select></label>
            <label>Equipo <select name="equipo" required>${opcion('', 'Elige uno', e.equipo)}${EQUIPOS.map((v) => opcion(v, v, e.equipo)).join('')}</select></label>
            <label>Músculo principal <select name="grupo" required>${opcion('', 'Elige uno', e.grupo)}${musculos().map((v) => opcion(v, v, e.grupo)).join('')}</select></label>
            ${casillas('otros', 'Otros músculos', musculos().map((m) => [m, m]))}
            <label>Los botones + y − cambian el peso de a (kg) <input name="paso" inputmode="decimal" value="${numero(e.paso)}" required></label>
            ${parecidos.length ? casillas('alternativas', 'El alumno puede cambiarlo por', parecidos.map(([x, j]) => [x, j.nombre])) : ''}
            <button class="principal">Guardar ejercicio</button>
          </form>
          ${nuevo ? '' : `<p><button class="enlace" data-accion="borrarEjercicio" data-id="${id}">Eliminar ejercicio</button></p>`}
        </section>
      </div>
      ${origen ? '' : `<aside class="lado">${lista}</aside>`}
    </main>`;
}

export const accionesProgramar = {
  campoDia({ campo }, entrada) { edicion[campo] = entrada.value; },
  campoFila({ fila: i, campo }, entrada) { edicion.filas[i][campo] = entrada.value; },
  campoSerie({ fila: i, serie, campo }, entrada) {
    const f = edicion.filas[i];
    if (campo === 'tipo') return conservar(f, () => { f.series[serie].tipo = entrada.value; });
    f.series[serie][campo] = entrada.value;
    f.series.forEach((_, n) => { document.getElementById(`s${i}-${n}-${campo}`).placeholder = vacia(f, n, campo); });
  },
  elegir({ id }) { elegir(id); },
  cambiarFila({ id }) {
    const f = edicion.filas.find((x) => x.id === id);
    edicion.cambiar = id;
    Object.assign(filtro, { equipo: '', grupo: f ? datos.ejercicios[f.ejercicioId].grupo : '', busca: '' });
    setTimeout(() => document.getElementById('biblioteca').focus());
  },
  moverFila({ fila: i, a }) {
    edicion.filas.splice(a, 0, ...edicion.filas.splice(i, 1));
    setTimeout(() => document.getElementById(`f${a}-opciones`)?.focus());
  },
  quitarFila({ fila: i }) {
    const { filas } = edicion;
    const [quitada] = filas.splice(i, 1);
    return { aviso: `Quitaste ${datos.ejercicios[quitada.ejercicioId].nombre}.`, deshacer: () => { filas.splice(i, 0, quitada); } };
  },
  agregarSerie({ fila: i }) { edicion.filas[i].series.push(serieVacia()); },
  quitarSerie({ fila: i, serie }) { conservar(edicion.filas[i], () => edicion.filas[i].series.splice(serie, 1)); },
  filtrar({ campo }, entrada) {
    filtro[campo] = entrada.value;
    document.querySelectorAll('.biblioteca li').forEach((li) => { li.hidden = !calza(datos.ejercicios[li.dataset.id]); });
  },
  descartar() {
    const previa = edicion;
    edicion = null;
    location.hash = `#/ficha/${previa.alumnoId}`;
    return { aviso: 'Descartaste los cambios.', deshacer: () => { edicion = previa; location.hash = `#/${previa.de}`; } };
  },
  guardarDia() {
    const e = edicion;
    const prescripciones = [];
    const semana = leerNumero(e.semana);
    const numeroDia = leerNumero(e.numero);
    const bloque = e.bloque.trim() || 'Bloque 1';
    if (!e.foco.trim()) return 'Ponle un nombre al día, por ejemplo «Upper».';
    if (!Number.isInteger(semana) || semana < 1) return 'Escribe el número de semana.';
    if (!Number.isInteger(numeroDia) || numeroDia < 1) return 'Escribe qué día de la semana es: 1 para el primero, 2 para el segundo.';
    if (!e.filas.length) return 'Agrega al menos un ejercicio.';
    try {
      for (const f of e.filas) prescripciones.push(interpretar(f, prescripciones));
    } catch (error) {
      return error.message;
    }
    const guardado = acciones.guardarDia({
      id: e.id, alumnoId: e.alumnoId, bloque, semana, foco: e.foco.trim(), prescripciones,
      orden: ordenPara(datos.diasDe(e.alumnoId).filter((d) => d.id !== e.id), { bloque, semana }, numeroDia),
    });
    if (!guardado) return false;
    edicion = null;
    location.hash = `#/ficha/${e.alumnoId}`;
    return { aviso: `Guardaste «${e.foco.trim()}».` };
  },
  guardarEjercicio({ id, origen }, f) {
    const nombre = f.nombre.value.trim();
    const paso = leerNumero(f.paso.value);
    if (!paso) return 'Escribe de a cuántos kilos cambia el peso, por ejemplo 2,5.';
    const repetido = buscarEjercicio(nombre);
    // Crear uno que se había eliminado lo trae de vuelta, con su historial.
    const vuelve = id === 'nuevo' && datos.ejercicios[repetido]?.archivado;
    if (repetido && repetido !== id && !vuelve) return 'Ya existe un ejercicio con ese nombre.';
    const este = id !== 'nuevo' ? id : vuelve ? repetido : nuevoId();
    const marcados = new FormData(f);
    const elegido = f.querySelector('[name=dibujo]:checked');
    const guardado = acciones.guardarEjercicio({
      id: este, nombre, grupo: f.grupo.value, paso, medida: f.medida.value, equipo: f.equipo.value, archivado: false,
      otros: marcados.getAll('otros').filter((m) => m !== f.grupo.value), alternativas: marcados.getAll('alternativas'),
      dibujo: elegido && !elegido.defaultChecked ? elegido.value : datos.ejercicios[este]?.dibujo ?? '',
    });
    if (!guardado) return false;
    filtro.busca = '';
    if (origen && edicion) elegir(este);
    location.hash = origen && edicion ? `#/${edicion.de}` : '#/ejercicios';
    return { aviso: `Guardaste ${nombre}.` };
  },
  borrarEjercicio({ id }) {
    const e = { ...datos.ejercicios[id], id };
    const dias = datos.alumnos.flatMap((a) => datos.diasDe(a.id))
      .filter((d) => d.prescripciones.some((p) => p.ejercicioId === id) && datos.sesion(d.id).estado === 'pendiente').length;
    location.hash = '#/ejercicios';
    return acciones.guardarEjercicio({ ...e, archivado: true }) && {
      aviso: `Eliminaste ${e.nombre} de la biblioteca.${dias ? ` Sigue en ${dias} ${dias === 1 ? 'día pendiente' : 'días pendientes'}.` : ''}`,
      deshacer: () => acciones.guardarEjercicio(e),
    };
  },
};
