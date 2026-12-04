// Los alumnos y sus semanas.
import { acciones, datos, sincronizar } from './almacen.js';
import { edad } from './calculo.js';
import { rpc } from './nube.js';
import { miniatura } from './figuras.js';
import { fila, listaSemana } from './perfil.js';
import { graficoDe, ultimasMedidas } from './progreso.js';
import { avatar, barra, fechaCorta, fechaLarga, filaEnlace, icono, racha, texto } from './util.js';

function compartir(mensaje, ruta) {
  const enlace = `${location.origin}${location.pathname}#/${ruta}`;
  return `
    <a href="https://wa.me/?text=${encodeURIComponent(`${mensaje} ${enlace}`)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
    <button class="enlace" data-accion="copiarEnlace" data-enlace="${enlace}">Copiar enlace</button>`;
}

export const vistaAlumnos = () => `
  ${barra('Alumnos', 'alumnos')}
  <main class="panel">
    ${datos.alumnos.length ? `<ul class="equipo">${datos.alumnos.map(enEquipo).join('')}</ul>` : ''}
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
  </main>`;

function enEquipo(a) {
  const { semanas, actual } = datos.rutina(a.id);
  const dias = semanas[actual];
  const listos = dias?.filter((d) => datos.sesion(d.id).terminada).length;
  const ultimo = datos.entrenados(a.id).find(({ id }) => datos.series(id).length);
  const x = datos.personal.alumnos[a.id];
  return `
    <li><a href="#/ficha/${a.id}">
      <span class="persona">${avatar(a.nombre)}<span><b>${texto(a.nombre)}</b>${texto(a.disciplina)}</span></span>
      ${dias ? `<span><b>${listos} de ${dias.length}</b> días de ${texto(nombreSemana(dias[0]))}</span><progress max="${dias.length}" value="${listos}" aria-hidden="true"></progress>`
        : '<mark>Sin programación</mark>'}
      <span class="pie">${x ? racha(x.racha) : ''}<span>${ultimo ? `Entrenó el ${fechaCorta(ultimo.fecha)}` : 'Todavía no entrena'}</span></span>
    </a></li>`;
}

const sinEmpezar = (d) => datos.sesion(d.id).estado === 'pendiente';
const nombreSemana = (d) => `${d.bloque}, semana ${d.semana}`;

// «Listo. Jueves 3 de diciembre»
export function estadoDia(d) {
  const { estado, inicio } = datos.sesion(d.id);
  return `${{ terminada: 'Listo', 'en curso': 'A medias', pendiente: 'Pendiente' }[estado]}${inicio ? `. ${fechaLarga(inicio)}` : ''}`;
}

function rutina(d, i) {
  const suyos = [...new Set(d.prescripciones.map((p) => datos.ejercicios[p.ejercicioId]))];
  return `
    <div class="rutina ${sinEmpezar(d) ? '' : 'empezada'}">
      <a href="#/entrenador/${d.id}"><span>Día ${i + 1}. <i>${estadoDia(d)}</i></span><b>${texto(d.foco)}</b>
        <span class="dibujos-dia">${suyos.slice(0, 4).map(miniatura).join('')}${suyos.length > 4 ? `<span class="mini">+${suyos.length - 4}</span>` : ''}</span>
        <span>${suyos.map((e) => texto(e.nombre)).join(', ')}</span></a>
      ${sinEmpezar(d) ? `<div>
        <a class="secundario" href="#/editar/${d.id}">Editar ejercicios</a>
        <button class="secundario" data-accion="borrarDias" data-dias="${d.id}">Eliminar día</button></div>` : ''}
    </div>`;
}

function carpeta(dias, abierta) {
  const libres = dias.filter(sinEmpezar);
  const entera = libres.length === dias.length;
  const nombre = texto(nombreSemana(dias[0]));
  return `
    <div class="carpeta">
      <details data-semana="${dias[0].alumnoId}, ${nombre}" ${abierta ? 'open' : ''}>
        <summary><b>${nombre}</b> ${dias.filter((d) => datos.sesion(d.id).terminada).length} de ${dias.length} días listos</summary>
        <div class="rutinas">${dias.map(rutina).join('')}</div>
      </details>
      ${entera || libres.length > 1 ? `<button class="enlace" data-accion="borrarDias" data-dias="${libres.map((d) => d.id)}">${
        entera ? 'Eliminar semana' : `Eliminar ${libres.length} días pendientes`}<span class="oculto">: ${nombre}</span></button>` : ''}
    </div>`;
}

// Lo que el alumno pone en su perfil.
function personal(id) {
  const x = datos.personal.alumnos[id];
  return x ? `
    <section>
      <h2>Su perfil</h2>
      <ul class="datos">${fila('Nickname', x.apodo)}${fila('Edad', x.nacimiento && `${edad(x.nacimiento)} años`)}${fila('Sexo', x.sexo)}${
        ultimasMedidas(x.medidas).map(([m, valor, fecha]) => fila(`${m}, ${fecha}`, valor)).join('')}</ul>
      ${x.semana.some((hacer) => hacer.length) ? `<details data-semana="semana de ${id}"><summary>Su semana</summary>${listaSemana(x.semana)}</details>` : ''}
    </section>` : '';
}

const respuestas = ({ respuestas: r }) => (r === undefined ? '' : `
  <section>
    <h2>Sobre su entrenamiento</h2>
    ${r ? `<ul class="datos">${fila('Objetivo', r.objetivo)}${fila('Experiencia', r.experiencia)}${fila('Días por semana', String(r.dias))}${fila('Gimnasio', r.gimnasio)}</ul>` : '<p>Va a responder unas preguntas la próxima vez que abra la app.</p>'}
  </section>`);

export function vistaFicha(alumnoId) {
  const alumno = datos.alumno(alumnoId);
  const { semanas, actual } = datos.rutina(alumnoId);
  const anteriores = semanas.slice(0, actual).reverse();
  const ultima = semanas.at(-1)?.[0].semana;
  return `
    ${barra(alumno.nombre, 'alumnos', `
      ${semanas.length ? `<button class="secundario" data-accion="copiarSemana" data-alumno="${alumnoId}">Copiar la semana ${ultima} como semana ${ultima + 1}</button>` : ''}
      <a class="principal" href="#/nuevo/${alumnoId}">Agregar día</a>`, 'alumnos')}
    <main class="panel dos">
      <div class="columna">
        ${semanas.slice(actual).map((dias, i) => carpeta(dias, !i)).join('')}
        ${anteriores.length ? `<h2>Semanas anteriores</h2><p>Lo que el alumno ya registró no se puede eliminar, para no perder su historial.</p>${anteriores.map((dias) => carpeta(dias)).join('')}` : ''}
        ${semanas.length ? '' : '<section><p>Este alumno todavía no tiene programación. Agrega su primer día.</p></section>'}
      </div>
      <aside class="lado">
        <section>
          <p class="persona">${avatar(alumno.nombre)}<span><b>${texto(alumno.disciplina)}</b>${datos.personal.alumnos[alumnoId] ? racha(datos.personal.alumnos[alumnoId].racha) : ''}</span></p>
        </section>
        ${graficoDe(alumnoId)}
        <section class="ajustes">
          <ul>
            ${filaEnlace(`marcas/${alumnoId}`, '1RM probados', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4.5 3.5 5M17 6h3c0 3-1 4.5-3.5 5M12 14v5M8 20h8')}
            ${datos.esDemo ? '' : `
              ${filaEnlace(`historial/${alumnoId}`, 'Historial de movimientos', 'M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0')}
              ${filaEnlace(`excel/${alumnoId}`, 'Descargar o subir Excel', 'M5 3h10l4 4v14H5zM9 11l6 7M15 11l-6 7')}
              ${claveOlvidada(alumno)}`}
          </ul>
        </section>
        ${respuestas(alumno)}
        ${personal(alumnoId)}
      </aside>
    </main>`;
}

let recuperacion = null; // el último enlace creado para cambiar una contraseña

const claveOlvidada = (alumno) => (recuperacion?.alumno === alumno.id
  ? `<li><p class="invitacion">Este enlace sirve una vez y dura 24 horas.
      ${compartir(`Hola ${alumno.nombre}, elige tu contraseña nueva de Team Grizzly aquí:`, `clave/${recuperacion.codigo}`)}</p></li>`
  : `<li><button data-accion="recuperar" data-alumno="${alumno.id}">${icono('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3')}<span>Crear enlace para cambiar su contraseña</span></button></li>`);

export const accionesFichas = {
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
  copiarSemana({ alumno }) {
    const ultima = datos.rutina(alumno).semanas.at(-1);
    const nuevos = ultima.map((d, i) => {
      const ids = new Map(d.prescripciones.map((p) => [p.id, crypto.randomUUID()]));
      return {
        ...d, id: crypto.randomUUID(), semana: d.semana + 1, orden: ultima.at(-1).orden + i + 1,
        prescripciones: d.prescripciones.map((p) => ({ ...p, id: ids.get(p.id), principalId: ids.get(p.principalId) ?? null })),
      };
    });
    return nuevos.map((d) => acciones.guardarDia(d)).every(Boolean) && {
      aviso: `Agregaste la semana ${nuevos[0].semana}.`,
      deshacer: () => nuevos.map((d) => acciones.borrarDia(d.id)).every(Boolean),
    };
  },
  borrarDias({ dias }) {
    const borrados = dias.split(',').map((id) => datos.dia(id));
    location.hash = `#/ficha/${borrados[0].alumnoId}`;
    return borrados.map((d) => acciones.borrarDia(d.id)).every(Boolean) && {
      aviso: borrados.length > 1 ? `Eliminaste ${borrados.length} días de ${nombreSemana(borrados[0])}.` : `Eliminaste «${borrados[0].foco}».`,
      deshacer: () => borrados.map((d) => acciones.guardarDia(d)).every(Boolean),
    };
  },
};
