// Los 1RM que un alumno probó en un test o competencia. El estimado va aparte: sale de sus series.
import { acciones, datos } from './almacen.js';
import { leerNumero, numero } from './calculo.js';
import { miniatura } from './figuras.js';
import { barra, fechaCompleta, isoLocal, texto } from './util.js';

let porBorrar = null; // el 1RM que espera confirmación

export function vistaMarcas(alumnoId) {
  const alumno = datos.alumno(alumnoId);
  const marcas = datos.marcas(alumnoId);
  const hoy = isoLocal(new Date());
  const catalogo = Object.entries(datos.ejercicios).filter(([, e]) => !e.archivado && !e.medida).sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre));
  const suyos = new Set(datos.diasDe(alumnoId).flatMap((d) => d.prescripciones.map((p) => p.ejercicioId)));
  const opciones = (titulo, lista) => `<optgroup label="${titulo}">${lista.map(([id, e]) => `<option value="${id}">${texto(e.nombre)}</option>`).join('')}</optgroup>`;
  return `
    ${barra(`${alumno.nombre}: 1RM probados`, 'alumnos')}
    <main class="panel dos">
      <div class="columna">
        <p><a href="#/ficha/${alumnoId}">Ver sus semanas</a></p>
        ${[...new Set(marcas.map((m) => m.ejercicioId))].map((id) => movimiento(alumnoId, id, marcas.filter((m) => m.ejercicioId === id))).join('')
          || '<section><p>Todavía no hay ningún 1RM anotado.</p></section>'}
      </div>
      <aside class="lado">
        <section>
          <h2>Anotar un 1RM</h2>
          <form class="ficha" data-accion="guardarMarca" data-alumno="${alumnoId}">
            <label>Movimiento <select name="ejercicio" required><option value="">Elige uno</option>
              ${opciones('De su rutina', catalogo.filter(([id]) => suyos.has(id)))}${opciones('Otros', catalogo.filter(([id]) => !suyos.has(id)))}</select></label>
            <label>Kilos <input name="kg" inputmode="decimal" autocomplete="off" required></label>
            <label>Fecha <input name="fecha" type="date" value="${hoy}" max="${hoy}" required></label>
            <label>Dónde fue (opcional) <input name="detalle" placeholder="Test o competencia"></label>
            <button class="principal">Guardar 1RM</button>
          </form>
        </section>
      </aside>
    </main>`;
}

function movimiento(alumnoId, ejercicioId, marcas) {
  const e = datos.ejercicios[ejercicioId];
  const estimado = datos.maximoPrevio(alumnoId, ejercicioId);
  return `
    <section class="tarjeta">
      <header>${miniatura(e)}<div><h2>${texto(e.nombre)}</h2>
        <p>${estimado ? `Estimado con sus últimas series: ${Math.round(estimado)} kg` : 'Sin series recientes para estimar su máximo.'}</p></div></header>
      <table class="marcas">
        <thead><tr><th>Probado</th><th>Fecha</th><th>Dónde fue</th><th></th></tr></thead>
        <tbody>${marcas.map((m) => `
          <tr><td><b>${numero(m.kg)} kg</b></td><td>${fechaCompleta(m.fecha)}</td><td>${texto(m.detalle)}</td>
            <td><button class="enlace" data-accion="borrarMarca" data-id="${m.id}" aria-label="${porBorrar === m.id ? 'Sí, borrar' : 'Borrar'} ${numero(m.kg)} kg">${porBorrar === m.id ? 'Sí, borrar' : 'Borrar'}</button></td></tr>`).join('')}</tbody>
      </table>
    </section>`;
}

export const accionesMarcas = {
  guardarMarca({ alumno }, f) {
    const kg = leerNumero(f.kg.value);
    if (!kg) return 'Escribe los kilos, por ejemplo 182,5.';
    return acciones.guardarMarca({
      id: crypto.randomUUID(), alumnoId: alumno, ejercicioId: f.ejercicio.value, kg, fecha: f.fecha.value, detalle: f.detalle.value.trim(),
    });
  },
  borrarMarca({ id }) {
    if (porBorrar !== id) {
      porBorrar = id;
      return true;
    }
    porBorrar = null;
    return acciones.borrarMarca(id);
  },
};
