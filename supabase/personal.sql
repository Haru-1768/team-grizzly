-- Team Grizzly: perfil, semana y amigos. Se ejecuta una vez, después de funciones.sql.

-- El nombre lo pone el entrenador al invitar. Esto lo pone cada persona.
create table datos_personales (
  persona_id uuid primary key references perfiles (id) on delete cascade,
  apodo text check (apodo ~ '^[^\s@]{3,20}$'),
  nacimiento date check (nacimiento > '1900-01-01'),
  sexo text not null default '' check (sexo in ('', 'Hombre', 'Mujer', 'Otro'))
);
create unique index apodo_unico on datos_personales (lower(apodo));

-- Lo que cada persona anota para cada día. No cambia la rutina que arma el entrenador.
create table semana_propia (
  persona_id uuid references perfiles (id) on delete cascade,
  dia int check (dia between 1 and 7), -- 1 es lunes
  hacer text[] not null check (cardinality(hacer) <= 20),
  primary key (persona_id, dia)
);

create table seguidos (
  seguidor uuid references perfiles (id) on delete cascade,
  seguido uuid references perfiles (id) on delete cascade,
  aceptado boolean not null default false,
  primary key (seguidor, seguido),
  check (seguidor <> seguido)
);

-- Peso y medidas del cuerpo. Solo las ven esa persona y el entrenador.
create table medidas (
  persona_id uuid references perfiles (id) on delete cascade,
  fecha date check (fecha > '1900-01-01'),
  que text check (que in ('Peso', 'Grasa', 'Cintura', 'Cadera', 'Pecho', 'Brazo', 'Muslo', 'Pantorrilla')),
  valor numeric(4, 1) not null check (valor > 0),
  primary key (persona_id, que, fecha)
);

alter table datos_personales enable row level security;
alter table semana_propia enable row level security;
alter table seguidos enable row level security;
alter table medidas enable row level security;
revoke all on datos_personales, semana_propia, seguidos, medidas from anon, authenticated;
grant select, insert, update, delete on datos_personales, semana_propia, medidas to authenticated;
grant select, insert, delete, update (aceptado) on seguidos to authenticated;

create policy entrenador on datos_personales to authenticated using (es_entrenador()) with check (es_entrenador());
create policy entrenador on semana_propia to authenticated using (es_entrenador()) with check (es_entrenador());
create policy entrenador on medidas to authenticated using (es_entrenador()) with check (es_entrenador());
create policy entrenador on seguidos to authenticated using (es_entrenador()) with check (es_entrenador());
create policy propios on datos_personales to authenticated using (persona_id = auth.uid()) with check (persona_id = auth.uid());
create policy propia on semana_propia to authenticated using (persona_id = auth.uid()) with check (persona_id = auth.uid());
create policy propias on medidas to authenticated using (persona_id = auth.uid()) with check (persona_id = auth.uid());
-- Un alumno no puede agregarse como seguidor: pasa por la función seguir, que lo deja esperando respuesta.
create policy ver on seguidos for select to authenticated using (auth.uid() in (seguidor, seguido));
create policy aceptar on seguidos for update to authenticated using (seguido = auth.uid()) with check (seguido = auth.uid());
create policy dejar on seguidos for delete to authenticated using (auth.uid() in (seguidor, seguido));

-- ---------- Leer ----------

-- Suma cada día que entrenó. Se corta si pasan más de 3 días sin entrenar.
create function racha(persona uuid) returns int
language sql stable set search_path = '' as $$
  with dias as (
    select distinct (y.guardada_en at time zone 'America/Santiago')::date as dia
    from public.series y join public.sesiones s on s.id = y.sesion_id where s.alumno_id = persona
  ), pausas as (
    select dia, dia - lag(dia) over (order by dia) > 4 as corta from dias
  )
  select case when max(dia) >= (now() at time zone 'America/Santiago')::date - 4
    then count(*) filter (where dia >= coalesce((select max(dia) from pausas where corta), '-infinity')) else 0 end::int
  from dias
$$;

-- Lo único que otra persona puede ver de alguien.
create function tarjeta(persona uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', persona, 'racha', public.racha(persona),
    'apodo', (select apodo from public.datos_personales where persona_id = persona),
    'semana', (select jsonb_agg(coalesce(to_jsonb(s.hacer), '[]') order by n)
      from generate_series(1, 7) n left join public.semana_propia s on s.persona_id = persona and s.dia = n))
$$;

create function medidas_de(persona uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('fecha', fecha, 'que', que, 'valor', valor) order by fecha desc), '[]')
  from public.medidas where persona_id = persona
$$;

-- Corre con permisos completos para poder leer a los amigos, así que aquí se decide qué sale de cada uno.
create function personal(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'yo', public.tarjeta(auth.uid()) || jsonb_build_object(
      'correo', (select email from auth.users where id = auth.uid()),
      'nacimiento', (select nacimiento from public.datos_personales where persona_id = auth.uid()),
      'sexo', (select sexo from public.datos_personales where persona_id = auth.uid()),
      'medidas', public.medidas_de(auth.uid()),
      'entrenos', (select count(distinct s.id) from public.sesiones s join public.series y on y.sesion_id = s.id where s.alumno_id = auth.uid())),
    'sigo', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.seguido, 'apodo', x.apodo, 'aceptado', s.aceptado)
        || case when s.aceptado then public.tarjeta(s.seguido) else '{}' end order by lower(x.apodo)), '[]')
      from public.seguidos s left join public.datos_personales x on x.persona_id = s.seguido where s.seguidor = auth.uid()),
    'seguidores', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.seguidor, 'apodo', x.apodo, 'aceptado', s.aceptado) order by lower(x.apodo)), '[]')
      from public.seguidos s left join public.datos_personales x on x.persona_id = s.seguidor where s.seguido = auth.uid()),
    'alumnos', (
      select coalesce(jsonb_object_agg(f.id, public.tarjeta(f.id) || jsonb_build_object(
        'nacimiento', x.nacimiento, 'sexo', x.sexo, 'medidas', public.medidas_de(f.id))), '{}')
      from public.perfiles f left join public.datos_personales x on x.persona_id = f.id
      where f.rol = 'alumno' and public.es_entrenador())
  )
$$;

-- ---------- Guardar ----------

create function guardar_personal(p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.datos_personales (persona_id, apodo, nacimiento, sexo)
  values (auth.uid(), nullif(p ->> 'apodo', ''), nullif(p ->> 'nacimiento', '')::date, p ->> 'sexo')
  on conflict (persona_id) do update set apodo = excluded.apodo, nacimiento = excluded.nacimiento, sexo = excluded.sexo;
exception
  when unique_violation then raise exception 'Ese nickname ya está ocupado. Prueba con otro.';
  when check_violation then raise exception 'El nickname lleva de 3 a 20 letras o números, sin espacios.';
end $$;

create function guardar_semana(p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.semana_propia (persona_id, dia, hacer)
  values (auth.uid(), (p ->> 'dia')::int, array(select jsonb_array_elements_text(p -> 'hacer')))
  on conflict (persona_id, dia) do update set hacer = excluded.hacer
$$;

-- Sin valor, borra lo anotado ese día.
create function guardar_medida(p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if p ->> 'valor' is null then
    delete from public.medidas where persona_id = auth.uid() and que = p ->> 'que' and fecha = (p ->> 'fecha')::date;
  else
    insert into public.medidas (persona_id, fecha, que, valor)
    values (auth.uid(), (p ->> 'fecha')::date, p ->> 'que', (p ->> 'valor')::numeric)
    on conflict (persona_id, que, fecha) do update set valor = excluded.valor;
  end if;
end $$;

-- Se busca por el nickname exacto, así que nadie puede sacar una lista de personas.
create function seguir(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare quien uuid;
begin
  if not exists (select 1 from public.datos_personales where persona_id = auth.uid() and apodo is not null) then
    raise exception 'Primero elige tu nickname, para que sepan quién eres.';
  end if;
  select persona_id into quien from public.datos_personales where lower(apodo) = lower(p ->> 'apodo');
  if quien is null then
    raise exception 'Nadie usa ese nickname. Revisa que esté igual.';
  elsif quien = auth.uid() then
    raise exception 'Ese es tu propio nickname.';
  end if;
  insert into public.seguidos (seguidor, seguido) values (auth.uid(), quien) on conflict do nothing;
end $$;

create function aceptar(p jsonb) returns void
language sql set search_path = '' as $$
  update public.seguidos set aceptado = true where seguidor = (p ->> 'seguidor')::uuid and seguido = auth.uid()
$$;

-- Con «seguido» dejo de seguir a alguien. Con «seguidor», esa persona deja de seguirme.
create function dejar(p jsonb) returns void
language sql set search_path = '' as $$
  delete from public.seguidos
  where seguidor = coalesce((p ->> 'seguidor')::uuid, auth.uid()) and seguido = coalesce((p ->> 'seguido')::uuid, auth.uid())
    and auth.uid() in (seguidor, seguido)
$$;

revoke execute on function racha(uuid), tarjeta(uuid), medidas_de(uuid), personal(jsonb), guardar_personal(jsonb), guardar_semana(jsonb), guardar_medida(jsonb),
  seguir(jsonb), aceptar(jsonb), dejar(jsonb) from public, anon;
grant execute on function racha(uuid), tarjeta(uuid), medidas_de(uuid), personal(jsonb), guardar_personal(jsonb), guardar_semana(jsonb), guardar_medida(jsonb),
  seguir(jsonb), aceptar(jsonb), dejar(jsonb) to authenticated;
