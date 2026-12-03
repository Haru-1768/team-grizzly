// Cuenta regresiva entre series. Guarda a qué hora termina, así sigue bien aunque se bloquee el celular.
import { minutos } from './util.js';

const CLAVE = 'grizzly-descanso';
const barra = document.createElement('div');
barra.className = 'descanso';
barra.innerHTML = '<b role="timer"></b><button>+15 s</button><button>Saltar</button>';
const [cuenta, mas, saltar] = barra.children;
document.body.append(barra);

let termina = Number(sessionStorage.getItem(CLAVE));
let reloj;

function mostrar() {
  const quedan = Math.ceil((termina - Date.now()) / 1000);
  // Al terminar avisa, y el aviso se va solo a los 10 segundos.
  barra.hidden = quedan <= -10;
  if (barra.hidden) clearInterval(reloj);
  cuenta.textContent = quedan > 0 ? `Descanso ${minutos(quedan)}` : 'Siguiente serie';
  if (quedan === 0) navigator.vibrate?.([300, 150, 300]);
}

function terminarEn(hora) {
  termina = hora;
  sessionStorage.setItem(CLAVE, hora);
  clearInterval(reloj);
  reloj = setInterval(mostrar, 1000);
  mostrar();
}

export const descansar = (segundos) => terminarEn(Date.now() + segundos * 1000);

mas.addEventListener('click', () => terminarEn(Math.max(termina, Date.now()) + 15000));
saltar.addEventListener('click', () => terminarEn(0));
terminarEn(termina);
