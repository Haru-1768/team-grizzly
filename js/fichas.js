// Los alumnos y sus semanas.
import { acciones, datos, sincronizar } from './almacen.js';
import { edad } from './calculo.js';
import { rpc } from './nube.js';
import { listaSemana } from './perfil.js';
import { seccionRespaldo } from './respaldo.js';
import { barra, fechaLarga, texto } from './util.js';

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
        const { semanas, actual } = datos.rutina(a.id);
        return `<li><a href="#/ficha/${a.id}"><span class="mini">${texto(a.nombre[0])}</span><b>${texto(a.nombre)}</b><span>${texto(a.disciplina)}</span>
          <span>${semanas.length ? `Va en ${texto(nombreSemana(semanas[actual][0]))}` : 'Sin programación'}</span></a></li>`;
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

const sinEmpezar = (d) => datos.sesion(d.id).estado === 'pendiente';
const nombreSemana = (d) => `${d.bloque}, semana ${d.semana}`;

// «Listo. Jueves 3 de diciembre»
export function estadoDia(d) {
  const { estado, inicio } = datos.sesion(d.id);
  return `${{ terminada: 'Listo', 'en curso': 'A medias', pendiente: 'Pendiente' }[estado]}${inicio ? `. ${fechaLarga(inicio)}` : ''}`;
}

const rutina = (d, i) => `
  <div class="rutina">
    <a href="#/entrenador/${d.id}"><b>Día ${i + 1}: ${texto(d.foco)}</b><span>${estadoDia(d)}</span>
      <span>${[...new Set(d.prescripciones.map((p) => texto(datos.ejercicios[p.ejercicioId].nombre)))].join(', ')}</span></a>
    ${sinEmpezar(d) ? `<div>
      <a class="enlace" href="#/editar/${d.id}">Editar ejercicios</a>
      <button class="enlace" data-accion="borrarDias" data-dias="${d.id}">Eliminar día</button></div>` : ''}
  </div>`;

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
      ${x.apodo ? `<p>Nickname: <b>${texto(x.apodo)}</b></p>` : ''}
      <p>Racha: <b>${x.racha} ${x.racha === 1 ? 'día' : 'días'}</b></p>
      ${x.nacimiento ? `<p>Edad: <b>${edad(x.nacimiento)} años</b></p>` : ''}
      ${x.sexo ? `<p>Sexo: <b>${x.sexo}</b></p>` : ''}
      ${x.semana.some((hacer) => hacer.length) ? `<details data-semana="semana de ${id}"><summary>Su semana</summary>${listaSemana(x.semana)}</details>` : ''}
    </section>` : '';
}

const respuestas = ({ respuestas: r }) => (r === undefined ? '' : `
  <section>
    <h2>Sobre su entrenamiento</h2>
    ${r ? `
      <p>Objetivo: <b>${texto(r.objetivo)}</b></p>
      <p>Experiencia: <b>${texto(r.experiencia)}</b></p>
      <p>Días por semana: <b>${r.dias}</b></p>
      <p>Gimnasio: <b>${texto(r.gimnasio)}</b></p>` : '<p>Va a responder unas preguntas la próxima vez que abra la app.</p>'}
  </section>`);

export function vistaFicha(alumnoId) {
  const alumno = datos.alumno(alumnoId);
  const { semanas, actual } = datos.rutina(alumnoId);
  const anteriores = semanas.slice(0, actual).reverse();
  const ultima = semanas.at(-1)?.[0].semana;
  return `
    ${barra(alumno.nombre, 'alumnos')}
    <main class="panel dos">
      <div class="columna">
        ${semanas.slice(actual).map((dias, i) => carpeta(dias, !i)).join('')}
        ${anteriores.length ? `<h2>Semanas anteriores</h2><p>Lo que el alumno ya registró no se puede eliminar, para no perder su historial.</p>${anteriores.map((dias) => carpeta(dias)).join('')}` : ''}
        ${semanas.length ? '' : '<section><p>Este alumno todavía no tiene programación. Agrega su primer día.</p></section>'}
      </div>
      <aside class="lado">
        <section class="opciones">
          <a class="principal" href="#/nuevo/${alumnoId}">Agregar día</a>
          ${semanas.length ? `<button class="secundario" data-accion="copiarSemana" data-alumno="${alumnoId}">Copiar la semana ${ultima} como semana ${ultima + 1}</button>` : ''}
          <a class="secundario" href="#/marcas/${alumnoId}">1RM probados</a>
          ${datos.esDemo ? '' : `<a class="secundario" href="#/historial/${alumnoId}">Historial de movimientos</a>
          <a class="secundario" href="#/excel/${alumnoId}">Descargar o subir Excel</a>${claveOlvidada(alumno)}`}
        </section>
        ${respuestas(alumno)}
        ${personal(alumnoId)}
      </aside>
    </main>`;
}

let recuperacion = null; // el último enlace creado para cambiar una contraseña

const claveOlvidada = (alumno) => (recuperacion?.alumno === alumno.id
  ? `<p class="invitacion">Este enlace sirve una vez y dura 24 horas.
      ${compartir(`Hola ${alumno.nombre}, elige tu contraseña nueva de Team Grizzly aquí:`, `clave/${recuperacion.codigo}`)}</p>`
  : `<p><button class="enlace" data-accion="recuperar" data-alumno="${alumno.id}">Crear enlace para cambiar su contraseña</button></p>`);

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
