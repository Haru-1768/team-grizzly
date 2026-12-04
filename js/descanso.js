// Cuenta regresiva entre series. Guarda a qué hora termina, así sigue bien aunque se bloquee el celular.
import { minutos } from './util.js';

const CLAVE = 'grizzly-descanso';
const barra = document.createElement('div');
barra.className = 'descanso';
barra.innerHTML = `
  <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="21" pathLength="1"/></svg>
  <p><span>Descanso</span><b role="timer"></b></p>
  <button>+15 s</button><button>Saltar</button>`;
const anillo = barra.querySelector('circle + circle');
const cuenta = barra.querySelector('b');
const [mas, saltar] = barra.querySelectorAll('button');
document.body.append(barra);

// A qué hora termina y cuánto dura, en milisegundos.
let [termina, dura] = (sessionStorage.getItem(CLAVE) ?? '').split(' ').map(Number);
let reloj;

function mostrar() {
  const quedan = Math.ceil((termina - Date.now()) / 1000);
  // Al terminar avisa, y el aviso se va solo a los 10 segundos.
  barra.hidden = quedan <= -10;
  if (barra.hidden) clearInterval(reloj);
  barra.classList.toggle('listo', quedan <= 0);
  cuenta.textContent = quedan > 0 ? minutos(quedan) : 'Siguiente serie';
  // El anillo se mueve durante el segundo que viene, para llegar a cero junto con el número.
  anillo.style.strokeDashoffset = 1 - Math.max(0, quedan - 1) * 1000 / dura;
  if (quedan === 0) navigator.vibrate?.([300, 150, 300]);
}

function terminarEn(hora, duracion) {
  [termina, dura] = [hora, duracion || 1];
  sessionStorage.setItem(CLAVE, `${termina} ${dura}`);
  clearInterval(reloj);
  reloj = setInterval(mostrar, 1000);
  mostrar();
}

export const descansar = (segundos) => terminarEn(Date.now() + segundos * 1000, segundos * 1000);

mas.addEventListener('click', () => (termina > Date.now() ? terminarEn(termina + 15000, dura + 15000) : descansar(15)));
saltar.addEventListener('click', () => terminarEn(0));
terminarEn(termina, dura);
