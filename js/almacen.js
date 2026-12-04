// Guarda y lee los registros. Cada cambio queda primero en este dispositivo y después sube
// a Supabase, así que se puede entrenar sin señal. En la demostración nunca sube nada.
import { mejorMaximo, semanaActual } from './calculo.js';
import { crearDemo } from './datos-demo.js';
import { rpc, usuarioId } from './nube.js';

const MODO_DEMO = 'grizzly-modo-demo';
const vacio = () => ({ cola: {}, borradores: {}, cambios: {}, tiempos: {} });
const sinDatos = () => ({ yo: null, alumnos: [], marcas: [], invitaciones: [], ejercicios: {}, dias: [], sesiones: {}, series: {},
  personal: { yo: { racha: 0, semana: Array.from({ length: 7 }, () => []) }, sigo: [], seguidores: [], alumnos: {} } });

let quien = null; // 'demo', el id de la persona, o null si nadie ha entrado
let estado = vacio(); // lo de este dispositivo: cambios sin subir y lo que está a medio escribir
let copia = {}; // lo último que mandó la nube
let base = sinDatos(); // lo que se ve en pantalla: la copia más los cambios sin subir
let problema = null;
let historiales = {}; // por alumno, lo último que mandó la nube
let avisar = () => {};

const clave = () => `grizzly-${quien}`;
const aFecha = (f) => (typeof f === 'string' ? new Date(`${f}T12:00:00`) : f);

function leer(nombre) {
  try {
    return JSON.parse(localStorage.getItem(nombre) || '{}');
  } catch {
    return {};
  }
}

function escribir(nombre = clave(), valor = estado) {
  try {
    localStorage.setItem(nombre, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

// Los milisegundos que pasaron. Una pausa de más de una hora no cuenta como entrenamiento.
const HORA = 3600000;
export const desde = (hora) => (Date.now() - hora < HORA ? Date.now() - hora : 0);

// Una serie se identifica por día + prescripción + número: guardarla dos veces no la duplica.
export const claveSerie = (diaId, prescripcionId, numero) => `${diaId}|${prescripcionId}|${numero}`;

// ---------- Cambios ----------
// Cada cambio sabe cómo se ve en pantalla (local) y qué función lo sube (nube).
// Dos cambios con la misma llave son sobre lo mismo: manda el último.
const tipos = {
  serie: {
    llave: 'serie', nube: 'guardar_serie',
    local: (d) => {
      base.series[claveSerie(d.diaId, d.prescripcionId, d.numero)] = d;
      base.sesiones[d.diaId] = { ...base.sesiones[d.diaId], inicio: base.sesiones[d.diaId]?.inicio ?? d.hora };
    },
  },
  borrarSerie: { llave: 'serie', nube: 'borrar_serie', local: (d) => { delete base.series[claveSerie(d.diaId, d.prescripcionId, d.numero)]; } },
  sesion: {
    llave: 'sesion', nube: 'guardar_sesion',
    local: (d) => { base.sesiones[d.diaId] = { ...base.sesiones[d.diaId], ...d, ...('terminada' in d && { revisada: false }) }; },
  },
  respuestas: {
    llave: 'respuestas', nube: 'guardar_respuestas',
    local: (d) => { base.alumnos = base.alumnos.map((a) => (a.id === quien ? { ...a, respuestas: d } : a)); },
  },
  medida: {
    llave: 'medida', nube: 'guardar_medida',
    local: (d) => {
      const otras = (base.personal.yo.medidas ?? []).filter((m) => m.que !== d.que || m.fecha !== d.fecha);
      base.personal.yo.medidas = (d.valor ? [...otras, d] : otras).sort((a, b) => b.fecha.localeCompare(a.fecha));
    },
  },
  semana: { llave: 'semana', nube: 'guardar_semana', local: (d) => { base.personal.yo.semana[d.dia - 1] = d.hacer; } },
  revision: { llave: 'revision', nube: 'guardar_revision', local: (d) => { base.sesiones[d.diaId] = { ...base.sesiones[d.diaId], revisada: true }; } },
  ejercicio: { llave: 'ejercicio', nube: 'guardar_ejercicio', local: (d) => { base.ejercicios[d.id] = d; } },
  dia: { llave: 'dia', nube: 'guardar_dia', local: (d) => { base.dias = [...base.dias.filter((x) => x.id !== d.id), d]; } },
  borrarDia: { llave: 'dia', nube: 'borrar_dia', local: (d) => { base.dias = base.dias.filter((x) => x.id !== d.id); } },
  marca: { llave: 'marca', nube: 'guardar_marca', local: (d) => { base.marcas = [...base.marcas.filter((x) => x.id !== d.id), d]; } },
  borrarMarca: { llave: 'marca', nube: 'borrar_marca', local: (d) => { base.marcas = base.marcas.filter((x) => x.id !== d.id); } },
};
const delAlumno = ['serie', 'borrarSerie', 'sesion', 'respuestas', 'semana', 'medida'];
let espera;

function cambiar(tipo, id, valores) {
  const llave = `${tipos[tipo].llave}|${id}`;
  const juntos = tipo === 'sesion' ? { ...estado.cola[llave]?.datos, ...valores } : valores;
  delete estado.cola[llave]; // así el más nuevo queda al final de la fila
  estado.cola[llave] = { tipo, datos: juntos };
  tipos[tipo].local(valores);
  clearTimeout(espera);
  espera = setTimeout(sincronizar, 600);
  return escribir();
}

function reconstruir() {
  base = { ...sinDatos(), ...(quien === 'demo' ? crearDemo() : structuredClone(copia)) };
  for (const c of Object.values(estado.cola)) tipos[c.tipo].local(c.datos);
}

// ---------- Sincronizar ----------
let ocupado = false;
let otraVez = false;

export async function sincronizar() {
  if (!quien || quien === 'demo') return;
  if (ocupado) { otraVez = true; return; }
  ocupado = true;
  const deQuien = quien;
  const loQueSeVe = () => JSON.stringify([copia, problema, Object.keys(estado.cola)]);
  const antes = loQueSeVe();
  let rechazo = null;
  try {
    for (const [llave, cambio] of Object.entries(estado.cola)) {
      try {
        await rpc(tipos[cambio.tipo].nube, cambio.datos);
      } catch (error) {
        if (error.temporal || error.vencida) throw error;
        rechazo = error.message;
        // Lo que registró un alumno nunca se descarta, aunque la nube lo rechace.
        if (delAlumno.includes(cambio.tipo)) continue;
      }
      if (quien !== deQuien) return;
      // Si cambió mientras subía, queda en la fila para la próxima vuelta.
      if (estado.cola[llave] === cambio) delete estado.cola[llave];
      escribir();
    }
    const [todo, personal] = await Promise.all([rpc('leer_todo'), rpc('personal')]);
    if (quien !== deQuien) return;
    copia = { ...todo, personal };
    escribir(`${clave()}-copia`, copia);
    reconstruir();
    problema = rechazo;
  } catch (error) {
    problema = error.vencida ? 'Tu sesión venció. Sal y vuelve a entrar: lo que registraste se mantiene.' : error.message;
  } finally {
    ocupado = false;
    if (quien === deQuien && loQueSeVe() !== antes) avisar();
    if (otraVez) { otraVez = false; sincronizar(); }
  }
}

// Cuándo partió la sesión de un día, si ya partió.
function inicio(diaId) {
  const hora = base.sesiones[diaId]?.inicio;
  return hora ? new Date(hora) : undefined;
}

export const datos = {
  get quien() { return quien; },
  get esDemo() { return quien === 'demo'; },
  get yo() { return base.yo; },
  get alumnos() { return base.alumnos; },
  // Su perfil, su semana y sus amigos. El entrenador recibe además lo de sus alumnos.
  get personal() { return base.personal; },
  get invitaciones() { return base.invitaciones; },
  get ejercicios() { return base.ejercicios; },
  // Registros que todavía no llegan a la nube, y por qué.
  get pendientes() { return quien === 'demo' ? 0 : Object.keys(estado.cola).length; },
  get problema() { return problema; },

  dia: (id) => base.dias.find((d) => d.id === id),
  alumno: (id) => base.alumnos.find((a) => a.id === id),
  // Los días no tienen fecha: van en orden y el alumno hace cada uno cuando puede.
  diasDe: (alumnoId) => base.dias.filter((d) => d.alumnoId === alumnoId).sort((a, b) => a.orden - b.orden),
  semanaDe(dia) { return this.diasDe(dia.alumnoId).filter((d) => d.bloque === dia.bloque && d.semana === dia.semana); },
  numeroDia(dia) { return this.semanaDe(dia).findIndex((d) => d.id === dia.id) + 1; },
  // Todas las semanas de un alumno, y el lugar de la que le toca.
  rutina(alumnoId) {
    const grupos = new Map();
    for (const d of this.diasDe(alumnoId)) {
      const llave = `${d.bloque}|${d.semana}`;
      if (!grupos.has(llave)) grupos.set(llave, []);
      grupos.get(llave).push(d);
    }
    const semanas = [...grupos.values()];
    return { semanas, actual: semanaActual(semanas.map((dias) => dias.map((d) => this.sesion(d.id).estado))) };
  },
  // Los 1RM probados, primero el más reciente.
  marcas: (alumnoId) =>
    base.marcas.filter((m) => m.alumnoId === alumnoId).map((m) => ({ ...m, fecha: aFecha(m.fecha) })).sort((a, b) => b.fecha - a.fecha),

  series: (diaId, prescripcionId) =>
    Object.values(base.series)
      .filter((s) => s.diaId === diaId && (!prescripcionId || s.prescripcionId === prescripcionId))
      .sort((a, b) => a.numero - b.numero),

  sesion(diaId) {
    const s = { terminada: false, revisada: false, nota: '', ...base.sesiones[diaId], inicio: inicio(diaId) };
    return { ...s, estado: s.terminada ? 'terminada' : this.series(diaId).length ? 'en curso' : 'pendiente' };
  },

  // Ejercicio que se está usando: el programado o la alternativa que eligió el alumno.
  ejercicioEnUso: (diaId, presc) => estado.cambios[`${diaId}|${presc.id}`] || presc.ejercicioId,

  // Los días que entrenó antes de partir este, del más reciente al más antiguo.
  entrenados(alumnoId, antesDe = new Date()) {
    return base.dias.filter((d) => d.alumnoId === alumnoId && inicio(d.id) < antesDe)
      .map((d) => ({ id: d.id, fecha: inicio(d.id) })).sort((a, b) => b.fecha - a.fecha);
  },

  // Última vez que hizo ese ejercicio con el mismo propósito (principal, back-off o normal).
  ultimaVez(dia, ejercicioId, tipo) {
    for (const { id, fecha } of this.entrenados(dia.alumnoId, inicio(dia.id))) {
      const series = this.series(id).filter((s) => s.ejercicioId === ejercicioId && s.tipo === tipo);
      if (series.length) return { fecha, series };
    }
    return null;
  },

  // Sin un día, cuenta todo lo que ha entrenado.
  maximoPrevio(alumnoId, ejercicioId, dia) {
    const seisSemanas = 42 * 24 * 3600 * 1000;
    const hasta = inicio(dia?.id) ?? new Date();
    for (const { id, fecha } of this.entrenados(alumnoId, hasta)) {
      if (hasta - fecha > seisSemanas) return null;
      const maximo = mejorMaximo(this.series(id).filter((s) => s.ejercicioId === ejercicioId));
      if (maximo) return maximo;
    }
    return null;
  },

  borrador: (c) => estado.borradores[c] || {},

  // Cuántos segundos duró un entrenamiento. Este dispositivo lo mide completo; la nube, desde la primera serie.
  duracion(diaId) {
    const medido = Object.values(estado.tiempos[diaId]?.ejercicios ?? {}).reduce((a, b) => a + b, 0) / 1000;
    return Math.max(medido, base.sesiones[diaId]?.segundos ?? 0);
  },

  // Cuánto lleva cada ejercicio de una sesión, en milisegundos. Queda solo en este dispositivo.
  tiempo: (diaId) => estado.tiempos[diaId],
  entrenando: (diaId) => Date.now() - estado.tiempos[diaId]?.ultima < HORA,

  // Todo el historial de un alumno. Se pide al mirarlo, porque la copia trae solo 12 semanas.
  historial(alumnoId) {
    const h = historiales[alumnoId] ??= { pedido: 0 };
    if (Date.now() - h.pedido > 60000) {
      h.pedido = Date.now();
      rpc('historial', { alumnoId }).then(
        (filas) => { h.filas = filas.map((f) => ({ ...f, fecha: aFecha(f.fecha) })); h.problema = null; },
        (error) => { h.problema = error.message; },
      ).then(() => avisar());
    }
    return h;
  },
};

// Devuelven false si el dispositivo no pudo guardar.
export const acciones = {
  guardarBorrador(c, valores) {
    estado.borradores[c] = { ...estado.borradores[c], ...valores };
    return escribir();
  },
  borrarBorrador(c) {
    delete estado.borradores[c];
    return escribir();
  },
  // «seccion» es la única parte del día que va a hacer, si no lo quiere hacer completo.
  empezar(diaId, seccion) {
    const t = estado.tiempos[diaId];
    estado.tiempos[diaId] = { ejercicios: {}, ...t, ultima: datos.entrenando(diaId) ? t.ultima : Date.now(), seccion };
    return escribir();
  },
  pausar(diaId) {
    estado.tiempos[diaId].ultima = 0;
    return escribir();
  },
  guardarSerie(serie) {
    const c = claveSerie(serie.diaId, serie.prescripcionId, serie.numero);
    delete estado.borradores[c];
    const t = estado.tiempos[serie.diaId];
    if (t && !base.series[c]) { // corregir una serie no suma tiempo
      t.ejercicios[serie.prescripcionId] = (t.ejercicios[serie.prescripcionId] ?? 0) + desde(t.ultima);
      t.ultima = Date.now();
    }
    return cambiar('serie', c, { ...serie, hora: base.series[c]?.hora ?? Date.now() });
  },
  borrarSerie(c) {
    const [diaId, prescripcionId, numero] = c.split('|');
    delete estado.borradores[c];
    return cambiar('borrarSerie', c, { diaId, prescripcionId, numero: Number(numero) });
  },
  cambiarEjercicio(diaId, prescripcionId, ejercicioId) {
    estado.cambios[`${diaId}|${prescripcionId}`] = ejercicioId;
    for (const c of Object.keys(estado.borradores)) {
      if (c.startsWith(`${diaId}|${prescripcionId}|`)) delete estado.borradores[c];
    }
    return escribir();
  },
  guardarSesion: (diaId, valores) => cambiar('sesion', diaId, { diaId, ...valores }),
  guardarRespuestas: (r) => cambiar('respuestas', quien, r),
  // El lunes es el 0.
  guardarSemana: (dia, hacer) => cambiar('semana', dia, { dia: dia + 1, hacer }),
  // Sin valor, borra lo anotado ese día.
  guardarMedida: (m) => cambiar('medida', `${m.que}|${m.fecha}`, m),
  marcarRevisada: (diaId) => cambiar('revision', diaId, { diaId }),
  guardarEjercicio: (e) => cambiar('ejercicio', e.id, e),
  guardarDia: (d) => cambiar('dia', d.id, d),
  borrarDia: (id) => cambiar('borrarDia', id, { id }),
  guardarMarca: (m) => cambiar('marca', m.id, m),
  borrarMarca: (id) => cambiar('borrarMarca', id, { id }),
  reiniciar() {
    estado = vacio();
    reconstruir();
    return escribir();
  },
};

// ---------- Quién está usando la app ----------
const persona = () => usuarioId() ?? (localStorage.getItem(MODO_DEMO) ? 'demo' : null);

export function abrir() {
  quien = persona();
  problema = null;
  historiales = {};
  estado = { ...vacio(), ...(quien && leer(clave())) };
  copia = quien ? leer(`${clave()}-copia`) : {};
  reconstruir();
  sincronizar();
}

export function usarDemo(si) {
  if (si) localStorage.setItem(MODO_DEMO, '1');
  else localStorage.removeItem(MODO_DEMO);
  abrir();
}

// Al salir se borra la copia de este dispositivo, pero no lo que falte por subir.
export function olvidar() {
  localStorage.removeItem(`${clave()}-copia`);
  if (!Object.keys(estado.cola).length) localStorage.removeItem(clave());
}

export function alCambiar(funcion) {
  avisar = funcion;
  // Si se registra en otra pestaña, esta se actualiza sola.
  addEventListener('storage', (e) => {
    if (e.key === 'grizzly-sesion' || e.key === MODO_DEMO) {
      if (persona() === quien) return; // solo se renovó el acceso
      abrir();
    } else if (quien && e.key === clave()) {
      estado = { ...vacio(), ...leer(clave()) };
      reconstruir();
    } else return;
    avisar();
  });
  addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  setInterval(() => { if (!document.hidden) sincronizar(); }, 60000);
}
