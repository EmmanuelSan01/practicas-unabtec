import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Caché persistente por versión: cache-plantillas/<attId>/ guarda la plantilla
 * original limpia y su mapa.json de diligenciamiento. Como SuiteVE asigna un
 * attId único por versión, un attId existente en disco evita red y llamadas a
 * la IA, incluso en días distintos.
 */
// En Vercel el sistema de archivos de la función es de solo lectura salvo /tmp
// (efímero por instancia): la caché por versión vive allí; en local, junto al proyecto.
const RAIZ_PLANTILLAS = process.env.VERCEL ? '/tmp' : process.cwd();
const RUTA_PLANTILLAS = path.join(RAIZ_PLANTILLAS, 'cache-plantillas');

// Carpeta de disco que guarda la versión de un attId.
function carpetaDe(attId) {
  return path.join(RUTA_PLANTILLAS, String(attId));
}

// Escribe de forma atómica (archivo temporal + rename).
async function escribirAtomico(ruta, contenido) {
  const rutaTmp = `${ruta}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    await fs.writeFile(rutaTmp, contenido);
    await fs.rename(rutaTmp, ruta);
  } catch (error) {
    await fs.unlink(rutaTmp).catch(() => { });
    throw error;
  }
}

// Indica si ya existe en disco la plantilla de un attId.
export async function existe(attId) {
  try {
    await fs.access(carpetaDe(attId));
    return true;
  } catch {
    return false;
  }
}

// Guarda la plantilla original de un attId en disco.
export async function guardarPlantilla(attId, buffer, extension) {
  await fs.mkdir(carpetaDe(attId), { recursive: true });
  await escribirAtomico(path.join(carpetaDe(attId), `plantilla${extension}`), buffer);
}

// Lee la plantilla original de un attId desde el disco.
export async function leerPlantilla(attId, extension) {
  return fs.readFile(path.join(carpetaDe(attId), `plantilla${extension}`));
}

// Guarda el mapa de diligenciamiento de un attId en disco.
export async function guardarMapa(attId, mapa) {
  await fs.mkdir(carpetaDe(attId), { recursive: true });
  await escribirAtomico(path.join(carpetaDe(attId), 'mapa.json'), JSON.stringify(mapa, null, 2));
}

// Lee el mapa de un attId; devuelve null si no existe o está corrupto.
export async function leerMapa(attId) {
  try {
    return JSON.parse(await fs.readFile(path.join(carpetaDe(attId), 'mapa.json'), 'utf8'));
  } catch {
    return null;
  }
}
