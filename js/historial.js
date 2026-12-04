// Historial de un alumno por movimiento: lo programado, lo hecho y cómo va su máximo estimado.
import { datos } from './almacen.js';
import { mejorMaximo } from './calculo.js';
import { miniatura } from './figuras.js';
import { barra, conEsfuerzo, fechaCompleta, indicacion, marco, texto } from './util.js';

function contenido(alumnoId, ejercicio, ejercicioId, ruta) {
  const { filas, problema } = datos.historial(alumnoId);
  return `
    ${problema ? `<p>${texto(problema)}</p>` : ''}
    ${!filas ? (problema ? '' : '<p>Cargando…</p>')
      : ejercicio ? movimiento(filas.filter((f) => f.ejercicioId === ejercicioId)) : movimientos(ruta, filas)}`;
}

export function vistaHistorial(alumnoId, ejercicioId) {
  const alumno = datos.alumno(alumnoId);
  const ejercicio = datos.ejercicios[ejercicioId];
  return `
    ${barra(ejercicio ? `${alumno.nombre}: ${ejercicio.nombre}` : `${alumno.nombre}: historial`, 'alumnos', '', ejercicio ? `historial/${alumnoId}` : `ficha/${alumnoId}`)}
    <main class="panel">
      ${contenido(alumnoId, ejercicio, ejercicioId, `historial/${alumnoId}`)}
    </main>`;
}

// Lo mismo, visto por el alumno.
export function vistaMovimientos(ejercicioId) {
  const ejercicio = datos.ejercicios[ejercicioId];
  return marco(ejercicio?.nombre ?? 'Tus ejercicios', 'perfil', contenido(datos.yo.id, ejercicio, ejercicioId, 'movimientos'), ejercicio ? 'movimientos' : 'perfil');
}

function movimientos(ruta, filas) {
  const grupos = new Map();
  for (const f of filas.filter((x) => x.hechas.length && datos.ejercicios[x.ejercicioId])) {
    if (!grupos.has(f.ejercicioId)) grupos.set(f.ejercicioId, []);
    grupos.get(f.ejercicioId).push(f);
  }
  if (!grupos.size) return '<p>Todavía no hay ninguna serie registrada.</p>';
  const nombre = (id) => datos.ejercicios[id].nombre;
  return `<section><ul class="filas">${[...grupos].sort(([a], [b]) => nombre(a).localeCompare(nombre(b))).map(([id, veces]) => `
    <li><a href="#/${ruta}/${id}">${miniatura(datos.ejercicios[id])}<b>${texto(nombre(id))}</b><span>${texto(datos.ejercicios[id].grupo)}</span>
      <span>${veces.length} ${veces.length === 1 ? 'vez' : 'veces'}</span>
      <span>${fechaCompleta(veces[0].fecha)}: ${veces[0].hechas.map((s) => conEsfuerzo(s, veces[0].plan.unidad)).join(' / ')}</span></a></li>`).join('')}</ul></section>`;
}

const movimiento = (filas) => `
  <section><table class="comparacion">
    <thead><tr><th>Día</th><th>Programado</th><th>Hecho</th><th>Máximo estimado</th></tr></thead>
    <tbody>${filas.map((f) => {
      const maximo = mejorMaximo(f.hechas);
      return `
        <tr>
          <th>${fechaCompleta(f.fecha)}<br>${texto(f.bloque)}, semana ${f.semana}</th>
          <td data-titulo="Programado">${indicacion(f.plan)}</td>
          <td data-titulo="Hecho">${f.hechas.map((s) => `<div>${conEsfuerzo(s, f.plan.unidad)}</div>`).join('') || 'Sin registrar'}</td>
          <td data-titulo="Máximo">${maximo ? `${Math.round(maximo)} kg` : ''}</td>
        </tr>`;
    }).join('')}</tbody>
  </table>
  <p>El máximo se estima solo con series de 1 a 5 reps a RPE 7 o más.</p></section>`;
