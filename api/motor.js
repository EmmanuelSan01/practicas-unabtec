import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { enumerarParrafos, rutasDocx, listarHojas, filaDe, columnaDe } from './extractor.js';
import { CATALOGOS_POR_RUTA } from './esquema-datos.js';

/** Escapa los caracteres que no pueden ir sueltos en el texto de un XML. */
function escaparXml(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Atributos de un nodo <w:t>, garantizando xml:space="preserve". */
function atributosDeTexto(nodo) {
  const attrs = (nodo.match(/^<w:t([^>]*)>/) || [])[1] || '';
  return /xml:space=/.test(attrs) ? attrs : `${attrs} xml:space="preserve"`;
}

/** Resuelve una ruta de puntos (ej.: estudiante.nombre) sobre el objeto datos. */
function resolverRuta(datos, ruta) {
  return ruta.split('.').reduce((obj, clave) => (obj == null ? undefined : obj[clave]), datos);
}

/** Aplica una transformación del menú cerrado al valor resuelto. */
function aplicarTransformacion(crudo, transformacion, ruta) {
  switch (transformacion) {
    case 'mayusculas':
      return String(crudo).toUpperCase();
    case 'minusculas':
      return String(crudo).toLowerCase();
    case 'fecha': {
      const coincide = String(crudo).match(/^(\d{4})-(\d{2})-(\d{2})/);
      return coincide ? `${coincide[3]}/${coincide[2]}/${coincide[1]}` : String(crudo);
    }
    case 'pesos': {
      const numero = Number(crudo);
      return Number.isNaN(numero)
        ? String(crudo)
        : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(numero);
    }
    case 'numero': {
      const numero = Number(crudo);
      return Number.isNaN(numero) ? String(crudo) : String(numero);
    }
    case 'si_no':
      return crudo ? 'Sí' : 'No';
    case 'x':
      return crudo ? 'X' : null;
    case 'lista':
      return Array.isArray(crudo) ? crudo.join(', ') : String(crudo);
    case 'jornada':
      if (!crudo || typeof crudo !== 'object') return null;
      return `${crudo.inicio || ''} a ${crudo.fin || ''}`.trim();
    case 'catalogo':
      return (CATALOGOS_POR_RUTA[ruta] || {})[crudo] ?? String(crudo);
    default:
      return crudo == null ? null : String(crudo);
  }
}

/** Resuelve una entrada del mapa contra los datos; null si no hay valor. */
function resolverValor(entrada, datos) {
  const crudo = resolverRuta(datos, entrada.ruta);
  if (crudo === null || crudo === undefined || crudo === '') return null;
  return aplicarTransformacion(crudo, entrada.transformacion, entrada.ruta);
}

// ==========================================
// DOCX: escritura de párrafos
// ==========================================

/** Escribe el valor en el primer <w:t> del párrafo, o crea run/texto si no hay. */
function escribirEnParrafo(fragmento, valor) {
  // Párrafo autocontenido <w:p .../>: se expande con un run nuevo.
  if (/^<w:p\b[^>]*\/>$/.test(fragmento)) {
    return fragmento.replace(/\/>$/, () => `><w:r><w:t xml:space="preserve">${valor}</w:t></w:r></w:p>`);
  }

  const texto = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/);
  if (texto) {
    return fragmento.replace(texto[0], () => `<w:t${atributosDeTexto(texto[0])}>${valor}</w:t>`);
  }

  // Run sin texto: se inserta <w:t> dentro del primer run (tras su rPr).
  if (/<w:r\b/.test(fragmento)) {
    return fragmento.replace('</w:r>', () => `<w:t xml:space="preserve">${valor}</w:t></w:r>`);
  }

  // Sin runs: se añade uno antes de cerrar el párrafo.
  return fragmento.replace(/<\/w:p>$/, () => `<w:r><w:t xml:space="preserve">${valor}</w:t></w:r></w:p>`);
}

/** Escribe en una línea de relleno (etiqueta + ____) conservando la etiqueta. */
function escribirLinea(fragmento, valor) {
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  for (let i = nodos.length - 1; i >= 0; i -= 1) {
    const nodo = nodos[i];
    const crudo = (nodo.match(/^<w:t[^>]*>([\s\S]*)<\/w:t>$/) || [])[1] || '';
    const decodificado = crudo
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
    if (/[_·•\-–—]{3,}\s*$/.test(decodificado)) {
      const sinLinea = escaparXml(decodificado.replace(/[_·•\-–—]{3,}\s*$/, ''));
      return fragmento.replace(nodo, () => `<w:t${atributosDeTexto(nodo)}>${sinLinea}${valor}</w:t>`);
    }
  }
  return fragmento.replace(/<\/w:p>$/, () => `<w:r><w:t xml:space="preserve">${valor}</w:t></w:r></w:p>`);
}

/** Escribe en un párrafo de pura línea (____), limpiando todos los <w:t>. */
function escribirRaya(fragmento, valor) {
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  if (!nodos.length) return escribirEnParrafo(fragmento, valor);
  let salida = fragmento;
  let primero = true;
  for (const nodo of nodos) {
    const contenido = primero ? valor : '';
    primero = false;
    salida = salida.replace(nodo, () => `<w:t${atributosDeTexto(nodo)}>${contenido}</w:t>`);
  }
  return salida;
}

/** Diligencia un .docx según las escrituras agrupadas por id (archivo:indice). */
function diligenciarDocx(buffer, escrituras) {
  const archivosZip = unzipSync(new Uint8Array(buffer));

  const porArchivo = new Map();
  for (const { entrada, valor } of escrituras) {
    const separador = entrada.objetivo.lastIndexOf(':');
    if (separador === -1) {
      console.warn(`[motor] Objetivo docx no reconocido: '${entrada.objetivo}'.`);
      continue;
    }
    const nombre = entrada.objetivo.slice(0, separador);
    const indice = Number(entrada.objetivo.slice(separador + 1));
    if (!porArchivo.has(nombre)) porArchivo.set(nombre, []);
    porArchivo.get(nombre).push({ indice, valor });
  }

  const rutaPorNombre = new Map(rutasDocx(archivosZip).map((r) => [r.nombre, r.ruta]));
  let escritos = 0;

  for (const [nombre, items] of porArchivo) {
    const ruta = rutaPorNombre.get(nombre);
    if (!ruta) {
      console.warn(`[motor] El mapa referencia '${nombre}' pero la plantilla no lo tiene.`);
      continue;
    }

    let xml = strFromU8(archivosZip[ruta]);
    const bloques = enumerarParrafos(xml);

    // De último a primero para no mover los offsets de los anteriores.
    const ordenados = [...items].sort((a, b) => b.indice - a.indice);
    for (const item of ordenados) {
      const bloque = bloques[item.indice];
      if (!bloque) {
        console.warn(`[motor] Índice ${item.indice} fuera de rango en '${nombre}'.`);
        continue;
      }
      const fragmento = xml.slice(bloque.inicio, bloque.fin);
      const nuevo =
        bloque.clasificacion === 'linea'
          ? escribirLinea(fragmento, escaparXml(item.valor))
          : bloque.clasificacion === 'raya'
            ? escribirRaya(fragmento, escaparXml(item.valor))
            : escribirEnParrafo(fragmento, escaparXml(item.valor));
      xml = xml.slice(0, bloque.inicio) + nuevo + xml.slice(bloque.fin);
      escritos += 1;
    }
    archivosZip[ruta] = strToU8(xml);
  }

  return { buffer: Buffer.from(zipSync(archivosZip, { level: 6 })), escritos };
}

// ==========================================
// XLSX: escritura de celdas
// ==========================================

/** Sustituye o inserta una celda, conservando su estilo y sin tocar fórmulas. */
function escribirCelda(xml, ref, valor, esNumero) {
  const regexCelda = new RegExp(`<c\\b[^>]*\\br="${ref}"[^>]*(?:/>|>[\\s\\S]*?</c>)`);
  const existente = regexCelda.exec(xml);

  if (existente) {
    const nodo = existente[0];
    if (/<f[\s>]/.test(nodo)) {
      console.warn(`[motor] ${ref}: la celda tiene fórmula; no se sobrescribe.`);
      return xml;
    }
    const estilo = (nodo.match(/\bs="(\d+)"/) || [])[1];
    const sAttr = estilo ? ` s="${estilo}"` : '';
    const reemplazo = esNumero
      ? `<c r="${ref}"${sAttr}><v>${valor}</v></c>`
      : `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;
    return xml.slice(0, existente.index) + reemplazo + xml.slice(existente.index + nodo.length);
  }

  return insertarCelda(xml, ref, valor, esNumero);
}

/** Inserta una celda inexistente en la fila y posición de columna correctas. */
function insertarCelda(xml, ref, valor, esNumero) {
  const fila = filaDe(ref);
  const nodo = esNumero
    ? `<c r="${ref}"><v>${valor}</v></c>`
    : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;

  const regexFila = new RegExp(`<row\\b[^>]*\\br="${fila}"[^>]*(?:/>|>[\\s\\S]*?</row>)`);
  const filaExistente = regexFila.exec(xml);

  if (filaExistente) {
    const nodoFila = filaExistente[0];
    const inicio = filaExistente.index;
    const fin = inicio + nodoFila.length;
    let nuevo;

    if (/\/>$/.test(nodoFila)) {
      nuevo = `${nodoFila.slice(0, -2)}>${nodo}</row>`;
    } else {
      const columna = columnaDe(ref);
      let posicion = null;
      for (const celda of nodoFila.matchAll(/<c\b[^>]*(?:\/>|>[\s\S]*?<\/c>)/g)) {
        const refCelda = (celda[0].match(/\br="([A-Z]+[0-9]+)"/) || [])[1];
        if (refCelda && columnaDe(refCelda) > columna) {
          posicion = celda.index;
          break;
        }
      }
      nuevo =
        posicion === null
          ? `${nodoFila.slice(0, -'</row>'.length)}${nodo}</row>`
          : `${nodoFila.slice(0, posicion)}${nodo}${nodoFila.slice(posicion)}`;
    }
    return xml.slice(0, inicio) + nuevo + xml.slice(fin);
  }

  // Fila inexistente: se inserta completa en orden antes de la primera mayor.
  const filaNueva = `<row r="${fila}">${nodo}</row>`;
  for (const filaActual of xml.matchAll(/<row\b[^>]*\br="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/row>)/g)) {
    if (Number(filaActual[1]) > fila) {
      return xml.slice(0, filaActual.index) + filaNueva + xml.slice(filaActual.index);
    }
  }
  if (xml.includes('</sheetData>')) {
    return xml.replace('</sheetData>', () => `${filaNueva}</sheetData>`);
  }
  if (xml.includes('<sheetData/>')) {
    return xml.replace('<sheetData/>', () => `<sheetData>${filaNueva}</sheetData>`);
  }
  throw new Error(`La hoja no tiene sheetData donde insertar la celda ${ref}.`);
}

/** Diligencia un .xlsx según las escrituras agrupadas por id (hojaN!Ref). */
function diligenciarXlsx(buffer, escrituras) {
  const archivosZip = unzipSync(new Uint8Array(buffer));
  const hojas = listarHojas(archivosZip);

  const porHoja = new Map();
  for (const { entrada, valor } of escrituras) {
    const coincide = entrada.objetivo.match(/^hoja(\d+)!([A-Z]+[0-9]+)$/);
    if (!coincide) {
      console.warn(`[motor] Objetivo xlsx no reconocido: '${entrada.objetivo}'.`);
      continue;
    }
    const indice = Number(coincide[1]);
    if (!porHoja.has(indice)) porHoja.set(indice, []);
    porHoja.get(indice).push({ ref: coincide[2], valor, esNumero: entrada.transformacion === 'numero' });
  }

  let escritos = 0;
  for (const [indice, items] of porHoja) {
    const hoja = hojas[indice];
    if (!hoja || !hoja.archivo || !archivosZip[hoja.archivo]) {
      console.warn(`[motor] La hoja ${indice} no existe en el libro.`);
      continue;
    }
    let xml = strFromU8(archivosZip[hoja.archivo]);
    for (const item of items) {
      try {
        xml = escribirCelda(xml, item.ref, item.valor, item.esNumero);
        escritos += 1;
      } catch (error) {
        console.warn(`[motor] No se pudo escribir ${item.ref}: ${error.message}`);
      }
    }
    archivosZip[hoja.archivo] = strToU8(xml);
  }

  return { buffer: Buffer.from(zipSync(archivosZip, { level: 6 })), escritos };
}

// ==========================================
// PUNTO DE ENTRADA
// ==========================================

/**
 * Diligencia una plantilla con los datos de la práctica según su mapa:
 * escribe solo los nodos objetivo, conservando estilos, bordes, celdas
 * combinadas y fórmulas del original.
 * @param {Buffer} bufferPlantilla - Bytes de la plantilla original.
 * @param {string} extension - '.docx' o '.xlsx'.
 * @param {object} mapa - mapa.json de la versión (entradas con objetivo/ruta/transformacion).
 * @param {object} datos - { estudiante, empresa, practica } ya resueltos.
 * @returns {{ buffer: Buffer, escritos: number }}
 */
export function diligenciar(bufferPlantilla, extension, mapa, datos) {
  const escrituras = [];
  for (const entrada of mapa.entradas || []) {
    const valor = resolverValor(entrada, datos);
    if (valor === null || valor === undefined || valor === '') {
      console.warn(`[motor] Sin dato para '${entrada.ruta}' (${entrada.objetivo}): se deja en blanco.`);
      continue;
    }
    escrituras.push({ entrada, valor: String(valor) });
  }

  if (!escrituras.length) {
    console.warn('[motor] Ninguna entrada del mapa tenía datos; se entrega la plantilla sin diligenciar.');
    return { buffer: bufferPlantilla, escritos: 0 };
  }

  if (extension === '.docx') return diligenciarDocx(bufferPlantilla, escrituras);
  if (extension === '.xlsx') return diligenciarXlsx(bufferPlantilla, escrituras);

  const error = new Error(`Extensión no soportada para diligenciamiento: ${extension}`);
  error.estado = 415;
  throw error;
}
