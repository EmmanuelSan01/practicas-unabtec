/**
 * Endpoint `/api/auth` (GET: ¿sesión vigente?; POST: registro e inicio de
 * sesión). Segunda función de Vercel — cada archivo de `api/` se compila como
 * función aparte y `server.local.js` consume los mismos exports GET/POST.
 *
 * - `POST { accion: 'registro', nombre, email, contrasena }`: crea la cuenta
 *   con hash scrypt. Valida dominio institucional y longitud mínima TAMBIÉN
 *   en el servidor (no se confía en el cliente); correo duplicado → 409.
 * - `POST { accion: 'login', email, contrasena }`: verifica y responde
 *   { nombre, email, token, exp } — un JWT HS256 que el frontend guarda en
 *   sessionStorage y envía como `Authorization: Bearer <token>`.
 * - `GET`: valida el token de la cabecera y responde `{ valida: true, … }`.
 *
 * La respuesta de login es genérica ("correo o contraseña incorrectos") para
 * no revelar cuál falló; el 409 del registro sí revela existencia de la
 * cuenta — limitación aceptada del prototipo.
 */
import { crearUsuario, autenticar, sesionDesdeSolicitud, secretoConfigurado } from '../lib/usuarios.js';
import { crearTokenSesion } from '../lib/jwt.js';

/** Dominio institucional exigido, como en el flujo de la facultad. */
const SUFIJO_INSTITUCIONAL = '@unab.edu.co';

/** Longitud mínima de contraseña. */
const MIN_CONTRASENA = 8;

/** 503 con mensaje claro cuando el servidor no puede firmar sesiones. */
function respuestaSinSecreto() {
  return Response.json(
    { error: 'El servidor no tiene AUTH_SECRET configurada: no puede crear sesiones.' },
    { status: 503 }
  );
}

/** Lee y valida el cuerpo del POST; null con la respuesta de error ya lista. */
async function leerCuerpo(request) {
  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return { error: Response.json({ error: 'El cuerpo debe ser JSON.' }, { status: 400 }) };
  }

  const { accion, nombre, email, contrasena } = cuerpo || {};
  if (accion !== 'registro' && accion !== 'login') {
    return { error: Response.json({ error: 'Se requiere "accion" ("registro" o "login").' }, { status: 400 }) };
  }
  if (typeof email !== 'string' || !email.trim().toLowerCase().endsWith(SUFIJO_INSTITUCIONAL)) {
    return { error: Response.json({ error: 'El correo debe ser institucional (@unab.edu.co).' }, { status: 400 }) };
  }
  if (typeof contrasena !== 'string' || contrasena.length < MIN_CONTRASENA) {
    return { error: Response.json({ error: `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres.` }, { status: 400 }) };
  }

  return { accion, nombre, email: email.trim().toLowerCase(), contrasena };
}

/** Valida el token de la cabecera; null si no sirve. */
export async function GET(request) {
  if (!secretoConfigurado()) return respuestaSinSecreto();

  const sesion = sesionDesdeSolicitud(request);
  if (!sesion) {
    return Response.json({ error: 'Sesión no válida o expirada. Inicia sesión de nuevo.' }, { status: 401 });
  }
  return Response.json({ valida: true, nombre: sesion.name, email: sesion.sub, exp: sesion.exp });
}

export async function POST(request) {
  if (!secretoConfigurado()) return respuestaSinSecreto();

  const cuerpo = await leerCuerpo(request);
  if (cuerpo.error) return cuerpo.error;
  const { accion, nombre, email, contrasena } = cuerpo;

  try {
    if (accion === 'registro') {
      if (typeof nombre !== 'string' || !nombre.trim()) {
        return Response.json({ error: 'Se requiere el nombre.' }, { status: 400 });
      }
      await crearUsuario({ nombre: nombre.trim(), email, contrasena });
      return Response.json({ ok: true, mensaje: 'Cuenta creada. Inicia sesión para continuar.' });
    }

    const usuario = await autenticar(email, contrasena);
    if (!usuario) {
      return Response.json({ error: 'Correo o contraseña incorrectos.' }, { status: 401 });
    }
    const { token, exp } = crearTokenSesion({ email: usuario.email, nombre: usuario.nombre }, process.env.AUTH_SECRET);
    console.log(`[sesion] inicio: ${usuario.email}`);
    return Response.json({ nombre: usuario.nombre, email: usuario.email, token, exp });
  } catch (error) {
    console.error(`Error en /api/auth (${accion}):`, error.message);
    return Response.json({ error: error.message || 'Error desconocido.' }, { status: error.estado || 500 });
  }
}
