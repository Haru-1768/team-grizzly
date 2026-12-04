// El Excel de un alumno: se descarga con todo lo suyo y se sube para programarle semanas.
import { acciones, datos } from './almacen.js';
import { juntarSeries, leerNumero, ordenPara, separarSeries } from './calculo.js';
import { sinTildes } from './figuras.js';
import { rpc } from './nube.js';
import { aFila, interpretar } from './programar.js';
import { barra, descargar, indicacion, isoLocal, texto } from './util.js';
import { escribirXlsx, leerXlsx } from './xlsx.js';

const HOJA = 'Programación';
const COLUMNAS = [
  ['Bloque', 14, 'texto'], ['Semana', 9], ['Día', 6], ['Nombre', 24, 'texto'], ['Sección', 15, 'texto'], ['Ejercicio', 34, 'texto'],
  ['Series', 8], ['Tipos', 10, 'texto'], ['Reps', 10, 'texto'], ['Kg', 12, 'texto'], ['Escala', 8, 'texto'], ['Intensidad', 12, 'texto'],
  ['Descanso (s)', 13], ['Nota', 70, 'texto'],
];

let revision = null; // lo que trae el archivo subido, hasta que se guarda

// ---------- Descargar ----------

const filasDe = (dia, numeroDia) => dia.prescripciones.map((p) => {
  const f = aFila(p);
  const { series, tipos, reps, kg, esfuerzo } = juntarSeries(f.series);
  return [dia.bloque, dia.semana, numeroDia, dia.foco, f.seccion, datos.ejercicios[f.ejercicioId].nombre,
    series, tipos, reps, kg, f.escala.toUpperCase(), esfuerzo, p.descanso, f.nota];
});

function libro(alumnoId, historial) {
  const nombres = Object.values(datos.ejercicios).filter((e) => !e.archivado).map((e) => [e.nombre, e.grupo]).sort(([a], [b]) => a.localeCompare(b));
  const hechas = historial.flatMap((f) => {
    const comun = [new Date(`${f.fecha}T12:00:00`), f.bloque, f.semana, datos.ejercicios[f.ejercicioId]?.nombre, indicacion(f.plan)];
    if (!f.hechas.length) return [[...comun, null, 'Sin registrar']];
    return f.hechas.map((s) => [...comun, s.kg, s.reps, s.escala === 'rpe' ? s.esfuerzo : null, s.escala === 'rir' ? s.esfuerzo : null]);
  });
  // La programación parte un mes antes de la semana en que va; todo lo anterior está en el historial.
  const { semanas, actual } = datos.rutina(alumnoId);
  const programacion = semanas.slice(Math.max(0, actual - 4)).flatMap((dias) => dias.flatMap((d, i) => filasDe(d, i + 1)));
  return escribirXlsx([
    { nombre: HOJA, columnas: COLUMNAS, filas: programacion, listas: { Ejercicio: `Ejercicios!$A$2:$A$${nombres.length + 1}`, Escala: '"RPE,RIR,%"' } },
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

const clave = (nombre) => sinTildes(String(nombre)).trim().replace(/\s+/g, ' ');

// Pasa las filas de la hoja a días. Todo lo que no se entiende queda en «errores», con su número de fila.
function leerDias(alumnoId, [titulos, ...filas]) {
  const errores = [];
  const lugar = Object.fromEntries((titulos?.celdas ?? []).map((t, i) => [clave(t), i]));
  const faltan = COLUMNAS.filter(([t]) => !(clave(t) in lugar)).map(([t]) => `«${t}»`);
  if (faltan.length) return { errores: [`En la primera fila de la hoja «${HOJA}» faltan estas columnas: ${faltan.join(', ')}. Descarga un Excel nuevo y usa ese.`], dias: [] };

  const porNombre = new Map(Object.entries(datos.ejercicios).map(([id, e]) => [clave(e.nombre), id]));
  const grupos = new Map();
  let arriba = {};
  for (const { numero, celdas } of filas) {
    const c = Object.fromEntries(COLUMNAS.map(([t]) => [t, celdas[lugar[clave(t)]] ?? '']));
    if (!clave(c.Ejercicio)) continue;
    // Lo que se repite en el día se puede escribir solo en su primera fila.
    for (const t of ['Bloque', 'Semana', 'Día', 'Nombre', 'Sección', 'Escala']) if (String(c[t]).trim() === '') c[t] = arriba[t] ?? '';
    arriba = c;
    const falla = (m) => errores.push(`Fila ${numero}: ${m}`);
    const semana = leerNumero(c.Semana);
    const numeroDia = leerNumero(c['Día']);
    const escala = clave(c.Escala) || 'rpe';
    const descanso = c['Descanso (s)'] === '' ? null : leerNumero(c['Descanso (s)']);
    if (escala === '%' && c.Intensidad > 0 && c.Intensidad <= 1.1) c.Intensidad = Math.round(c.Intensidad * 1000) / 10; // Excel guarda 75 % como 0,75
    const ejercicioId = porNombre.get(clave(c.Ejercicio));
    if (!Number.isInteger(semana) || semana < 1) falla('falta el número de semana.');
    else if (!Number.isInteger(numeroDia) || numeroDia < 1) falla('en «Día» escribe 1 para el primero de la semana, 2 para el segundo.');
    else if (!clave(c.Nombre)) falla('falta el nombre del día.');
    else if (!['rpe', 'rir', '%'].includes(escala)) falla('la escala tiene que ser RPE, RIR o %.');
    else if (c['Descanso (s)'] !== '' && !(Number.isInteger(descanso) && descanso > 0 && descanso <= 1800)) falla('escribe el descanso en segundos, por ejemplo 180.');
    else if (!ejercicioId) falla(`«${c.Ejercicio}» no está en tu biblioteca. Corrige el nombre o créalo en Ejercicios.`);
    else {
      const bloque = String(c.Bloque).trim() || 'Bloque 1';
      const llave = `${bloque}|${semana}|${numeroDia}`;
      if (!grupos.has(llave)) grupos.set(llave, { bloque, semana, numeroDia, foco: String(c.Nombre).trim(), filas: [] });
      try {
        const valores = Object.fromEntries([['series', 'Series'], ['tipos', 'Tipos'], ['reps', 'Reps'], ['kg', 'Kg'], ['esfuerzo', 'Intensidad']].map(([a, t]) => [a, String(c[t])]));
        grupos.get(llave).filas.push({ numero, ejercicioId, escala, descanso, seccion: String(c['Sección']), nota: String(c.Nota), series: separarSeries(valores) });
      } catch (error) {
        falla(error.message);
      }
    }
  }
  const todos = datos.diasDe(alumnoId); // los que ya tiene y, al final, también los que trae el Excel
  return { errores, dias: errores.length ? [] : [...grupos.values()].map((g) => armarDia(alumnoId, g, todos, errores)) };
}

function armarDia(alumnoId, { filas, numeroDia, ...g }, todos, errores) {
  const previo = datos.semanaDe({ alumnoId, ...g })[numeroDia - 1];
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
  const dia = { ...g, id: previo?.id ?? crypto.randomUUID(), alumnoId, prescripciones, orden: previo?.orden ?? ordenPara(todos, g, numeroDia) };
  if (!previo) {
    todos.push(dia);
    todos.sort((a, b) => a.orden - b.orden);
  }
  return {
    dia, numeroDia,
    estado: !previo ? 'nuevo'
      : JSON.stringify(filasDe(dia, 1)) === JSON.stringify(filasDe(previo, 1)) ? 'igual'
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
        <p>Cada fila es un ejercicio. En día va su número en la semana: <b>1</b>, <b>2</b>, <b>3</b>. En reps puedes poner <b>5</b>, <b>8-10</b> o <b>5/3/3</b>, y en intensidad <b>8</b> o <b>6-7-7,5</b>.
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
  const quedan = [['igual', 'sin cambios'], ['empezado', 'que el alumno ya empezó']]
    .filter(([e]) => con(e)).map(([e, t]) => `${con(e)} ${t}`);
  return `
    <section>
      <h2>${guardar.length ? `${guardar.length} ${guardar.length === 1 ? 'día' : 'días'} por guardar` : 'No hay nada que guardar'}</h2>
      ${quedan.length ? `<p>Estos días quedan como están: ${quedan.join(', ')}.</p>` : ''}
      ${guardar.length ? `
        <table class="comparacion">
          <thead><tr><th>Día</th><th>Semana</th><th>Ejercicios</th><th></th></tr></thead>
          <tbody>${guardar.map(({ dia, numeroDia, estado }) => `
            <tr><th>Día ${numeroDia}: ${texto(dia.foco)}</th><td data-titulo="Semana">${texto(dia.bloque)}, semana ${dia.semana}</td>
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
