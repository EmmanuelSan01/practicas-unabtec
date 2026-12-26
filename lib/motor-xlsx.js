import { filaDe, columnaDe, textoDeCelda } from './extractor.js';
import { escaparXml } from './motor-texto.js';

// ==========================================
// XLSX: escritura de celdas
// ==========================================

// Sustituye una celda vacía o añade el valor tras su etiqueta, conservando
// el estilo y sin tocar celdas con fórmula. En modo «reemplazar» (candidatos
// «valor» con contenido precargado, p. ej. el programa de FO-24/FO-29) el
// contenido existente se cambia por el dato, no se le añade.
export function escribirCelda(xml, ref, valor, esNumero, compartidos, reemplazar) {
  const regexCelda = new RegExp(`<c\\b[^>]*?\\br="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`);
  const existente = regexCelda.exec(xml);

  if (existente) {
    const nodo = existente[0];
    if (/<f[\s>]/.test(nodo)) {
      console.warn(`[motor] ${ref}: la celda tiene fórmula; no se sobrescribe.`);
      return xml;
    }
    const estilo = (nodo.match(/\bs="(\d+)"/) || [])[1];
    const sAttr = estilo ? ` s="${estilo}"` : '';
    const textoActual = textoDeCelda(nodo, compartidos);
    let reemplazo;
    if (textoActual && textoActual.trim() && !reemplazar) {
      // Celda con etiqueta y espacio de relleno («AM:    »): se añade tras la etiqueta.
      const etiqueta = `${textoActual.replace(/\s+$/, '')} ${valor}`;
      reemplazo = `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escaparXml(etiqueta)}</t></is></c>`;
    } else if (esNumero) {
      reemplazo = `<c r="${ref}"${sAttr}><v>${valor}</v></c>`;
    } else {
      reemplazo = `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;
    }
    return xml.slice(0, existente.index) + reemplazo + xml.slice(existente.index + nodo.length);
  }

  return insertarCelda(xml, ref, valor, esNumero);
}

// Inserta una celda inexistente en la fila y posición de columna correctas.
export function insertarCelda(xml, ref, valor, esNumero) {
  const fila = filaDe(ref);
  const nodo = esNumero
    ? `<c r="${ref}"><v>${valor}</v></c>`
    : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;

  const regexFila = new RegExp(`<row\\b[^>]*?\\br="${fila}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`);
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
      for (const celda of nodoFila.matchAll(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) {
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
  for (const filaActual of xml.matchAll(/<row\b[^>]*?\br="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) {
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
