-- Team Grizzly: respaldo y recuperación. Se ejecuta una vez, después de funciones.sql.

-- Todo el historial. Cada persona recibe solo lo que ya puede ver: el entrenador, todo.
create function respaldo(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  t text;
  filas jsonb;
  todo jsonb := '{}';
begin
  foreach t in array array[
    'perfiles', 'notas_privadas', 'respuestas', 'ejercicios', 'ejercicio_alias', 'ejercicio_alternativas',
    'marcas', 'bloques', 'dias', 'prescripciones', 'sesiones', 'series', 'revisiones',
    'datos_personales', 'semana_propia', 'medidas', 'seguidos'
  ] loop
    execute format('select coalesce(jsonb_agg(x), ''[]'') from public.%I x', t) into filas;
    todo := todo || jsonb_build_object(t, filas);
  end loop;
  return todo;
end $$;

-- Vuelve a poner lo que falte y no cambia lo que ya está. Devuelve cuántas filas recuperó.
create function restaurar(p jsonb) returns int
language plpgsql set search_path = '' as $$
declare
  c record;
  par text[];
  n int;
  total int := 0;
  contenido text := p::text;
begin
  -- En un proyecto nuevo, las cuentas y los ejercicios tienen otro identificador: se reconocen
  -- por su nombre. Si dos personas se llaman igual no se adivina, para no mezclar sus datos.
  for c in
    select v ->> 'id' as antes, e.id::text as ahora
    from jsonb_array_elements(p -> 'ejercicios') v join public.ejercicios e on e.nombre = v ->> 'nombre'
    where not exists (select 1 from public.ejercicios where id = (v ->> 'id')::uuid)
    union all
    select min(v ->> 'id'), min(f.id::text)
    from jsonb_array_elements(p -> 'perfiles') v join public.perfiles f on f.nombre = v ->> 'nombre' and f.rol::text = v ->> 'rol'
    group by f.nombre, f.rol
    having count(*) = 1 and not exists (select 1 from public.perfiles where id = min(v ->> 'id')::uuid)
  loop
    contenido := replace(contenido, c.antes, c.ahora);
  end loop;
  p := contenido::jsonb;

  -- Lo de alguien que todavía no tiene cuenta se salta: basta repetir cuando la cree.
  foreach par slice 1 in array array[
    ['ejercicios', 'true'],
    ['ejercicio_alias', 'true'],
    ['ejercicio_alternativas', 'true'],
    ['notas_privadas', 'alumno_id in (select id from public.perfiles)'],
    ['respuestas', 'alumno_id in (select id from public.perfiles)'],
    ['marcas', 'alumno_id in (select id from public.perfiles)'],
    ['bloques', 'alumno_id is null or alumno_id in (select id from public.perfiles)'],
    ['dias', 'bloque_id in (select id from public.bloques)'],
    ['prescripciones', 'dia_id in (select id from public.dias)'],
    ['sesiones', 'alumno_id in (select id from public.perfiles) and dia_id in (select id from public.dias)'],
    ['series', 'sesion_id in (select id from public.sesiones)'],
    ['revisiones', 'sesion_id in (select id from public.sesiones)'],
    ['datos_personales', 'persona_id in (select id from public.perfiles)'],
    ['semana_propia', 'persona_id in (select id from public.perfiles)'],
    ['medidas', 'persona_id in (select id from public.perfiles)'],
    ['seguidos', 'seguidor in (select id from public.perfiles) and seguido in (select id from public.perfiles)']
  ] loop
    execute format('insert into public.%1$I select * from jsonb_populate_recordset(null::public.%1$I, $1) where %2$s on conflict do nothing', par[1], par[2])
    using p -> par[1];
    get diagnostics n = row_count;
    total := total + n;
  end loop;
  return total;
end $$;

revoke execute on function respaldo(jsonb), restaurar(jsonb) from public, anon;
grant execute on function respaldo(jsonb), restaurar(jsonb) to authenticated;
