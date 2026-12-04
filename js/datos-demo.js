// Datos FICTICIOS para probar la plataforma. Este archivo es público:
// nunca escribas aquí nombres ni registros de alumnos reales.

function fecha(dias) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + dias);
  return d;
}

// paso = cuánto sube o baja el peso con los botones − y +
const ejercicios = {
  lowbar: { nombre: 'Sentadilla low bar', grupo: 'Cuádriceps', paso: 2.5, equipo: 'Barra' },
  banca: { nombre: 'Press banca competencia', grupo: 'Pecho', paso: 2.5, equipo: 'Barra' },
  extension: { nombre: 'Extensiones de cuádriceps', grupo: 'Cuádriceps', paso: 5, equipo: 'Máquina' },
  plancha: { nombre: 'Plancha abdominal', grupo: 'Core', paso: 2.5, equipo: 'Peso corporal', medida: 'tiempo' },
  inclinado: { nombre: 'Press inclinado con mancuernas', grupo: 'Pecho', paso: 2, equipo: 'Mancuerna' },
  jalon: { nombre: 'Jalón al pecho', grupo: 'Espalda', paso: 5, equipo: 'Polea' },
  lateral: {
    nombre: 'Elevaciones laterales con mancuernas', grupo: 'Hombro lateral', paso: 1, equipo: 'Mancuerna',
    alternativas: ['lateralPolea', 'lateralMaquina'],
  },
  lateralPolea: { nombre: 'Elevaciones laterales en polea', grupo: 'Hombro lateral', paso: 2.5, equipo: 'Polea' },
  lateralMaquina: { nombre: 'Elevaciones laterales en máquina', grupo: 'Hombro lateral', paso: 5, equipo: 'Máquina' },
};

const alumnos = [
  {
    id: 'tomas', nombre: 'Tomás Rivas', disciplina: 'Powerlifting',
    respuestas: { objetivo: 'Competir', experiencia: '2 a 5 años', dias: 4, gimnasio: 'Gimnasio del barrio' },
  },
  { id: 'camila', nombre: 'Camila Soto', disciplina: 'Fisicoculturismo' },
  { id: 'diego', nombre: 'Diego Fuentes', disciplina: 'Powerlifting' },
];

const marcas = [{ id: 'm1', alumnoId: 'tomas', ejercicioId: 'lowbar', kg: 180, fecha: fecha(-170), detalle: 'Test' }];

const base = { escala: 'rpe', esfuerzo: [], porcentaje: null, principalId: null, tipo: 'normal', unidad: 'reps', nota: '' };
const p = (id, seccion, ejercicioId, series, reps, extra) => ({ ...base, id, seccion, ejercicioId, series, reps, ...extra });

const fuerzaTomas = (d) => [
  p(`${d}-1`, 'Fuerza', 'lowbar', 1, [3, 3], { esfuerzo: [8], tipo: 'principal', nota: 'Baja controlado y sal del hoyo sin rebote.' }),
  p(`${d}-2`, 'Fuerza', 'lowbar', 3, [3, 3], { porcentaje: 75, principalId: `${d}-1`, tipo: 'descarga' }),
  p(`${d}-3`, 'Fuerza', 'banca', 3, [5, 5], { esfuerzo: [6, 7, 7.5], nota: 'Pausa real en el pecho. Una serie a cada RPE, en orden.' }),
  p(`${d}-4`, 'Complementario', 'extension', 3, [12, 12], { escala: 'rir', esfuerzo: [1] }),
  p(`${d}-5`, 'Complementario', 'plancha', 3, [40, 40], { escala: 'rir', esfuerzo: [1], unidad: 'seg' }),
];

const torsoCamila = (d) => [
  p(`${d}-1`, 'Hipertrofia', 'inclinado', 3, [8, 10], { escala: 'rir', esfuerzo: [2] }),
  p(`${d}-2`, 'Hipertrofia', 'jalon', 3, [10, 12], { escala: 'rir', esfuerzo: [1] }),
  p(`${d}-3`, 'Hipertrofia', 'lateral', 3, [12, 15], { escala: 'rir', esfuerzo: [2], nota: 'Sube con el codo, sin balancear el torso.' }),
];

const hombroCamila = (d) => [
  p(`${d}-1`, 'Hipertrofia', 'lateralPolea', 4, [12, 15], { escala: 'rir', esfuerzo: [1] }),
  p(`${d}-2`, 'Hipertrofia', 'jalon', 4, [10, 12], { escala: 'rir', esfuerzo: [1] }),
];

const piernaCamila = (d) => [
  p(`${d}-1`, 'Hipertrofia', 'lowbar', 3, [6, 8], { escala: 'rir', esfuerzo: [2] }),
  p(`${d}-2`, 'Hipertrofia', 'extension', 4, [12, 15], { escala: 'rir', esfuerzo: [1] }),
];

const bancaTomas = (d) => [
  p(`${d}-1`, 'Fuerza', 'banca', 4, [4, 4], { esfuerzo: [7] }),
  p(`${d}-2`, 'Complementario', 'inclinado', 3, [10, 12], { escala: 'rir', esfuerzo: [2] }),
  p(`${d}-3`, 'Complementario', 'lateral', 3, [12, 15], { escala: 'rir', esfuerzo: [1] }),
];

// En el orden en que los hace cada persona.
const dias = [
  { id: 't2', alumnoId: 'tomas', semana: 2, foco: 'Sentadilla y banca', prescripciones: fuerzaTomas('t2') },
  { id: 't3', alumnoId: 'tomas', semana: 3, foco: 'Sentadilla y banca', prescripciones: fuerzaTomas('t3') },
  { id: 't3b', alumnoId: 'tomas', semana: 3, foco: 'Banca', prescripciones: bancaTomas('t3b') },
  { id: 'c2', alumnoId: 'camila', semana: 2, foco: 'Torso', prescripciones: torsoCamila('c2') },
  { id: 'c3a', alumnoId: 'camila', semana: 3, foco: 'Hombro y espalda', prescripciones: hombroCamila('c3a') },
  { id: 'c3', alumnoId: 'camila', semana: 3, foco: 'Torso', prescripciones: torsoCamila('c3') },
  { id: 'c3b', alumnoId: 'camila', semana: 3, foco: 'Pierna', prescripciones: piernaCamila('c3b') },
  { id: 'c4', alumnoId: 'camila', semana: 4, foco: 'Torso', prescripciones: torsoCamila('c4') },
  {
    id: 'd3', alumnoId: 'diego', semana: 3, foco: 'Banca',
    prescripciones: [p('d3-1', 'Fuerza', 'banca', 3, [5, 5], { esfuerzo: [6, 7, 7.5] })],
  },
];

// Series ya registradas: [día, prescripción, [kg, reps, esfuerzo] de cada serie]
const registros = [
  ['t2', 't2-1', [[162.5, 3, 8]]],
  ['t2', 't2-2', [[140, 3, 6], [140, 3, 6], [140, 3, 6.5]]],
  ['t2', 't2-3', [[92.5, 5, 6], [97.5, 5, 7], [100, 5, 7.5]]],
  ['t2', 't2-4', [[60, 12, 2], [60, 12, 1], [60, 12, 1]]],
  ['t2', 't2-5', [[0, 40, 2], [0, 40, 1], [0, 40, 1]]],
  ['c2', 'c2-1', [[18, 10, 2], [18, 9, 2], [18, 8, 2]]],
  ['c2', 'c2-2', [[45, 12, 2], [45, 12, 1], [45, 11, 1]]],
  ['c2', 'c2-3', [[10, 14, 2], [10, 13, 2], [10, 12, 2]]],
  ['c3a', 'c3a-1', [[7.5, 15, 2], [7.5, 14, 1], [7.5, 13, 1], [7.5, 12, 1]]],
  ['c3a', 'c3a-2', [[45, 12, 2], [45, 12, 1], [45, 12, 1], [45, 10, 1]]],
];

const terminadas = { t2: fecha(-7), c2: fecha(-7), c3a: fecha(-2) };

export function crearDemo() {
  const series = {};
  for (const [diaId, prescripcionId, lista] of registros) {
    const x = dias.find((d) => d.id === diaId).prescripciones.find((y) => y.id === prescripcionId);
    lista.forEach(([kg, reps, esfuerzo], i) => {
      series[`${diaId}|${prescripcionId}|${i + 1}`] = {
        diaId, prescripcionId, numero: i + 1, ejercicioId: x.ejercicioId, kg, reps, esfuerzo, escala: x.escala, tipo: x.tipo,
      };
    });
  }
  return {
    yo: null, alumnos, marcas, invitaciones: [], series,
    ejercicios: { ...ejercicios },
    dias: dias.map((d, orden) => ({ bloque: 'Bloque 1', orden, ...d })),
    sesiones: Object.fromEntries(Object.entries(terminadas).map(([id, inicio]) => [id, { terminada: true, revisada: true, inicio }])),
  };
}
