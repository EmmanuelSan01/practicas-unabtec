/**
 * Cuentas de usuario: hash de contraseñas con scrypt (`node:crypto`), almacén
 * JSON y lectura de la sesión desde una solicitud Web-API.
 *
 * - Hash: `scrypt(contraseña, sal, 64)` con sal aleatoria de 16 bytes por
 *   usuario, guardado como `scrypt$N$r$p$sal$hash` (autodescriptivo: permite
 *   cambiar los parámetros sin invalidar usuarios viejos). La verificación
 *   recomputa con la sal guardada y compara con `timingSafeEqual`.
 * - Almacén: `data/usuarios.json` en local (ignorado por git); con `VERCEL`
 *   definido, `/tmp/usuarios.json` — efímero por instancia, igual que las
 *   demás cachés. La variable `USUARIO_SEMILLA` ("email:contraseña") crea la
 *   primera cuenta en un arranque frío sin archivo.
 * - Sesión: el JWT viaja en la cabecera `Authorization: Bearer <token>`;
 *   `sesionDesdeSolicitud` lo verifica y devuelve los claims.
 */
import { promisify } from 'node:util';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { verificarJWT } from './jwt.js';

const scryptPrometido = promisify(scrypt);

/** Parámetros de scrypt (N=16384, r=8, p=1: ~50-100 ms por hash). */
const PARAMETROS = { N: 16384, r: 8, p: 1, longitud: 64 };

/** Clave de sessionStorage del frontend: { nombre, email, token, exp }. */
export const CLAVE_SESION = 'sesionFETT';

const RUTA_ALMACEN = process.env.VERCEL
  ? '/tmp/usuarios.json'
  : path.join(process.cwd(), 'data', 'usuarios.json');

/** ¿El servidor tiene secreto para firmar sesiones? (si no, /api responde 503). */
export function secretoConfigurado() {
  return Boolean(process.env.AUTH_SECRET);
}

/**
 * Hashea una contraseña con scrypt. Formato autodescriptivo:
 * `scrypt$N$r$p$<sal-b64>$<hash-b64>`.
 */
export async function hashContrasena(contrasena) {
  const sal = randomBytes(16);
  const hash = await scryptPrometido(
    String(contrasena),
    sal,
    PARAMETROS.longitud,
    { N: PARAMETROS.N, r: PARAMETROS.r, p: PARAMETROS.p }
  );
  return `scrypt$${PARAMETROS.N}$${PARAMETROS.r}$${PARAMETROS.p}$${sal.toString('base64')}$${hash.toString('base64')}`;
}

/** Verifica una contraseña contra el hash almacenado (`scrypt$…`). */
export async function verificarContrasena(contrasena, almacenado) {
  if (typeof almacenado !== 'string') return false;
  const partes = almacenado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, salB64, hashB64] = partes;

  try {
    const sal = Buffer.from(salB64, 'base64');
    const esperado = Buffer.from(hashB64, 'base64');
    const calculado = await scryptPrometido(String(contrasena), sal, esperado.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
  } catch {
    return false;
  }
}

/**
 * Lee el almacén de usuarios. Si no existe, lo crea (directorio incluido) con
 * la semilla `USUARIO_SEMILLA` ("email:contraseña") si está definida.
 */
async function leerAlmacen() {
  try {
    return JSON.parse(await fs.readFile(RUTA_ALMACEN, 'utf8'));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    const usuarios = [];
    const semilla = process.env.USUARIO_SEMILLA;
    if (semilla) {
      const [emailCrudo, ...resto] = semilla.split(':');
      const email = emailCrudo.trim().toLowerCase();
      const contrasena = resto.join(':');
      if (email && contrasena) {
        usuarios.push({
          nombre: email.split('@')[0],
          email,
          hash: await hashContrasena(contrasena),
          creado: new Date().toISOString(),
        });
        console.log(`[usuarios] semilla "${email}" creada en ${RUTA_ALMACEN}.`);
      }
    }
    await escribirAlmacen(usuarios);
    return usuarios;
  }
}

/** Cola para serializar operaciones completas sobre el almacén de usuarios. */
let colaAlmacen = Promise.resolve();

function serializarAlmacen(fn) {
  const tarea = colaAlmacen.then(fn);
  colaAlmacen = tarea.catch(() => {});
  return tarea;
}

async function escribirAlmacen(usuarios) {
  await fs.mkdir(path.dirname(RUTA_ALMACEN), { recursive: true });
  const rutaTmp = `${RUTA_ALMACEN}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    await fs.writeFile(rutaTmp, JSON.stringify(usuarios, null, 2), 'utf8');
    await fs.rename(rutaTmp, RUTA_ALMACEN);
  } catch (error) {
    await fs.unlink(rutaTmp).catch(() => {});
    throw error;
  }
}

/** Crea una cuenta; lanza con estado 409 si el correo ya existe. */
export function crearUsuario({ nombre, email, contrasena }) {
  return serializarAlmacen(async () => {
    const usuarios = await leerAlmacen();
    if (usuarios.some((usuario) => usuario.email === email)) {
      const error = new Error('Ya existe una cuenta con ese correo institucional.');
      error.estado = 409;
      throw error;
    }
    const usuario = {
      nombre,
      email,
      hash: await hashContrasena(contrasena),
      creado: new Date().toISOString(),
    };
    usuarios.push(usuario);
    await escribirAlmacen(usuarios);
    console.log(`[usuarios] cuenta creada: ${email}`);
    return usuario;
  });
}

/**
 * Autentica credenciales y devuelve al usuario (sin el hash) o null si no
 * coinciden. El mensaje de error del endpoint es deliberadamente genérico
 * para no revelar qué parte falló.
 */
export async function autenticar(email, contrasena) {
  const usuarios = await leerAlmacen();
  const usuario = usuarios.find((candidato) => candidato.email === email);
  if (!usuario) return null;
  const coincide = await verificarContrasena(contrasena, usuario.hash);
  return coincide ? usuario : null;
}

/**
 * Extrae y verifica la sesión de una solicitud Web-API (`Authorization:
 * Bearer <jwt>`). Devuelve los claims (sub = email) o null si no hay token,
 * la firma no sirve o expiró.
 */
export function sesionDesdeSolicitud(request) {
  const secreto = process.env.AUTH_SECRET;
  if (!secreto) return null;

  const autorizacion = request.headers.get('authorization') || '';
  if (!autorizacion.startsWith('Bearer ')) return null;
  return verificarJWT(autorizacion.slice(7).trim(), secreto);
}
