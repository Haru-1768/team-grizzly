// Entrar, crear la cuenta con una invitación, responder sus preguntas y salir.
import { abrir, acciones, olvidar, usarDemo } from './almacen.js';
import { cambiarClave, entrar, registrar, salir } from './nube.js';
import { texto } from './util.js';

const campoClave = (nueva) => `
  <label>Contraseña <input name="clave" type="password" minlength="${nueva ? 8 : 1}" autocomplete="${nueva ? 'new-password' : 'current-password'}" required></label>`;
const campos = (nueva) => `
  <label>Correo <input name="correo" type="email" autocomplete="email" required></label>${campoClave(nueva)}`;
const logo = '<img src="img/icono-512.png" alt="Team Grizzly" width="176" height="176">';

export const vistaEntrar = () => `
  <main class="inicio">
    ${logo}
    <h1>Entra a tu entrenamiento</h1>
    <form data-accion="entrar">
      ${campos(false)}
      <button class="principal">Entrar</button>
    </form>
    <p>¿Es tu primera vez? Abre el enlace de invitación que te mandó tu entrenador. Si olvidaste tu contraseña, pídele uno para cambiarla.</p>
    ${/* En la página publicada, un alumno podría registrar ahí por error. */ location.hostname === 'localhost'
      ? '<button class="enlace" data-accion="demo" data-si="1">Ver una demostración</button>' : ''}
  </main>`;

export const vistaInvitacion = (codigo) => `
  <main class="inicio">
    ${logo}
    <h1>Crea tu cuenta</h1>
    <p>Vas a usar este correo y esta contraseña cada vez que entres. La contraseña necesita 8 caracteres o más.</p>
    <form data-accion="registrar" data-codigo="${texto(codigo)}">
      ${campos(true)}
      <button class="principal">Crear cuenta</button>
    </form>
    <a href="#/">Ya tengo cuenta</a>
  </main>`;

export const vistaClave = (codigo) => `
  <main class="inicio">
    ${logo}
    <h1>Elige una contraseña nueva</h1>
    <p>Necesita 8 caracteres o más. Se cerrará tu cuenta en los demás dispositivos.</p>
    <form data-accion="cambiarClave" data-codigo="${texto(codigo)}">
      ${campoClave(true)}
      <button class="principal">Guardar y entrar</button>
    </form>
    <a href="#/">Volver</a>
  </main>`;

const opciones = (nombre, pregunta, lista, elegida) => `
  <fieldset>
    <legend>${pregunta}</legend>
    ${lista.map((o) => `<label><input type="radio" name="${nombre}" value="${o}" required ${o === elegida ? 'checked' : ''}><span>${o}</span></label>`).join('')}
  </fieldset>`;

export const vistaRespuestas = ({ respuestas: r }) => `
  <main class="inicio">
    <h1>Cuéntale de ti a tu entrenador</h1>
    <p>Con esto arma tu programación. Solo lo ven tú y tu entrenador, y puedes cambiarlo cuando quieras.</p>
    <form data-accion="responder">
      ${opciones('objetivo', '¿Cuál es tu objetivo principal?', ['Ganar fuerza', 'Ganar músculo', 'Bajar grasa', 'Competir', 'Mejorar la salud'], r?.objetivo)}
      ${opciones('experiencia', '¿Cuánto tiempo llevas entrenando?', ['Menos de 6 meses', '6 meses a 2 años', '2 a 5 años', 'Más de 5 años'], r?.experiencia)}
      ${opciones('dias', '¿Cuántos días por semana puedes entrenar?', [1, 2, 3, 4, 5, 6], r?.dias)}
      <label>¿En qué gimnasio entrenas? Si es en tu casa, escribe «en casa». <input name="gimnasio" maxlength="80" value="${texto(r?.gimnasio)}" required></label>
      <button class="principal">Guardar</button>
    </form>
    ${r ? '<a href="#/perfil">Volver</a>' : '<button class="enlace" data-accion="salir">Cerrar sesión</button>'}
  </main>`;

const mensajes = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  email_not_confirmed: 'Falta confirmar tu correo. Busca el mensaje que te llegó.',
  user_already_exists: 'Ese correo ya tiene una cuenta. Entra con tu contraseña.',
  weak_password: 'Esa contraseña es muy fácil de adivinar. Prueba con una más larga.',
  signup_disabled: 'La creación de cuentas está cerrada. Avísale a tu entrenador.',
  unexpected_failure: 'Esta invitación ya se usó o venció. Pídele otra a tu entrenador.',
};

async function intentar(accion) {
  try {
    const listo = await accion();
    if (listo === false) return 'Te mandamos un correo para confirmar la cuenta. Ábrelo y después entra aquí.';
  } catch (error) {
    return mensajes[error.codigo] || error.message;
  }
  usarDemo(false);
  location.hash = '#/';
  return true;
}

export const accionesCuenta = {
  entrar: (_, f) => intentar(() => entrar(f.correo.value.trim(), f.clave.value)),
  registrar: ({ codigo }, f) => intentar(() => registrar(f.correo.value.trim(), f.clave.value, codigo)),
  async cambiarClave({ codigo }, f) {
    let correo;
    const resultado = await intentar(async () => { correo = await cambiarClave(codigo, f.clave.value); });
    return resultado === true ? `Contraseña cambiada. Tu correo para entrar es ${correo}.` : resultado;
  },
  responder(_, f) {
    const { dias, gimnasio, ...otras } = Object.fromEntries(new FormData(f));
    location.hash = location.hash === '#/datos' ? '#/perfil' : '#/';
    setTimeout(() => scrollTo(0, 0));
    return acciones.guardarRespuestas({ ...otras, dias: Number(dias), gimnasio: gimnasio.trim() }) && { aviso: 'Respuestas guardadas.' };
  },
  demo({ si }) {
    usarDemo(Boolean(si));
    location.hash = '#/';
  },
  salir() {
    olvidar();
    salir();
    abrir();
    location.hash = '#/';
  },
};
