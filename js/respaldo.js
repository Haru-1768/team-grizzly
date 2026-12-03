// Copia completa del historial, guardada como archivo en el computador del entrenador.
import { datos, sincronizar } from './almacen.js';
import { rpc } from './nube.js';
import { descargar, fechaCorta, isoLocal } from './util.js';

const ULTIMO = 'grizzly-respaldo';
const ultimo = () => Number(localStorage.getItem(ULTIMO));
const boton = '<button class="secundario" data-accion="respaldar">Descargar respaldo</button>';

export function avisoRespaldo() {
  const semana = 7 * 24 * 3600 * 1000;
  if (datos.esDemo || !datos.alumnos.length || Date.now() - ultimo() < semana) return '';
  return `
    <section class="respaldo">
      <p>${ultimo() ? `Tu último respaldo es del ${fechaCorta(ultimo())}.` : 'Todavía no tienes un respaldo en este computador.'}</p>
      <p class="botones">${boton}</p>
    </section>`;
}

export const seccionRespaldo = () => (datos.esDemo ? '' : `
  <section class="respaldo">
    <h2>Respaldo</h2>
    <p>${ultimo() ? `El último en este computador es del ${fechaCorta(ultimo())}.` : 'Todavía no hay uno en este computador.'}
      El archivo trae los datos de todos tus alumnos: guárdalo en una carpeta tuya y no lo compartas.</p>
    <p class="botones">${boton}</p>
    <details>
      <summary>Recuperar datos perdidos</summary>
      <p>Elige un respaldo. No cambia lo que ya está, pero también vuelve lo que hayas borrado después de esa fecha.</p>
      <input type="file" accept=".json" data-accion="restaurar" aria-label="Archivo de respaldo">
    </details>
  </section>`);

export const accionesRespaldo = {
  async respaldar() {
    let contenido;
    try {
      contenido = await rpc('respaldo');
    } catch (error) {
      return error.message;
    }
    descargar(new Blob([JSON.stringify(contenido)], { type: 'application/json' }), `respaldo-team-grizzly-${isoLocal(new Date())}.json`);
    localStorage.setItem(ULTIMO, Date.now());
    return true;
  },
  async restaurar(_, entrada) {
    const archivo = entrada.files[0];
    if (!archivo) return true;
    let contenido = null;
    try {
      contenido = JSON.parse(await archivo.text());
    } catch { /* se avisa abajo */ }
    entrada.value = '';
    if (!contenido?.perfiles) return 'Ese archivo no es un respaldo de Team Grizzly.';
    try {
      const n = await rpc('restaurar', contenido);
      await sincronizar();
      return n ? `Listo. Registros recuperados: ${n}.` : 'No faltaba nada: todo lo del respaldo ya está.';
    } catch (error) {
      return error.message;
    }
  },
};
