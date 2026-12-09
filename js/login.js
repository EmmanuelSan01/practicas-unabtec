/**
 * Página de inicio de sesión (login.html).
 *
 * Valida el dominio institucional en el cliente y consulta `POST /api/auth`
 * con { accion: 'login', email, contrasena }. El servidor verifica la
 * contraseña con scrypt y responde con un JWT ({ nombre, email, token, exp });
 * la sesión se guarda en sessionStorage — nunca la contraseña ni el hash — y
 * se redirige a index.html.
 *
 * Script plano con `defer` (sin módulos ES): misma convención de js/script.js.
 * Sobre file:// la página no puede hablar con el servidor: se avisa y se
 * deshabilita el envío.
 */

const CLAVE_SESION = 'sesionFETT';
const SUFIJO_INSTITUCIONAL = '@unab.edu.co';
const ABIERTO_DESDE_ARCHIVO = window.location.protocol === 'file:';

/** Muestra un mensaje de error en su zona (y limpia las demás). */
function mostrarError(id, mensaje) {
  for (const zona of document.querySelectorAll('.error-msg')) zona.hidden = true;
  const zona = document.getElementById(id);
  zona.textContent = mensaje || zona.textContent;
  zona.hidden = false;
}

/** Envía las credenciales al servidor y guarda la sesión si son válidas. */
async function iniciarSesion(evento) {
  evento.preventDefault();

  const boton = document.getElementById('btn-ingresar');
  const email = document.getElementById('email').value.trim().toLowerCase();
  const contrasena = document.getElementById('contrasena').value;

  if (!email.endsWith(SUFIJO_INSTITUCIONAL)) {
    mostrarError('error-dominio');
    return;
  }

  boton.disabled = true;
  boton.textContent = 'Ingresando…';
  try {
    const respuesta = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'login', email, contrasena }),
    });
    const cuerpo = await respuesta.json().catch(() => null);

    if (respuesta.ok && cuerpo && cuerpo.token) {
      sessionStorage.setItem(CLAVE_SESION, JSON.stringify({
        nombre: cuerpo.nombre,
        email: cuerpo.email,
        token: cuerpo.token,
        exp: cuerpo.exp,
      }));
      window.location.href = 'index.html';
      return;
    }

    // 401: credenciales incorrectas. Otros errores: el detalle del servidor.
    if (respuesta.status === 401) mostrarError('error-contrasena', 'Correo o contraseña incorrectos.');
    else mostrarError('error-servidor', (cuerpo && cuerpo.error) || `Error del servidor (HTTP ${respuesta.status}).`);
  } catch {
    mostrarError('error-servidor', 'Sin conexión con el servidor. Ejecuta pnpm dev y abre http://localhost:3000.');
  } finally {
    boton.disabled = false;
    boton.textContent = 'Ingresar';
  }
}

/** Ajusta la página cuando se abre sin servidor (file://). */
function configurarPagina() {
  document.getElementById('form-login').addEventListener('submit', iniciarSesion);

  if (ABIERTO_DESDE_ARCHIVO) {
    document.getElementById('aviso-archivo').hidden = false;
    document.getElementById('btn-ingresar').disabled = true;
  } else {
    // Con servidor, "Volver" solo tiene sentido para quien no quiera entrar:
    // index.html redirige aquí sin sesión, así que se ofrece igualmente.
    document.getElementById('enlace-volver').hidden = false;
  }
}

configurarPagina();
