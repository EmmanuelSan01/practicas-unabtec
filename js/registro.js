/**
 * Página de creación de cuenta (registro.html).
 *
 * Valida en el cliente (dominio institucional, longitud mínima y
 * coincidencia de contraseñas) y crea la cuenta vía `POST /api/auth` con
 * { accion: 'registro', nombre, email, contrasena } — el servidor repite las
 * validaciones y guarda la contraseña hasheada con scrypt, nunca en claro.
 * Tras crear la cuenta se redirige a login.html (como el flujo de referencia).
 *
 * Script plano con `defer` (sin módulos ES): misma convención de js/script.js.
 */

const SUFIJO_INSTITUCIONAL = '@unab.edu.co';
const MIN_CONTRASENA = 8;
const ABIERTO_DESDE_ARCHIVO = window.location.protocol === 'file:';

/** Muestra un mensaje de error en su zona (y limpia las demás). */
function mostrarError(id, mensaje) {
  for (const zona of document.querySelectorAll('.error-msg')) zona.hidden = true;
  const zona = document.getElementById(id);
  zona.textContent = mensaje || zona.textContent;
  zona.hidden = false;
}

/** Crea la cuenta en el servidor; si todo sale bien, lleva al login. */
async function registrarCuenta(evento) {
  evento.preventDefault();

  const boton = document.getElementById('btn-registrar');
  const nombre = document.getElementById('nombre').value.trim();
  const email = document.getElementById('email').value.trim().toLowerCase();
  const contrasena = document.getElementById('contrasena').value;
  const repetir = document.getElementById('repetir').value;

  if (!nombre || nombre.length < 3) {
    mostrarError('error-nombre');
    return;
  }
  if (!email.endsWith(SUFIJO_INSTITUCIONAL)) {
    mostrarError('error-dominio');
    return;
  }
  if (contrasena.length < MIN_CONTRASENA) {
    mostrarError('error-longitud');
    return;
  }
  if (contrasena !== repetir) {
    mostrarError('error-coincidencia');
    return;
  }

  boton.disabled = true;
  boton.textContent = 'Creando cuenta…';
  try {
    const respuesta = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'registro', nombre, email, contrasena }),
    });
    const cuerpo = await respuesta.json().catch(() => null);

    if (respuesta.ok) {
      window.location.href = 'login.html';
      return;
    }

    // 409: correo ya registrado (el servidor lo aclara). Otros: su detalle.
    mostrarError('error-servidor', (cuerpo && cuerpo.error) || `Error del servidor (HTTP ${respuesta.status}).`);
  } catch {
    mostrarError('error-servidor', 'Sin conexión con el servidor. Ejecuta pnpm dev y abre http://localhost:3000.');
  } finally {
    boton.disabled = false;
    boton.textContent = 'Crear cuenta';
  }
}

/** Ajusta la página cuando se abre sin servidor (file://). */
function configurarPagina() {
  document.getElementById('form-registro').addEventListener('submit', registrarCuenta);

  if (ABIERTO_DESDE_ARCHIVO) {
    document.getElementById('aviso-archivo').hidden = false;
    document.getElementById('btn-registrar').disabled = true;
  }
}

configurarPagina();
