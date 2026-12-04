// Cálculos de entrenamiento. Funciones puras: no tocan la pantalla ni guardan nada.

// Porcentaje del máximo según "repeticiones posibles" = reps hechas + reps en reserva.
// Ejemplo: 3 reps a RPE 8 son 5 repeticiones posibles, o sea 86,3 %.
const CURVA = {
  1: 100, 1.5: 97.8, 2: 95.5, 2.5: 93.9, 3: 92.2, 3.5: 90.7, 4: 89.2, 4.5: 87.8,
  5: 86.3, 5.5: 85, 6: 83.7, 6.5: 82.4, 7: 81.1, 7.5: 79.9, 8: 78.6, 8.5: 77.4,
  9: 76.2, 9.5: 75.1, 10: 73.9, 10.5: 72.3, 11: 70.7, 11.5: 69.4, 12: 68,
  12.5: 66.7, 13: 65.3, 13.5: 64, 14: 62.6,
};

export function fraccionDelMaximo(reps, rpe) {
  const valor = CURVA[reps + (10 - rpe)];
  return valor ? valor / 100 : null;
}

export function maximoEstimado(kg, reps, rpe) {
  const f = fraccionDelMaximo(reps, rpe);
  return f && kg > 0 && reps > 0 ? kg / f : null;
}

export function redondear(kg, paso) {
  return Math.round(kg / paso) * paso;
}

// Solo las series de 1 a 5 reps con RPE 7 o más dan una estimación confiable.
export function mejorMaximo(series) {
  const valores = series
    .filter((s) => s.escala === 'rpe' && s.reps >= 1 && s.reps <= 5 && s.esfuerzo >= 7)
    .map((s) => maximoEstimado(s.kg, s.reps, s.esfuerzo))
    .filter(Boolean);
  return valores.length ? Math.max(...valores) : null;
}

// Cada serie puede ser normal (''), de calentamiento (W), al fallo (F) o descendente (D).
export const tipoSerie = (prescripcion, numero) => prescripcion.tipos?.[numero - 1] || '';

// Los números de las series que cuentan: todas menos el calentamiento.
export function deTrabajo(prescripcion) {
  const todas = Array.from({ length: prescripcion.series }, (_, i) => i + 1);
  return todas.filter((n) => tipoSerie(prescripcion, n) !== 'W');
}

// El esfuerzo puede ser uno para todas las series ([8]) o uno por serie ([6, 7, 7.5]).
export function esfuerzoObjetivo(prescripcion, numero) {
  const tipo = tipoSerie(prescripcion, numero);
  if (tipo === 'W') return null;
  if (tipo === 'F') return prescripcion.escala === 'rir' ? 0 : 10;
  const e = prescripcion.esfuerzo;
  if (!e.length) return null;
  return e.length === 1 ? e[0] : e[numero - 1];
}

// Reps y kilos pedidos en una serie. Solo hay detalle cuando las series no son todas iguales.
export const pedido = (prescripcion, numero) => ({ reps: prescripcion.reps, kg: null, ...prescripcion.detalle?.[numero - 1] });

/**
 * Carga sugerida para una serie, con la explicación que ve el alumno.
 * principalHoy: serie principal ya registrada hoy (para las descargas).
 * maximoPrevio: máximo estimado de la última sesión de ese ejercicio.
 */
export function sugerirCarga({ prescripcion, numero, paso, principalHoy, maximoPrevio, anteriores, hechasHoy }) {
  const { reps, kg } = pedido(prescripcion, numero);
  if (kg) return { kg, motivo: 'Lo puso tu entrenador.' };
  if (['W', 'D'].includes(tipoSerie(prescripcion, numero))) {
    const igual = anteriores.find((s) => s.numero === numero);
    return { kg: igual ? igual.kg : null, motivo: igual ? 'El mismo peso de la última vez.' : '' };
  }
  if (prescripcion.porcentaje) {
    const deHoy = principalHoy && maximoEstimado(principalHoy.kg, principalHoy.reps, principalHoy.esfuerzo);
    const base = deHoy || maximoPrevio;
    if (!base) return { kg: null, motivo: 'Registra primero la serie principal para calcular este peso.' };
    const kg = redondear((base * prescripcion.porcentaje) / 100, paso);
    return {
      kg,
      motivo: deHoy
        ? `${prescripcion.porcentaje} % de tu máximo estimado de hoy (${Math.round(base)} kg).`
        : prescripcion.principalId
          ? 'Provisorio. Se ajusta cuando registres la serie principal.'
          : `${prescripcion.porcentaje} % de tu último máximo estimado (${Math.round(base)} kg).`,
    };
  }

  const objetivo = esfuerzoObjetivo(prescripcion, numero);
  if (prescripcion.escala === 'rpe' && objetivo && maximoPrevio) {
    const f = fraccionDelMaximo(reps[0], objetivo);
    if (f) return { kg: redondear(maximoPrevio * f, paso), motivo: 'Sale de tu última sesión: ajústalo para llegar al RPE pedido.' };
  }

  const ultimaHoy = hechasHoy.at(-1);
  if (ultimaHoy) return { kg: ultimaHoy.kg, motivo: '' };
  const previa = anteriores.find((s) => s.numero === numero) || anteriores.at(-1);
  return { kg: previa ? previa.kg : null, motivo: previa ? 'El mismo peso de la última vez.' : '' };
}

// Doble progresión: se sube la carga cuando todas las series llegan al tope del rango
// sin gastar más reservas de las indicadas.
export function dobleProgresion(prescripcion, series) {
  const cuentan = deTrabajo(prescripcion);
  const [minimo, tope] = prescripcion.reps;
  const parejas = cuentan.every((n) => `${pedido(prescripcion, n).reps}` === `${prescripcion.reps}`);
  if (prescripcion.escala !== 'rir' || !parejas || tope === minimo) return null;
  const enTope = series.filter(
    (s) => cuentan.includes(s.numero) && s.reps >= tope && s.esfuerzo >= esfuerzoObjetivo(prescripcion, s.numero),
  ).length;
  return { enTope, total: cuentan.length, tope, subir: enTope === cuentan.length };
}

// Qué tiene de distinto una serie respecto de lo programado. Lista vacía = salió según el plan.
export function desvios(prescripcion, serie) {
  if (tipoSerie(prescripcion, serie.numero) === 'W') return [];
  const avisos = [];
  const objetivo = esfuerzoObjetivo(prescripcion, serie.numero);
  const { reps, kg } = pedido(prescripcion, serie.numero);
  if (serie.reps < reps[0]) avisos.push(serie.reps === 0 ? 'fallada' : 'menos reps');
  if (serie.kg < kg) avisos.push('menos peso');
  if (objetivo !== null && serie.esfuerzo !== null) {
    if (serie.escala === 'rpe' && serie.esfuerzo - objetivo >= 1) avisos.push('más pesada');
    if (serie.escala === 'rir' && objetivo - serie.esfuerzo >= 2) avisos.push('más pesada');
  }
  if (serie.ejercicioId !== prescripcion.ejercicioId) avisos.push('sustituida');
  return avisos;
}

// Qué semana le toca al alumno, según cómo están sus días: la más avanzada que ya empezó, o la siguiente si esa está completa.
export function semanaActual(semanas) {
  const empezada = semanas.findLastIndex((dias) => dias.some((estado) => estado !== 'pendiente'));
  if (empezada < 0) return 0;
  const completa = semanas[empezada].every((estado) => estado === 'terminada');
  return completa && empezada < semanas.length - 1 ? empezada + 1 : empezada;
}

// El «orden» que deja un día en cierto número de su semana sin tocar los demás, que son «dias» y vienen ordenados.
export function ordenPara(dias, { bloque, semana }, numeroDia) {
  const suya = dias.filter((d) => d.bloque === bloque && d.semana === semana);
  const anterior = suya[numeroDia - 2] ?? suya.at(-1) ?? dias.findLast((d) => d.bloque === bloque && d.semana < semana) ?? dias.at(-1);
  const i = numeroDia === 1 && suya.length ? dias.indexOf(suya[0]) : dias.indexOf(anterior) + 1;
  if (!dias[i]) return (dias.at(-1)?.orden ?? 0) + 1;
  return i ? (dias[i - 1].orden + dias[i].orden) / 2 : dias[i].orden - 1;
}

const formato = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
// Años cumplidos de alguien que nació el «2001-12-31».
export function edad(nacimiento, hoy = new Date()) {
  const [a, m, d] = nacimiento.split('-').map(Number);
  return hoy.getFullYear() - a - (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d));
}

export const numero = (n) => formato.format(n);

// Acepta coma o punto: «7,5» y «7.5» son lo mismo.
export function leerNumero(texto) {
  const limpio = String(texto).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

// «5», «12-15», «40 s» o «20 min»
export function leerReps(texto) {
  const m = /^(\d+)(?:\s*(?:-|a)\s*(\d+))?\s*(s|seg|min)?\.?$/i.exec(texto.trim());
  if (!m) return null;
  const reps = [Number(m[1]), Number(m[2] ?? m[1])];
  return reps[0] > 0 && reps[1] >= reps[0] ? { reps, unidad: !m[3] ? 'reps' : /^m/i.test(m[3]) ? 'min' : 'seg' } : null;
}
export const sufijo = (unidad) => ({ seg: ' s', min: ' min' })[unidad] ?? '';

const iguales = (lista) => new Set(lista.map((x) => JSON.stringify(x))).size <= 1;

// El calentamiento no lleva RPE, y una serie al fallo tampoco: ya dice cuánto hay que esforzarse.
export const llevaEsfuerzo = (tipo) => tipo !== 'W' && tipo !== 'F';

// Una casilla vacía vale lo mismo que la de arriba. El calentamiento va aparte: no le pasa sus kilos al resto.
function completar(filas) {
  const ultimas = { true: { kg: '', reps: '' }, false: { kg: '', reps: '' } };
  let ultimo = '';
  return filas.map(({ tipo = '', kg = '', reps = '', esfuerzo = '' }) => {
    const arriba = ultimas[tipo === 'W'];
    const llena = { kg: kg.trim() || arriba.kg, reps: reps.trim() || arriba.reps };
    ultimas[tipo === 'W'] = llena;
    if (llevaEsfuerzo(tipo)) ultimo = esfuerzo.trim() || ultimo;
    return { ...llena, esfuerzo: llevaEsfuerzo(tipo) ? ultimo : '', tipo };
  });
}

// Lo que vale una fila si se deja vacía.
export const heredado = (filas, i) => completar([...filas.slice(0, i), { tipo: filas[i].tipo }])[i];

// Pasa las series escritas por el entrenador a lo que se guarda. Si algo no se entiende, lanza el mensaje
// que verá el entrenador.
export function leerSeries(filas, escala) {
  const series = completar(filas).map((fila, i) => {
    const falla = (m) => { throw new Error(`en la serie ${i + 1} ${m}`); };
    const leidas = leerReps(fila.reps);
    const kg = fila.kg ? leerNumero(fila.kg) : 0;
    const esfuerzo = fila.esfuerzo ? leerNumero(fila.esfuerzo.replace('%', '')) : null;
    if (!leidas) falla(fila.reps ? 'no entendí las reps. Escribe por ejemplo 5, 12-15, 40 s o 20 min.' : 'faltan las reps.');
    if (kg === null) falla('no entendí los kilos.');
    if (fila.esfuerzo && (esfuerzo === null || esfuerzo > (escala === '%' ? 110 : 10))) falla(`no entendí el ${escala.toUpperCase()}.`);
    return { ...leidas, kg: kg || null, esfuerzo, tipo: fila.tipo };
  });
  const de = (campo) => series.map((s) => s[campo]);
  if (!iguales(de('unidad'))) throw new Error('usa lo mismo en todas las series: reps, segundos o minutos.');
  const pedidos = series.filter((s) => llevaEsfuerzo(s.tipo)).map((s) => s.esfuerzo);
  const primero = pedidos[0] ?? null;
  if (primero === null && !iguales(pedidos)) throw new Error(`falta el ${escala.toUpperCase()} de la primera serie.`);
  if (escala === '%' && !(primero && iguales(pedidos))) throw new Error('escribe un porcentaje, el mismo para todas las series.');
  const cuentan = series.some((s) => s.tipo !== 'W') ? series.filter((s) => s.tipo !== 'W') : series;
  return {
    series: series.length,
    reps: [Math.min(...cuentan.map((s) => s.reps[0])), Math.max(...cuentan.map((s) => s.reps[1]))],
    unidad: series[0].unidad,
    esfuerzo: escala === '%' || primero === null ? [] : iguales(pedidos) ? [primero] : de('esfuerzo'),
    porcentaje: escala === '%' ? primero : null,
    detalle: iguales(de('reps')) && !de('kg').some(Boolean) ? null : series.map(({ reps, kg }) => ({ reps, kg })),
    tipos: de('tipo').some(Boolean) ? de('tipo') : [],
  };
}

// En Excel cada ejercicio ocupa una fila: reps «5» o «5/3/3», kilos «100/102,5», RPE «6-7-7,5» y tipos «W/1/F».
export function juntarSeries(filas) {
  const llenas = completar(filas);
  const juntar = (campo, union, cuentan = llenas) =>
    (iguales(cuentan.map((f) => f[campo])) ? cuentan[0]?.[campo] ?? '' : llenas.map((f) => f[campo] || '0').join(union));
  return {
    series: filas.length, tipos: llenas.some((f) => f.tipo) ? llenas.map((f) => f.tipo || '1').join('/') : '',
    reps: juntar('reps', '/'), kg: juntar('kg', '/'), esfuerzo: juntar('esfuerzo', '-', llenas.filter((f) => llevaEsfuerzo(f.tipo))),
  };
}

export function separarSeries({ series, tipos, reps, kg, esfuerzo }) {
  const total = leerNumero(series);
  if (!Number.isInteger(total) || total < 1 || total > 20) throw new Error('escribe cuántas series son, de 1 a 20.');
  if ([reps, kg, esfuerzo].some((v) => leerNumero(v) > 40000)) throw new Error('Excel convirtió un valor en fecha. Ponle formato de texto a esa celda y escríbelo de nuevo.');
  const partes = { kg: kg.split('/'), reps: reps.split('/'), esfuerzo: esfuerzo.split(/[-/]/), tipo: tipos.toUpperCase().split('/') };
  if (Object.values(partes).some((p) => p.length > total)) throw new Error('hay más valores que series.');
  if (partes.tipo.some((t) => !['', '1', 'W', 'F', 'D'].includes(t.trim()))) throw new Error('en los tipos usa W, 1, F o D, por ejemplo W/1/1/F.');
  // Un solo valor es para todas las series.
  return Array.from({ length: total }, (_, i) => Object.fromEntries(Object.entries(partes).map(([c, v]) => {
    const valor = (v.length === 1 ? v[0] : v[i] ?? '').trim();
    return [c, c === 'tipo' && valor === '1' ? '' : valor];
  })));
}

// Lo contrario de leerSeries: las casillas con que se edita algo ya guardado. Lo que se repite queda vacío.
export function escribirSeries(p) {
  const llenas = [];
  return Array.from({ length: p.series }, (_, i) => {
    const tipo = tipoSerie(p, i + 1);
    const arriba = heredado([...llenas, { tipo }], i);
    const { reps, kg } = pedido(p, i + 1);
    const esfuerzo = llevaEsfuerzo(tipo) ? p.porcentaje ?? esfuerzoObjetivo(p, i + 1) : null;
    const fila = {
      kg: kg ? numero(kg) : arriba.kg ? '0' : '',
      reps: `${reps[0] === reps[1] ? reps[0] : reps.join('-')}${sufijo(p.unidad)}`,
      esfuerzo: esfuerzo === null ? '' : numero(esfuerzo),
    };
    llenas.push({ ...fila, tipo });
    return { ...Object.fromEntries(Object.entries(fila).map(([c, v]) => [c, v === arriba[c] ? '' : v])), tipo };
  });
}

// Cuántos segundos toma un ejercicio. Sin descanso programado, se cuentan 3 minutos en fuerza, 1:30 en el resto y nada en cardio.
export function tiempoEstimado(p) {
  const descanso = p.descanso ?? (p.unidad === 'min' ? 0 : p.escala === 'rpe' ? 180 : 90);
  const cadaUna = { seg: 1, min: 60 }[p.unidad] ?? 4;
  return Array.from({ length: p.series }, (_, i) => pedido(p, i + 1).reps[1] * cadaUna + descanso).reduce((a, b) => a + b, 0);
}

// En qué mejoró la mejor serie de hoy. Si no mejoró no dice nada, porque bajar la carga puede ser parte del plan.
export function mejora(hoy, antes) {
  const mejor = (series) => series.filter((s) => s.tipo !== 'calentamiento').sort((a, b) => b.kg - a.kg || b.reps - a.reps)[0];
  const [a, b] = [mejor(hoy), mejor(antes)];
  if (!a || !b || a.reps < b.reps || a.kg < b.kg) return null;
  if (a.kg > b.kg) return { kg: a.kg - b.kg };
  return a.reps > b.reps ? { reps: a.reps - b.reps } : null;
}
