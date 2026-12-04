# Team Grizzly

Plataforma para programar, registrar y revisar entrenamientos de powerlifting y fisicoculturismo. El alumno registra desde el celular, incluso sin señal, y el entrenador programa y revisa desde el computador.

## Abrirla en tu computador

Necesitas Python. Desde esta carpeta:

```
python -m http.server 8791
```

Después entra a http://localhost:8791. «Ver una demostración» usa personas ficticias y no sube nada.

## Conectarla a tu propia base de datos

1. Crea un proyecto en [Supabase](https://supabase.com).
2. En el SQL Editor ejecuta, en este orden y una vez cada uno, `supabase/esquema.sql`, `supabase/funciones.sql`, `supabase/respaldo.sql`, `supabase/recuperar.sql`, `supabase/historial.sql`, `supabase/ejercicios.sql` y `supabase/personal.sql`.
3. Pon la dirección del proyecto y su clave pública (`publishable`) en `js/config.js`.
4. Crea la invitación del entrenador en el SQL Editor y abre `#/invitacion/<codigo>` con el código que devuelve:

```sql
insert into invitaciones (nombre, rol) values ('Tu nombre', 'entrenador') returning codigo;
```

El correo incluido en Supabase solo llega a los miembros de tu organización. Para que tus alumnos puedan crear su cuenta, desactiva «Confirm email» o conecta un servicio de correo propio.

### Si alguien olvida su contraseña

El entrenador abre la ficha del alumno y crea un enlace para cambiarla. Si quien la olvidó es el entrenador, el código sale del SQL Editor y se abre en `#/clave/<codigo>`:

```sql
insert into recuperaciones (persona_id) select id from perfiles where rol = 'entrenador'
on conflict (persona_id) do update set codigo = excluded.codigo, vence_en = excluded.vence_en returning codigo;
```

### Evitar que Supabase la pause

El plan gratis pausa los proyectos con poco uso. Para evitarlo, ejecuta `supabase/latido.sql` en el SQL Editor y crea un Worker en Cloudflare con el código de `supabase/latido.js`, la dirección y la clave pública de tu proyecto, y el horario `0 */6 * * *`.

## Publicarla

Es una página estática: sirve cualquier alojamiento con https. `python empaquetar.py` arma el `.zip` que se sube a Cloudflare Pages, y quienes ya tienen la app abierta pasan solos a la versión nueva. Si usas otro proyecto de Supabase, cambia también su dirección en `_headers`.

## Pruebas

Necesitan internet, porque descargan una base de datos que corre dentro del navegador. No tocan la de verdad.

- http://localhost:8791/pruebas/ revisa los cálculos, las reglas de acceso y el guardado.
- http://localhost:8791/prueba-local.html abre la app completa contra una base local.

## Qué hay en cada archivo

| Archivo | Para qué sirve |
|---|---|
| `js/alumno.js` | La rutina del alumno y su entrenamiento |
| `js/cajon.js` | El menú lateral que sigue el dedo |
| `js/perfil.js` | Perfil, ajustes, semana de lunes a domingo y amigos |
| `js/progreso.js` | Gráfico, entrenamientos hechos, estadísticas, medidas y calendario |
| `js/entrenador.js` | Inicio con la pizarra del equipo y revisión de sesiones |
| `js/fichas.js` | Alumnos y sus semanas |
| `js/programar.js` | Editor de un día y biblioteca de ejercicios |
| `js/descanso.js` | Cuenta regresiva entre series |
| `js/figuras.js`, `js/cuerpo.js` | Dibujos de los ejercicios y mapa de músculos |
| `js/historial.js` | Todo lo que un alumno ha hecho en cada movimiento |
| `js/marcas.js` | Los 1RM que cada alumno probó en un test o competencia |
| `js/excel.js`, `js/xlsx.js` | Descargar el Excel de un alumno y programarle semanas desde ahí |
| `js/respaldo.js` | Descargar una copia de todo y recuperarla |
| `js/cuenta.js` | Entrar, crear la cuenta con invitación, responder sus preguntas, cambiar la contraseña y salir |
| `js/calculo.js` | Máximos estimados, cargas sugeridas y progresión |
| `js/almacen.js` | Guarda en el dispositivo y sube cuando hay conexión |
| `js/nube.js`, `js/config.js` | Comunicación con Supabase |
| `js/datos-demo.js` | Datos ficticios |
| `supabase/` | Tablas, reglas de acceso y funciones |

## Licencia

El código se publica con licencia [AGPL-3.0](LICENSE): puedes usarlo y cambiarlo, pero si ofreces tu versión como servicio tienes que publicar sus cambios. El nombre y el logo de Team Grizzly no están incluidos. Los dibujos y el mapa de músculos tienen su propia licencia.

## Créditos

- Dibujos de ejercicios: [Everkinetic](https://github.com/everkinetic/data) y [Workout Guide](https://github.com/bryllim/workout-guide), con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Los cambios están en `img/ejercicios/LICENCIA.txt`.
- Mapa de músculos: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter), con licencia MIT.

## Qué nunca se sube aquí

Datos de alumnos, respaldos, contraseñas ni la clave `service_role` de Supabase.
