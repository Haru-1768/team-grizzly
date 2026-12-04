// Levanta un Postgres de verdad dentro del navegador, con el mismo SQL que usa Supabase.
import { PGlite } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.14/dist/index.js';

export async function crearBase(donde) {
  const db = new PGlite(donde);
  const { rows } = await db.query(`select 1 from pg_namespace where nspname = 'auth'`);
  if (rows.length) return db;
  // Lo que Supabase trae listo: usuarios, roles, auth.uid() y el cifrado de contraseñas (aquí, uno de mentira).
  await db.exec(`
    create role anon; create role authenticated;
    create schema extensions;
    create function extensions.gen_salt(text, int) returns text language sql as 'select $1';
    create function extensions.crypt(text, text) returns text language sql as 'select md5($1)';
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, raw_user_meta_data jsonb);
    create table auth.sessions (user_id uuid references auth.users (id) on delete cascade);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
  `);
  for (const archivo of ['esquema', 'funciones', 'respaldo', 'recuperar', 'historial', 'ejercicios', 'personal']) {
    await db.exec(await (await fetch(`../supabase/${archivo}.sql`)).text());
  }
  return db;
}

// Ejecuta una consulta con los permisos de una persona (o sin iniciar sesión, si es null).
export async function comoPersona(db, quien, sql, valores) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${quien ?? ''}', false); set role ${quien ? 'authenticated' : 'anon'};`);
  try {
    return await db.query(sql, valores);
  } finally {
    await db.exec('reset role');
  }
}
