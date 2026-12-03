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

// El esfuerzo puede ser uno para todas las series ([8]) o uno por serie ([6, 7, 7.5]).
export function esfuerzoObjetivo(prescripcion, numero) {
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

  const { reps, kg } = pedido(prescripcion, numero);
  if (kg) return { kg, motivo: 'Lo puso tu entrenador.' };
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
  const tope = prescripcion.reps[1];
  if (prescripcion.escala !== 'rir' || prescripcion.detalle || tope === prescripcion.reps[0]) return null;
  const enTope = series.filter(
    (s) => s.reps >= tope && s.esfuerzo >= esfuerzoObjetivo(prescripcion, s.numero),
  ).length;
  return { enTope, total: prescripcion.series, tope, subir: enTope === prescripcion.series };
}

// Qué tiene de distinto una serie respecto de lo programado. Lista vacía = salió según el plan.
export function desvios(prescripcion, serie) {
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

const formato = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
export const numero = (n) => formato.format(n);

// Acepta coma o punto: «7,5» y «7.5» son lo mismo.
export function leerNumero(texto) {
  const limpio = String(texto).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

// «5», «12-15» o «40 s»
export function leerReps(texto) {
  const m = /^(\d+)(?:\s*(?:-|a)\s*(\d+))?\s*(s|seg)?\.?$/i.exec(texto.trim());
  if (!m) return null;
  const reps = [Number(m[1]), Number(m[2] ?? m[1])];
  return reps[0] > 0 && reps[1] >= reps[0] ? { reps, unidad: m[3] ? 'seg' : 'reps' } : null;
}

const iguales = (lista) => new Set(lista.map((x) => JSON.stringify(x))).size === 1;

// Pasa las series escritas por el entrenador a lo que se guarda. Una casilla vacía vale lo mismo que
// la de arriba. Si algo no se entiende, lanza el mensaje que verá el entrenador.
export function leerSeries(filas, escala) {
  let arriba = { kg: '', reps: '', esfuerzo: '' };
  const series = filas.map((fila, i) => {
    const falla = (m) => { throw new Error(`en la serie ${i + 1} ${m}`); };
    arriba = Object.fromEntries(Object.entries(arriba).map(([c, v]) => [c, fila[c].trim() || v]));
    const leidas = leerReps(arriba.reps);
    const kg = arriba.kg ? leerNumero(arriba.kg) : 0;
    const esfuerzo = arriba.esfuerzo ? leerNumero(arriba.esfuerzo.replace('%', '')) : null;
    if (!leidas) falla(arriba.reps ? 'no entendí las reps. Escribe por ejemplo 5, 12-15 o 40 s.' : 'faltan las reps.');
    if (kg === null) falla('no entendí los kilos.');
    if (arriba.esfuerzo && (esfuerzo === null || esfuerzo > (escala === '%' ? 110 : 10))) falla(`no entendí el ${escala.toUpperCase()}.`);
    return { ...leidas, kg: kg || null, esfuerzo };
  });
  const de = (campo) => series.map((s) => s[campo]);
  if (!iguales(de('unidad'))) throw new Error('usa reps o segundos, pero no los dos.');
  const esfuerzos = de('esfuerzo');
  if (esfuerzos[0] === null && !iguales(esfuerzos)) throw new Error(`falta el ${escala.toUpperCase()} de la primera serie.`);
  if (escala === '%' && !(esfuerzos[0] && iguales(esfuerzos))) throw new Error('escribe un porcentaje, el mismo para todas las series.');
  return {
    series: series.length,
    reps: [Math.min(...series.map((s) => s.reps[0])), Math.max(...series.map((s) => s.reps[1]))],
    unidad: series[0].unidad,
    esfuerzo: escala === '%' || esfuerzos[0] === null ? [] : iguales(esfuerzos) ? [esfuerzos[0]] : esfuerzos,
    porcentaje: escala === '%' ? esfuerzos[0] : null,
    detalle: iguales(de('reps')) && !de('kg').some(Boolean) ? null : series.map(({ reps, kg }) => ({ reps, kg })),
  };
}

// En Excel cada ejercicio ocupa una fila: reps «5» o «5/3/3», kilos «100/102,5» y RPE «6-7-7,5».
export function juntarSeries(filas) {
  const juntar = (campo, union) => {
    let arriba = '';
    const valores = filas.map((f) => { arriba = f[campo] || arriba; return arriba; });
    return iguales(valores) ? valores[0] : valores.map((v) => v || '0').join(union);
  };
  return { series: filas.length, reps: juntar('reps', '/'), kg: juntar('kg', '/'), esfuerzo: juntar('esfuerzo', '-') };
}

export function separarSeries({ series, reps, kg, esfuerzo }) {
  const total = leerNumero(series);
  if (!Number.isInteger(total) || total < 1 || total > 20) throw new Error('escribe cuántas series son, de 1 a 20.');
  if ([reps, kg, esfuerzo].some((v) => leerNumero(v) > 40000)) throw new Error('Excel convirtió un valor en fecha. Ponle formato de texto a esa celda y escríbelo de nuevo.');
  const partes = { kg: kg.split('/'), reps: reps.split('/'), esfuerzo: esfuerzo.split(/[-/]/) };
  if (Object.values(partes).some((p) => p.length > total)) throw new Error('hay más valores que series.');
  return Array.from({ length: total }, (_, i) => Object.fromEntries(Object.entries(partes).map(([c, v]) => [c, v[i]?.trim() ?? ''])));
}

// Lo contrario de leerSeries: las casillas con que se edita algo ya guardado. Lo que se repite queda vacío.
export function escribirSeries(p) {
  let arriba = {};
  return Array.from({ length: p.series }, (_, i) => {
    const { reps, kg } = pedido(p, i + 1);
    const esfuerzo = p.porcentaje ?? esfuerzoObjetivo(p, i + 1);
    const fila = {
      kg: kg ? numero(kg) : arriba.kg ? '0' : '',
      reps: `${reps[0] === reps[1] ? reps[0] : reps.join('-')}${p.unidad === 'seg' ? ' s' : ''}`,
      esfuerzo: esfuerzo === null ? '' : numero(esfuerzo),
    };
    const distinto = Object.fromEntries(Object.entries(fila).map(([c, v]) => [c, v === arriba[c] ? '' : v]));
    arriba = fila;
    return distinto;
  });
}
