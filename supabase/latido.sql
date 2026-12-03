-- Team Grizzly: señal para que Supabase no pause la base por falta de uso.
-- Es lo único que se puede llamar sin iniciar sesión, y no entrega ningún dato.
create function latido() returns int language sql set search_path = '' as 'select 1';
revoke execute on function latido() from public;
grant execute on function latido() to anon;
