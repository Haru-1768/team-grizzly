-- Team Grizzly: invitaciones y guardado. Se ejecuta una vez, después de esquema.sql.
-- Las funciones corren con los permisos de quien las llama, así que siguen mandando
-- las reglas de acceso de esquema.sql.

-- ---------- Invitaciones: sin una vigente no se puede crear una cuenta ----------

create table invitaciones (
  codigo uuid primary key default gen_random_uuid(),
  nombre text not null check (nombre <> ''),
  disciplina text not null default '',
  rol rol not null default 'alumno',
  vence_en timestamptz not null default now() + interval '7 days'
);
alter table invitaciones enable row level security;
revoke all on invitaciones from anon;
grant select, insert, update, delete on invitaciones to authenticated;
create policy entrenador on invitaciones to authenticated using (es_entrenador()) with check (es_entrenador());

-- Reemplaza la de esquema.sql. El rol sale de la invitación, nunca de lo que mande la persona.
create or replace function crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.invitaciones;
begin
  delete from public.invitaciones
  where codigo::text = new.raw_user_meta_data ->> 'invitacion' and vence_en > now()
  returning * into i;
  if i.codigo is null then
    raise exception 'La invitación no existe, ya se usó o venció.';
  end if;
  insert into public.perfiles (id, rol, nombre, disciplina) values (new.id, i.rol, i.nombre, i.disciplina);
  return new;
end $$;

create function invitar(p jsonb) returns uuid
language sql set search_path = '' as $$
  insert into public.invitaciones (nombre, disciplina)
  values (trim(p ->> 'nombre'), coalesce(p ->> 'disciplina', '')) returning codigo
$$;

-- ---------- Leer ----------

-- Todo lo que la persona puede ver. Trae 12 semanas de historial; lo anterior sigue guardado.
create function leer_todo(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'yo', (select jsonb_build_object('id', f.id, 'nombre', f.nombre, 'rol', f.rol) from public.perfiles f where f.id = auth.uid()),
    'alumnos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'nombre', f.nombre, 'disciplina', f.disciplina) order by f.nombre), '[]')
      from public.perfiles f where f.rol = 'alumno'),
    'marcas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'alumnoId', m.alumno_id, 'ejercicioId', m.ejercicio_id, 'kg', m.kg, 'fecha', m.fecha, 'detalle', m.detalle)), '[]')
      from public.marcas m),
    'invitaciones', (
      select coalesce(jsonb_agg(jsonb_build_object('codigo', i.codigo, 'nombre', i.nombre) order by i.vence_en), '[]')
      from public.invitaciones i where i.vence_en > now() and i.rol = 'alumno'),
    'ejercicios', (
      select coalesce(jsonb_object_agg(e.id, jsonb_build_object(
        'nombre', e.nombre, 'grupo', e.grupo, 'paso', e.paso_kg,
        'alternativas', (select coalesce(jsonb_agg(a.alternativa_id), '[]') from public.ejercicio_alternativas a where a.ejercicio_id = e.id)
      )), '{}')
      from public.ejercicios e),
    'dias', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'alumnoId', b.alumno_id, 'bloque', b.nombre, 'semana', d.semana, 'foco', d.foco, 'fecha', d.fecha,
        'prescripciones', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', x.id, 'seccion', x.seccion, 'tipo', x.tipo, 'ejercicioId', x.ejercicio_id, 'series', x.series,
            'reps', jsonb_build_array(x.reps_min, x.reps_max), 'unidad', x.unidad, 'escala', x.escala,
            'esfuerzo', to_jsonb(x.esfuerzo), 'porcentaje', x.porcentaje, 'principalId', x.principal_id, 'detalle', x.detalle, 'nota', x.nota
          ) order by x.orden), '[]')
          from public.prescripciones x where x.dia_id = d.id)
      )), '[]')
      from public.dias d join public.bloques b on b.id = d.bloque_id
      where b.alumno_id is not null and d.fecha > current_date - 84),
    'sesiones', (
      select coalesce(jsonb_object_agg(s.dia_id, jsonb_build_object(
        'nota', s.nota, 'terminada', s.terminada_en is not null,
        'revisada', coalesce(r.revisada_en >= s.terminada_en, false))), '{}')
      from public.sesiones s join public.dias d on d.id = s.dia_id
      left join public.revisiones r on r.sesion_id = s.id
      where d.fecha > current_date - 84),
    'series', (
      select coalesce(jsonb_object_agg(s.dia_id || '|' || y.prescripcion_id || '|' || y.numero, jsonb_build_object(
        'diaId', s.dia_id, 'prescripcionId', y.prescripcion_id, 'numero', y.numero, 'ejercicioId', y.ejercicio_id,
        'kg', y.kg, 'reps', y.reps, 'esfuerzo', y.esfuerzo, 'escala', x.escala, 'tipo', x.tipo)), '{}')
      from public.series y
      join public.sesiones s on s.id = y.sesion_id
      join public.prescripciones x on x.id = y.prescripcion_id
      join public.dias d on d.id = s.dia_id
      where d.fecha > current_date - 84)
  )
$$;

-- ---------- Guardar: lo que hace el alumno ----------

create function guardar_serie(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare sesion uuid;
begin
  insert into public.sesiones (alumno_id, dia_id) values (auth.uid(), (p ->> 'diaId')::uuid)
  on conflict (alumno_id, dia_id) do nothing;
  select id into sesion from public.sesiones where alumno_id = auth.uid() and dia_id = (p ->> 'diaId')::uuid;
  insert into public.series (sesion_id, prescripcion_id, numero, ejercicio_id, kg, reps, esfuerzo)
  values (sesion, (p ->> 'prescripcionId')::uuid, (p ->> 'numero')::int, (p ->> 'ejercicioId')::uuid,
    (p ->> 'kg')::numeric, (p ->> 'reps')::int, (p ->> 'esfuerzo')::numeric)
  on conflict (sesion_id, prescripcion_id, numero) do update
    set ejercicio_id = excluded.ejercicio_id, kg = excluded.kg, reps = excluded.reps, esfuerzo = excluded.esfuerzo;
end $$;

create function borrar_serie(p jsonb) returns void
language sql set search_path = '' as $$
  delete from public.series y using public.sesiones s
  where s.id = y.sesion_id and s.alumno_id = auth.uid() and s.dia_id = (p ->> 'diaId')::uuid
    and y.prescripcion_id = (p ->> 'prescripcionId')::uuid and y.numero = (p ->> 'numero')::int
$$;

-- Solo cambia lo que viene: la nota, si terminó, o ambas.
create function guardar_sesion(p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.sesiones as s (alumno_id, dia_id, nota, terminada_en)
  values (auth.uid(), (p ->> 'diaId')::uuid, coalesce(p ->> 'nota', ''), case when (p ->> 'terminada')::boolean then now() end)
  on conflict (alumno_id, dia_id) do update set
    nota = case when p ? 'nota' then excluded.nota else s.nota end,
    terminada_en = case when p ? 'terminada' then excluded.terminada_en else s.terminada_en end
$$;

-- ---------- Guardar: lo que hace el entrenador ----------

create function guardar_revision(p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.revisiones (sesion_id)
  select id from public.sesiones where dia_id = (p ->> 'diaId')::uuid
  on conflict (sesion_id) do update set revisada_en = now()
$$;

create function guardar_ejercicio(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare e uuid := (p ->> 'id')::uuid;
begin
  insert into public.ejercicios (id, nombre, grupo, paso_kg)
  values (e, p ->> 'nombre', p ->> 'grupo', (p ->> 'paso')::numeric)
  on conflict (id) do update set nombre = excluded.nombre, grupo = excluded.grupo, paso_kg = excluded.paso_kg;
  delete from public.ejercicio_alternativas where ejercicio_id = e;
  insert into public.ejercicio_alternativas
  select e, a::uuid from jsonb_array_elements_text(p -> 'alternativas') a;
end $$;

create function guardar_dia(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  d uuid := (p ->> 'id')::uuid;
  alumno uuid := (p ->> 'alumnoId')::uuid;
  bloque uuid;
  f jsonb;
  n int := 0;
begin
  if exists (select 1 from public.series y join public.prescripciones x on x.id = y.prescripcion_id where x.dia_id = d) then
    raise exception 'Ese día ya tiene series registradas. Haz el cambio en un día que todavía no empiece.';
  end if;

  select id into bloque from public.bloques where alumno_id = alumno and nombre = p ->> 'bloque';
  if bloque is null then
    insert into public.bloques (alumno_id, nombre, publicado) values (alumno, p ->> 'bloque', true) returning id into bloque;
  end if;

  insert into public.dias (id, bloque_id, semana, foco, fecha)
  values (d, bloque, (p ->> 'semana')::int, p ->> 'foco', (p ->> 'fecha')::date)
  on conflict (id) do update
    set bloque_id = excluded.bloque_id, semana = excluded.semana, foco = excluded.foco, fecha = excluded.fecha;

  -- Las filas conservan su identificador: si el alumno ya tenía abierto el día, lo que registre sigue calzando.
  for f in select * from jsonb_array_elements(p -> 'prescripciones') loop
    n := n + 1;
    insert into public.prescripciones (id, dia_id, orden, seccion, tipo, ejercicio_id, series, reps_min, reps_max,
      unidad, escala, esfuerzo, porcentaje, principal_id, detalle, nota)
    values ((f ->> 'id')::uuid, d, n, f ->> 'seccion', f ->> 'tipo', (f ->> 'ejercicioId')::uuid, (f ->> 'series')::int,
      (f -> 'reps' ->> 0)::int, (f -> 'reps' ->> 1)::int, f ->> 'unidad', f ->> 'escala',
      array(select jsonb_array_elements_text(f -> 'esfuerzo'))::numeric[], (f ->> 'porcentaje')::numeric,
      (f ->> 'principalId')::uuid, nullif(f -> 'detalle', 'null'), f ->> 'nota')
    on conflict (id) do update set
      orden = excluded.orden, seccion = excluded.seccion, tipo = excluded.tipo, ejercicio_id = excluded.ejercicio_id,
      series = excluded.series, reps_min = excluded.reps_min, reps_max = excluded.reps_max, unidad = excluded.unidad,
      escala = excluded.escala, esfuerzo = excluded.esfuerzo, porcentaje = excluded.porcentaje,
      principal_id = excluded.principal_id, detalle = excluded.detalle, nota = excluded.nota;
  end loop;

  delete from public.prescripciones
  where dia_id = d and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(p -> 'prescripciones') x);
end $$;

create function borrar_dia(p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.sesiones where dia_id = (p ->> 'id')::uuid) then
    raise exception 'Ese día ya tiene registros y no se puede borrar.';
  end if;
  delete from public.dias where id = (p ->> 'id')::uuid;
end $$;

create function guardar_marca(p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.marcas (id, alumno_id, ejercicio_id, kg, fecha, detalle)
  values ((p ->> 'id')::uuid, (p ->> 'alumnoId')::uuid, (p ->> 'ejercicioId')::uuid, (p ->> 'kg')::numeric, (p ->> 'fecha')::date, p ->> 'detalle')
  on conflict (id) do nothing
$$;

create function borrar_marca(p jsonb) returns void
language sql set search_path = '' as $$
  delete from public.marcas where id = (p ->> 'id')::uuid
$$;

-- Sin iniciar sesión no se puede llamar a ninguna función.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

-- ---------- Catálogo inicial, con los nombres que ya usas en tus planillas ----------

insert into ejercicios (nombre, grupo, paso_kg) values
  ('Sentadilla low bar', 'Cuádriceps', 2.5),
  ('Low bar complex', 'Cuádriceps', 2.5),
  ('Low bar pausa salir del hoyo', 'Cuádriceps', 2.5),
  ('BP competencia', 'Pecho', 2.5),
  ('BP con banda', 'Pecho', 2.5),
  ('BP bandas halting', 'Pecho', 2.5),
  ('Block press', 'Pecho', 2.5),
  ('Close grip block press', 'Tríceps', 2.5),
  ('Press plano mancuernas', 'Pecho', 2),
  ('Press inclinado', 'Pecho', 2.5),
  ('Aperturas', 'Pecho', 2),
  ('DL convencional', 'Espalda', 2.5),
  ('DL sumo', 'Espalda', 2.5),
  ('DL banda frontal', 'Espalda', 2.5),
  ('DL conve cluster', 'Espalda', 2.5),
  ('DL conve déficit', 'Espalda', 2.5),
  ('Rack pull', 'Espalda', 2.5),
  ('Remo con barra agarre banca', 'Espalda', 2.5),
  ('Jalón al pecho', 'Espalda', 5),
  ('Press militar', 'Hombro', 2.5),
  ('Elevaciones laterales con mancuerna', 'Hombro', 1),
  ('Elevaciones laterales en polea', 'Hombro', 2.5),
  ('Posterior', 'Hombro', 2.5),
  ('Face pull de pie', 'Hombro', 2.5),
  ('Curl de bíceps martillo', 'Bíceps', 1),
  ('Curl martillo alternado', 'Bíceps', 1),
  ('Curl de bíceps en banco Scott', 'Bíceps', 2.5),
  ('Fondos', 'Tríceps', 2.5),
  ('Tríceps unilateral', 'Tríceps', 2.5),
  ('Rompecráneos en banco', 'Tríceps', 2.5),
  ('Extensiones de cuádriceps', 'Cuádriceps', 5),
  ('Prensa', 'Cuádriceps', 10),
  ('Jaca', 'Cuádriceps', 5),
  ('Curl femoral sentado', 'Femoral', 5),
  ('Curl femoral tumbado', 'Femoral', 5),
  ('Hip thrust', 'Glúteo', 5),
  ('Hip thrust en barra Smith', 'Glúteo', 5),
  ('Búlgaras', 'Glúteo', 2),
  ('Máquina de abductor', 'Glúteo', 5),
  ('Máquina de aductor', 'Aductor', 5),
  ('Hiperextensiones con peso', 'Lumbar', 2.5),
  ('Rueda abdominal', 'Core', 2.5),
  ('Plancha abdominal', 'Core', 2.5);

insert into ejercicio_alternativas
select a.id, b.id from ejercicios a, ejercicios b
where a.nombre in ('Elevaciones laterales con mancuerna', 'Elevaciones laterales en polea')
  and b.nombre in ('Elevaciones laterales con mancuerna', 'Elevaciones laterales en polea') and a.id <> b.id;
