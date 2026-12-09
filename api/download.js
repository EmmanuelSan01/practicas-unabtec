/**
 * Endpoint `/api/download` (GET: plantilla en blanco; POST: plantilla diligenciada).
 * En Vercel cada archivo fuente de `api/` se compila como función aparte (este
 * y `api/auth.js`), por eso los módulos compartidos viven en `../lib/` y se
 * importan desde aquí. `server.local.js` consume los mismos exports GET/POST.
 * Ambos métodos exigen sesión: `Authorization: Bearer <jwt>` válido.
 */
import * as suiteve from '../lib/suiteve.js';
import * as plantillas from '../lib/plantillas.js';
import { extraerEstructura } from '../lib/extractor.js';
import { obtenerMapa } from '../lib/mapeo.js';
import { diligenciar } from '../lib/motor.js';
import { ESQUEMA_DATOS } from '../lib/esquema-datos.js';
import { prepararEstructura } from '../lib/atajo-fo24.js'; // ← atajo FO-24 (removible): borrar con el parche
import { sesionDesdeSolicitud, secretoConfigurado } from '../lib/usuarios.js';

// MIME por extensión de plantilla, para respuestas leídas del caché local.
const MIME_PLANTILLAS = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// Extrae el nombre de archivo de una cabecera Content-Disposition.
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
 * Construye la respuesta final con los bytes del archivo y el mejor nombre
 * disponible: nombre de la búsqueda > Content-Disposition > código + MIME.
 * Un nombre .htm/.html para un contenido que NO es HTML se descarta, porque
 * SuiteVE lo reporta así en las descargas directas sin contexto de búsqueda.
 */
function responderArchivo(codigo, archivo, nombrePreferido) {
  const contentType = (archivo.contentType || '').split(';')[0].trim();
  let nombreArchivo = nombrePreferido || nombreDesdeDisposition(archivo.contentDisposition);

  if (nombreArchivo && /\.(html?)$/i.test(nombreArchivo) && suiteve.respuestaEsDocumento(archivo)) {
    nombreArchivo = null;
  }
  if (!nombreArchivo) {
    nombreArchivo = `${codigo}${suiteve.MIME_TO_EXT[contentType] || ''}`;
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

/**
 * Asegura tener la plantilla original en disco: la descarga de SuiteVE si es
 * una versión nueva o la lee de cache-plantillas/ si ya existe.
 */
async function asegurarPlantilla(codigo) {
  const plantilla = await suiteve.obtenerPlantilla(codigo, { yaEnDisco: plantillas.existe });

  if (plantilla.buffer) {
    await plantillas.guardarPlantilla(plantilla.attId, plantilla.buffer, plantilla.extension);
    console.log(`[plantilla] ${codigo}: versión attId ${plantilla.attId} guardada en cache-plantillas/.`);
    return plantilla;
  }

  const buffer = await plantillas.leerPlantilla(plantilla.attId, plantilla.extension);
  return { ...plantilla, buffer };
}

/**
 * Puerta de sesión: GET y POST exigen `Authorization: Bearer <jwt>` válido.
 * Sin `AUTH_SECRET` configurada el servidor no puede validar nada (503);
 * sin sesión válida se responde 401 antes de tocar SuiteVE o los mapas.
 */
function exigirSesion(request) {
  if (!secretoConfigurado()) {
    return Response.json(
      { error: 'El servidor no tiene AUTH_SECRET configurada: no puede validar sesiones.' },
      { status: 503 }
    );
  }
  if (!sesionDesdeSolicitud(request)) {
    return Response.json({ error: 'Tu sesión no es válida o expiró. Inicia sesión de nuevo.' }, { status: 401 });
  }
  return null;
}

/**
 * Descarga bajo demanda la plantilla en blanco del código pedido.
 * La primera solicitud del día ejecuta el proceso completo (sesión + búsqueda)
 * y guarda en la caché el attId, el nombre y la cookie de sesión; las
 * posteriores del mismo día se sirven con lo guardado, y si la sesión ya no
 * sirve, se repite automáticamente el proceso completo.
 */
export async function GET(request) {
  const denegada = exigirSesion(request);
  if (denegada) return denegada;

  const url = new URL(request.url);
  const codigo = url.searchParams.get('codigo');

  if (!codigo) {
    return Response.json({ error: 'Falta el parámetro "codigo" en la solicitud.' }, { status: 400 });
  }

  try {
    const plantilla = await asegurarPlantilla(codigo);
    return responderArchivo(
      codigo,
      { buffer: plantilla.buffer, contentType: plantilla.contentType || MIME_PLANTILLAS[plantilla.extension] },
      plantilla.nombre
    );
  } catch (error) {
    console.error('Error descargando el documento:', error);
    return Response.json(
      { error: error.message || 'Error desconocido al descargar el documento.' },
      { status: error.estado || 502 }
    );
  }
}

/**
 * Diligencia la plantilla del código con los datos de una práctica. Recibe
 * { codigo, datos }, ejecuta el flujo completo (plantilla -> estructura ->
 * mapa -> motor) y responde el archivo binario listo para descarga.
 */
export async function POST(request) {
  const denegada = exigirSesion(request);
  if (denegada) return denegada;

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return Response.json({ error: 'El cuerpo debe ser JSON con { codigo, datos }.' }, { status: 400 });
  }

  const { codigo, datos } = cuerpo || {};
  if (!codigo || typeof codigo !== 'string') {
    return Response.json({ error: 'Se requiere "codigo" (string) del documento.' }, { status: 400 });
  }
  if (!datos || typeof datos !== 'object') {
    return Response.json({ error: 'Se requiere "datos" (objeto con estudiante/empresa/practica).' }, { status: 400 });
  }

  try {
    const plantilla = await asegurarPlantilla(codigo);

    /**
     * Atajo FO-24 (removible):
     * const estructura = extraerEstructura(plantilla.buffer, plantilla.extension);
     */
    const estructura = prepararEstructura(codigo, extraerEstructura(plantilla.buffer, plantilla.extension));
    console.log(`[estructura] ${codigo}: ${estructura.resumen}`);

    const mapa = await obtenerMapa(plantilla.attId, {
      codigo,
      version: plantilla.nombre,
      estructura,
      esquema: ESQUEMA_DATOS,
    });

    const { buffer: bufferFinal, escritos } = diligenciar(
      plantilla.buffer,
      plantilla.extension,
      mapa,
      datos
    );
    console.log(`[diligenciado] ${codigo}: ${escritos} campos escritos.`);

    return responderArchivo(codigo, { buffer: bufferFinal, contentType: MIME_PLANTILLAS[plantilla.extension] }, plantilla.nombre);
  } catch (error) {
    console.error('Error diligenciando el documento:', error);
    return Response.json(
      { error: error.message || 'Error desconocido al diligenciar el documento.' },
      { status: error.estado || 502 }
    );
  }
}
