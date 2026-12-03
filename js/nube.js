// Comunicación con Supabase: iniciar sesión y llamar funciones de la base de datos.
import { CLAVE_PUBLICA, NUBE } from './config.js';

const GUARDADA = 'grizzly-sesion';
const leer = () => JSON.parse(localStorage.getItem(GUARDADA) || 'null');
export const usuarioId = () => leer()?.id ?? null;

// temporal = conviene reintentar más tarde (sin señal, servidor ocupado).
class ErrorNube extends Error {
  constructor(mensaje, estado, codigo) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.temporal = !estado || estado === 429 || estado >= 500;
    this.vencida = estado === 401;
  }
}

async function pedir(ruta, cuerpo, acceso) {
  let respuesta;
  try {
    respuesta = await fetch(NUBE + ruta, {
      method: 'POST',
      headers: { apikey: CLAVE_PUBLICA, 'Content-Type': 'application/json', ...(acceso && { Authorization: `Bearer ${acceso}` }) },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ErrorNube('No hay conexión.');
  }
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ErrorNube(datos?.message || datos?.msg || `Error ${respuesta.status}`, respuesta.status, datos?.error_code || datos?.code);
  }
  return datos;
}

function guardar(d) {
  localStorage.setItem(GUARDADA, JSON.stringify({
    id: d.user.id, acceso: d.access_token, renovar: d.refresh_token, vence: Date.now() + d.expires_in * 1000,
  }));
}

// Una sola pestaña a la vez renueva el acceso; las demás usan el resultado.
const acceso = (forzar) => navigator.locks.request('grizzly-acceso', async () => {
  const s = leer();
  if (!s) throw new ErrorNube('Tienes que iniciar sesión.', 401);
  if (!forzar && s.vence - Date.now() > 60000) return s.acceso;
  if (forzar && forzar !== s.acceso) return s.acceso;
  try {
    const d = await pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.renovar });
    guardar(d);
    return d.access_token;
  } catch (error) {
    error.vencida = !error.temporal;
    throw error;
  }
});

export async function rpc(funcion, p = {}) {
  const actual = await acceso();
  try {
    return await pedir(`/rest/v1/rpc/${funcion}`, { p }, actual);
  } catch (error) {
    if (error.estado !== 401) throw error;
    return pedir(`/rest/v1/rpc/${funcion}`, { p }, await acceso(actual));
  }
}

export async function entrar(correo, clave) {
  guardar(await pedir('/auth/v1/token?grant_type=password', { email: correo, password: clave }));
}

// Devuelve false si Supabase pide confirmar el correo antes de entrar.
export async function registrar(correo, clave, invitacion) {
  const d = await pedir('/auth/v1/signup', { email: correo, password: clave, data: { invitacion } });
  if (!d.access_token) return false;
  guardar(d);
  return true;
}

// Deja la sesión iniciada y devuelve el correo de la cuenta.
export async function cambiarClave(codigo, clave) {
  const correo = await pedir('/rest/v1/rpc/cambiar_clave', { p: { codigo, clave } });
  await entrar(correo, clave);
  return correo;
}

export function salir() {
  const s = leer();
  localStorage.removeItem(GUARDADA);
  if (s) pedir('/auth/v1/logout?scope=local', {}, s.acceso).catch(() => {});
}
