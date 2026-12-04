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

-- Todo lo que la persona puede ver. Deja fuera las semanas que entrenó hace más de 12; siguen guardadas.
create function leer_todo(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  with sesiones as (
    select s.*, coalesce(t.inicio, s.terminada_en) as inicio, t.segundos
    from public.sesiones s cross join lateral (
      -- Una pausa de más de una hora no cuenta como entrenamiento.
      select min(p.guardada_en) as inicio, round(extract(epoch from sum(p.pausa) filter (where p.pausa < interval '1 hour'))) as segundos
      from (select y.guardada_en, y.guardada_en - lag(y.guardada_en) over (order by y.guardada_en) as pausa from public.series y where y.sesion_id = s.id) p
    ) t
  ), semanas as (
    select d.bloque_id, d.semana, max(s.inicio) as ultima
    from public.dias d join sesiones s on s.dia_id = d.id group by d.bloque_id, d.semana
  ), dias as (
    select d.*, b.alumno_id, b.nombre as bloque
    from public.dias d join public.bloques b on b.id = d.bloque_id
    left join semanas x on x.bloque_id = d.bloque_id and x.semana = d.semana
    where b.alumno_id is not null and (x.ultima is null or x.ultima > now() - interval '84 days')
  )
  select jsonb_build_object(
    'yo', (select jsonb_build_object('id', f.id, 'nombre', f.nombre, 'rol', f.rol) from public.perfiles f where f.id = auth.uid()),
    'alumnos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'nombre', f.nombre, 'disciplina', f.disciplina,
        'respuestas', (select to_jsonb(r) - 'alumno_id' from public.respuestas r where r.alumno_id = f.id)) order by f.nombre), '[]')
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
        'nombre', e.nombre, 'grupo', e.grupo, 'paso', e.paso_kg, 'medida', e.medida, 'equipo', e.equipo,
        'otros', coalesce(to_jsonb(e.otros), '[]'), 'dibujo', e.dibujo, 'archivado', coalesce(e.archivado, false),
        'alternativas', (select coalesce(jsonb_agg(a.alternativa_id), '[]') from public.ejercicio_alternativas a where a.ejercicio_id = e.id)
      )), '{}')
      from public.ejercicios e),
    'dias', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'alumnoId', d.alumno_id, 'bloque', d.bloque, 'semana', d.semana, 'foco', d.foco,
        'orden', coalesce(d.orden, d.fecha - date '2026-01-01', 0),
        'fecha', coalesce(d.fecha, current_date + 365), -- la piden las versiones antiguas de la app
        'prescripciones', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', x.id, 'seccion', x.seccion, 'tipo', x.tipo, 'ejercicioId', x.ejercicio_id, 'series', x.series,
            'reps', jsonb_build_array(x.reps_min, x.reps_max), 'unidad', x.unidad, 'escala', x.escala,
            'esfuerzo', to_jsonb(x.esfuerzo), 'porcentaje', x.porcentaje, 'principalId', x.principal_id, 'detalle', x.detalle, 'nota', x.nota,
            'descanso', x.descanso, 'tipos', coalesce(to_jsonb(x.tipos), '[]')
          ) order by x.orden), '[]')
          from public.prescripciones x where x.dia_id = d.id)
      )), '[]')
      from dias d),
    'sesiones', (
      select coalesce(jsonb_object_agg(s.dia_id, jsonb_build_object(
        'nota', s.nota, 'terminada', s.terminada_en is not null, 'inicio', s.inicio, 'segundos', s.segundos,
        'revisada', coalesce(r.revisada_en >= s.terminada_en, false))), '{}')
      from sesiones s join dias d on d.id = s.dia_id
      left join public.revisiones r on r.sesion_id = s.id),
    'series', (
      select coalesce(jsonb_object_agg(s.dia_id || '|' || y.prescripcion_id || '|' || y.numero, jsonb_build_object(
        'diaId', s.dia_id, 'prescripcionId', y.prescripcion_id, 'numero', y.numero, 'ejercicioId', y.ejercicio_id,
        'kg', y.kg, 'reps', y.reps, 'esfuerzo', y.esfuerzo, 'escala', x.escala,
        'tipo', case when x.tipos[y.numero] = 'W' then 'calentamiento' else x.tipo end)), '{}')
      from public.series y
      join public.sesiones s on s.id = y.sesion_id
      join public.prescripciones x on x.id = y.prescripcion_id
      join dias d on d.id = s.dia_id)
  )
$$;

-- ---------- Guardar: lo que hace el alumno ----------

-- «hora» es cuándo se hizo, que puede ser antes de subirla: al entrenar sin señal llega después.
create function guardar_serie(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare sesion uuid;
begin
  insert into public.sesiones (alumno_id, dia_id) values (auth.uid(), (p ->> 'diaId')::uuid)
  on conflict (alumno_id, dia_id) do nothing;
  select id into sesion from public.sesiones where alumno_id = auth.uid() and dia_id = (p ->> 'diaId')::uuid;
  insert into public.series (sesion_id, prescripcion_id, numero, ejercicio_id, kg, reps, esfuerzo, guardada_en)
  values (sesion, (p ->> 'prescripcionId')::uuid, (p ->> 'numero')::int, (p ->> 'ejercicioId')::uuid,
    (p ->> 'kg')::numeric, (p ->> 'reps')::int, (p ->> 'esfuerzo')::numeric, least(now(), to_timestamp((p ->> 'hora')::numeric / 1000)))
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

create function guardar_respuestas(p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.respuestas (alumno_id, objetivo, experiencia, dias, gimnasio)
  values (auth.uid(), p ->> 'objetivo', p ->> 'experiencia', (p ->> 'dias')::int, p ->> 'gimnasio')
  on conflict (alumno_id) do update set
    objetivo = excluded.objetivo, experiencia = excluded.experiencia, dias = excluded.dias, gimnasio = excluded.gimnasio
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
  insert into public.ejercicios (id, nombre, grupo, paso_kg, medida, equipo, otros, dibujo, archivado)
  values (e, p ->> 'nombre', p ->> 'grupo', (p ->> 'paso')::numeric, p ->> 'medida', p ->> 'equipo',
    array(select jsonb_array_elements_text(p -> 'otros')), p ->> 'dibujo', (p ->> 'archivado')::boolean)
  on conflict (id) do update set
    nombre = excluded.nombre, grupo = excluded.grupo, paso_kg = excluded.paso_kg, medida = excluded.medida,
    equipo = excluded.equipo, otros = excluded.otros, dibujo = excluded.dibujo, archivado = excluded.archivado;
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

  insert into public.dias (id, bloque_id, semana, foco, orden)
  values (d, bloque, (p ->> 'semana')::int, p ->> 'foco', coalesce((p ->> 'orden')::numeric, (p ->> 'fecha')::date - date '2026-01-01'))
  on conflict (id) do update
    set bloque_id = excluded.bloque_id, semana = excluded.semana, foco = excluded.foco, orden = excluded.orden;

  -- Las filas conservan su identificador: si el alumno ya tenía abierto el día, lo que registre sigue calzando.
  for f in select * from jsonb_array_elements(p -> 'prescripciones') loop
    n := n + 1;
    insert into public.prescripciones (id, dia_id, orden, seccion, tipo, ejercicio_id, series, reps_min, reps_max,
      unidad, escala, esfuerzo, porcentaje, principal_id, detalle, nota, descanso, tipos)
    values ((f ->> 'id')::uuid, d, n, f ->> 'seccion', f ->> 'tipo', (f ->> 'ejercicioId')::uuid, (f ->> 'series')::int,
      (f -> 'reps' ->> 0)::int, (f -> 'reps' ->> 1)::int, f ->> 'unidad', f ->> 'escala',
      array(select jsonb_array_elements_text(f -> 'esfuerzo'))::numeric[], (f ->> 'porcentaje')::numeric,
      (f ->> 'principalId')::uuid, nullif(f -> 'detalle', 'null'), f ->> 'nota',
      (f ->> 'descanso')::int, array(select jsonb_array_elements_text(f -> 'tipos')))
    on conflict (id) do update set
      orden = excluded.orden, seccion = excluded.seccion, tipo = excluded.tipo, ejercicio_id = excluded.ejercicio_id,
      series = excluded.series, reps_min = excluded.reps_min, reps_max = excluded.reps_max, unidad = excluded.unidad,
      escala = excluded.escala, esfuerzo = excluded.esfuerzo, porcentaje = excluded.porcentaje,
      principal_id = excluded.principal_id, detalle = excluded.detalle, nota = excluded.nota,
      descanso = excluded.descanso, tipos = excluded.tipos;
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

update ejercicios set
  medida = case when nombre ~* 'plancha' then 'tiempo' when nombre ~* 'rueda' then 'reps' else '' end,
  equipo = case
    when nombre ~* 'smith' then 'Smith'
    when nombre ~* 'mancuerna|martillo|apertura|b.lgara' then 'Mancuerna'
    when nombre ~* 'polea|jal.n|face pull|unilateral' then 'Polea'
    when nombre ~* 'm.quina|prensa|jaca|femoral|extensiones de|posterior' then 'Máquina'
    when nombre ~* 'plancha|fondos' then 'Peso corporal'
    when nombre ~* 'hiperextensiones' then 'Disco'
    when nombre ~* 'rueda' then 'Otro'
    else 'Barra' end;

-- Otros ejercicios comunes de gimnasio.
insert into ejercicios (nombre, grupo, equipo, paso_kg, otros, medida) values
  ('Press declinado con barra', 'Pecho', 'Barra', 2.5, '{Tríceps}', ''),
  ('Press declinado con mancuernas', 'Pecho', 'Mancuerna', 2, '{Tríceps}', ''),
  ('Press de pecho en máquina', 'Pecho', 'Máquina', 5, '{Tríceps,Hombro}', ''),
  ('Contractora', 'Pecho', 'Máquina', 5, '{}', ''),
  ('Cruce de poleas', 'Pecho', 'Polea', 2.5, '{}', ''),
  ('Aperturas inclinadas', 'Pecho', 'Mancuerna', 2, '{Hombro}', ''),
  ('Flexiones', 'Pecho', 'Peso corporal', 2.5, '{Tríceps,Hombro}', 'reps'),
  ('Dominadas', 'Espalda', 'Peso corporal', 2.5, '{Bíceps}', 'reps'),
  ('Dominadas agarre supino', 'Espalda', 'Peso corporal', 2.5, '{Bíceps}', 'reps'),
  ('Remo con barra', 'Espalda', 'Barra', 2.5, '{Bíceps}', ''),
  ('Remo en barra T', 'Espalda', 'Barra', 2.5, '{Bíceps}', ''),
  ('Remo con mancuerna a una mano', 'Espalda', 'Mancuerna', 2, '{Bíceps}', ''),
  ('Remo sentado en polea', 'Espalda', 'Polea', 5, '{Bíceps}', ''),
  ('Jalón al pecho agarre supino', 'Espalda', 'Polea', 5, '{Bíceps}', ''),
  ('Pullover en polea', 'Espalda', 'Polea', 2.5, '{}', ''),
  ('Pullover con mancuerna', 'Espalda', 'Mancuerna', 2, '{Pecho}', ''),
  ('Encogimientos con barra', 'Espalda', 'Barra', 2.5, '{Antebrazo}', ''),
  ('Encogimientos con mancuernas', 'Espalda', 'Mancuerna', 2, '{Antebrazo}', ''),
  ('DL barra hexagonal', 'Espalda', 'Barra', 2.5, '{Glúteo,Cuádriceps}', ''),
  ('RDL con barra', 'Femoral', 'Barra', 2.5, '{Glúteo,Lumbar}', ''),
  ('RDL con mancuernas', 'Femoral', 'Mancuerna', 2, '{Glúteo,Lumbar}', ''),
  ('RDL a una pierna', 'Femoral', 'Mancuerna', 2, '{Glúteo}', ''),
  ('Buenos días con barra', 'Femoral', 'Barra', 2.5, '{Lumbar,Glúteo}', ''),
  ('Glute ham raise', 'Femoral', 'Peso corporal', 2.5, '{Glúteo}', 'reps'),
  ('Elevaciones frontales con mancuernas', 'Hombro', 'Mancuerna', 1, '{}', ''),
  ('Elevaciones frontales en polea', 'Hombro', 'Polea', 2.5, '{}', ''),
  ('Press de hombros en Smith', 'Hombro', 'Smith', 2.5, '{Tríceps}', ''),
  ('Remo al mentón con barra', 'Hombro', 'Barra', 2.5, '{Espalda}', ''),
  ('Posterior en polea', 'Hombro', 'Polea', 2.5, '{Espalda}', ''),
  ('Pájaros con mancuernas', 'Hombro', 'Mancuerna', 1, '{Espalda}', ''),
  ('Curl con barra', 'Bíceps', 'Barra', 2.5, '{Antebrazo}', ''),
  ('Curl con barra Z', 'Bíceps', 'Barra', 2.5, '{Antebrazo}', ''),
  ('Curl inclinado con mancuernas', 'Bíceps', 'Mancuerna', 1, '{}', ''),
  ('Curl concentrado', 'Bíceps', 'Mancuerna', 1, '{}', ''),
  ('Curl de bíceps en polea', 'Bíceps', 'Polea', 2.5, '{}', ''),
  ('Curl invertido con barra', 'Antebrazo', 'Barra', 2.5, '{Bíceps}', ''),
  ('Curl de muñeca con barra', 'Antebrazo', 'Barra', 2.5, '{}', ''),
  ('Tríceps en polea con barra', 'Tríceps', 'Polea', 2.5, '{}', ''),
  ('Tríceps en polea con cuerda', 'Tríceps', 'Polea', 2.5, '{}', ''),
  ('Tríceps sobre la cabeza con mancuerna', 'Tríceps', 'Mancuerna', 1, '{}', ''),
  ('Patada de tríceps', 'Tríceps', 'Mancuerna', 1, '{}', ''),
  ('Fondos en banco', 'Tríceps', 'Peso corporal', 2.5, '{Pecho}', 'reps'),
  ('Crunch en polea', 'Core', 'Polea', 2.5, '{}', ''),
  ('Crunch en máquina', 'Core', 'Máquina', 5, '{}', ''),
  ('Elevaciones de piernas colgado', 'Core', 'Peso corporal', 2.5, '{}', 'reps'),
  ('Sentadilla frontal', 'Cuádriceps', 'Barra', 2.5, '{Glúteo}', ''),
  ('Sentadilla goblet', 'Cuádriceps', 'Mancuerna', 2, '{Glúteo}', ''),
  ('Zancadas con mancuernas', 'Cuádriceps', 'Mancuerna', 2, '{Glúteo}', ''),
  ('Step up con mancuernas', 'Cuádriceps', 'Mancuerna', 2, '{Glúteo}', ''),
  ('Extensión de cuádriceps a una pierna', 'Cuádriceps', 'Máquina', 2.5, '{}', ''),
  ('Puente de glúteo', 'Glúteo', 'Peso corporal', 2.5, '{Femoral}', 'reps'),
  ('Patada de glúteo en polea', 'Glúteo', 'Polea', 2.5, '{}', ''),
  ('Abducción en polea', 'Glúteo', 'Polea', 2.5, '{}', ''),
  ('Swing con kettlebell', 'Glúteo', 'Kettlebell', 4, '{Femoral,Lumbar}', ''),
  ('Pantorrilla de pie', 'Pantorrilla', 'Máquina', 5, '{}', ''),
  ('Pantorrilla sentado', 'Pantorrilla', 'Máquina', 5, '{}', '')
on conflict (nombre) do nothing;

insert into ejercicio_alternativas
select a.id, b.id from ejercicios a, ejercicios b
where a.nombre in ('Elevaciones laterales con mancuerna', 'Elevaciones laterales en polea')
  and b.nombre in ('Elevaciones laterales con mancuerna', 'Elevaciones laterales en polea') and a.id <> b.id;
