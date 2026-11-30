import fs from 'node:fs/promises';
import path from 'node:path';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** Respaldo para deducir la extensión cuando SuiteVE no entrega el nombre del archivo. */
const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/plain': '.txt',
};

// ==========================================
// CACHÉ DIARIA
// ==========================================

/**
 * Caché local por código de documento: { attId, fecha, nombre, jsession }.
 * La primera solicitud del día ejecuta el proceso completo (sesión + búsqueda);
 * las demás descargan directamente con lo guardado.
 */
const RUTA_CACHE = path.join(process.cwd(), 'cache-attids.json');

/** Fecha local del servidor en formato YYYY-MM-DD. */
function fechaHoy() {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}

/** Carga la caché; si no existe o está corrupta, devuelve un objeto vacío. */
async function cargarCache() {
  try {
    return JSON.parse(await fs.readFile(RUTA_CACHE, 'utf8'));
  } catch {
    return {};
  }
}

/** Guarda la caché de forma atómica (archivo temporal + rename). */
async function guardarCache(cache) {
  const sufijo = `${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`;
  const rutaTmp = `${RUTA_CACHE}.${sufijo}.tmp`;
  try {
    await fs.writeFile(rutaTmp, JSON.stringify(cache, null, 2));
    await fs.rename(rutaTmp, RUTA_CACHE);
  } catch (error) {
    await fs.unlink(rutaTmp).catch(() => { });
    throw error;
  }
}

/** Cola que serializa las actualizaciones de la caché dentro de este proceso. */
let colaCache = Promise.resolve();

/**
 * Serializa lectura, fusión y escritura de la caché para no perder
 * actualizaciones entre solicitudes concurrentes.
 */
function actualizarCache(mutador) {
  const tarea = colaCache.then(async () => {
    const cache = await cargarCache();
    await mutador(cache);
    await guardarCache(cache);
  });
  colaCache = tarea.catch(() => { });
  return tarea;
}

// ==========================================
// SUITEVE: SESIÓN, BÚSQUEDA Y DESCARGA
// ==========================================
// Todas las funciones reciben `sesion`: { jsessionId, urlAccesoToken, urlSearch }.

/** Cabeceras comunes de las solicitudes autenticadas. */
function cabecerasSesion({ jsessionId, urlAccesoToken }) {
  return {
    'User-Agent': USER_AGENT,
    Referer: urlAccesoToken,
    Cookie: jsessionId,
  };
}

/**
 * Inicia sesión en SuiteVE con el enlace de acceso con token.
 * @returns {Promise<string>} Cookie lista para usar, p. ej. "JSESSIONID=abc123".
 */
async function iniciarSesion(urlAccesoToken) {
  console.log('Iniciando sesión con el enlace de acceso...');
  const resp = await fetch(urlAccesoToken, { headers: { 'User-Agent': USER_AGENT } });

  if (!resp.ok) {
    throw new Error(`Error HTTP al iniciar sesión: ${resp.status}`);
  }

  const cookies = resp.headers.getSetCookie
    ? resp.headers.getSetCookie()
    : [resp.headers.get('set-cookie') || ''];

  const cookie = cookies.find((c) => c.startsWith('JSESSIONID='));
  if (!cookie) {
    throw new Error('No se generó el JSESSIONID. Verifica si el enlace con token sigue activo.');
  }

  const jsessionId = cookie.split(';')[0];
  console.log(`Sesión iniciada correctamente -> ${jsessionId}`);
  return jsessionId;
}

/**
 * Decodifica una respuesta HTML: primero con el charset de Content-Type,
 * luego UTF-8 estricto y, como último recurso, Windows-1252.
 */
async function decodificarHtml(resp) {
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const contentType = resp.headers.get('content-type') || '';
  const charset = contentType.match(/charset=([^;\s]+)/i)?.[1]?.replace(/["']/g, '');

  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Charset no soportado: se prueba UTF-8 / Windows-1252.
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Busca un documento por su código (ej.: GRI03-01-FO-02) y extrae su attId
 * y el nombre del archivo del HTML de resultados.
 * @returns {Promise<{ attId: string, nombreArchivo: string | null }>}
 */
async function buscarDocumento(codigo, sesion) {
  const payload = new URLSearchParams({
    soa: '2',
    mdl: 'doc',
    searchDef: 'Doc',
    moddef: 'doc',
    active: '1',
    code_c: '1',
    searchf_code: '2',
    code: codigo,
  });

  const resp = await fetch(sesion.urlSearch, {
    method: 'POST',
    headers: {
      ...cabecerasSesion(sesion),
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: payload.toString(),
  });

  if (!resp.ok) {
    throw new Error(`Error HTTP en la búsqueda: ${resp.status}`);
  }

  const html = await decodificarHtml(resp);
  const matchId = html.match(/xComment_ViewFile\('(\d+)'\)/);
  const matchTitle = html.match(/title="([^"]+)"[^>]*xicon-base-admon-download/);

  if (!matchId) {
    throw new Error(`No se encontró el documento con código '${codigo}'.`);
  }

  const attId = matchId[1];
  console.log(`Documento ubicado -> attId: ${attId}`);
  return { attId, nombreArchivo: matchTitle ? matchTitle[1] : null };
}

/** Deduce la URL de descarga de SuiteVE a partir de URLSEARCH (…/base/searcher…). */
function urlDescarga(urlSearch, attId) {
  const indiceBase = urlSearch.indexOf('/base/');
  if (indiceBase === -1) {
    throw new Error('URLSEARCH no tiene el formato esperado (…/base/searcher…): no se puede deducir la URL de descarga de SuiteVE.');
  }
  return `${urlSearch.slice(0, indiceBase)}/base/attachment?soa=1&attId=${attId}`;
}

/**
 * Descarga el archivo asociado a un attId.
 * @returns {Promise<{ buffer: Buffer, contentType: string | null, contentDisposition: string | null }>}
 */
async function descargarArchivo(attId, sesion) {
  const resp = await fetch(urlDescarga(sesion.urlSearch, attId), {
    headers: cabecerasSesion(sesion),
  });

  if (!resp.ok) {
    throw new Error(`Error HTTP al descargar el archivo: ${resp.status}`);
  }

  return {
    buffer: Buffer.from(await resp.arrayBuffer()),
    contentType: resp.headers.get('content-type'),
    contentDisposition: resp.headers.get('content-disposition'),
  };
}

/**
 * Comprueba por los bytes que la respuesta sea el documento y no una página
 * HTML del buscador de SuiteVE o una respuesta vacía. SuiteVE etiqueta sus
 * descargas reales como text/html, así que la única señal fiable son los
 * propios bytes: un OOXML empieza con «PK», un PDF con «%PDF» y una página
 * HTML con «<» tras el BOM o espacios iniciales.
 */
function respuestaEsDocumento({ buffer }) {
  if (!buffer || buffer.length === 0) return false;
  const inicio = buffer
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  return !inicio.startsWith('<');
}

// ==========================================
// RESPUESTA HTTP
// ==========================================

/** Extrae el nombre de archivo de una cabecera Content-Disposition. */
function nombreDesdeDisposition(contentDisposition) {
  if (!contentDisposition) return null;
  const coincidencia = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i);
  if (!coincidencia) return null;
  try {
    return decodeURIComponent(coincidencia[1]);
  } catch {
    return coincidencia[1];
  }
}

/**
 * Elige el mejor nombre disponible: el de la búsqueda > Content-Disposition >
 * código + extensión según el MIME. Un .htm/.html se descarta cuando el
 * contenido NO es HTML, porque SuiteVE lo reporta así en las descargas
 * directas sin contexto de búsqueda.
 */
function elegirNombre(codigo, archivo, nombrePreferido) {
  let nombre = nombrePreferido || nombreDesdeDisposition(archivo.contentDisposition);

  if (nombre && /\.html?$/i.test(nombre) && respuestaEsDocumento(archivo)) {
    nombre = null;
  }
  if (!nombre) {
    const mime = (archivo.contentType || '').split(';')[0].trim();
    nombre = `${codigo}${MIME_TO_EXT[mime] || ''}`;
  }

  // Sin comillas ni saltos de línea que rompan la cabecera.
  return nombre.replace(/["\r\n]/g, '').trim() || codigo;
}

/**
 * Cabecera Content-Disposition. filename="..." debe ser ASCII (ByteString)
 * para no fallar en new Response(); si el nombre tiene otros caracteres se
 * añade además filename*=UTF-8''.
 */
function cabeceraAttachment(nombre, codigo) {
  const nombreAscii =
    nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, '')
      .trim() || codigo;

  return nombreAscii === nombre
    ? `attachment; filename="${nombreAscii}"`
    : `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}; filename="${nombreAscii}"`;
}

/** Construye la respuesta final con los bytes del archivo. */
function responderArchivo(codigo, archivo, nombrePreferido) {
  const nombre = elegirNombre(codigo, archivo, nombrePreferido);
  console.log(`Descarga lista: ${nombre}`);

  return new Response(archivo.buffer, {
    headers: {
      'Content-Type': archivo.contentType || 'application/octet-stream',
      'Content-Disposition': cabeceraAttachment(nombre, codigo),
    },
  });
}

// ==========================================
// ENDPOINT: GET /api/download?codigo=…
// ==========================================

/**
 * Camino rápido: descarga directa con la caché del día.
 * @returns {Promise<Response | null>} null si no hay caché válida o la sesión guardada ya no sirve.
 */
async function descargarDesdeCache(codigo, config, hoy) {
  const entrada = (await cargarCache())[codigo];
  if (entrada?.fecha !== hoy || !entrada.attId || !entrada.jsession) return null;

  try {
    const archivo = await descargarArchivo(entrada.attId, { ...config, jsessionId: entrada.jsession });
    if (respuestaEsDocumento(archivo)) {
      console.log(`[caché] ${codigo} descargado directamente con el attId ${entrada.attId} (sin sesión ni búsqueda).`);
      return responderArchivo(codigo, archivo, entrada.nombre);
    }
    console.warn(`[caché] ${codigo}: la sesión guardada devolvió una página HTML; se repite el proceso completo.`);
  } catch (error) {
    console.warn(`[caché] ${codigo}: la descarga directa falló (${error.message}); se repite el proceso completo.`);
  }
  return null;
}

/** Camino completo: sesión + búsqueda de la versión más reciente + descarga. */
async function descargarCompleto(codigo, config, hoy) {
  const jsessionId = await iniciarSesion(config.urlAccesoToken);
  const sesion = { ...config, jsessionId };

  const { attId, nombreArchivo } = await buscarDocumento(codigo, sesion);
  console.log(`[búsqueda] ${codigo} -> attId ${attId} (versión más reciente del día).`);

  let archivo = await descargarArchivo(attId, sesion);

  // Si no llega un documento real, se reintenta una vez en la misma sesión.
  if (!respuestaEsDocumento(archivo)) {
    console.warn(`[reintento] ${codigo}: la descarga no devolvió el documento; se reintenta...`);
    archivo = await descargarArchivo(attId, sesion);
  }
  if (!respuestaEsDocumento(archivo)) {
    throw new Error(`SuiteVE no devolvió el documento '${codigo}' (respuesta vacía o página HTML). Verifica el código y el enlace de acceso.`);
  }

  await actualizarCache((cache) => {
    cache[codigo] = { attId, fecha: hoy, nombre: nombreArchivo, jsession: jsessionId };
  });

  return responderArchivo(codigo, archivo, nombreArchivo);
}

/**
 * Descarga bajo demanda el documento solicitado. Usa la caché del día si
 * puede y, si no existe o la sesión guardada ya no sirve, repite el proceso
 * completo automáticamente.
 */
export async function GET(request) {
  const codigo = new URL(request.url).searchParams.get('codigo');
  if (!codigo) {
    return Response.json({ error: 'Falta el parámetro "codigo" en la solicitud.' }, { status: 400 });
  }

  const config = {
    urlAccesoToken: process.env.URLACCESOTOKEN || '',
    urlSearch: process.env.URLSEARCH || '',
  };
  if (!config.urlAccesoToken || !config.urlSearch) {
    return Response.json(
      { error: 'El servidor no tiene URLACCESOTOKEN y/o URLSEARCH configurados en su archivo .env.' },
      { status: 500 }
    );
  }

  try {
    const hoy = fechaHoy();
    const desdeCache = await descargarDesdeCache(codigo, config, hoy);
    // `await` obligatorio: sin él, un rechazo escaparía del try/catch.
    return desdeCache ?? (await descargarCompleto(codigo, config, hoy));
  } catch (error) {
    console.error('Error descargando el documento:', error);
    return Response.json({ error: error.message || 'Error desconocido al descargar el documento.' }, { status: 502 });
  }
}
