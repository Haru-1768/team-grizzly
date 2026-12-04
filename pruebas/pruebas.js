import * as c from '../js/calculo.js';
import { calzaCon } from '../js/programar.js';
import { escribirXlsx, leerXlsx } from '../js/xlsx.js';
import { comoPersona, crearBase } from './base.js';

const lista = document.querySelector('#resultados');
let fallas = 0;
let total = 0;

function anotar(nombre, ok, detalle = '') {
  total += 1;
  if (!ok) fallas += 1;
  const li = document.createElement('li');
  li.textContent = `${ok ? 'Bien' : 'FALLA'}: ${nombre}${ok ? '' : ` (${detalle})`}`;
  li.style.color = ok ? '#1f6b3a' : '#b3261e';
  lista.append(li);
}
const igual = (nombre, obtenido, esperado) =>
  anotar(nombre, JSON.stringify(obtenido) === JSON.stringify(esperado), `${JSON.stringify(obtenido)} en vez de ${JSON.stringify(esperado)}`);

// ---------- Cálculos ----------

const descarga = { porcentaje: 75, reps: [3, 3], escala: 'rpe', esfuerzo: [] };
const sugerir = (rpe) => c.sugerirCarga({
  prescripcion: descarga, numero: 1, paso: 2.5, maximoPrevio: 188, anteriores: [], hechasHoy: [],
  principalHoy: rpe && { kg: 160, reps: 3, esfuerzo: rpe },
}).kg;
igual('Principal 160×3 a RPE 8: descarga de 140 kg', sugerir(8), 140);
igual('Principal 160×3 a RPE 9: descarga baja a 135 kg', sugerir(9), 135);
igual('Sin serie principal usa el máximo anterior', sugerir(null), 140);
igual('RPE por serie 6-7-7,5', [1, 2, 3].map((n) => c.esfuerzoObjetivo({ esfuerzo: [6, 7, 7.5] }, n)), [6, 7, 7.5]);
igual('Acepta coma y punto en los decimales', [c.leerNumero('7,5'), c.leerNumero('7.5'), c.leerNumero('182-fallados')], [7.5, 7.5, null]);

const lateral = { series: 3, reps: [12, 15], escala: 'rir', esfuerzo: [2], ejercicioId: 'a' };
const hechas = (reps) => reps.map((r, i) => ({ numero: i + 1, reps: r, esfuerzo: 2, escala: 'rir', ejercicioId: 'a' }));
igual('Laterales 15, 13 y 12: todavía no sube', c.dobleProgresion(lateral, hechas([15, 13, 12])), { enTope: 1, total: 3, tope: 15, subir: false });
igual('Laterales 15, 15 y 15: sube la carga', c.dobleProgresion(lateral, hechas([15, 15, 15])).subir, true);
igual('Una serie sin RIR anotado no se marca como más pesada', c.desvios(lateral, { ...hechas([12])[0], esfuerzo: null }), []);

igual('Lee «12-15», «5», «40 s» y «20 min»', ['12-15', '5', '40 s', '20 min', '8/8/9'].map((t) => c.leerReps(t)), [
  { reps: [12, 15], unidad: 'reps' }, { reps: [5, 5], unidad: 'reps' }, { reps: [40, 40], unidad: 'seg' }, { reps: [20, 20], unidad: 'min' }, null]);

const casillas = (filas) => filas.map(([kg, reps, esfuerzo, tipo = '']) => ({ kg, reps, esfuerzo, tipo }));
const leer = (filas, escala = 'rpe') => { try { return c.leerSeries(casillas(filas), escala); } catch (error) { return error.message; } };
igual('Una casilla vacía vale lo de arriba', leer([['', '5', '8'], ['', '', ''], ['', '', '']]),
  { series: 3, reps: [5, 5], unidad: 'reps', esfuerzo: [8], porcentaje: null, detalle: null, tipos: [] });
igual('Cada serie puede llevar sus kilos, reps y RPE', leer([['100', '5', '7'], ['102,5', '3', '8']]),
  { series: 2, reps: [3, 5], unidad: 'reps', esfuerzo: [7, 8], porcentaje: null, detalle: [{ reps: [5, 5], kg: 100 }, { reps: [3, 3], kg: 102.5 }], tipos: [] });
igual('Explica qué falta', [leer([['', '', '8']]), leer([['', '5', ''], ['', '', '8']]), leer([['', '5', '75'], ['', '', '80']], '%')],
  ['en la serie 1 faltan las reps.', 'falta el RPE de la primera serie.', 'escribe un porcentaje, el mismo para todas las series.']);
const variada = leer([['100', '5', '6'], ['', '', '7'], ['0', '8-10', '']]);
igual('Lo guardado se vuelve a editar igual', c.leerSeries(c.escribirSeries({ ...variada, escala: 'rpe' }), 'rpe'), variada);
igual('El peso que pone el entrenador manda sobre el sugerido',
  c.sugerirCarga({ prescripcion: { ...variada, escala: 'rpe' }, numero: 1, paso: 2.5, maximoPrevio: 200, anteriores: [], hechasHoy: [] }).kg, 100);
igual('Compara cada serie con sus propias reps y kilos',
  [[1, 95, 5], [3, 60, 8]].map(([numero, kg, reps]) => c.desvios(variada, { numero, kg, reps, esfuerzo: 7, escala: 'rpe' })), [['menos peso', 'más pesada'], []]);

const conTipos = leer([['60', '5', '', 'W'], ['', '3', '', 'W'], ['100', '5', '8'], ['', '', ''], ['', '10', '', 'F']]);
igual('El calentamiento no cuenta para las reps, los kilos ni el RPE del resto', conTipos, {
  series: 5, reps: [5, 10], unidad: 'reps', esfuerzo: [8], porcentaje: null,
  detalle: [[5, 60], [3, 60], [5, 100], [5, 100], [10, 100]].map(([r, kg]) => ({ reps: [r, r], kg })), tipos: ['W', 'W', '', '', 'F'] });
igual('Una serie al fallo pide RPE 10, y una de calentamiento no pide nada', [1, 3, 5].map((n) => c.esfuerzoObjetivo({ ...conTipos, escala: 'rpe' }, n)), [null, 8, 10]);
igual('Las series con tipo también se vuelven a editar igual', c.leerSeries(c.escribirSeries({ ...conTipos, escala: 'rpe' }), 'rpe'), conTipos);
igual('Una serie normal no hereda nada del calentamiento', c.heredado(casillas([['60', '5', '8', 'W'], ['', '', '']]), 1), { kg: '', reps: '', esfuerzo: '', tipo: '' });

// ---------- Buscar un ejercicio ----------

const [bp, jalon, trotadora] = [['BP agarre cerrado', 'Barra', 'Pecho'], ['Jalón al pecho', 'Polea', 'Espalda'], ['Trotadora', 'Máquina', 'Cardio']]
  .map(([nombre, equipo, grupo]) => ({ nombre, equipo, grupo }));
igual('Se busca en cualquier orden, sin tildes y con otros nombres', [
  [bp, 'press de banca'], [bp, 'cerrado press'], [bp, 'press inclinado'], [jalon, 'jalon pecho'], [jalon, 'jalón con cable'], [jalon, 'poleas'], [trotadora, 'cardio'], [trotadora, ''],
].map(([e, busca]) => calzaCon(e, busca)), [true, true, false, true, true, true, true, true]);

// ---------- La rutina ----------

const [listo, medias, pendiente] = ['terminada', 'en curso', 'pendiente'];
igual('Va en la semana más avanzada que empezó, y pasa a la otra cuando la completa', [
  [], [[pendiente], [pendiente]], [[listo, pendiente], [pendiente]], [[listo, pendiente], [medias], [pendiente]], [[listo, listo], [pendiente]], [[listo], [listo]],
].map(c.semanaActual), [0, 0, 0, 1, 1, 1]);
const tiene = [[1, 1], [1, 2], [2, 3], [2, 4]].map(([semana, orden]) => ({ bloque: 'A', semana, orden }));
igual('Un día se pone en cualquier lugar sin mover los demás', [
  [tiene, 1, 2], [tiene, 2, 1], [tiene, 2, 9], [tiene, 1, 1], [tiene, 3, 1], [tiene.filter((d) => d.semana === 2 || d.orden === 1), 1, 2], [[], 1, 1],
].map(([dias, semana, n]) => c.ordenPara(dias, { bloque: 'A', semana }, n)), [1.5, 2.5, 5, 0, 5, 2, 1]);

// ---------- Tiempo y mejoras ----------
igual('El tiempo cuenta las reps y el descanso, aunque no esté programado', [
  { series: 3, reps: [10, 12], unidad: 'reps', escala: 'rir', descanso: 60 }, { series: 2, reps: [5, 5], unidad: 'reps', escala: 'rpe', descanso: null },
  { series: 2, reps: [40, 40], unidad: 'seg', escala: 'rir', descanso: null }, { series: 1, reps: [20, 20], unidad: 'min', escala: 'rpe', descanso: null },
].map((p) => c.tiempoEstimado({ ...p, detalle: null, tipos: [] })), [324, 400, 260, 1200]);
igual('Solo avisa cuando la mejor serie mejoró', [[[100, 5], [105, 5]], [[100, 5], [100, 6]], [[100, 5], [110, 3]], [[100, 5], [90, 8]], [[100, 5], [100, 5]]]
  .map((par) => c.mejora(...par.map(([kg, reps]) => [{ kg, reps, tipo: 'normal' }, { kg: 200, reps: 9, tipo: 'calentamiento' }]).reverse())), [{ kg: 5 }, { reps: 1 }, null, null, null]);

igual('La edad cambia el día del cumpleaños', ['2000-12-04', '2000-12-05', '2000-01-31', '2001-11-01'].map((f) => c.edad(f, new Date(2026, 11, 4))), [26, 25, 26, 25]);

// ---------- Excel ----------

const ida = (filas) => c.juntarSeries(c.escribirSeries({ ...filas, escala: 'rpe' }));
igual('En Excel, cada ejercicio ocupa una fila', [ida(variada), ida(leer([['', '5', '6'], ['', '', '7'], ['', '', '7,5']]))], [
  { series: 3, tipos: '', reps: '5/5/8-10', kg: '100/100/0', esfuerzo: '6-7-7' }, { series: 3, tipos: '', reps: '5', kg: '', esfuerzo: '6-7-7,5' }]);
const vuelta = (filas) => c.leerSeries(c.separarSeries(Object.fromEntries(Object.entries(ida(filas)).map(([k, v]) => [k, String(v)]))), 'rpe');
const cardio = leer([['', '20 min', '6'], ['', '10 min', '']]);
igual('Lo que sale a Excel vuelve igual', [vuelta(variada), vuelta(conTipos), vuelta(cardio)], [variada, conTipos, cardio]);
const separar = (valores) => { try { return c.separarSeries({ series: '3', tipos: '', reps: '5', kg: '', esfuerzo: '8', ...valores }).length; } catch (error) { return error.message; } };
igual('Avisa si Excel cambió un valor a fecha o si sobran valores', [separar({}), separar({ reps: '46366' }), separar({ esfuerzo: '6-7-8-9' })],
  [3, 'Excel convirtió un valor en fecha. Ponle formato de texto a esa celda y escríbelo de nuevo.', 'hay más valores que series.']);

const columnas = [['Fecha', 12, 'fecha'], ['Texto', 20, 'texto'], ['Número', 9]];
const hoja = { nombre: 'Día & más', columnas, filas: [[new Date(2026, 11, 7, 12), ' <6-7> «ñ»\n"b"', 7.5], [null, '', 0]] };
igual('Un Excel escrito por la app se lee igual', (await leerXlsx(escribirXlsx([{ ...hoja, nombre: 'Otra', filas: [] }, hoja]), hoja.nombre)).map((f) => [f.numero, ...f.celdas]),
  [[1, 'Fecha', 'Texto', 'Número'], [2, 46363, ' <6-7> «ñ»\n"b"', 7.5], [3, null, null, 0]]);
igual('Rechaza un archivo que no es Excel', await leerXlsx(new Blob(['hola']), 'x').catch((error) => error.message), 'Ese archivo no es un Excel. Guárdalo como .xlsx y vuelve a subirlo.');

// ---------- Permisos ----------

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const COACH = '00000000-0000-0000-0000-00000000000c';
const id = (n) => `10000000-0000-0000-0000-0000000000${n}`;

async function permisos() {
  const db = await crearBase();
  await db.exec(`
    insert into invitaciones (codigo, nombre, rol) values ('${A}', 'A', 'alumno'), ('${B}', 'B', 'alumno'), ('${COACH}', 'Coach', 'entrenador');
    insert into invitaciones (codigo, nombre, vence_en) values ('${id('99')}', 'Vencida', now() - interval '1 day');
    insert into auth.users (id, raw_user_meta_data) values
      ('${A}', '{"invitacion":"${A}", "rol":"entrenador"}'), ('${B}', '{"invitacion":"${B}"}'), ('${COACH}', '{"invitacion":"${COACH}"}');
    insert into notas_privadas values ('${A}', 'nota del entrenador');
    insert into ejercicios (id, nombre, grupo) values ('${id('01')}', 'Sentadilla de prueba', 'Cuádriceps');
    insert into bloques values ('${id('11')}', '${A}', 'Bloque A', true), ('${id('12')}', '${B}', 'Bloque B', true), ('${id('13')}', '${A}', 'Borrador', false);
    insert into dias (id, bloque_id, semana, foco) values
      ('${id('21')}', '${id('11')}', 1, 'A'), ('${id('22')}', '${id('12')}', 1, 'B'), ('${id('23')}', '${id('13')}', 1, 'Borrador');
    insert into prescripciones (id, dia_id, orden, seccion, ejercicio_id, series, reps_min, reps_max, esfuerzo) values
      ('${id('31')}', '${id('21')}', 1, 'Fuerza', '${id('01')}', 3, 3, 3, '{6,7,7.5}'),
      ('${id('32')}', '${id('22')}', 1, 'Fuerza', '${id('01')}', 3, 3, 3, '{8}');
    insert into sesiones (id, alumno_id, dia_id) values ('${id('42')}', '${B}', '${id('22')}');
    insert into series values ('${id('42')}', '${id('32')}', 1, '${id('01')}', 100, 3, 8);
  `);

  // Ejecuta como una persona con sesión iniciada. Devuelve las filas, o «rechazado».
  async function como(quien, sql) {
    try {
      const r = await comoPersona(db, quien, sql);
      return r.fields.length ? r.rows.length : r.affectedRows;
    } catch {
      return 'rechazado';
    }
  }
  const serieDe = (sesion, presc, n) => `insert into series values ('${id(sesion)}', '${id(presc)}', ${n}, '${id('01')}', 100, 3, 7.5)`;

  igual('A ve solo su programación publicada', await como(A, 'select * from prescripciones'), 1);
  igual('A no ve las series de B', await como(A, 'select * from series'), 0);
  igual('A no ve el perfil de B', await como(A, 'select * from perfiles'), 1);
  igual('A no lee las notas privadas del entrenador', await como(A, 'select * from notas_privadas'), 0);
  igual('A no puede convertirse en entrenador', await como(A, `update perfiles set rol = 'entrenador'`), 0);
  igual('A no puede cambiar su programación', await como(A, 'update prescripciones set series = 1'), 0);
  igual('A abre su sesión', await como(A, `insert into sesiones (id, alumno_id, dia_id) values ('${id('41')}', '${A}', '${id('21')}')`), 1);
  igual('A registra su serie', await como(A, serieDe('41', '31', 1)), 1);
  igual('Repetir el envío no duplica la serie', await como(A, serieDe('41', '31', 1)), 'rechazado');
  igual('A corrige su serie', await como(A, 'update series set kg = 102.5'), 1);
  igual('A no escribe en la sesión de B', await como(A, serieDe('42', '32', 2)), 'rechazado');
  igual('A no abre una sesión a nombre de B', await como(A, `insert into sesiones (alumno_id, dia_id) values ('${B}', '${id('22')}')`), 'rechazado');
  igual('A no borra las series de B', await como(A, `delete from series where sesion_id = '${id('42')}'`), 0);
  igual('A no se marca como revisado', await como(A, `insert into revisiones values ('${id('41')}')`), 'rechazado');
  igual('El entrenador ve las series de todos', await como(COACH, 'select * from series'), 2);
  igual('El entrenador no reescribe lo ya entrenado', await como(COACH, `update prescripciones set series = 5 where id = '${id('31')}'`), 'rechazado');
  igual('Sin iniciar sesión no se ve nada', await como(null, 'select * from perfiles'), 'rechazado');
  igual('Sin iniciar sesión no se llama a ninguna función', await como(null, `select leer_todo('{}')`), 'rechazado');

  const cuenta = (codigo) => db.query(`insert into auth.users (raw_user_meta_data) values ('{"invitacion":"${codigo}"}')`).then(() => 'creada', () => 'rechazada');
  igual('Sin invitación no se crea una cuenta', await cuenta(''), 'rechazada');
  igual('Una invitación sirve una sola vez', await cuenta(A), 'rechazada');
  igual('Una invitación vencida no sirve', await cuenta(id('99')), 'rechazada');
  igual('El rol sale de la invitación, no de lo que mande la persona', (await db.query(`select rol from perfiles where id = '${A}'`)).rows[0].rol, 'alumno');
  igual('Un alumno no puede invitar', await como(A, `select invitar('{"nombre":"X"}')`), 'rechazado');

  const leer = async (quien) => (await comoPersona(db, quien, `select leer_todo('{}') as r`)).rows[0].r;
  const deA = await leer(A);
  igual('A recibe solo su perfil, sus días y sus series', [deA.alumnos.length, deA.dias.length, Object.keys(deA.series).length], [1, 1, 1]);
  igual('El entrenador recibe a todos', (await leer(COACH)).alumnos.length, 2);
  const serie = JSON.stringify({ diaId: id('21'), prescripcionId: id('31'), numero: 2, ejercicioId: id('01'), kg: 110, reps: 3, esfuerzo: 8 });
  await como(A, `select guardar_serie('${serie}')`);
  igual('Enviar dos veces la misma serie la deja una vez', [await como(A, `select guardar_serie('${serie}')`), await como(A, 'select * from series')], [1, 2]);
  const inicio = async () => new Date((await leer(A)).sesiones[id('21')].inicio).toDateString();
  const deAyer = { ...JSON.parse(serie), hora: Date.now() - 24 * 3600 * 1000 };
  await db.exec(`delete from series where sesion_id = '${id('41')}'`);
  await como(A, `select guardar_serie('${JSON.stringify(deAyer)}')`);
  await como(A, `select guardar_serie('${JSON.stringify({ ...deAyer, numero: 1, hora: Date.now() + 9e9 })}')`);
  igual('Lo que se entrenó sin señal queda con la hora en que se hizo, y nunca en el futuro', [
    await inicio(), (await db.query('select count(*)::int as n from series where guardada_en > now()')).rows[0].n], [new Date(deAyer.hora).toDateString(), 0]);
  igual('B no registra series en el día de A', await como(B, `select guardar_serie('${serie}')`), 'rechazado');
  igual('Un alumno no cambia su programación con las funciones', await como(A, `select guardar_dia('{"id":"${id('77')}","alumnoId":"${A}","bloque":"X","semana":1,"foco":"X","fecha":"2026-01-01","prescripciones":[]}')`), 'rechazado');
  igual('Un alumno no borra un día', [await como(A, `select borrar_dia('{"id":"${id('23')}"}')`), (await db.query(`select * from dias where id = '${id('23')}'`)).rows.length], [1, 1]);

  const conDetalle = { id: id('78'), alumnoId: A, bloque: 'Bloque A', semana: 2, foco: 'Detalle', orden: 7.5, prescripciones: [{
    id: id('79'), seccion: 'Fuerza', tipo: 'normal', ejercicioId: id('01'), series: 2, reps: [3, 5], unidad: 'reps', escala: 'rpe', esfuerzo: [8],
    porcentaje: null, principalId: null, detalle: [{ reps: [5, 5], kg: 100 }, { reps: [3, 3], kg: null }], nota: '', descanso: 180, tipos: ['W', 'F'] }] };
  await comoPersona(db, COACH, 'select guardar_dia($1::jsonb)', [JSON.stringify(conDetalle)]);
  igual('Los días llegan con su orden', (await leer(A)).dias.map((d) => d.orden).sort(), [0, 7.5]);
  igual('Los kilos y reps de cada serie llegan al alumno', (await leer(A)).dias.find((d) => d.id === id('78')).prescripciones[0].detalle.map((s) => [s.kg, s.reps[0]]), [[100, 5], [null, 3]]);
  await como(A, `select guardar_serie('${JSON.stringify({ diaId: id('78'), prescripcionId: id('79'), numero: 1, ejercicioId: id('01'), kg: 60, reps: 5, esfuerzo: null })}')`);
  const conW = await leer(A);
  igual('Llegan el descanso y el tipo de cada serie, y el calentamiento queda aparte', [
    conW.dias.find((d) => d.id === id('78')).prescripciones.map((p) => [p.descanso, p.tipos]), conW.series[`${id('78')}|${id('79')}|1`].tipo,
  ], [[[180, ['W', 'F']]], 'calentamiento']);
  await db.exec(`delete from sesiones where dia_id = '${id('78')}'; delete from dias where id = '${id('78')}'`);

  const deBiblioteca = { id: id('02'), nombre: 'Bici', grupo: 'Cuádriceps', paso: 1, medida: 'tiempo', equipo: 'Máquina', otros: ['Femoral'], dibujo: 'squat', archivado: true, alternativas: [id('01')] };
  await comoPersona(db, COACH, 'select guardar_ejercicio($1::jsonb)', [JSON.stringify(deBiblioteca)]);
  const { id: _, ...esperado } = deBiblioteca;
  const ordenar = (e) => Object.entries(e).sort();
  igual('Un ejercicio vuelve como se guardó, aunque esté eliminado de la biblioteca', ordenar((await leer(COACH)).ejercicios[id('02')]), ordenar(esperado));
  await db.exec(`delete from ejercicio_alternativas where ejercicio_id = '${id('02')}'; delete from ejercicios where id = '${id('02')}'`);

  const enBiblioteca = async () => (await db.query(`select count(*)::int as n, count(*) filter (where medida = 'minutos')::int as cardio from ejercicios`)).rows[0];
  const biblioteca = await enBiblioteca();
  await db.exec(await (await fetch('../supabase/ejercicios.sql')).text());
  igual('Cargar la biblioteca otra vez no repite nada', [biblioteca.cardio > 15, await enBiblioteca()], [true, biblioteca]);

  const marca = (n) => `select guardar_marca('${JSON.stringify({ id: id(n), alumnoId: A, ejercicioId: id('01'), kg: 182.5, fecha: '2026-06-14', detalle: 'Test' })}')`;
  await como(COACH, marca('81'));
  await como(COACH, marca('81'));
  igual('A recibe su 1RM probado una sola vez, y B no lo ve', [(await leer(A)).marcas.map((m) => [m.kg, m.fecha]), (await leer(B)).marcas], [[[182.5, '2026-06-14']], []]);
  igual('Un alumno no anota ni borra un 1RM', [
    await como(A, marca('82')), await como(A, `select borrar_marca('{"id":"${id('81')}"}')`), (await leer(A)).marcas.length], ['rechazado', 1, 1]);
  await como(COACH, `select borrar_marca('{"id":"${id('81')}"}')`);
  igual('El entrenador borra un 1RM', (await leer(COACH)).marcas, []);

  const respuestas = { objetivo: 'Ganar fuerza', experiencia: '2 a 5 años', dias: 4, gimnasio: 'X' };
  const antes = (await leer(A)).alumnos[0].respuestas;
  await como(A, `select guardar_respuestas('${JSON.stringify({ ...respuestas, dias: 3 })}')`);
  await como(A, `select guardar_respuestas('${JSON.stringify(respuestas)}')`);
  igual('A cambia sus respuestas y el entrenador las recibe', [antes, (await leer(COACH)).alumnos.map((a) => a.respuestas && ordenar(a.respuestas))], [null, [ordenar(respuestas), null]]);
  igual('B no ve ni cambia las respuestas de A', [
    await como(B, 'select * from respuestas'), await como(B, 'update respuestas set dias = 1'), await como(B, `insert into respuestas values ('${A}', '', '', 1, '')`)], [0, 0, 'rechazado']);

  // ---------- Perfil, semana y amigos ----------

  const personal = async (quien) => (await comoPersona(db, quien, `select personal('{}') as r`)).rows[0].r;
  const pedir = (quien, funcion, p) => comoPersona(db, quien, `select ${funcion}($1::jsonb)`, [JSON.stringify(p)]).then(() => 'listo', (e) => e.message);
  const perfil = (apodo) => ({ apodo, nacimiento: '2000-05-20', sexo: 'Mujer' });
  await db.exec(`update auth.users set email = id || '@ejemplo.cl'`);
  igual('Para seguir a alguien hay que tener nickname', await pedir(A, 'seguir', { apodo: 'Puma' }), 'Primero elige tu nickname, para que sepan quién eres.');
  igual('Un nickname es de una sola persona y no lleva espacios', [
    await pedir(A, 'guardar_personal', perfil('Oso')), await pedir(B, 'guardar_personal', perfil('oSO')),
    await pedir(B, 'guardar_personal', perfil('el puma')), await pedir(B, 'guardar_personal', perfil('Puma')),
  ], ['listo', 'Ese nickname ya está ocupado. Prueba con otro.', 'El nickname lleva de 3 a 20 letras o números, sin espacios.', 'listo']);
  await pedir(B, 'guardar_semana', { dia: 1, hacer: ['Pecho'] });
  await pedir(B, 'guardar_semana', { dia: 1, hacer: ['Espalda', 'Bíceps'] });
  igual('Cada persona recibe su correo, sus datos y su semana', [(await personal(B)).yo.correo, (await personal(B)).yo.nacimiento, (await personal(B)).yo.semana],
    [`${B}@ejemplo.cl`, '2000-05-20', [['Espalda', 'Bíceps'], [], [], [], [], [], []]]);

  igual('Solo se encuentra a alguien por su nickname exacto', [await pedir(A, 'seguir', { apodo: 'Pum' }), await pedir(A, 'seguir', { apodo: 'puma' })],
    ['Nadie usa ese nickname. Revisa que esté igual.', 'listo']);
  const campos = async () => (await personal(A)).sigo.map((x) => Object.keys(x).sort());
  igual('Mientras no lo acepten, A ve solo el nickname de B', [await campos(), (await personal(B)).seguidores.map((x) => [x.apodo, x.aceptado])],
    [[['aceptado', 'apodo', 'id']], [['Oso', false]]]);
  igual('A no puede aceptarse a nombre de B', [
    await pedir(A, 'aceptar', { seguidor: A }), await como(A, 'update seguidos set aceptado = true'), await campos(),
    await como(A, `insert into seguidos values ('${A}', '${COACH}', true)`), await como(A, `update seguidos set seguidor = '${B}'`),
  ], ['listo', 0, [['aceptado', 'apodo', 'id']], 'rechazado', 'rechazado']);
  await pedir(B, 'aceptar', { seguidor: A });
  igual('Cuando lo aceptan, A ve el nickname, la racha y la semana de B, y nada más', [await campos(), (await personal(A)).sigo[0].semana[0]],
    [[['aceptado', 'apodo', 'id', 'racha', 'semana']], ['Espalda', 'Bíceps']]);
  igual('A no lee por otro lado los datos de B', [
    await como(A, 'select * from datos_personales'), await como(A, 'select * from semana_propia'), (await personal(A)).alumnos,
    (await comoPersona(db, A, `select tarjeta('${B}') as r`)).rows[0].r.apodo, await como(A, `update datos_personales set apodo = null where persona_id = '${B}'`),
  ], [1, 0, {}, null, 0]);
  igual('El entrenador recibe el perfil de sus alumnos', Object.values((await personal(COACH)).alumnos).map((x) => [x.apodo, x.sexo]).sort(), [['Oso', 'Mujer'], ['Puma', 'Mujer']]);
  await pedir(B, 'dejar', { seguidor: A });
  igual('B puede quitar a A, y A puede volver a pedirlo', [await campos(), await pedir(A, 'seguir', { apodo: 'Puma' }), await campos()], [[], 'listo', [['aceptado', 'apodo', 'id']]]);
  igual('Sin iniciar sesión no se ve ningún perfil', await como(null, `select personal('{}')`), 'rechazado');

  const medida = { que: 'Peso', fecha: '2026-11-02', valor: 72.5 };
  await pedir(B, 'guardar_medida', { ...medida, valor: 73 });
  await pedir(B, 'guardar_medida', medida);
  await pedir(B, 'guardar_medida', { ...medida, que: 'Cintura', valor: 80 });
  await pedir(B, 'guardar_medida', { ...medida, que: 'Cintura', valor: null });
  igual('B anota, corrige y borra sus medidas, y el entrenador las recibe', [(await personal(B)).yo.medidas, (await personal(COACH)).alumnos[B].medidas].map((m) => m.map(ordenar)), [[ordenar(medida)], [ordenar(medida)]]);
  igual('A no ve ni cambia las medidas de B, ni siendo su amigo', [
    await como(A, 'select * from medidas'), (await comoPersona(db, A, `select medidas_de('${B}') as r`)).rows[0].r, (await personal(A)).yo.medidas,
    await como(A, 'delete from medidas'), await como(A, `insert into medidas values ('${B}', '2026-11-03', 'Peso', 90)`), await como(null, 'select * from medidas'),
  ], [0, [], [], 0, 'rechazado', 'rechazado']);
  igual('Solo se anotan medidas conocidas', /check/.test(await pedir(B, 'guardar_medida', { ...medida, que: 'Cuello' })), true);

  const racha = async (...hace) => {
    await db.exec(`delete from series where sesion_id = '${id('41')}'`);
    for (const [i, n] of hace.entries()) {
      await db.exec(`insert into series values ('${id('41')}', '${id('31')}', ${i + 1}, '${id('01')}', 100, 3, 8, now() - interval '${n} days')`);
    }
    return (await personal(A)).yo.racha;
  };
  igual('La racha aguanta 3 días sin entrenar y se corta al cuarto', [await racha(), await racha(0), await racha(0, 0, 1, 5), await racha(0, 1, 6), await racha(4, 5), await racha(5, 6)], [0, 1, 3, 2, 2, 0]);

  await db.exec(`update series set guardada_en = now() - interval '3 minutes' - (2 - numero) * interval '7 minutes' where sesion_id = '${id('41')}'`);
  const duraciones = async () => Object.values((await leer(A)).sesiones).map((s) => s.segundos).filter(Boolean);
  igual('La duración es el tiempo entre la primera serie y la última', [await duraciones(), (await personal(A)).yo.entrenos], [[420], 1]);
  await db.exec(`update series set guardada_en = now() - interval '5 hours' where sesion_id = '${id('41')}' and numero = 1`);
  igual('Una pausa de horas no cuenta como entrenamiento', await duraciones(), []);

  const historial = async (quien, de) => (await comoPersona(db, quien, `select historial('{"alumnoId":"${de}"}') as r`)).rows[0].r;
  await db.exec(`update series set guardada_en = now() - interval '200 days' where sesion_id = '${id('41')}'`);
  igual('El historial llega más atrás que las 12 semanas de la copia', [
    Object.keys((await leer(A)).series).length, (await historial(COACH, A)).map((f) => f.hechas.length)], [0, [2]]);
  igual('B no ve el historial de A', await historial(B, A), []);

  // ---------- Contraseña olvidada ----------

  await db.exec(`update auth.users set email = 'b@ejemplo.cl' where id = '${B}'; insert into auth.sessions values ('${A}'), ('${B}')`);
  const enlacePara = async (quien) => (await comoPersona(db, COACH, `select recuperar('{"alumnoId":"${quien}"}') as c`)).rows[0].c;
  const cambiar = (codigo, clave) => comoPersona(db, null, 'select cambiar_clave($1::jsonb) as correo', [JSON.stringify({ codigo, clave })])
    .then((r) => r.rows[0].correo, () => 'rechazado');
  const anulado = await enlacePara(B);
  const vigente = await enlacePara(B);
  igual('Un alumno no puede crear enlaces ni ver los que hay', [await como(A, `select recuperar('{"alumnoId":"${B}"}')`), await como(A, 'select * from recuperaciones')], ['rechazado', 0]);
  igual('Crear otro enlace anula el anterior', await cambiar(anulado, 'nueva-clave'), 'rechazado');
  igual('Una contraseña corta no gasta el enlace', [await cambiar(vigente, 'corta'), await cambiar(vigente, 'nueva-clave')], ['rechazado', 'b@ejemplo.cl']);
  igual('El enlace cambia solo esa cuenta y cierra sus sesiones', [
    (await db.query(`select id from auth.users where encrypted_password = md5('nueva-clave')`)).rows, (await db.query('select user_id from auth.sessions')).rows,
  ], [[{ id: B }], [{ user_id: A }]]);
  igual('Un enlace sirve una sola vez', await cambiar(vigente, 'otra-clave'), 'rechazado');
  const vencido = await enlacePara(B);
  await db.exec(`update recuperaciones set vence_en = now() - interval '1 minute'`);
  igual('Un enlace vencido no sirve', await cambiar(vencido, 'otra-clave'), 'rechazado');

  // ---------- Respaldo ----------

  const respaldar = async (quien) => (await comoPersona(db, quien, `select respaldo('{}') as r`)).rows[0].r;
  const restaurar = async (base, quien, copia) => (await comoPersona(base, quien, 'select restaurar($1::jsonb) as n', [JSON.stringify(copia)])).rows[0].n;
  const contar = async (base) => (await base.query(`select (select count(*)::int from dias) as dias, (select count(*)::int from series) as series,
    (select count(*)::int from ejercicios) as ejercicios, (select count(*)::int from notas_privadas) as notas, (select count(*)::int from respuestas) as respuestas,
    (select count(*)::int from datos_personales) as personales, (select count(*)::int from semana_propia) as semanas, (select count(*)::int from seguidos) as seguidos,
    (select count(*)::int from medidas) as medidas`)).rows[0];
  const copia = await respaldar(COACH);
  const completo = await contar(db);

  const deAlumno = await respaldar(A);
  igual('El respaldo de un alumno trae solo lo suyo', [deAlumno.perfiles.length, deAlumno.series.length, deAlumno.notas_privadas.length], [1, 2, 0]);
  igual('Si no falta nada, recuperar no cambia nada', [await restaurar(db, COACH, copia), await contar(db)], [0, completo]);
  await db.exec('delete from series; delete from sesiones; delete from bloques;');
  await restaurar(db, COACH, copia);
  igual('Recupera lo borrado por error', await contar(db), completo);
  igual('Un alumno no puede cargar un respaldo', await restaurar(db, B, { ...copia, ejercicios: [{ id: id('66'), nombre: 'Colado', grupo: 'X', paso_kg: 1 }] }).catch(() => 'rechazado'), 'rechazado');

  const antigua = structuredClone(copia);
  for (const t of ['respuestas', 'datos_personales', 'semana_propia', 'seguidos', 'medidas']) delete antigua[t];
  for (const d of antigua.dias) { delete d.orden; d.fecha = '2026-01-11'; }
  for (const e of antigua.ejercicios) for (const campo of ['medida', 'equipo', 'otros', 'dibujo', 'archivado']) delete e[campo];
  for (const p of antigua.prescripciones) { delete p.descanso; delete p.tipos; }
  await db.exec('delete from series; delete from sesiones; delete from bloques;');
  await restaurar(db, COACH, antigua);
  await db.exec('update series set guardada_en = now()');
  igual('También recupera un respaldo de antes de los tipos de serie, las respuestas y la rutina sin fechas', [
    await contar(db), (await leer(COACH)).dias.map((d) => [d.orden, d.prescripciones.map((p) => p.tipos.length)])], [completo, [[10, [0]], [10, [0]], [10, []]]]);

  // Se pierde el proyecto completo: base vacía y cada persona crea otra cuenta, con otro identificador.
  const nueva = await crearBase();
  const cuentaNueva = (n, nombre, rol) => nueva.exec(`
    insert into invitaciones (codigo, nombre, rol) values ('${id(n)}', '${nombre}', '${rol}');
    insert into auth.users (id, raw_user_meta_data) values ('${id(n)}', '{"invitacion":"${id(n)}"}');`);
  await cuentaNueva('51', 'Coach', 'entrenador');
  await cuentaNueva('52', 'A', 'alumno');
  await restaurar(nueva, id('51'), copia);
  const seriesDe = async (n) => (await comoPersona(nueva, id(n), 'select * from series')).rows.length;
  igual('En un proyecto nuevo, A recupera su historial y lo de B espera', [await seriesDe('52'), (await contar(nueva)).series], [2, 2]);
  await cuentaNueva('53', 'B', 'alumno');
  await restaurar(nueva, id('51'), copia);
  igual('Cuando B crea su cuenta, se recupera todo', [await seriesDe('53'), await contar(nueva)], [1, completo]);

  await nueva.exec('delete from series; delete from sesiones; delete from bloques;');
  await nueva.exec(`delete from auth.users where id = '${id('52')}'`);
  await cuentaNueva('54', 'A', 'alumno');
  await cuentaNueva('55', 'A', 'alumno');
  await restaurar(nueva, id('51'), copia);
  igual('Si dos alumnos se llaman igual, no se mezclan', [await seriesDe('54'), await seriesDe('55')], [0, 0]);
}

try {
  await permisos();
} catch (error) {
  anotar('Cargar la base de datos de prueba', false, error.message);
}
document.querySelector('#resumen').textContent = fallas ? `${fallas} de ${total} pruebas fallaron` : `Las ${total} pruebas pasaron`;
