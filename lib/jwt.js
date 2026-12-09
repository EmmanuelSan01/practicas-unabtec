/**
 * JWT (RFC 7519) firmado con HS256, implementado con `node:crypto` — sin
 * dependencias. Un token es `base64url(cabecera).base64url(claims).base64url(firma)`,
 * donde la firma es HMAC-SHA256 de las dos primeras partes con el secreto
 * (`AUTH_SECRET`). La verificación fija el algoritmo a HS256 (rechaza `none`
 * o cualquier otro: el ataque clásico de "alg confusion"), compara la firma
 * en tiempo constante y valida `exp`/`iat`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Vigencia de la sesión en segundos: 1 día. */
const DURACION_SEGUNDOS = 24 * 60 * 60;

/** Tolerancia (s) para `iat` en el futuro: relojes desincronizados, no ataques. */
const TOLERANCIA_RELOJ = 60;

/** Codifica texto en base64url (alfabeto JWT: sin `+`, `/` ni `=`). */
function base64url(texto) {
  return Buffer.from(texto, 'utf8').toString('base64url');
}

/** Decodifica base64url a texto; null si el segmento no es válido. */
function desdeBase64url(segmento) {
  try {
    return Buffer.from(segmento, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

/** Firma `cabecera.claims` con HMAC-SHA256 y devuelve el token completo. */
export function firmarJWT(claims, secreto) {
  const cabecera = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const cuerpo = base64url(JSON.stringify(claims));
  const firma = createHmac('sha256', secreto).update(`${cabecera}.${cuerpo}`).digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}

/**
 * Verifica un token y devuelve sus claims, o null si la estructura es
 * inválida, la firma no coincide, el algoritmo no es HS256 o la sesión
 * expiró. Nunca lanza: un token malformado es simplemente inválido.
 */
export function verificarJWT(token, secreto) {
  if (typeof token !== 'string' || typeof secreto !== 'string' || !secreto) return null;

  const partes = token.split('.');
  if (partes.length !== 3 || partes.some((parte) => !parte)) return null;
  const [cabeceraB64, cuerpoB64, firmaB64] = partes;

  // 1. Cabecera: el algoritmo declarado debe ser exactamente HS256.
  let cabecera;
  try {
    cabecera = JSON.parse(desdeBase64url(cabeceraB64));
  } catch {
    return null;
  }
  if (!cabecera || cabecera.alg !== 'HS256') return null;

  // 2. Firma: se recomputa y se compara en tiempo constante.
  const firmaEsperada = createHmac('sha256', secreto).update(`${cabeceraB64}.${cuerpoB64}`).digest();
  const firmaRecibida = Buffer.from(firmaB64, 'base64url');
  if (firmaRecibida.length !== firmaEsperada.length || !timingSafeEqual(firmaRecibida, firmaEsperada)) {
    return null;
  }

  // 3. Claims: exp obligatorio y vigente; iat, si viene, no muy en el futuro.
  let claims;
  try {
    claims = JSON.parse(desdeBase64url(cuerpoB64));
  } catch {
    return null;
  }
  if (!claims || typeof claims !== 'object') return null;

  const ahora = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= ahora) return null;
  if (typeof claims.iat === 'number' && claims.iat > ahora + TOLERANCIA_RELOJ) return null;

  return claims;
}

/** Expide el token de sesión de un usuario: { token, exp } (claims sub/name/iat/exp). */
export function crearTokenSesion({ email, nombre }, secreto) {
  const ahora = Math.floor(Date.now() / 1000);
  const exp = ahora + DURACION_SEGUNDOS;
  return {
    token: firmarJWT({ sub: email, name: nombre, iat: ahora, exp }, secreto),
    exp,
  };
}
