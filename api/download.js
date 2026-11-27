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
 * Descarga un documento desde SuiteVE usando un enlace con token y el código del documento.
 * @param {string} codigoBuscar - Código del documento
 * @param {string} urlAccesoToken - URL inicial con el token de acceso
 * @param {string} directorioSalida - Carpeta donde se guardará el archivo
 * @returns {Promise<{ nombreArchivo: string, rutaCompleta: string, buffer: Buffer }>}
 */
export async function descargarDocumentoSuiteVE(
  codigoBuscar = 'GRI03-01-FO-02',
  urlAccesoToken = process.env.URLACCESOTOKEN || '',
  directorioSalida = '.'
) {
  const userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  // ==========================================
  // 1. INICIAR SESIÓN AUTOMÁTICAMENTE CON EL TOKEN
  // ==========================================
  console.log('Iniciando sesión con el enlace de acceso...');
  const respLogin = await fetch(urlAccesoToken, {
    method: 'GET',
    headers: { 'User-Agent': userAgent },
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

  // Extraer el JSESSIONID
  const jsessionIdStr = jsessionCookie.split(';')[0];
  console.log(`Sesión iniciada correctamente -> ${jsessionIdStr}`);

  // ==========================================
  // 2. BUSCAR EL DOCUMENTO POR CÓDIGO
  // ==========================================
  const urlSearch = process.env.URLSEARCH || '';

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
      'User-Agent': userAgent,
      Referer: urlAccesoToken,
      Cookie: jsessionIdStr,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: payload.toString(),
  });

  if (!respSearch.ok) {
    throw new Error(`Error HTTP en la búsqueda: ${respSearch.status}`);
  }

  const htmlRespuesta = await respSearch.text();

  // ==========================================
  // 3. EXTRAER attId Y NOMBRE DE ARCHIVO
  // ==========================================
  const matchId = htmlRespuesta.match(/xComment_ViewFile\('(\d+)'\)/);
  const matchTitle = htmlRespuesta.match(/title="([^"]+)"[^>]*xicon-base-admon-download/);

  if (!matchId) {
    throw new Error(`No se encontró el documento con código '${codigoBuscar}'.`);
  }

  const attId = matchId[1];
  let nombreArchivo = matchTitle ? matchTitle[1] : null;
  console.log(`Documento ubicado -> attId: ${attId}`);

  // ==========================================
  // 4. DESCARGAR Y DETERMINAR NOMBRE
  // ==========================================
  const urlDownload = `${process.env.URLSEARCH}${attId}`;

  const respFile = await fetch(urlDownload, {
    method: 'GET',
    headers: {
      'User-Agent': userAgent,
      Referer: urlAccesoToken,
      Cookie: jsessionIdStr,
    },
  });

  if (!respFile.ok) {
    throw new Error(`Error HTTP al descargar el archivo: ${respFile.status}`);
  }

  // Convertir respuesta binaria a Buffer de Node.js
  const arrayBuffer = await respFile.arrayBuffer();
  const bufferArchivo = Buffer.from(arrayBuffer);

  // Intentar obtener nombre desde cabecera Content-Disposition si no vino en el HTML
  if (!nombreArchivo) {
    const contentDisposition = respFile.headers.get('content-disposition');
    if (contentDisposition) {
      const filenameMatch = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i);
      if (filenameMatch) {
        nombreArchivo = decodeURIComponent(filenameMatch[1]);
      }
    }
  }

  // Si aún no hay nombre, deducir extensión por Content-Type
  if (!nombreArchivo) {
    const contentType = (respFile.headers.get('content-type') || '').split(';')[0].trim();
    const extension = MIME_TO_EXT[contentType] || '';
    nombreArchivo = `${codigoBuscar}${extension}`;
  }

  // Guardar archivo en disco
  const rutaCompleta = path.join(directorioSalida, nombreArchivo);
  await fs.writeFile(rutaCompleta, bufferArchivo);

  console.log(`Descarga completada: ${rutaCompleta}`);

  return {
    nombreArchivo,
    rutaCompleta,
    buffer: bufferArchivo,
  };
}