import fs from 'node:fs/promises';
import path from 'node:path';

// Diccionario básico de respaldo para tipos MIME comunes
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

/**
 * Caché local diaria por código de documento (cache-attids.json, ignorada por git):
 * - attId:   identificador del archivo en SuiteVE.
 * - fecha:   día de la consulta en curso (YYYY-MM-DD).
 * - nombre:  nombre real del archivo, tomado del resultado de la búsqueda.
 * - jsession: cookie JSESSIONID de la sesión con la que se buscó el documento.
 *
 * Regla de uso: la primera solicitud del día ejecuta el proceso completo
 * (sesión + búsqueda de la versión más reciente) y guarda estos datos; las
 * solicitudes posteriores del mismo día descargan directamente con el attId
 * y la sesión guardados, sin repetir la sesión ni la búsqueda.
 */
const RUTA_CACHE = path.join(process.cwd(), 'cache-attids.json');

/** Carpeta de volcados de diagnóstico cuando SuiteVE responde algo inesperado. */
const RUTA_DEBUG = path.join(process.cwd(), 'debug');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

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

/** Cola para serializar actualizaciones de la caché en este proceso. */
let colaCache = Promise.resolve();

/** Guarda la caché en disco de forma atómica (archivo temporal + rename). */
async function guardarCache(cache) {
  const rutaTmp = `${RUTA_CACHE}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    await fs.writeFile(rutaTmp, JSON.stringify(cache, null, 2));
    await fs.rename(rutaTmp, RUTA_CACHE);
  } catch (error) {
    await fs.unlink(rutaTmp).catch(() => {});
    throw error;
  }
}

/**
 * Serializa lectura, fusión y escritura atómica de la caché para evitar
 * pérdida de actualizaciones entre solicitudes concurrentes.
 */
function actualizarCache(mutador) {
  const tarea = colaCache.then(async () => {
    const cache = await cargarCache();
    await mutador(cache);
    await guardarCache(cache);
  });
  colaCache = tarea.catch(() => {});
  return tarea;
}

/** Guarda un volcado de diagnóstico en debug/ para analizarlo fuera de línea. */
async function guardarVolcadoDebug(nombre, contenido) {
  try {
    await fs.mkdir(RUTA_DEBUG, { recursive: true });
    await fs.writeFile(path.join(RUTA_DEBUG, nombre), contenido);
    console.log(`   [debug] Volcado guardado en debug/${nombre}`);
  } catch (error) {
    console.warn(`   [debug] No se pudo guardar el volcado (${error.message}).`);
  }
}

/** Marca para volcar la estructura de SuiteVE una única vez por arranque. */
let estructuraSuiteVeVolcada = false;

/**
 * Guarda la página a la que conduce el enlace de acceso y, si en ella no está
 * definida la función real de descarga (xComment_ViewFile), también los
 * marcos que referencia. Con eso se puede deducir la URL canónica de
 * descarga de SuiteVE, que la página de resultados solo invoca por JS.
 * Es puramente diagnóstico: nunca interrumpe el flujo principal.
 */
async function volcarEstructuraSuiteVE(respLogin, jsessionId) {
  try {
    const cuerpo = await respLogin.text();
    await guardarVolcadoDebug(
      'suiteve-login.html',
      `<!-- URL final tras el enlace de acceso: ${respLogin.url} | redirigida: ${respLogin.redirected} -->\n${cuerpo}`
    );

    if (cuerpo.includes('xComment_ViewFile')) {
      console.log('   [debug] xComment_ViewFile está definida en debug/suiteve-login.html');
      return;
    }

    // La página es un contenedor de marcos: se vuelcan también sus frames.
    const marcos = [...cuerpo.matchAll(/<i?frame[^>]+src=["']([^"']+)["']/gi)]
      .map((coincidencia) => coincidencia[1])
      .slice(0, 5);

    for (const [indice, src] of marcos.entries()) {
      try {
        const urlMarco = new URL(src, respLogin.url).toString();
        const respMarco = await fetch(urlMarco, {
          headers: { 'User-Agent': USER_AGENT, Cookie: jsessionId, Referer: respLogin.url },
        });
        const htmlMarco = await respMarco.text();
        await guardarVolcadoDebug(
          `suiteve-marco-${indice + 1}.html`,
          `<!-- ${urlMarco} -->\n${htmlMarco}`
        );
        if (htmlMarco.includes('xComment_ViewFile')) {
          console.log(`   [debug] xComment_ViewFile está definida en debug/suiteve-marco-${indice + 1}.html`);
        }
      } catch {
        // Un marco que no se pueda volcar no afecta la descarga.
      }
    }
  } catch {
    // El volcado es solo diagnóstico: no bloquea la descarga.
  }
}

// ==========================================
// 1. INICIAR SESIÓN AUTOMÁTICAMENTE CON EL TOKEN
// ==========================================

/**
 * Inicia sesión en SuiteVE con el enlace de acceso con token.
 * @param {string} urlAccesoToken - URL inicial con el token de acceso.
 * @returns {Promise<string>} Cookie JSESSIONID lista para usar.
 */
async function iniciarSesion(urlAccesoToken) {
  console.log('Iniciando sesión con el enlace de acceso...');
  const respLogin = await fetch(urlAccesoToken, {
    method: 'GET',
    headers: { 'User-Agent': USER_AGENT },
  });

  if (!respLogin.ok) {
    throw new Error(`Error HTTP al iniciar sesión: ${respLogin.status}`);
  }

  // Obtener las cookies de la respuesta
  const cookies = respLogin.headers.getSetCookie
    ? respLogin.headers.getSetCookie()
    : [respLogin.headers.get('set-cookie') || ''];

  const jsessionCookie = cookies.find((c) => c.startsWith('JSESSIONID='));
  if (!jsessionCookie) {
    throw new Error('No se generó el JSESSIONID. Verifica si el enlace con token sigue activo.');
  }

  const jsessionIdStr = jsessionCookie.split(';')[0];
  console.log(`Sesión iniciada correctamente -> ${jsessionIdStr}`);

  // Diagnóstico (una sola vez por arranque): la página a la que conduce el
  // enlace de acceso define las funciones reales de descarga de SuiteVE
  // (xComment_ViewFile…). Se guarda para poder deducir la URL canónica.
  if (!estructuraSuiteVeVolcada) {
    estructuraSuiteVeVolcada = true;
    await volcarEstructuraSuiteVE(respLogin, jsessionIdStr);
  }

  return jsessionIdStr;
}

// ==========================================
// 2 y 3. BUSCAR EL DOCUMENTO POR CÓDIGO
// ==========================================

/**
 * Decodifica una respuesta HTML respetando el charset de Content-Type,
 * con respaldo UTF-8 estricto y Windows-1252/ISO-8859-1.
 */
async function decodificarHtml(resp) {
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const contentType = resp.headers.get('content-type') || '';
  const matchCharset = contentType.match(/charset=([^;\s]+)/i);
  const charset = matchCharset ? matchCharset[1].replace(/["']/g, '') : null;

  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Si el charset declarado no es soportado, se intenta UTF-8 / Windows-1252.
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Busca un documento por su código en SuiteVE y extrae su attId y su nombre.
 * @param {string} codigoBuscar - Código del documento (ej.: GRI03-01-FO-02).
 * @param {object} sesion - { jsessionId, urlAccesoToken, urlSearch }.
 * @returns {Promise<{ attId: string, nombreArchivo: string | null }>}
 */
async function buscarDocumento(codigoBuscar, { jsessionId, urlAccesoToken, urlSearch }) {
  const payload = new URLSearchParams({
    soa: '2',
    mdl: 'doc',
    searchDef: 'Doc',
    moddef: 'doc',
    active: '1',
    code_c: '1',
    searchf_code: '2',
    code: codigoBuscar,
  });

  const respSearch = await fetch(urlSearch, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: urlAccesoToken,
      Cookie: jsessionId,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: payload.toString(),
  });

  if (!respSearch.ok) {
    throw new Error(`Error HTTP en la búsqueda: ${respSearch.status}`);
  }

  const htmlRespuesta = await decodificarHtml(respSearch);

  // Extraer attId y nombre de archivo del HTML de resultados
  const matchId = htmlRespuesta.match(/xComment_ViewFile\('(\d+)'\)/);
  const matchTitle = htmlRespuesta.match(/title="([^"]+)"[^>]*xicon-base-admon-download/);

  if (!matchId) {
    throw new Error(`No se encontró el documento con código '${codigoBuscar}'.`);
  }

  const attId = matchId[1];
  const nombreArchivo = matchTitle ? matchTitle[1] : null;
  console.log(`Documento ubicado -> attId: ${attId}`);
  // Se devuelve también el HTML completo para poder diagnosticar respuestas
  // inesperadas de SuiteVE en la descarga (volcados de debug/).
  return { attId, nombreArchivo, html: htmlRespuesta };
}

// ==========================================
// 4. DESCARGAR EL ARCHIVO POR SU attId
// ==========================================

/**
 * Descarga el archivo asociado a un attId.
 * IMPORTANTE: la URL canónica de descarga de SuiteVE es
 * <base>/base/attachment?soa=1&attId=<attId> — la misma que abre el
 * navegador al pulsar el ícono de descarga (definida en la función
 * xComment_ViewFile de /suiteve/client/Comment.js). Se deduce a partir
 * de URLSEARCH, que vive en el mismo directorio de servicios (<base>/base/…).
 * @param {string} attId - Identificador del archivo en SuiteVE.
 * @param {object} sesion - { jsessionId, urlAccesoToken, urlSearch }.
 * @returns {Promise<{ buffer: Buffer, contentType: string | null, contentDisposition: string | null }>}
 */
async function descargarArchivo(attId, { jsessionId, urlAccesoToken, urlSearch }) {
  const indiceBase = urlSearch.indexOf('/base/');
  if (indiceBase === -1) {
    throw new Error('URLSEARCH no tiene el formato esperado (…/base/searcher…): no se puede deducir la URL de descarga de SuiteVE.');
  }
  const urlDownload = `${urlSearch.slice(0, indiceBase)}/base/attachment?soa=1&attId=${attId}`;

  const respFile = await fetch(urlDownload, {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: urlAccesoToken,
      Cookie: jsessionId,
    },
  });

  if (!respFile.ok) {
    throw new Error(`Error HTTP al descargar el archivo: ${respFile.status}`);
  }

  // Convertir respuesta binaria a Buffer de Node.js
  const arrayBuffer = await respFile.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: respFile.headers.get('content-type'),
    contentDisposition: respFile.headers.get('content-disposition'),
    urlFinal: respFile.url,
    redirigida: respFile.redirected,
  };
}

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

/** Comprueba que la respuesta contenga realmente el documento (y no una
 *  página HTML del buscador de SuiteVE o una respuesta vacía).
 *  SuiteVE etiqueta sus descargas con Content-Type text/html aunque el
 *  contenido sea el archivo real, así que la única señal fiable son los
 *  propios bytes: un documento Office (OOXML) empieza con "PK", un PDF
 *  con "%PDF" y una página HTML con "<" tras el BOM o espacios iniciales. */
function respuestaEsDocumento(archivo) {
  if (!archivo.buffer || archivo.buffer.length === 0) return false;
  const inicio = archivo.buffer
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  return !inicio.startsWith('<');
}

/** Describe brevemente una respuesta fallida para el registro del servidor. */
function describirRespuesta(archivo) {
  if (!archivo.buffer) return 'respuesta vacía';
  const vista = archivo.buffer.subarray(0, 120).toString('utf8').replace(/\s+/g, ' ').trim();
  return `tipo=${archivo.contentType || '—'}, bytes=${archivo.buffer.length}, url=${archivo.urlFinal || '—'}${archivo.redirigida ? ' (redirigida)' : ''}, inicio="${vista}"`;
}

/**
 * Construye la respuesta final con los bytes del archivo y el mejor nombre
 * disponible: nombre de la búsqueda > Content-Disposition > código + MIME.
 * Un nombre .htm/.html para un contenido que NO es HTML se descarta, porque
 * SuiteVE lo reporta así en las descargas directas sin contexto de búsqueda.
 */
function responderArchivo(codigo, archivo, nombrePreferido) {
  const contentType = (archivo.contentType || '').split(';')[0].trim();
  let nombreArchivo = nombrePreferido || nombreDesdeDisposition(archivo.contentDisposition);

  if (nombreArchivo && /\.(html?)$/i.test(nombreArchivo) && respuestaEsDocumento(archivo)) {
    nombreArchivo = null;
  }
  if (!nombreArchivo) {
    nombreArchivo = `${codigo}${MIME_TO_EXT[contentType] || ''}`;
  }
  // El nombre no debe traer comillas ni saltos que rompan la cabecera,
  // y filename="..." debe ser ByteString/ASCII para no fallar en new Response().
  nombreArchivo = nombreArchivo.replace(/["\r\n]/g, '').trim() || codigo;
  const nombreAscii =
    nombreArchivo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, '')
      .trim() || codigo;
  const contentDisposition =
    nombreAscii === nombreArchivo
      ? `attachment; filename="${nombreAscii}"`
      : `attachment; filename*=UTF-8''${encodeURIComponent(nombreArchivo)}; filename="${nombreAscii}"`;

  console.log(`Descarga lista: ${nombreArchivo}`);
  return new Response(archivo.buffer, {
    headers: {
      'Content-Type': archivo.contentType || 'application/octet-stream',
      'Content-Disposition': contentDisposition,
    },
  });
}

// ==========================================
// 5. ENDPOINT: GET /api/download?codigo=…
// ==========================================

/**
 * Descarga bajo demanda el documento solicitado por el usuario.
 *
 * - Primera solicitud del día: ejecuta el proceso completo (sesión + búsqueda)
 *   para obtener el attId de su versión más reciente, y guarda en la caché
 *   el attId, el nombre del archivo y la cookie de sesión.
 * - Solicitudes posteriores del mismo día: descarga directamente con el attId
 *   y la sesión guardados, sin repetir el inicio de sesión ni la búsqueda.
 * - Si la sesión guardada ya no sirve (expiró o perdió el contexto de
 *   búsqueda) y SuiteVE responde con su página HTML, se detecta y se repite
 *   automáticamente el proceso completo, garantizando un archivo válido.
 * - Si la descarga no entrega un documento real, se reintenta una vez en la
 *   misma sesión y, si persiste el fallo, se guardan volcados de diagnóstico
 *   en debug/ para su análisis.
 */
export async function GET(request) {
  const url = new URL(request.url);
  const codigo = url.searchParams.get('codigo');

  if (!codigo) {
    return Response.json({ error: 'Falta el parámetro "codigo" en la solicitud.' }, { status: 400 });
  }

  const urlAccesoToken = process.env.URLACCESOTOKEN || '';
  const urlSearch = process.env.URLSEARCH || '';
  if (!urlAccesoToken || !urlSearch) {
    return Response.json(
      { error: 'El servidor no tiene URLACCESOTOKEN y/o URLSEARCH configurados en su archivo .env.' },
      { status: 500 }
    );
  }

  try {
    const hoy = fechaHoy();
    const cache = await cargarCache();
    const entrada = cache[codigo];
    const consultadoHoy = Boolean(entrada && entrada.fecha === hoy && entrada.attId);

    // ==========================================
    // CAMINO RÁPIDO: descarga directa con la caché del día
    // ==========================================
    if (consultadoHoy && entrada.jsession) {
      try {
        const archivo = await descargarArchivo(entrada.attId, {
          jsessionId: entrada.jsession,
          urlAccesoToken,
          urlSearch,
        });
        if (respuestaEsDocumento(archivo)) {
          console.log(`[caché] ${codigo} descargado directamente con el attId ${entrada.attId} (sin sesión ni búsqueda).`);
          return responderArchivo(codigo, archivo, entrada.nombre || null);
        }
        // La sesión guardada expiró o perdió el contexto de búsqueda.
        console.warn(`[caché] ${codigo}: la sesión guardada devolvió una página HTML; se repite el proceso completo.`);
      } catch (error) {
        console.warn(`[caché] ${codigo}: la descarga directa falló (${error.message}); se repite el proceso completo.`);
      }
    }

    // ==========================================
    // CAMINO COMPLETO: sesión + búsqueda de la versión más reciente
    // ==========================================
    // La descarga usa la URL canónica de SuiteVE (base/attachment?soa=1),
    // la misma que abre el navegador al pulsar el ícono de descarga. Si aun
    // así no entrega un documento real, se reintenta una vez en la misma
    // sesión y, si persiste el fallo, se guarda evidencia en debug/.
    let jsessionId = await iniciarSesion(urlAccesoToken);
    let busqueda = await buscarDocumento(codigo, { jsessionId, urlAccesoToken, urlSearch });
    console.log(`[búsqueda] ${codigo} -> attId ${busqueda.attId} (versión más reciente del día).`);

    let archivo = await descargarArchivo(busqueda.attId, { jsessionId, urlAccesoToken, urlSearch });

    if (!respuestaEsDocumento(archivo)) {
      console.warn(`[reintento] ${codigo}: la descarga devolvió ${describirRespuesta(archivo)}. Se reintenta la descarga...`);
      archivo = await descargarArchivo(busqueda.attId, { jsessionId, urlAccesoToken, urlSearch });
    }

    if (!respuestaEsDocumento(archivo)) {
      // Evidencia para diagnosticar la respuesta real de SuiteVE.
      await guardarVolcadoDebug(`${codigo}-descarga-fallida.txt`,
        [
          `Código: ${codigo}`,
          `attId: ${busqueda.attId}`,
          `URL final: ${archivo.urlFinal || '—'}${archivo.redirigida ? ' (redirigida)' : ''}`,
          `Content-Type: ${archivo.contentType || '—'}`,
          `Content-Disposition: ${archivo.contentDisposition || '—'}`,
          `Bytes: ${archivo.buffer ? archivo.buffer.length : 0}`,
          '',
          '--- Primeros 4096 bytes de la respuesta como texto ---',
          archivo.buffer ? archivo.buffer.subarray(0, 4096).toString('utf8') : '(respuesta vacía)',
          '',
        ].join('\n'));
      await guardarVolcadoDebug(`${codigo}-resultados-busqueda.html`, busqueda.html || '(sin HTML)');
      throw new Error(`SuiteVE no devolvió el documento '${codigo}'. Se guardó evidencia en debug/ para revisar la respuesta real.`);
    }

    // Registra attId, nombre y sesión para el resto del día (lectura-fusión-escritura serializada).
    await actualizarCache((cacheActual) => {
      cacheActual[codigo] = {
        attId: busqueda.attId,
        fecha: hoy,
        nombre: busqueda.nombreArchivo || null,
        jsession: jsessionId,
      };
    });

    return responderArchivo(codigo, archivo, busqueda.nombreArchivo || null);
  } catch (error) {
    console.error('Error descargando el documento:', error);
    return Response.json({ error: error.message || 'Error desconocido al descargar el documento.' }, { status: 502 });
  }
}
