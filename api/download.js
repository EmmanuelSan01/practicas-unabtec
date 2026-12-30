/**
 * Endpoint `/api/download` (GET: plantilla en blanco; POST: plantilla diligenciada).
 * En Vercel cada archivo fuente de `api/` se compila como función aparte (este
 * y `api/auth.js`), por eso los módulos compartidos viven en `../lib/` y se
 * importan desde aquí. `server.local.js` consume los mismos exports GET/POST.
 *
 * Auth dormido (15-dic): la puerta JWT se retiró de ambos métodos — la etapa de
 * entrega trabaja con la sesión estática del coordinador (lib/sesion.js); el
 * código de cuentas (api/auth.js, lib/usuarios.js, lib/jwt.js, login/registro)
 * queda en el repo sin uso, listo para reactivarse después de la entrega.
 */
import * as suiteve from '../lib/suiteve.js';
import * as plantillas from '../lib/plantillas.js';
import { extraerEstructura } from '../lib/extractor.js';
import { obtenerMapa } from '../lib/mapeo.js';
import { diligenciar } from '../lib/motor.js';
import { ESQUEMA_DATOS } from '../lib/esquema-datos.js';
import { prepararEstructura } from '../lib/atajo-fo24.js'; // ← atajo FO-24 (removible): borrar con el parche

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
 * Descarga bajo demanda la plantilla en blanco del código pedido.
 * La primera solicitud del día ejecuta el proceso completo (sesión + búsqueda)
 * y guarda en la caché el attId, el nombre y la cookie de sesión; las
 * posteriores del mismo día se sirven con lo guardado, y si la sesión ya no
 * sirve, se repite automáticamente el proceso completo.
 */
export async function GET(request) {
  const url = new URL(request.url);
  const codigo = url.searchParams.get('codigo');

  if (!codigo) {
    return Response.json({ error: 'Falta el parámetro "codigo" en la solicitud.' }, { status: 400 });
  }

  const inicio = Date.now();
  try {
    const plantilla = await asegurarPlantilla(codigo);
    console.log(`[tiempos] ${codigo}: plantilla ${((Date.now() - inicio) / 1000).toFixed(1)}s · total ${((Date.now() - inicio) / 1000).toFixed(1)}s.`);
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

  // Datos personales de la coordinadora (16-dic): viven en variables de
  // entorno (COORDINADOR_* en .env / el dashboard de Vercel), no en el
  // frontend estático — el bloque `sesion` del POST llega sin ellos y se
  // completan aquí, en el servidor, antes del diligenciamiento.
  const ENV_SESION = {
    coordinadorNombre: 'COORDINADOR_NOMBRE',
    coordinadorDocumento: 'COORDINADOR_DOCUMENTO',
    coordinadorMovil: 'COORDINADOR_MOVIL',
    coordinadorTelefonoInstitucional: 'COORDINADOR_TELEFONO_INSTITUCIONAL',
    coordinadorCorreo: 'COORDINADOR_CORREO',
  };
  datos.sesion = datos.sesion && typeof datos.sesion === 'object' ? datos.sesion : {};
  for (const [campo, variable] of Object.entries(ENV_SESION)) {
    if (process.env[variable]) {
      datos.sesion[campo] = process.env[variable];
    } else {
      console.warn(`[sesion] ${variable} sin definir: el documento quedará sin ${campo}.`);
    }
  }

  try {
    const inicio = Date.now();
    let marca = inicio;

    const plantilla = await asegurarPlantilla(codigo);
    const tPlantilla = ((Date.now() - marca) / 1000).toFixed(1);
    marca = Date.now();

    /**
     * Atajo FO-24 (removible):
     * const estructura = extraerEstructura(plantilla.buffer, plantilla.extension);
     */
    const estructura = prepararEstructura(codigo, extraerEstructura(plantilla.buffer, plantilla.extension));
    console.log(`[estructura] ${codigo}: ${estructura.resumen}`);
    const tEstructura = ((Date.now() - marca) / 1000).toFixed(1);
    marca = Date.now();

    const mapa = await obtenerMapa(plantilla.attId, {
      codigo,
      version: plantilla.nombre,
      estructura,
      esquema: ESQUEMA_DATOS,
    });
    const tMapa = ((Date.now() - marca) / 1000).toFixed(1);
    marca = Date.now();

    const { buffer: bufferFinal, escritos } = diligenciar(
      plantilla.buffer,
      plantilla.extension,
      mapa,
      datos
    );
    const tMotor = ((Date.now() - marca) / 1000).toFixed(1);
    const tTotal = ((Date.now() - inicio) / 1000).toFixed(1);

    console.log(`[diligenciado] ${codigo}: ${escritos} campos escritos.`);
    console.log(
      `[tiempos] ${codigo}: plantilla ${tPlantilla}s · estructura ${tEstructura}s · mapa ${tMapa}s · motor ${tMotor}s · total ${tTotal}s.`
    );

    return responderArchivo(codigo, { buffer: bufferFinal, contentType: MIME_PLANTILLAS[plantilla.extension] }, plantilla.nombre);
  } catch (error) {
    console.error('Error diligenciando el documento:', error);
    return Response.json(
      { error: error.message || 'Error desconocido al diligenciar el documento.' },
      { status: error.estado || 502 }
    );
  }
}
