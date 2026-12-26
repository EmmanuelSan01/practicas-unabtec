import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Caché local diaria por código de documento (cache-attids.json, ignorada por
 * git): guarda attId, fecha, nombre y jsession. La primera solicitud del día
 * ejecuta el proceso completo y las demás descargan directamente con lo guardado.
 */
// En Vercel el sistema de archivos de la función es de solo lectura salvo /tmp
// (efímero por instancia): la caché diaria vive allí; en local, junto al proyecto.
const RAIZ_CACHE = process.env.VERCEL ? '/tmp' : process.cwd();
const RUTA_CACHE = path.join(RAIZ_CACHE, 'cache-attids.json');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

//Extensiones que el servicio sabe interpretar y diligenciar.
export const EXTENSIONES_VALIDAS = ['.docx', '.xlsx'];

// Diccionario de respaldo para deducir extensiones desde tipos MIME.
export const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/plain': '.txt',
};

// Fecha local del servidor en formato YYYY-MM-DD.
function fechaHoy() {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}

// Deduce la extensión del nombre del archivo o, en su defecto, del MIME.
function extensionDesde(nombre, contentType) {
  const porNombre = nombre ? nombre.match(/\.[a-z0-9]+$/i) : null;
  if (porNombre) return porNombre[0].toLowerCase();
  const mime = (contentType || '').split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[mime] || '';
}

// Valida que la plantilla sea diligenciable y completa su extensión.
function conExtensionValida(codigo, resultado) {
  const extension = extensionDesde(resultado.nombre, resultado.contentType);
  if (!EXTENSIONES_VALIDAS.includes(extension)) {
    const error = new Error(
      `'${resultado.nombre || codigo}' no es una plantilla diligenciable (.docx/.xlsx); extensión detectada: ${extension || 'desconocida'}.`
    );
    error.estado = 415;
    throw error;
  }
  return { ...resultado, extension };
}

/**
 * Comprueba por los bytes que la respuesta contenga el documento y no una
 * página HTML del buscador de SuiteVE o una respuesta vacía. SuiteVE etiqueta
 * sus descargas reales como text/html, así que la única señal fiable son los
 * propios bytes: un OOXML empieza con «PK», un PDF con «%PDF» y una página
 * HTML con «<» tras el BOM o espacios iniciales.
 */
export function respuestaEsDocumento(archivo) {
  if (!archivo.buffer || archivo.buffer.length === 0) return false;
  const inicio = archivo.buffer
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  return !inicio.startsWith('<');
}

/**
 * Caché diaria persistida en disco con una cola de escritura propia: ruta,
 * cola y escritura atómica son privadas para que ninguna actualización escape
 * de la serialización.
 */
class CacheDiaria {
  #ruta;
  // Cola para serializar actualizaciones de la caché en este proceso.
  #cola = Promise.resolve();

  constructor(ruta) {
    this.#ruta = ruta;
  }

  // Carga la caché; si no existe o está corrupta, devuelve un objeto vacío.
  async #cargar() {
    try {
      return JSON.parse(await fs.readFile(this.#ruta, 'utf8'));
    } catch {
      return {};
    }
  }

  // Guarda la caché en disco de forma atómica (archivo temporal + rename).
  async #guardar(cache) {
    const rutaTmp = `${this.#ruta}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
    try {
      await fs.writeFile(rutaTmp, JSON.stringify(cache, null, 2));
      await fs.rename(rutaTmp, this.#ruta);
    } catch (error) {
      await fs.unlink(rutaTmp).catch(() => { });
      throw error;
    }
  }

  /** Serializa lectura, fusión y escritura atómica de la caché para evitar
   *  pérdida de actualizaciones entre solicitudes concurrentes. */
  #actualizar(mutador) {
    const tarea = this.#cola.then(async () => {
      const cache = await this.#cargar();
      await mutador(cache);
      await this.#guardar(cache);
    });
    this.#cola = tarea.catch(() => { });
    return tarea;
  }

  // Entrada de la caché diaria vigente hoy para un código, o null.
  async entradaVigente(codigo, fecha) {
    const cache = await this.#cargar();
    const entrada = cache[codigo];
    if (!entrada || entrada.fecha !== fecha || !entrada.attId) return null;
    return entrada;
  }

  // Registra attId, nombre y sesión para el resto del día.
  registrar(codigo, fecha, { attId, nombre, jsession }) {
    return this.#actualizar((cacheActual) => {
      cacheActual[codigo] = { attId, fecha, nombre: nombre || null, jsession };
    });
  }
}

// Una sola instancia por proceso: la cola de escritura debe ser compartida por
// todas las solicitudes para no perder actualizaciones.
const CACHE_DIARIA = new CacheDiaria(RUTA_CACHE);

/**
 * Cliente de SuiteVE: oculta la URL de acceso, la URL de búsqueda, la sesión
 * y las operaciones de búsqueda y descarga detrás de obtenerPlantilla.
 */
class ClienteSuiteVE {
  #urlAccesoToken;
  #urlSearch;
  #cache;

  constructor(urlAccesoToken, urlSearch, cache) {
    this.#urlAccesoToken = urlAccesoToken;
    this.#urlSearch = urlSearch;
    this.#cache = cache;
  }

  /** Lee y valida las variables de entorno al atender la solicitud, nunca al
   *  importar el módulo. */
  static desdeEntorno() {
    const urlAccesoToken = process.env.URLACCESOTOKEN || '';
    const urlSearch = process.env.URLSEARCH || '';
    if (!urlAccesoToken || !urlSearch) {
      const error = new Error('El servidor no tiene URLACCESOTOKEN y/o URLSEARCH configurados en su archivo .env.');
      error.estado = 500;
      throw error;
    }
    return new ClienteSuiteVE(urlAccesoToken, urlSearch, CACHE_DIARIA);
  }

  // ==========================================
  // 1. INICIAR SESIÓN AUTOMÁTICAMENTE CON EL TOKEN
  // ==========================================

  /**
   * Inicia sesión en SuiteVE con el enlace de acceso con token.
   * @returns {Promise<string>} Cookie JSESSIONID lista para usar.
   */
  async #iniciarSesion() {
    console.log('Iniciando sesión con el enlace de acceso...');
    const respLogin = await fetch(this.#urlAccesoToken, {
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
    return jsessionIdStr;
  }

  /** Decodifica una respuesta HTML respetando el charset de Content-Type,
   *  con respaldo UTF-8 estricto y Windows-1252/ISO-8859-1. */
  async #decodificarHtml(resp) {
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

  // ==========================================
  // 2 y 3. BUSCAR EL DOCUMENTO POR CÓDIGO
  // ==========================================

  /**
   * Busca un documento por su código en SuiteVE y extrae su attId y su nombre.
   * @param {string} codigoBuscar - Código del documento (ej.: GRI03-01-FO-02).
   * @param {string} jsessionId - Cookie JSESSIONID de la sesión activa.
   * @returns {Promise<{ attId: string, nombreArchivo: string | null }>}
   */
  async #buscarDocumento(codigoBuscar, jsessionId) {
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

    const respSearch = await fetch(this.#urlSearch, {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        Referer: this.#urlAccesoToken,
        Cookie: jsessionId,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: payload.toString(),
    });

    if (!respSearch.ok) {
      throw new Error(`Error HTTP en la búsqueda: ${respSearch.status}`);
    }

    const htmlRespuesta = await this.#decodificarHtml(respSearch);

    // Extraer attId y nombre de archivo del HTML de resultados
    const matchId = htmlRespuesta.match(/xComment_ViewFile\('(\d+)'\)/);
    const matchTitle = htmlRespuesta.match(/title="([^"]+)"[^>]*xicon-base-admon-download/);

    if (!matchId) {
      throw new Error(`No se encontró el documento con código '${codigoBuscar}'.`);
    }

    const attId = matchId[1];
    const nombreArchivo = matchTitle ? matchTitle[1] : null;
    console.log(`Documento ubicado -> attId: ${attId}`);
    return { attId, nombreArchivo };
  }

  // ==========================================
  // 4. DESCARGAR EL ARCHIVO POR SU attId
  // ==========================================

  /**
   * Descarga el archivo asociado a un attId con la URL canónica de SuiteVE,
   * `<base>/base/attachment?soa=1&attId=<attId>` (definida en `xComment_ViewFile`
   * de `/suiteve/client/Comment.js`), deducida a partir de URLSEARCH, que vive
   * en el mismo directorio de servicios (`<base>/base/…`).
   * @param {string} attId - Identificador del archivo en SuiteVE.
   * @param {string} jsessionId - Cookie JSESSIONID de la sesión activa.
   * @returns {Promise<{ buffer: Buffer, contentType: string | null, contentDisposition: string | null }>}
   */
  async #descargarArchivo(attId, jsessionId) {
    const indiceBase = this.#urlSearch.indexOf('/base/');
    if (indiceBase === -1) {
      throw new Error('URLSEARCH no tiene el formato esperado (…/base/searcher…): no se puede deducir la URL de descarga de SuiteVE.');
    }
    const urlDownload = `${this.#urlSearch.slice(0, indiceBase)}/base/attachment?soa=1&attId=${attId}`;

    const respFile = await fetch(urlDownload, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Referer: this.#urlAccesoToken,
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
    };
  }

  /**
   * Obtiene la plantilla vigente de un código usando la caché diaria; si la
   * versión ya está en disco (yaEnDisco), no se descarga de SuiteVE. Devuelve
   * { attId, nombre, extension, buffer, contentType }, donde buffer es null
   * cuando el archivo ya vive en cache-plantillas/.
   * @param {string} codigo - Código del documento (ej.: GRI03-01-FO-02).
   * @param {object} opciones - { yaEnDisco: (attId) => Promise<boolean> }.
   */
  async obtenerPlantilla(codigo, { yaEnDisco = () => false } = {}) {
    const hoy = fechaHoy();
    const entradaHoy = await this.#cache.entradaVigente(codigo, hoy);

    // ==========================================
    // CAMINO RÁPIDO: attId y sesión conocidos hoy
    // ==========================================
    if (entradaHoy && entradaHoy.jsession) {
      if (await yaEnDisco(entradaHoy.attId)) {
        console.log(`[plantilla] ${codigo}: attId ${entradaHoy.attId} ya está en disco; sin red.`);
        return conExtensionValida(codigo, {
          attId: entradaHoy.attId,
          nombre: entradaHoy.nombre || null,
          buffer: null,
          contentType: null,
        });
      }

      try {
        const archivo = await this.#descargarArchivo(entradaHoy.attId, entradaHoy.jsession);
        if (respuestaEsDocumento(archivo)) {
          console.log(`[caché] ${codigo} descargado directamente con el attId ${entradaHoy.attId} (sin sesión ni búsqueda).`);
          return conExtensionValida(codigo, {
            attId: entradaHoy.attId,
            nombre: entradaHoy.nombre || null,
            buffer: archivo.buffer,
            contentType: archivo.contentType,
          });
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
    const jsessionId = await this.#iniciarSesion();
    const { attId, nombreArchivo } = await this.#buscarDocumento(codigo, jsessionId);
    console.log(`[búsqueda] ${codigo} -> attId ${attId} (versión más reciente del día).`);

    // Registra attId, nombre y sesión para el resto del día (lectura-fusión-escritura serializada).
    await this.#cache.registrar(codigo, hoy, {
      attId,
      nombre: nombreArchivo || null,
      jsession: jsessionId,
    });

    if (await yaEnDisco(attId)) {
      console.log(`[plantilla] ${codigo}: attId ${attId} ya está en disco; no se descarga.`);
      return conExtensionValida(codigo, { attId, nombre: nombreArchivo || null, buffer: null, contentType: null });
    }

    // Si la descarga no entrega un documento real, se reintenta una vez en la
    // misma sesión antes de declarar el fallo.
    let archivo = await this.#descargarArchivo(attId, jsessionId);
    if (!respuestaEsDocumento(archivo)) {
      console.warn(`[reintento] ${codigo}: la descarga no devolvió el documento; se reintenta...`);
      archivo = await this.#descargarArchivo(attId, jsessionId);
    }
    if (!respuestaEsDocumento(archivo)) {
      const error = new Error(
        `SuiteVE no devolvió el documento '${codigo}' (respuesta vacía o página HTML). Verifica el código y el enlace de acceso.`
      );
      error.estado = 502;
      throw error;
    }

    return conExtensionValida(codigo, {
      attId,
      nombre: nombreArchivo || null,
      buffer: archivo.buffer,
      contentType: archivo.contentType,
    });
  }
}

/**
 * Obtiene la plantilla vigente de un código usando la caché diaria; si la
 * versión ya está en disco (yaEnDisco), no se descarga de SuiteVE. Devuelve
 * { attId, nombre, extension, buffer, contentType }, donde buffer es null
 * cuando el archivo ya vive en cache-plantillas/.
 * @param {string} codigo - Código del documento (ej.: GRI03-01-FO-02).
 * @param {object} opciones - { yaEnDisco: (attId) => Promise<boolean> }.
 */
export async function obtenerPlantilla(codigo, opciones = {}) {
  return ClienteSuiteVE.desdeEntorno().obtenerPlantilla(codigo, opciones);
}
