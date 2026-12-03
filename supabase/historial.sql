-- Team Grizzly: historial completo por movimiento. Se ejecuta una vez, después de funciones.sql.

-- Al pasar una planilla hay series con peso y sin RPE. En la app siempre se anota.
alter table series alter column esfuerzo drop not null;

-- Todo lo entrenado por un alumno, de lo más nuevo a lo más antiguo, sin el límite de 12 semanas de leer_todo.
-- Trae también lo que quedó sin registrar, y deja fuera el calentamiento. Si cambió de ejercicio, cuenta para el que hizo de verdad.
create function historial(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'fecha', d.fecha, 'bloque', b.nombre, 'semana', d.semana,
    'ejercicioId', coalesce(h.ejercicio_id, x.ejercicio_id),
    'plan', jsonb_build_object('series', x.series, 'reps', jsonb_build_array(x.reps_min, x.reps_max), 'unidad', x.unidad,
      'escala', x.escala, 'esfuerzo', to_jsonb(x.esfuerzo), 'porcentaje', x.porcentaje, 'detalle', x.detalle,
      'tipos', coalesce(to_jsonb(x.tipos), '[]')),
    'hechas', coalesce(h.series, '[]')
  ) order by d.fecha desc, x.orden), '[]')
  from public.bloques b
  join public.dias d on d.bloque_id = b.id
  join public.prescripciones x on x.dia_id = d.id
  left join lateral (
    select y.ejercicio_id, jsonb_agg(jsonb_build_object(
      'kg', y.kg, 'reps', y.reps, 'esfuerzo', y.esfuerzo, 'escala', x.escala) order by y.numero) as series
    from public.series y where y.prescripcion_id = x.id and x.tipos[y.numero] is distinct from 'W' group by y.ejercicio_id
  ) h on true
  where b.alumno_id = (p ->> 'alumnoId')::uuid and (d.fecha < current_date or h.series is not null)
$$;

revoke execute on function historial(jsonb) from public, anon;
grant execute on function historial(jsonb) to authenticated;
