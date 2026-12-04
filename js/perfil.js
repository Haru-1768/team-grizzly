// Lo personal: el perfil, la semana de lunes a domingo y los amigos.
import { acciones, datos, sincronizar } from './almacen.js';
import { edad } from './calculo.js';
import { rpc } from './nube.js';
import { MUSCULOS } from './programar.js';
import { progreso } from './progreso.js';
import { seccionRespaldo } from './respaldo.js';
import { ajustes, avatar, cuantos, diaSemana, dias, entrenamiento, filaEnlace, icono, isoLocal, llama, lunesDe, marco, miNombre, personales, racha, salida, texto } from './util.js';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const listaSemana = (semana) => `
  <ul class="datos">${semana.map((hacer, i) => `<li><span>${DIAS[i]}</span><b>${hacer.map(texto).join(', ') || '–'}</b></li>`).join('')}</ul>`;

// ---------- Perfil ----------

const SEXOS = { '': 'Prefiero no decirlo', Hombre: 'Hombre', Mujer: 'Mujer', Otro: 'Otro' };

export function vistaPerfil(modo) {
  const { yo } = datos.personal;
  if (modo === 'editar') return marco('Editar perfil', 'perfil', `
    <section>
      <form class="ficha" data-accion="guardarPerfil">
        <label>Nickname <input name="apodo" value="${texto(yo.apodo)}" minlength="3" maxlength="20" pattern="[^\\s@]+" title="De 3 a 20 letras o números, sin espacios" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
        <label>Fecha de nacimiento <input name="nacimiento" type="date" value="${yo.nacimiento ?? ''}" min="1900-01-02" max="${isoLocal(new Date())}"></label>
        <label>Sexo <select name="sexo">${Object.entries(SEXOS).map(([v, t]) => `<option value="${v}" ${v === (yo.sexo ?? '') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <p>Tu edad y tu sexo solo los ven tú y tu entrenador.</p>
        <button class="principal">Guardar</button>
      </form>
    </section>`, 'perfil');
  return datos.yo.rol === 'entrenador' ? marco('Perfil', 'perfil', `
    <section class="presentacion">
      ${avatar(miNombre())}
      <div><h2>${texto(miNombre())}</h2>${yo.apodo ? `<p>${texto(datos.yo.nombre)}</p>` : ''}</div>
      <p class="cuantos">${cuantos()}</p>
      <a class="secundario" href="#/perfil/editar">Editar</a>
    </section>
    <section>
      <h2>Tus datos</h2>
      ${misDatos()}
    </section>
    <section>
      <h2>Tu semana</h2>
      ${listaSemana(yo.semana)}
      <a class="enlace" href="#/semana">Cambiar</a>
    </section>`) : perfilAlumno();
}

export const fila = (nombre, valor) => `<li><span>${nombre}</span><b>${texto(valor || 'Sin completar')}</b></li>`;
function misDatos() {
  const { yo } = datos.personal;
  return `
    <ul class="datos">
      ${fila('Nombre', datos.yo.nombre)}${fila('Nickname', yo.apodo)}${fila('Edad', yo.nacimiento && `${edad(yo.nacimiento)} años`)}
      ${fila('Sexo', yo.sexo)}${fila('Correo', yo.correo)}
    </ul>`;
}

const PESA = entrenamiento[2];
const CALENDARIO = personales[1][2];
const LAPIZ = 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.8zM14.5 6l3 3';

function perfilAlumno() {
  const { yo, sigo, seguidores } = datos.personal;
  const aceptados = (lista) => lista.filter((x) => x.aceptado).length;
  return marco(miNombre(), 'perfil', `
    <section class="yo">
      ${avatar(miNombre())}
      <div>
        <p>${texto([yo.apodo && datos.yo.nombre, datos.alumno(datos.yo.id)?.disciplina].filter(Boolean).join(', '))}</p>
        <p class="cifras">
          <span>Entrenos <b>${yo.entrenos ?? 0}</b></span>
          <a href="#/amigos">Seguidores <b>${aceptados(seguidores)}</b></a>
          <a href="#/amigos">Siguiendo <b>${aceptados(sigo)}</b></a>
        </p>
      </div>
    </section>
    <section class="mi-racha">
      ${llama(yo.racha)}
      <h2>${yo.racha ? `${dias(yo.racha)} de racha` : 'Sin racha'}</h2>
      <p>${yo.racha ? 'Suma cada día que entrenas. Se corta si pasan más de 3 días sin entrenar.' : 'Registra una serie hoy y parte una nueva.'}</p>
    </section>
    ${progreso(`
      <section>
        <h2>Información</h2>
        <nav class="accesos">
          ${[['estadisticas', 'Estadísticas', 'M4 4v16h16M8 14l4-4 3 3 5-6M20 11V7h-4'], ['movimientos', 'Ejercicios', PESA],
            ['medidas', 'Medidas', 'M14.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M5 10c4 1.3 10 1.3 14 0M9 11v10M15 11v10M9 16h6'], ['calendario', 'Calendario', CALENDARIO]]
    .map(([ruta, nombre, trazo]) => `<a href="#/${ruta}">${icono(trazo)}${nombre}</a>`).join('')}
        </nav>
      </section>
      <details class="mis-datos" data-semana="mis-datos"><summary>Tus datos</summary>${misDatos()}</details>`)}`, '', `
    <nav class="acciones"><a href="#/perfil/editar" aria-label="Editar perfil">${icono(LAPIZ)}</a><a href="#/ajustes" aria-label="Ajustes">${icono(ajustes[2])}</a></nav>`);
}

// ---------- Ajustes ----------

export function vistaAjustes() {
  const { yo } = datos.personal;
  const r = datos.alumno(datos.yo.id)?.respuestas;
  const entrenador = datos.yo.rol === 'entrenador';
  return marco('Ajustes', entrenador ? 'ajustes' : 'perfil', `
    <section class="ajustes">
      <h2>Cuenta</h2>
      <ul>
        ${filaEnlace('perfil/editar', 'Editar perfil', personales[0][2], 'Nickname, fecha de nacimiento y sexo')}
        ${entrenador ? '' : filaEnlace('datos', 'Tu entrenamiento', PESA, r && `${r.objetivo}, ${r.dias} días por semana, ${r.gimnasio}`)}
        ${filaEnlace('semana', 'Tu semana', CALENDARIO)}
        ${filaEnlace('amigos', 'Amigos y privacidad', personales[2][2], 'Quien te sigue ve solo tu nickname, tu racha y tu semana')}
      </ul>
      <h2>La app</h2>
      <ul>
        ${filaEnlace('https://github.com/Haru-1768/team-grizzly', 'Código abierto', 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16')}
        <li><button data-accion="salir">${salida}<span>Cerrar sesión<small>${texto(yo.correo)}</small></span></button></li>
      </ul>
      ${entrenador ? '' : '<p>Si olvidas tu contraseña, pídele un enlace a tu entrenador para cambiarla.</p>'}
    </section>
    ${entrenador ? seccionRespaldo() : ''}`, entrenador ? '' : 'perfil');
}

// ---------- La semana ----------

// Las series que lleva esta semana, un día por barra. El calentamiento no cuenta.
function barrasSemana() {
  const hoy = new Date();
  const lunes = lunesDe(hoy);
  const series = DIAS.map(() => 0);
  for (const { id, fecha } of datos.entrenados(datos.yo.id)) {
    if (fecha >= lunes) series[diaSemana(fecha)] += datos.series(id).filter((s) => s.tipo !== 'calentamiento').length;
  }
  const total = series.reduce((a, b) => a + b);
  if (!total) return '';
  const mayor = Math.max(...series);
  const barra = (n) => {
    const alto = n ? Math.max(10, Math.round((n / mayor) * 72)) : 4;
    return `<svg width="28" height="96" aria-hidden="true">${n ? `<text x="14" y="${88 - alto}">${n}</text>` : ''}<rect class="${n ? 'hecho' : ''}" y="${96 - alto}" width="28" height="${alto + 6}" rx="${n ? 6 : 2}"/></svg>`;
  };
  return `
    <section>
      <h2>${total} ${total === 1 ? 'serie' : 'series'} esta semana</h2>
      <ol class="barras">${series.map((n, i) => `
        <li ${i === diaSemana(hoy) ? 'aria-current="date"' : ''}>${barra(n)}<span aria-hidden="true">${i === diaSemana(hoy) ? 'Hoy' : DIAS[i][0]}</span><span class="oculto">${DIAS[i]}: ${n} series</span></li>`).join('')}
      </ol>
    </section>`;
}

export function vistaSemana() {
  const { semana } = datos.personal.yo;
  const hoy = diaSemana(new Date());
  const { semanas, actual } = datos.rutina(datos.yo.id);
  const rutina = (semanas[actual] ?? []).map((d, i) => `Día ${i + 1}: ${d.foco}`);
  const ejercicios = Object.values(datos.ejercicios).filter((e) => !e.archivado).map((e) => e.nombre).sort((a, b) => a.localeCompare(b));
  return marco('Mi semana', 'semana', `
    ${datos.yo.rol === 'entrenador' ? '' : barrasSemana()}
    <p>Toca un día y anota qué vas a entrenar. Lo ven quienes te siguen.</p>
    <div class="semana">${DIAS.map((nombre, i) => `
      <details data-semana="mi-dia-${i}">
        <summary ${i === hoy ? 'aria-current="date"' : ''}><b>${nombre}${i === hoy ? ', hoy' : ''}</b><span>${semana[i].map(texto).join(', ') || 'Sin anotar'}</span></summary>
        ${semana[i].length ? `<ul class="datos">${semana[i].map((que, n) => `
          <li><b>${texto(que)}</b><button data-accion="borrarAnotado" data-dia="${i}" data-lugar="${n}" aria-label="Quitar ${texto(que)} del ${nombre.toLowerCase()}">×</button></li>`).join('')}</ul>` : ''}
        <form data-accion="anotarDia" data-dia="${i}">
          <input id="que-${i}" name="que" list="sugerencias" maxlength="60" autocomplete="off" aria-label="Qué entrenas el ${nombre.toLowerCase()}" placeholder="Ejercicio o músculo" required>
          <button class="principal">Agregar</button>
        </form>
        <p class="opciones-dia">${[...rutina, ...MUSCULOS].filter((que) => !semana[i].includes(que)).map((que) => `
          <button data-accion="anotarDia" data-dia="${i}" data-que="${texto(que)}">${texto(que)}</button>`).join('')}</p>
      </details>`).join('')}
    </div>
    <datalist id="sugerencias">${ejercicios.map((e) => `<option value="${texto(e)}">`).join('')}</datalist>`);
}

// ---------- Amigos ----------

const nombreDe = (x) => x.apodo ?? 'Sin nickname';

export function vistaAmigos() {
  const { yo, sigo, seguidores } = datos.personal;
  const gente = (titulo, lista, derecha) => (lista.length ? `
    <section>
      <h2>${titulo}</h2>
      <ul class="gente">${lista.map((x) => `<li>${avatar(nombreDe(x))}${derecha(x)}</li>`).join('')}</ul>
    </section>` : '');
  const boton = (accion, x, nombre, clase = 'secundario') => `<button class="${clase}" data-accion="${accion}" data-id="${x.id}">${nombre}<span class="oculto"> a ${texto(nombreDe(x))}</span></button>`;
  return marco('Amigos', 'amigos', `
    <section>
      ${yo.apodo ? `
        <form class="buscar" data-accion="seguirA">
          <label for="apodo">Sigue a alguien con su nickname</label>
          <input id="apodo" name="apodo" maxlength="21" autocapitalize="none" autocomplete="off" spellcheck="false" required>
          <button class="principal">Seguir</button>
        </form>` : '<p>Elige un nickname para seguir a tus amigos y que te encuentren.</p><a class="principal" href="#/perfil/editar">Elegir mi nickname</a>'}
      <p>Quien te siga ve tu nickname, tu racha y tu semana, y solo si lo aceptas.</p>
    </section>
    ${gente('Quieren seguirte', seguidores.filter((x) => !x.aceptado), (x) => `<p><b>${texto(nombreDe(x))}</b></p><div>${boton('aceptar', x, 'Aceptar', 'principal')}${boton('quitarSeguidor', x, 'Rechazar')}</div>`)}
    ${gente('Sigues a', sigo, (x) => (x.aceptado
      ? `<a href="#/amigo/${x.id}"><b>${texto(nombreDe(x))}</b>${racha(x.racha)}</a>`
      : `<p><b>${texto(nombreDe(x))}</b>Esperando respuesta</p>${boton('dejarDeSeguir', x, 'Cancelar')}`))}
    ${gente('Te siguen', seguidores.filter((x) => x.aceptado), (x) => `<p><b>${texto(nombreDe(x))}</b></p>${boton('quitarSeguidor', x, 'Quitar')}`)}`);
}

export function vistaAmigo(id) {
  const x = datos.personal.sigo.find((s) => s.id === id && s.aceptado);
  return x ? marco(nombreDe(x), 'amigos', `
    <section class="presentacion">${avatar(nombreDe(x))}<div><h2>${texto(nombreDe(x))}</h2><p>${racha(x.racha)}</p></div></section>
    <section><h2>Su semana</h2>${listaSemana(x.semana)}</section>
    <button class="enlace" data-accion="dejarDeSeguir" data-id="${x.id}">Dejar de seguir</button>`, 'amigos') : vistaAmigos();
}

// Esto sube en el momento: hay que saber si el nickname está libre o si alguien lo usa.
async function enLinea(funcion, p, aviso) {
  try {
    await rpc(funcion, p);
  } catch (error) {
    return error.message;
  }
  await sincronizar();
  return { aviso };
}

export const accionesPerfil = {
  async guardarPerfil(_, f) {
    const resultado = await enLinea('guardar_personal', { apodo: f.apodo.value.trim(), nacimiento: f.nacimiento.value, sexo: f.sexo.value }, 'Guardaste tu perfil.');
    if (resultado.aviso) location.hash = '#/perfil';
    return resultado;
  },
  anotarDia({ dia, que }, f) {
    const hacer = datos.personal.yo.semana[dia];
    const nuevo = que ?? f.que.value.trim();
    if (!nuevo || hacer.includes(nuevo)) return true;
    if (hacer.length === 20) return 'Ya anotaste 20 cosas para ese día.';
    return acciones.guardarSemana(Number(dia), [...hacer, nuevo]);
  },
  borrarAnotado({ dia, lugar }) {
    return acciones.guardarSemana(Number(dia), datos.personal.yo.semana[dia].filter((_, n) => n !== Number(lugar)));
  },
  seguirA: (_, f) => enLinea('seguir', { apodo: f.apodo.value.trim().replace(/^@/, '') }, 'Solicitud enviada. Cuando la acepte, vas a ver su perfil.'),
  aceptar: ({ id }) => enLinea('aceptar', { seguidor: id }, 'Ahora te sigue.'),
  quitarSeguidor: ({ id }) => enLinea('dejar', { seguidor: id }, 'No puede ver tu perfil.'),
  async dejarDeSeguir({ id }) {
    const resultado = await enLinea('dejar', { seguido: id }, 'Dejaste de seguir.');
    if (resultado.aviso) location.hash = '#/amigos';
    return resultado;
  },
};
