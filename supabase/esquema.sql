-- Team Grizzly: tablas y reglas de acceso.
-- Se ejecuta una sola vez en Supabase, en SQL Editor.
--
-- Idea central: "prescripciones" es lo que indica el entrenador y "series" es lo que
-- hizo el alumno. Cada alumno solo puede leer y escribir lo suyo, y eso lo controla
-- la base de datos, no la pantalla.

create type rol as enum ('alumno', 'entrenador');

-- ---------- Personas ----------

create table perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  rol rol not null default 'alumno',
  nombre text not null default '',
  disciplina text not null default ''
);

-- Va en una tabla aparte porque el alumno puede leer su perfil completo, y esto no.
create table notas_privadas (
  alumno_id uuid primary key references perfiles (id) on delete cascade,
  texto text not null default ''
);

-- Lo que el alumno responde al crear su cuenta. Va aparte porque puede cambiarlo, y su perfil no.
create table respuestas (
  alumno_id uuid primary key references perfiles (id) on delete cascade,
  objetivo text not null,
  experiencia text not null,
  dias int not null check (dias between 1 and 7),
  gimnasio text not null
);

-- Toda cuenta nueva parte como alumno y sin nada asignado.
create function crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nombre', ''));
  return new;
end $$;

create trigger al_crear_usuario after insert on auth.users
for each row execute function crear_perfil();

create function es_entrenador() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'entrenador')
$$;

-- ---------- Ejercicios ----------

create table ejercicios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  grupo text not null,
  paso_kg numeric(4, 2) not null default 2.5 check (paso_kg > 0),
  -- Lo que sigue puede venir vacío, para poder recuperar respaldos antiguos.
  medida text default '' check (medida in ('', 'reps', 'tiempo', 'minutos')), -- vacío = peso y reps
  equipo text default '',
  otros text[] default '{}', -- otros músculos que trabaja
  dibujo text default '', -- vacío = el que calce con el nombre
  archivado boolean default false -- eliminado de la biblioteca, pero sigue en el historial
);

create table ejercicio_alias (
  alias text primary key,
  ejercicio_id uuid not null references ejercicios (id) on delete cascade
);

create table ejercicio_alternativas (
  ejercicio_id uuid references ejercicios (id) on delete cascade,
  alternativa_id uuid references ejercicios (id) on delete cascade,
  primary key (ejercicio_id, alternativa_id)
);

-- 1RM probado en test o competencia. El estimado no se guarda: se calcula con las series.
create table marcas (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references perfiles (id) on delete cascade,
  ejercicio_id uuid not null references ejercicios (id),
  kg numeric(6, 2) not null check (kg > 0),
  fecha date not null,
  detalle text not null default ''
);

-- ---------- Programación ----------

create table bloques (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid references perfiles (id) on delete cascade, -- vacío = plantilla
  nombre text not null,
  publicado boolean not null default false
);

create table dias (
  id uuid primary key default gen_random_uuid(),
  bloque_id uuid not null references bloques (id) on delete cascade,
  semana int not null check (semana > 0),
  foco text not null,
  fecha date, -- solo la tienen los días antiguos
  orden numeric -- su lugar en la rutina; si está vacío, lo da la fecha
);

create table prescripciones (
  id uuid primary key default gen_random_uuid(),
  dia_id uuid not null references dias (id) on delete cascade,
  orden int not null,
  seccion text not null,
  tipo text not null default 'normal' check (tipo in ('normal', 'principal', 'descarga')),
  ejercicio_id uuid not null references ejercicios (id),
  series int not null check (series between 1 and 20),
  reps_min int not null check (reps_min > 0),
  reps_max int not null,
  unidad text not null default 'reps' check (unidad in ('reps', 'seg', 'min')),
  escala text not null default 'rpe' check (escala in ('rpe', 'rir')),
  esfuerzo numeric(3, 1)[] not null default '{}', -- un valor para todas, o uno por serie
  porcentaje numeric(4, 1) check (porcentaje between 1 and 110),
  principal_id uuid references prescripciones (id),
  detalle jsonb, -- vacío si todas las series son iguales; si no, reps y kg de cada una
  nota text not null default '',
  descanso int check (descanso between 1 and 1800), -- segundos entre series
  tipos text[] default '{}' check (tipos <@ array['', 'W', 'F', 'D']), -- por serie: normal, calentamiento, al fallo o descendente
  check (cardinality(tipos) in (0, series)),
  check (reps_max >= reps_min),
  check (cardinality(esfuerzo) in (0, 1, series))
);

-- ---------- Lo que hizo el alumno ----------

create table sesiones (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references perfiles (id) on delete cascade,
  dia_id uuid not null references dias (id),
  terminada_en timestamptz,
  nota text not null default '',
  unique (alumno_id, dia_id)
);

create table series (
  sesion_id uuid not null references sesiones (id) on delete cascade,
  prescripcion_id uuid not null references prescripciones (id),
  numero int not null check (numero > 0),
  ejercicio_id uuid not null references ejercicios (id), -- el que usó de verdad
  kg numeric(6, 2) not null check (kg >= 0),
  reps int not null check (reps >= 0),
  esfuerzo numeric(3, 1) not null check (esfuerzo between 0 and 10),
  guardada_en timestamptz not null default now(),
  -- Reintentar un guardado sin señal no duplica la serie.
  primary key (sesion_id, prescripcion_id, numero)
);

-- Separada de "sesiones" para que el alumno no pueda marcarse como revisado.
create table revisiones (
  sesion_id uuid primary key references sesiones (id) on delete cascade,
  revisada_en timestamptz not null default now()
);

create index on bloques (alumno_id);
create index on dias (bloque_id);
create index on prescripciones (dia_id);
create index on series (prescripcion_id);

-- El historial no se reescribe: si una prescripción ya tiene series, no se modifica.
create function proteger_historial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.series where prescripcion_id = old.id) then
    raise exception 'Esta indicación ya tiene series registradas. Cambia la semana siguiente.';
  end if;
  return new;
end $$;

create trigger no_reescribir before update on prescripciones
for each row execute function proteger_historial();

-- ---------- Reglas de acceso ----------

create function dia_es_mio(dia uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dias d join public.bloques b on b.id = d.bloque_id
    where d.id = dia and b.alumno_id = auth.uid() and b.publicado
  )
$$;

-- La serie debe ser de una sesión propia y de una indicación de ese mismo día.
create function serie_es_mia(sesion uuid, prescripcion uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sesiones s join public.prescripciones p on p.dia_id = s.dia_id
    where s.id = sesion and p.id = prescripcion and s.alumno_id = auth.uid()
  )
$$;

-- Escrito tabla por tabla para que el editor de Supabase reconozca que están protegidas.
alter table perfiles enable row level security;
alter table notas_privadas enable row level security;
alter table respuestas enable row level security;
alter table ejercicios enable row level security;
alter table ejercicio_alias enable row level security;
alter table ejercicio_alternativas enable row level security;
alter table marcas enable row level security;
alter table bloques enable row level security;
alter table dias enable row level security;
alter table prescripciones enable row level security;
alter table sesiones enable row level security;
alter table series enable row level security;
alter table revisiones enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'perfiles', 'notas_privadas', 'respuestas', 'ejercicios', 'ejercicio_alias', 'ejercicio_alternativas',
    'marcas', 'bloques', 'dias', 'prescripciones', 'sesiones', 'series', 'revisiones'
  ] loop
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format(
      'create policy entrenador on %I to authenticated using (es_entrenador()) with check (es_entrenador())', t);
  end loop;
end $$;

create policy ver on perfiles for select to authenticated using (id = auth.uid());
create policy propias on respuestas to authenticated using (alumno_id = auth.uid()) with check (alumno_id = auth.uid());
create policy ver on marcas for select to authenticated using (alumno_id = auth.uid());
create policy ver on ejercicios for select to authenticated using (true);
create policy ver on ejercicio_alternativas for select to authenticated using (true);
create policy ver on bloques for select to authenticated using (alumno_id = auth.uid() and publicado);
create policy ver on dias for select to authenticated using (dia_es_mio(id));
create policy ver on prescripciones for select to authenticated using (dia_es_mio(dia_id));

create policy ver on sesiones for select to authenticated using (alumno_id = auth.uid());
create policy crear on sesiones for insert to authenticated
  with check (alumno_id = auth.uid() and dia_es_mio(dia_id));
create policy editar on sesiones for update to authenticated
  using (alumno_id = auth.uid()) with check (alumno_id = auth.uid() and dia_es_mio(dia_id));

create policy propias on series to authenticated
  using (serie_es_mia(sesion_id, prescripcion_id))
  with check (serie_es_mia(sesion_id, prescripcion_id));
