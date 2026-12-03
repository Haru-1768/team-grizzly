-- Team Grizzly: cambiar una contraseña olvidada con un enlace que manda el entrenador.
-- Se ejecuta una vez, después de funciones.sql.

-- Un enlace vigente por persona: crear otro anula el anterior.
create table recuperaciones (
  persona_id uuid primary key references perfiles (id) on delete cascade,
  codigo uuid not null default gen_random_uuid(),
  vence_en timestamptz not null default now() + interval '1 day'
);
alter table recuperaciones enable row level security;
revoke all on recuperaciones from anon;
grant select, insert, update, delete on recuperaciones to authenticated;
create policy entrenador on recuperaciones to authenticated using (es_entrenador()) with check (es_entrenador());

create function recuperar(p jsonb) returns uuid
language sql set search_path = '' as $$
  insert into public.recuperaciones (persona_id) values ((p ->> 'alumnoId')::uuid)
  on conflict (persona_id) do update set codigo = excluded.codigo, vence_en = excluded.vence_en
  returning codigo
$$;
revoke execute on function recuperar(jsonb) from public, anon;
grant execute on function recuperar(jsonb) to authenticated;

-- Se llama sin iniciar sesión: lo que autoriza el cambio es el código. Devuelve el correo de la cuenta.
create function cambiar_clave(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare quien uuid; correo text;
begin
  if (octet_length(p ->> 'clave') between 8 and 72) is not true then
    raise exception 'La contraseña necesita entre 8 y 72 caracteres.';
  end if;
  delete from public.recuperaciones where codigo::text = p ->> 'codigo' and vence_en > now()
  returning persona_id into quien;
  if quien is null then
    raise exception 'Este enlace ya se usó o venció. Si ya cambiaste tu contraseña, entra con ella. Si no, pídele otro a tu entrenador.';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p ->> 'clave', extensions.gen_salt('bf', 10))
  where id = quien returning email into correo;
  delete from auth.sessions where user_id = quien; -- cierra la cuenta en los demás dispositivos
  return correo;
end $$;
revoke execute on function cambiar_clave(jsonb) from public;
grant execute on function cambiar_clave(jsonb) to anon;
