// Lo personal: el perfil, la semana de lunes a domingo y los amigos.
import { acciones, datos, sincronizar } from './almacen.js';
import { edad } from './calculo.js';
import { rpc } from './nube.js';
import { MUSCULOS } from './programar.js';
import { avatar, barra, botonMenu, cuantos, estadoNube, icono, isoLocal, miNombre, texto } from './util.js';

// El alumno ve estas pantallas con fondo oscuro y el entrenador con el suyo.
const marco = (titulo, ruta, contenido, volver) => (datos.yo.rol === 'entrenador' ? `
  ${barra(titulo, ruta)}<main class="panel personal">${contenido}</main>` : `
  <header class="cabecera">
    ${volver ? `<a class="volver" href="#/${volver}" aria-label="Volver">${icono('M15 5l-7 7 7 7')}</a>` : botonMenu()}
    <h1>${texto(titulo)}</h1>
  </header>
  <main class="sesion personal">${estadoNube()}${contenido}</main>`);

const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const listaSemana = (semana) => `
  <ul class="datos">${semana.map((hacer, i) => `<li><span>${DIAS[i]}</span><b>${hacer.map(texto).join(', ') || '–'}</b></li>`).join('')}</ul>`;

// ---------- Perfil ----------

const SEXOS = { '': 'Prefiero no decirlo', Hombre: 'Hombre', Mujer: 'Mujer', Otro: 'Otro' };

export function vistaPerfil(modo) {
  const { yo } = datos.personal;
  const r = datos.alumno(datos.yo.id)?.respuestas;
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
  const fila = (nombre, valor) => `<li><span>${nombre}</span><b>${texto(valor || 'Sin completar')}</b></li>`;
  return marco('Perfil', 'perfil', `
    <section class="presentacion">
      ${avatar(miNombre())}
      <div><h2>${texto(miNombre())}</h2>${yo.apodo ? `<p>${texto(datos.yo.nombre)}</p>` : ''}<p class="cuantos">${cuantos()}</p></div>
      <a class="secundario" href="#/perfil/editar">Editar</a>
    </section>
    ${datos.yo.rol === 'entrenador' ? '' : `
    <section>
      <h2>Racha: ${dias(yo.racha)}</h2>
      <p>Suma cada día que entrenas. Se corta si pasan más de 3 días sin entrenar.</p>
    </section>`}
    <section>
      <h2>Tus datos</h2>
      <ul class="datos">
        ${fila('Nombre', datos.yo.nombre)}${fila('Nickname', yo.apodo)}${fila('Edad', yo.nacimiento && `${edad(yo.nacimiento)} años`)}
        ${fila('Sexo', yo.sexo)}${fila('Correo', yo.correo)}
      </ul>
    </section>
    ${r ? `
    <section>
      <h2>Tu entrenamiento</h2>
      <ul class="datos">${fila('Objetivo', r.objetivo)}${fila('Experiencia', r.experiencia)}${fila('Días por semana', String(r.dias))}${fila('Gimnasio', r.gimnasio)}</ul>
      <a class="enlace" href="#/datos">Cambiar</a>
    </section>` : ''}
    <section>
      <h2>Tu semana</h2>
      ${listaSemana(yo.semana)}
      <a class="enlace" href="#/semana">Cambiar</a>
    </section>`);
}

// ---------- La semana ----------

export function vistaSemana() {
  const { semana } = datos.personal.yo;
  const hoy = (new Date().getDay() + 6) % 7;
  const { semanas, actual } = datos.rutina(datos.yo.id);
  const rutina = (semanas[actual] ?? []).map((d, i) => `Día ${i + 1}: ${d.foco}`);
  const ejercicios = Object.values(datos.ejercicios).filter((e) => !e.archivado).map((e) => e.nombre).sort((a, b) => a.localeCompare(b));
  return marco('Mi semana', 'semana', `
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
      ? `<a href="#/amigo/${x.id}"><b>${texto(nombreDe(x))}</b>Racha: ${dias(x.racha)}</a>`
      : `<p><b>${texto(nombreDe(x))}</b>Esperando respuesta</p>${boton('dejarDeSeguir', x, 'Cancelar')}`))}
    ${gente('Te siguen', seguidores.filter((x) => x.aceptado), (x) => `<p><b>${texto(nombreDe(x))}</b></p>${boton('quitarSeguidor', x, 'Quitar')}`)}`);
}

export function vistaAmigo(id) {
  const x = datos.personal.sigo.find((s) => s.id === id && s.aceptado);
  return x ? marco(nombreDe(x), 'amigos', `
    <section class="presentacion">${avatar(nombreDe(x))}<div><h2>${texto(nombreDe(x))}</h2><p>Racha: ${dias(x.racha)}</p></div></section>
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
