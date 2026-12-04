// El progreso del alumno: sus entrenamientos, el gráfico por semana, estadísticas, medidas y calendario.
import { acciones, datos } from './almacen.js';
import { leerNumero, mejora, numero } from './calculo.js';
import { miniatura, resumen } from './figuras.js';
import { avatar, diaSemana, duracion, fechaCorta, fechaLarga, isoLocal, lunesDe, marco, mayuscula, texto } from './util.js';

const SEMANAS = 12; // las que trae la copia del celular
const sumar = (lista, valor) => lista.reduce((t, x) => t + valor(x), 0);
const tiempo = (segundos) => (segundos ? duracion(segundos) : '0 min');

// Lo que hizo en un día. El calentamiento no cuenta.
export function entreno({ id, fecha }) {
  const dia = datos.dia(id);
  const series = datos.series(id).filter((s) => s.tipo !== 'calentamiento');
  // Los segundos de una plancha no son repeticiones.
  const conReps = series.filter((s) => dia.prescripciones.find((p) => p.id === s.prescripcionId)?.unidad === 'reps');
  return { dia, fecha, series, segundos: datos.duracion(id), volumen: sumar(conReps, (s) => s.kg * s.reps), reps: sumar(conReps, (s) => s.reps) };
}

// Del más reciente al más antiguo.
const entrenos = (alumnoId = datos.yo.id) => datos.entrenados(alumnoId).map(entreno).filter((e) => e.series.length);

// ---------- El gráfico ----------

const MEDIDAS_GRAFICO = {
  volumen: { nombre: 'Volumen', escribir: (v) => `${numero(v)} kg`, eje: numero, unidad: 1 },
  segundos: { nombre: 'Duración', escribir: tiempo, eje: (v) => `${numero(v / 3600)} h`, unidad: 3600 },
  reps: { nombre: 'Repeticiones', escribir: (v) => `${numero(v)} reps`, eje: numero, unidad: 1 },
};
let medida = 'volumen'; // lo cargado desde una planilla no trae los tiempos
let elegida = SEMANAS - 1; // la semana que se está mirando; la última es esta

// Cada cuánto va una línea del gráfico, para que los números queden redondos.
function escalon(mayor) {
  const base = 10 ** Math.floor(Math.log10(mayor / 3));
  return [1, 2, 5, 10].map((n) => n * base).find((n) => mayor / n <= 4);
}

export function grafico(lista) {
  if (!lista.length) return '';
  const { escribir, eje, unidad } = MEDIDAS_GRAFICO[medida];
  const esta = lunesDe(new Date());
  const lunes = Array.from({ length: SEMANAS }, (_, i) => new Date(esta.getFullYear(), esta.getMonth(), esta.getDate() - 7 * (SEMANAS - 1 - i)));
  const valores = lunes.map((l) => sumar(lista.filter((e) => lunesDe(e.fecha).getTime() === l.getTime()), (e) => e[medida]));
  const salto = escalon(Math.max(...valores, unidad) / unidad) * unidad;
  const lineas = Math.max(1, Math.ceil(Math.max(...valores) / salto));
  const [ALTO, ARRIBA, IZQUIERDA] = [132, 10, 13]; // la izquierda va en porcentaje, para que el gráfico se adapte al ancho
  const y = (v) => ARRIBA + ALTO * (1 - v / (salto * lineas));
  const ancho = (100 - IZQUIERDA) / SEMANAS;
  const cuando = (i) => (i === SEMANAS - 1 ? 'esta semana' : `semana del ${fechaCorta(lunes[i])}`);
  return `
    <section class="grafico" aria-label="Últimas ${SEMANAS} semanas">
      <h2>${escribir(valores[elegida])} <span>${cuando(elegida)}</span></h2>
      <div>
        <svg width="100%" height="${ALTO + ARRIBA + 24}" aria-hidden="true">
          ${Array.from({ length: lineas + 1 }, (_, i) => i * salto).map((v) => `
            <line x1="${IZQUIERDA}%" x2="100%" y1="${y(v)}" y2="${y(v)}"/><text x="${IZQUIERDA - 2}%" y="${y(v) + 4}" text-anchor="end">${v ? eje(v) : 0}</text>`).join('')}
          ${valores.map((v, i) => `
            ${v ? `<svg x="${IZQUIERDA + (i + 0.2) * ancho}%" y="${Math.min(y(v), y(0) - 4)}" width="${ancho * 0.6}%" height="${Math.max(y(0) - y(v), 4)}"><rect class="${i === elegida || elegida === SEMANAS - 1 ? 'hecho' : ''}" width="100%" height="200%" rx="4"/></svg>` : ''}
            ${i % 3 ? '' : `<text x="${IZQUIERDA + (i + 0.5) * ancho}%" y="${y(0) + 20}" text-anchor="middle">${fechaCorta(lunes[i])}</text>`}`).join('')}
        </svg>
        <p>${valores.map((v, i) => `<button data-accion="verSemana" data-i="${i}" aria-pressed="${i === elegida}" aria-label="${mayuscula(cuando(i))}: ${escribir(v)}"></button>`).join('')}</p>
      </div>
      <p class="opciones">${Object.entries(MEDIDAS_GRAFICO).map(([m, { nombre }]) => `<button data-accion="medirPor" data-medida="${m}" aria-pressed="${m === medida}">${nombre}</button>`).join('')}</p>
    </section>`;
}

export const graficoDe = (alumnoId) => grafico(entrenos(alumnoId));

// ---------- Los entrenamientos hechos ----------

// Cuántos ejercicios le salieron mejor que la vez anterior.
const mejoras = ({ dia }) => dia.prescripciones.filter((p) => {
  const series = datos.series(dia.id, p.id);
  return series.length && mejora(series, datos.ultimaVez(dia, series[0].ejercicioId, p.tipo)?.series ?? []);
}).length;

export const cifras = (e) => `
  <dl class="medido">
    ${e.segundos ? `<div><dt>Tiempo</dt><dd>${tiempo(e.segundos)}</dd></div>` : ''}
    <div><dt>Volumen</dt><dd>${numero(e.volumen)} kg</dd></div>
    <div><dt>Mejoras</dt><dd>${mejoras(e)}</dd></div>
  </dl>`;

// El entrenador ve además de quién es y algún detalle.
export function tarjeta(e, alumno, detalle = '') {
  const hechos = new Map();
  for (const s of e.series) hechos.set(s.ejercicioId, (hechos.get(s.ejercicioId) ?? 0) + 1);
  const lista = [...hechos].filter(([id]) => datos.ejercicios[id]);
  const otros = lista.length - 3;
  return `
    <li><a href="#/${alumno ? 'entrenador' : 'dia'}/${e.dia.id}">
      ${alumno ? `<span class="persona">${avatar(alumno.nombre)}<span><b>${texto(alumno.nombre)}</b>${fechaLarga(e.fecha)}</span></span>` : `<span>${fechaLarga(e.fecha)}</span>`}
      <h3>${texto(e.dia.foco)}</h3>
      ${cifras(e)}
      <ul>${lista.slice(0, 3).map(([id, n]) => `<li>${miniatura(datos.ejercicios[id])}<span>${n} ${n === 1 ? 'serie' : 'series'} de ${texto(datos.ejercicios[id].nombre)}</span></li>`).join('')}</ul>
      ${otros > 0 ? `<span>Ver ${otros} ${otros === 1 ? 'ejercicio' : 'ejercicios'} más</span>` : ''}
      ${detalle}
    </a></li>`;
}

// Lo que va en el perfil, debajo de la foto: el gráfico, los accesos y lo último que entrenó.
export function progreso(accesos) {
  const lista = entrenos();
  const [ultimos, resto] = [lista.slice(0, 5), lista.slice(5)];
  return `
    ${grafico(lista)}
    ${accesos}
    <section class="entrenos">
      <h2>Entrenamientos</h2>
      ${lista.length ? `<ol>${ultimos.map((e) => tarjeta(e)).join('')}</ol>` : '<p>Aquí va a quedar cada entrenamiento que registres.</p>'}
      ${resto.length ? `<details data-semana="mis-entrenos"><summary>Ver ${resto.length} más</summary><ol>${resto.map((e) => tarjeta(e)).join('')}</ol></details>` : ''}
    </section>`;
}

// ---------- Estadísticas ----------

export function vistaEstadisticas() {
  const desde = lunesDe(new Date());
  desde.setDate(desde.getDate() - 21);
  const lista = entrenos().filter((e) => e.fecha >= desde);
  const series = new Map();
  for (const s of lista.flatMap((e) => e.series)) series.set(s.ejercicioId, (series.get(s.ejercicioId) ?? 0) + 1);
  const marcas = datos.marcas(datos.yo.id).filter((m) => datos.ejercicios[m.ejercicioId]);
  return marco('Estadísticas', 'perfil', `
    ${lista.length ? `
      <section>
        <h2>Últimas 4 semanas</h2>
        <ul class="datos">${[['Entrenamientos', lista.length], ['Tiempo', tiempo(sumar(lista, (e) => e.segundos))], ['Volumen', `${numero(sumar(lista, (e) => e.volumen))} kg`],
          ['Repeticiones', numero(sumar(lista, (e) => e.reps))]].map(([n, v]) => `<li><span>${n}</span><b>${v}</b></li>`).join('')}</ul>
      </section>
      ${resumen([...series].filter(([id]) => datos.ejercicios[id]).map(([id, n]) => [datos.ejercicios[id], n]), 'Músculos que trabajaste')}` : '<section><p>Cuando entrenes, aquí vas a ver qué músculos trabajas y cuánto.</p></section>'}
    ${marcas.length ? `
      <section>
        <h2>Tus 1RM</h2>
        <ul class="datos">${marcas.map((m) => `<li><span>${texto(datos.ejercicios[m.ejercicioId].nombre)}<br>${fechaCorta(m.fecha)}</span><b>${numero(m.kg)} kg</b></li>`).join('')}</ul>
      </section>` : ''}`, 'perfil');
}

// ---------- Medidas ----------

const MEDIDAS = { Peso: 'kg', Grasa: '%', Cintura: 'cm', Cadera: 'cm', Pecho: 'cm', Brazo: 'cm', Muslo: 'cm', Pantorrilla: 'cm' };
let que = 'Peso';
const dia = (iso) => new Date(`${iso}T12:00:00`);

// La última de cada tipo: «Peso: 72,5 kg».
export const ultimasMedidas = (medidas = []) => Object.entries(MEDIDAS).flatMap(([m, unidad]) => {
  const ultima = medidas.find((x) => x.que === m);
  return ultima ? [[m, `${numero(ultima.valor)} ${unidad}`, fechaCorta(dia(ultima.fecha))]] : [];
});

function linea(lista) {
  const [primera, ultima] = [dia(lista.at(-1).fecha), dia(lista[0].fecha)];
  const valores = lista.map((m) => m.valor);
  const [menor, mayor] = [Math.min(...valores), Math.max(...valores)];
  const punto = (m) => [((dia(m.fecha) - primera) / (ultima - primera)) * 100, mayor === menor ? 50 : 8 + ((mayor - m.valor) / (mayor - menor)) * 84];
  return `
    <svg class="linea-medida" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="De ${numero(valores.at(-1))} a ${numero(valores[0])} ${MEDIDAS[que]}">
      <polyline points="${lista.map(punto).join(' ')}"/></svg>
    <p class="extremos"><span>${fechaCorta(primera)}</span><span>${fechaCorta(ultima)}</span></p>`;
}

export function vistaMedidas() {
  const lista = (datos.personal.yo.medidas ?? []).filter((m) => m.que === que);
  const hoy = isoLocal(new Date());
  return marco('Medidas', 'perfil', `
    <p class="opciones">${Object.keys(MEDIDAS).map((m) => `<button data-accion="verMedida" data-que="${m}" aria-pressed="${m === que}">${m}</button>`).join('')}</p>
    <section class="grafico">
      ${lista.length ? `<h2>${numero(lista[0].valor)} ${MEDIDAS[que]} <span>${fechaCorta(dia(lista[0].fecha))}</span></h2>` : `<h2>${que}</h2>`}
      ${lista.length > 1 ? linea(lista) : ''}
      <form class="anotar-medida" data-accion="guardarMedida">
        <label>${que} en ${MEDIDAS[que]} <input id="valor" name="valor" inputmode="decimal" autocomplete="off" required></label>
        <label>Fecha <input name="fecha" type="date" value="${hoy}" max="${hoy}" required></label>
        <button class="principal">Guardar</button>
      </form>
      <p>Tus medidas las ven solo tú y tu entrenador.</p>
    </section>
    ${lista.length ? `
      <section><ul class="datos">${lista.map((m) => `
        <li><span>${fechaCorta(dia(m.fecha))}</span><b>${numero(m.valor)} ${MEDIDAS[que]}</b>
          <button data-accion="borrarMedida" data-fecha="${m.fecha}" aria-label="Borrar lo del ${fechaCorta(dia(m.fecha))}">×</button></li>`).join('')}</ul></section>` : ''}`, 'perfil');
}

// ---------- Calendario ----------

const mes = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric' });

// Solo los días que ya entrenó: la rutina sigue sin fechas.
export function vistaCalendario() {
  const hechos = new Map(entrenos().map((e) => [isoLocal(e.fecha), e]));
  const hoy = new Date();
  const meses = [0, 1, 2].map((n) => new Date(hoy.getFullYear(), hoy.getMonth() - n, 1));
  return marco('Calendario', 'perfil', `
    <p>Los días que entrenaste. Toca uno para ver lo que hiciste.</p>
    ${meses.map((m) => {
      const dias = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      const celda = (n) => {
        const fecha = new Date(m.getFullYear(), m.getMonth(), n);
        const e = hechos.get(isoLocal(fecha));
        const clase = isoLocal(fecha) === isoLocal(hoy) ? 'aria-current="date"' : '';
        return `<td ${clase}>${e ? `<a href="#/dia/${e.dia.id}" aria-label="${n}: ${texto(e.dia.foco)}">${n}</a>` : n}</td>`;
      };
      const celdas = [...Array.from({ length: diaSemana(m) }, () => '<td></td>'), ...Array.from({ length: dias }, (_, i) => celda(i + 1))];
      return `
        <section>
          <table class="mes">
            <caption>${mayuscula(mes.format(m))}</caption>
            <thead><tr>${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((d) => `<th scope="col"><abbr title="${d}">${d[0]}</abbr></th>`).join('')}</tr></thead>
            <tbody>${Array.from({ length: Math.ceil(celdas.length / 7) }, (_, i) => `<tr>${celdas.slice(i * 7, i * 7 + 7).join('')}</tr>`).join('')}</tbody>
          </table>
        </section>`;
    }).join('')}`, 'perfil');
}

export const accionesProgreso = {
  medirPor({ medida: m }) { medida = m; },
  verSemana({ i }) { elegida = Number(i); },
  verMedida({ que: m }) { que = m; },
  guardarMedida(_, f) {
    const valor = leerNumero(f.valor.value);
    if (!valor || valor >= 1000) return 'Escribe la medida con números, por ejemplo 72,5.';
    return acciones.guardarMedida({ que, fecha: f.fecha.value, valor: Math.round(valor * 10) / 10 }) && { aviso: 'Medida guardada.' };
  },
  borrarMedida({ fecha }) {
    const antes = datos.personal.yo.medidas.find((m) => m.que === que && m.fecha === fecha);
    return acciones.guardarMedida({ que, fecha, valor: null }) && { aviso: 'Medida borrada.', deshacer: () => acciones.guardarMedida(antes) };
  },
};
