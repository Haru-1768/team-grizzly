// El Excel de un alumno: se descarga con todo lo suyo y se sube para programarle semanas.
import { acciones, datos } from './almacen.js';
import { juntarSeries, leerNumero, separarSeries } from './calculo.js';
import { sinTildes } from './figuras.js';
import { rpc } from './nube.js';
import { aFila, interpretar } from './programar.js';
import { barra, descargar, fechaCompleta, indicacion, isoLocal, texto } from './util.js';
import { deFechaExcel, escribirXlsx, leerXlsx } from './xlsx.js';

const HOJA = 'Programación';
const COLUMNAS = [
  ['Fecha', 12, 'fecha'], ['Día', 24, 'texto'], ['Bloque', 14, 'texto'], ['Semana', 9], ['Sección', 15, 'texto'], ['Ejercicio', 34, 'texto'],
  ['Series', 8], ['Tipos', 10, 'texto'], ['Reps', 10, 'texto'], ['Kg', 12, 'texto'], ['Escala', 8, 'texto'], ['Intensidad', 12, 'texto'],
  ['Descanso (s)', 13], ['Nota', 70, 'texto'],
];
const mediodia = (iso) => new Date(`${iso}T12:00:00`);

let revision = null; // lo que trae el archivo subido, hasta que se guarda

// ---------- Descargar ----------

const filasDe = (dia) => dia.prescripciones.map((p) => {
  const f = aFila(p);
  const { series, tipos, reps, kg, esfuerzo } = juntarSeries(f.series);
  return [dia.fecha, dia.foco, dia.bloque, dia.semana, f.seccion, datos.ejercicios[f.ejercicioId].nombre,
    series, tipos, reps, kg, f.escala.toUpperCase(), esfuerzo, p.descanso, f.nota];
});

function libro(alumnoId, historial) {
  const nombres = Object.values(datos.ejercicios).filter((e) => !e.archivado).map((e) => [e.nombre, e.grupo]).sort(([a], [b]) => a.localeCompare(b));
  const hechas = historial.flatMap((f) => {
    const comun = [mediodia(f.fecha), f.bloque, f.semana, datos.ejercicios[f.ejercicioId]?.nombre, indicacion(f.plan)];
    if (!f.hechas.length) return [[...comun, null, 'Sin registrar']];
    return f.hechas.map((s) => [...comun, s.kg, s.reps, s.escala === 'rpe' ? s.esfuerzo : null, s.escala === 'rir' ? s.esfuerzo : null]);
  });
  return escribirXlsx([
    { nombre: HOJA, columnas: COLUMNAS, filas: datos.diasDe(alumnoId).flatMap(filasDe), listas: { Ejercicio: `Ejercicios!$A$2:$A$${nombres.length + 1}`, Escala: '"RPE,RIR,%"' } },
    {
      nombre: 'Historial', filas: hechas,
      columnas: [['Fecha', 12, 'fecha'], ['Bloque', 14, 'texto'], ['Semana', 9], ['Ejercicio', 34, 'texto'], ['Programado', 30, 'texto'], ['Kg', 9], ['Reps o segundos', 16], ['RPE', 7], ['RIR', 7]],
    },
    {
      nombre: '1RM probados', columnas: [['Fecha', 12, 'fecha'], ['Ejercicio', 34, 'texto'], ['Kg', 9], ['Dónde fue', 30, 'texto']],
      filas: datos.marcas(alumnoId).map((m) => [m.fecha, datos.ejercicios[m.ejercicioId].nombre, m.kg, m.detalle]),
    },
    { nombre: 'Ejercicios', columnas: [['Ejercicio', 34, 'texto'], ['Grupo muscular', 18, 'texto']], filas: nombres },
  ]);
}

// ---------- Subir ----------

function leerFecha(valor) {
  if (typeof valor === 'number') return deFechaExcel(valor);
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(String(valor).trim());
  const iso = m && `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return iso && isoLocal(mediodia(iso)) === iso ? iso : null;
}

const clave = (nombre) => sinTildes(String(nombre)).trim().replace(/\s+/g, ' ');

// Pasa las filas de la hoja a días. Todo lo que no se entiende queda en «errores», con su número de fila.
function leerDias(alumnoId, [titulos, ...filas]) {
  const errores = [];
  const lugar = Object.fromEntries((titulos?.celdas ?? []).map((t, i) => [clave(t), i]));
  const faltan = COLUMNAS.filter(([t]) => !(clave(t) in lugar)).map(([t]) => `«${t}»`);
  if (faltan.length) return { errores: [`En la primera fila de la hoja «${HOJA}» faltan estas columnas: ${faltan.join(', ')}.`], dias: [] };

  const porNombre = new Map(Object.entries(datos.ejercicios).map(([id, e]) => [clave(e.nombre), id]));
  const grupos = new Map();
  let arriba = {};
  for (const { numero, celdas } of filas) {
    const c = Object.fromEntries(COLUMNAS.map(([t]) => [t, celdas[lugar[clave(t)]] ?? '']));
    if (!clave(c.Ejercicio)) continue;
    // Lo que se repite en el día se puede escribir solo en su primera fila.
    for (const t of ['Fecha', 'Día', 'Bloque', 'Semana', 'Sección', 'Escala']) if (String(c[t]).trim() === '') c[t] = arriba[t] ?? '';
    arriba = c;
    const falla = (m) => errores.push(`Fila ${numero}: ${m}`);
    const fecha = leerFecha(c.Fecha);
    const semana = leerNumero(c.Semana);
    const escala = clave(c.Escala) || 'rpe';
    const descanso = c['Descanso (s)'] === '' ? null : leerNumero(c['Descanso (s)']);
    if (escala === '%' && c.Intensidad > 0 && c.Intensidad <= 1.1) c.Intensidad = Math.round(c.Intensidad * 1000) / 10; // Excel guarda 75 % como 0,75
    const ejercicioId = porNombre.get(clave(c.Ejercicio));
    if (!fecha) falla('no entendí la fecha. Escríbela como 07-12-2026.');
    else if (!clave(c['Día'])) falla('falta el nombre del día.');
    else if (!Number.isInteger(semana) || semana < 1) falla('falta el número de semana.');
    else if (!['rpe', 'rir', '%'].includes(escala)) falla('la escala tiene que ser RPE, RIR o %.');
    else if (c['Descanso (s)'] !== '' && !(Number.isInteger(descanso) && descanso > 0 && descanso <= 1800)) falla('escribe el descanso en segundos, por ejemplo 180.');
    else if (!ejercicioId) falla(`«${c.Ejercicio}» no está en tu biblioteca. Corrige el nombre o créalo en Ejercicios.`);
    else {
      const foco = String(c['Día']).trim();
      const llave = `${fecha}|${foco}`;
      if (!grupos.has(llave)) grupos.set(llave, { fecha, foco, semana, bloque: String(c.Bloque).trim() || 'Bloque 1', filas: [] });
      try {
        const valores = Object.fromEntries([['series', 'Series'], ['tipos', 'Tipos'], ['reps', 'Reps'], ['kg', 'Kg'], ['esfuerzo', 'Intensidad']].map(([a, t]) => [a, String(c[t])]));
        grupos.get(llave).filas.push({ numero, ejercicioId, escala, descanso, seccion: String(c['Sección']), nota: String(c.Nota), series: separarSeries(valores) });
      } catch (error) {
        falla(error.message);
      }
    }
  }
  const lista = [...grupos.values()];
  return { errores, dias: errores.length ? [] : lista.map((g) => armarDia(alumnoId, g, lista, errores)) };
}

function armarDia(alumnoId, { filas, ...g }, lista, errores) {
  const esaFecha = datos.diasDe(alumnoId).filter((d) => isoLocal(d.fecha) === g.fecha);
  const unico = esaFecha.length === 1 && lista.filter((x) => x.fecha === g.fecha).length === 1;
  const previo = esaFecha.find((d) => d.foco === g.foco) ?? (unico ? esaFecha[0] : null); // así se puede cambiar el nombre de un día
  const libres = [...(previo?.prescripciones ?? [])];
  const prescripciones = [];
  for (const { numero, ...f } of filas) {
    // Lo que ya estaba conserva su identificador, por si el alumno tiene abierto el día.
    const i = libres.findIndex((p) => p.ejercicioId === f.ejercicioId);
    const id = i < 0 ? crypto.randomUUID() : libres.splice(i, 1)[0].id;
    try {
      prescripciones.push(interpretar({ ...f, id }, prescripciones));
    } catch (error) {
      errores.push(`Fila ${numero}: ${error.message}`);
    }
  }
  const dia = { ...g, id: previo?.id ?? crypto.randomUUID(), alumnoId, prescripciones };
  const semanaPasada = new Date().setHours(0, 0, 0, 0) - 7 * 24 * 3600 * 1000;
  const igual = previo && JSON.stringify(filasDe({ ...dia, fecha: previo.fecha })) === JSON.stringify(filasDe(previo));
  return {
    dia,
    estado: mediodia(g.fecha) < semanaPasada ? 'pasado'
      : igual ? 'igual'
        : !previo ? 'nuevo'
          : datos.sesion(previo.id).estado === 'pendiente' ? 'cambia' : 'empezado',
  };
}

// ---------- Pantalla ----------

export function vistaExcel(alumnoId) {
  const alumno = datos.alumno(alumnoId);
  return `
    ${barra(`${alumno.nombre}: Excel`, 'alumnos')}
    <main class="panel">
      <p><a href="#/ficha/${alumnoId}">Ver sus semanas</a></p>
      <section>
        <h2>Descargar</h2>
        <p>Trae su programación, su historial serie por serie y sus 1RM probados.</p>
        <p class="botones"><button class="secundario" data-accion="descargarExcel" data-alumno="${alumnoId}">Descargar Excel</button></p>
      </section>
      <section>
        <h2>Programar desde Excel</h2>
        <p>Sirve para cambiar muchas semanas de una vez. El alumno ve lo que está en la página: si cambias el Excel, no pasa nada hasta que lo subas.</p>
        <p>Descarga el Excel, cambia o agrega filas en la hoja «${HOJA}» y súbelo aquí. Antes de guardar verás qué cambia.
          Usa siempre uno recién descargado: uno antiguo deshace lo que hayas cambiado después en la página.
          Para eliminar un día o una semana, hazlo en <a href="#/ficha/${alumnoId}">sus semanas</a>.</p>
        <p>Cada fila es un ejercicio. En reps puedes poner <b>5</b>, <b>8-10</b> o <b>5/3/3</b>, y en intensidad <b>8</b> o <b>6-7-7,5</b>.
          En tipos, <b>W</b> es calentamiento, <b>F</b> al fallo y <b>D</b> descendente: <b>W/1/1/F</b>.</p>
        <input type="file" accept=".xlsx" data-accion="revisarExcel" data-alumno="${alumnoId}" aria-label="Excel con la programación">
      </section>
      ${revision?.alumnoId === alumnoId ? resultado(revision) : ''}
    </main>`;
}

function resultado({ archivo, errores, dias }) {
  if (errores.length) {
    return `
      <section>
        <h2>Hay que corregir el Excel</h2>
        <p>No se guardó nada. Corrige esto en ${texto(archivo)} y vuelve a subirlo:</p>
        <ul class="errores">${errores.slice(0, 20).map((e) => `<li>${texto(e)}</li>`).join('')}</ul>
        ${errores.length > 20 ? `<p>Y ${errores.length - 20} más.</p>` : ''}
      </section>`;
  }
  const con = (estado) => dias.filter((d) => d.estado === estado).length;
  const guardar = dias.filter((d) => d.estado === 'nuevo' || d.estado === 'cambia');
  const quedan = [['igual', 'sin cambios'], ['empezado', 'que el alumno ya empezó'], ['pasado', 'de hace más de una semana']]
    .filter(([e]) => con(e)).map(([e, t]) => `${con(e)} ${t}`);
  return `
    <section>
      <h2>${guardar.length ? `${guardar.length} ${guardar.length === 1 ? 'día' : 'días'} por guardar` : 'No hay nada que guardar'}</h2>
      ${quedan.length ? `<p>Estos días quedan como están: ${quedan.join(', ')}.</p>` : ''}
      ${guardar.length ? `
        <table class="comparacion">
          <thead><tr><th>Fecha</th><th>Día</th><th>Bloque</th><th>Ejercicios</th><th></th></tr></thead>
          <tbody>${guardar.map(({ dia, estado }) => `
            <tr><th>${fechaCompleta(mediodia(dia.fecha))}</th><td data-titulo="Día">${texto(dia.foco)}</td><td data-titulo="Bloque">${texto(dia.bloque)}, semana ${dia.semana}</td>
              <td data-titulo="Ejercicios">${dia.prescripciones.length}</td><td data-titulo="Qué pasa">${estado === 'nuevo' ? 'Nuevo' : 'Cambia'}</td></tr>`).join('')}</tbody>
        </table>
        <p class="botones"><button class="principal" data-accion="guardarExcel">Guardar en su programación</button></p>` : ''}
    </section>`;
}

export const accionesExcel = {
  async descargarExcel({ alumno }) {
    try {
      const historial = await rpc('historial', { alumnoId: alumno });
      descargar(libro(alumno, historial), `${datos.alumno(alumno).nombre} ${isoLocal(new Date())}.xlsx`);
      return true;
    } catch (error) {
      return error.message;
    }
  },
  async revisarExcel({ alumno }, entrada) {
    const archivo = entrada.files[0];
    if (!archivo) return true;
    revision = null;
    try {
      const filas = await leerXlsx(archivo, HOJA);
      revision = { alumnoId: alumno, archivo: archivo.name, ...(filas ? leerDias(alumno, filas) : { errores: [`Falta la hoja «${HOJA}».`], dias: [] }) };
    } catch (error) {
      return error.message;
    }
    return true;
  },
  guardarExcel() {
    const { alumnoId, dias } = revision;
    const guardado = dias.filter((d) => d.estado === 'nuevo' || d.estado === 'cambia').map(({ dia }) => acciones.guardarDia(dia)).every(Boolean);
    if (guardado) {
      revision = null;
      location.hash = `#/ficha/${alumnoId}`;
    }
    return guardado;
  },
};
