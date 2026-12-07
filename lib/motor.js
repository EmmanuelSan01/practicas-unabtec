import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { enumerarParrafos, rutasDocx, listarHojas, filaDe, columnaDe, textosCompartidos, textoDeCelda } from './extractor.js';
import { CATALOGOS_POR_RUTA } from './esquema-datos.js';

// Escapa los caracteres que no pueden ir sueltos en el texto de un XML.
function escaparXml(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Contenido de texto decodificado de un nodo <w:t>.
function decodificarTexto(nodo) {
  const crudo = (nodo.match(/^<w:t[^>]*>([\s\S]*)<\/w:t>$/) || [])[1] || '';
  return crudo
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// Atributos de un nodo <w:t>, garantizando xml:space="preserve".
function atributosDeTexto(nodo) {
  const attrs = (nodo.match(/^<w:t([^>]*)>/) || [])[1] || '';
  return /xml:space=/.test(attrs) ? attrs : `${attrs} xml:space="preserve"`;
}

// Resuelve una ruta de puntos (ej.: estudiante.nombre) sobre el objeto datos.
function resolverRuta(datos, ruta) {
  return ruta.split('.').reduce((obj, clave) => (obj == null ? undefined : obj[clave]), datos);
}

/** Texto comparable: minúsculas, sin tildes y con espacios compactados. */
function normalizarComparacion(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** ¿El valor del campo corresponde al tipo impreso junto a la casilla? La
 *  comparación es por contención de palabras normalizadas (sin mayúsculas,
 *  tildes ni puntuación, en ambas direcciones): los valores de la aplicación
 *  no siempre repiten el texto literal del formato («Contrato de Aprendizaje
 *  SENA» impreso como «Contrato SENA»; «Convenio de cooperación» como «Convenio»). */
function coincideCasilla(valor, etiqueta) {
  if (!etiqueta) return false;
  const palabras = (texto) => normalizarComparacion(texto)
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const delValor = palabras(valor);
  const deLaEtiqueta = palabras(etiqueta);
  if (!delValor.length || !deLaEtiqueta.length) return false;
  const contiene = (pequenas, grandes) => pequenas.every((palabra) => grandes.includes(palabra));
  return contiene(deLaEtiqueta, delValor) || contiene(delValor, deLaEtiqueta);
}

// Aplica una transformación del menú cerrado al valor resuelto.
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
    case 'fechaLarga': {
      const coincide = String(crudo).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!coincide) return String(crudo);
      const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      return `${Number(coincide[3])} de ${meses[Number(coincide[2]) - 1] || coincide[2]} de ${coincide[1]}`;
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
    case 'x_izquierda':
      // Booleanos: X si es verdadero. Los valores textuales nunca llegan aquí:
      // diligenciar() los difiere como casillas condicionales al escritor,
      // que compara con el vecino del lado que indica la transformación.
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

// ==========================================
// DOCX: escritura de párrafos
// ==========================================

// Escribe el valor en el primer <w:t> del párrafo, o crea run/texto si no hay.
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

// Escribe en una línea de relleno (etiqueta + ___) conservando la etiqueta.
function escribirLinea(fragmento, valor) {
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  for (let i = nodos.length - 1; i >= 0; i -= 1) {
    const nodo = nodos[i];
    const decodificado = decodificarTexto(nodo);
    if (/[_·•\-–—]{3,}\s*$/.test(decodificado)) {
      const sinLinea = escaparXml(decodificado.replace(/[_·•\-–—]{3,}\s*$/, ''));
      return fragmento.replace(nodo, () => `<w:t${atributosDeTexto(nodo)}>${sinLinea}${valor}</w:t>`);
    }
  }
  return fragmento.replace(/<\/w:p>$/, () => `<w:r><w:t xml:space="preserve">${valor}</w:t></w:r></w:p>`);
}

/** Reemplaza un marcador de relleno (que puede partirse en varios <w:t>)
 *  conservando el resto de la frase. */
function escribirMarcador(fragmento, patron, valor) {
  if (!patron) {
    console.warn('[motor] El párrafo no tiene el marcador indicado; no se escribe.');
    return fragmento;
  }
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  const textos = nodos.map((nodo) => decodificarTexto(nodo));
  const inicioGlobal = textos.join('').indexOf(patron);
  if (inicioGlobal === -1) return fragmento;
  const finGlobal = inicioGlobal + patron.length;

  let salida = fragmento;
  let offset = 0;
  let escrito = false;
  for (let i = 0; i < nodos.length && finGlobal > offset; i += 1) {
    const nodoIni = offset;
    const nodoFin = nodoIni + textos[i].length;
    if (nodoFin <= inicioGlobal) {
      offset = nodoFin;
      continue;
    }
    const dentroFin = Math.min(finGlobal, nodoFin) - nodoIni;
    let contenido;
    if (!escrito && inicioGlobal >= nodoIni && inicioGlobal < nodoFin) {
      contenido = escaparXml(textos[i].slice(0, inicioGlobal - nodoIni)) + valor + escaparXml(textos[i].slice(dentroFin));
      escrito = true;
    } else {
      contenido = escaparXml(textos[i].slice(dentroFin));
    }
    salida = salida.replace(nodos[i], () => `<w:t${atributosDeTexto(nodos[i])}>${contenido}</w:t>`);
    offset = nodoFin;
  }
  return salida;
}

// Escribe en un párrafo de pura línea (____), limpiando todos los <w:t>.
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

// Descompone un objetivo docx: "archivo:indice" o "archivo:indice#marcador".
function parsearObjetivoDocx(objetivo) {
  const coincide = objetivo.match(/^([A-Za-z0-9_-]+):(\d+)(?:#(\d+))?$/);
  if (!coincide) return null;
  return { nombre: coincide[1], indice: Number(coincide[2]), numero: Number(coincide[3] || 1) };
}

// Escribe un valor en un párrafo según su clasificación y número de marcador.
function escribirEnBloque(fragmento, bloque, numero, valor) {
  const escapado = escaparXml(valor);
  if (bloque.clasificacion === 'marcador') {
    return escribirMarcador(fragmento, (bloque.marcadores || [])[numero - 1], escapado);
  }
  if (bloque.clasificacion === 'linea') return escribirLinea(fragmento, escapado);
  if (bloque.clasificacion === 'raya') return escribirRaya(fragmento, escapado);
  return escribirEnParrafo(fragmento, escapado);
}

// Diligencia un .docx según las escrituras agrupadas por id (archivo:indice#n).
function diligenciarDocx(buffer, escrituras) {
  const archivosZip = unzipSync(new Uint8Array(buffer));

  const porArchivo = new Map();
  for (const escritura of escrituras) {
    const entrada = escritura.entrada;
    const objetivo = parsearObjetivoDocx(entrada.objetivo);
    if (!objetivo) {
      console.warn(`[motor] Objetivo docx no reconocido: '${entrada.objetivo}'.`);
      continue;
    }
    if (!porArchivo.has(objetivo.nombre)) porArchivo.set(objetivo.nombre, new Map());
    const porIndice = porArchivo.get(objetivo.nombre);
    if (!porIndice.has(objetivo.indice)) porIndice.set(objetivo.indice, []);
    porIndice.get(objetivo.indice).push({
      numero: objetivo.numero,
      valor: escritura.valor,
      entrada,
      casillaCondicional: escritura.casillaCondicional || false,
    });
  }

  const rutaPorNombre = new Map(rutasDocx(archivosZip).map((r) => [r.nombre, r.ruta]));
  let escritos = 0;

  for (const [nombre, porIndice] of porArchivo) {
    const ruta = rutaPorNombre.get(nombre);
    if (!ruta) {
      console.warn(`[motor] El mapa referencia '${nombre}' pero la plantilla no lo tiene.`);
      continue;
    }

    let xml = strFromU8(archivosZip[ruta]);
    const bloques = enumerarParrafos(xml);

    // Texto acumulado por celda: permite leer el tipo impreso a la derecha de
    // las casillas de selección condicionales (p. ej. «Contrato laboral»).
    const textosCelda = new Map();
    for (const bloque of bloques) {
      if (!bloque.enCelda || !bloque.texto) continue;
      const clave = `${bloque.tabla}:${bloque.fila}:${bloque.celda}`;
      const previo = textosCelda.get(clave) || '';
      textosCelda.set(clave, previo ? `${previo} ${bloque.texto}` : bloque.texto);
    }

    // De último a primero para no mover los offsets de los anteriores; todas
    // las escrituras de un mismo párrafo se aplican antes de reinsertarlo.
    const indices = [...porIndice.keys()].sort((a, b) => b - a);
    for (const indice of indices) {
      const bloque = bloques[indice];
      if (!bloque) {
        console.warn(`[motor] Índice ${indice} fuera de rango en '${nombre}'.`);
        continue;
      }
      const items = porIndice.get(indice);
      let fragmento = xml.slice(bloque.inicio, bloque.fin);
      let escritosParrafo = 0;
      for (const item of items) {
        // Casilla condicional: se marca con X solo cuando el valor del campo
        // corresponde al tipo impreso junto a la casilla, del lado que indica
        // la transformación («x»: a la derecha; «x_izquierda»: a la izquierda).
        if (item.casillaCondicional) {
          const desplazamiento = item.entrada.transformacion === 'x_izquierda' ? -1 : 1;
          const etiqueta = bloque.enCelda
            ? textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda + desplazamiento}`) || ''
            : '';
          if (!coincideCasilla(item.valor, etiqueta)) {
            console.log(`[motor] '${item.entrada.objetivo}' no corresponde al valor '${item.valor}'; la casilla no se marca.`);
            continue;
          }
          item.valor = 'X';
        }
        fragmento = escribirEnBloque(fragmento, bloque, item.numero, item.valor);
        escritosParrafo += 1;
      }
      xml = xml.slice(0, bloque.inicio) + fragmento + xml.slice(bloque.fin);
      escritos += escritosParrafo;
    }
    archivosZip[ruta] = strToU8(xml);
  }

  return { buffer: Buffer.from(zipSync(archivosZip, { level: 6 })), escritos };
}

// ==========================================
// XLSX: escritura de celdas
// ==========================================

// Sustituye una celda vacía o añade el valor tras su etiqueta, conservando
// el estilo y sin tocar celdas con fórmula.
function escribirCelda(xml, ref, valor, esNumero, compartidos) {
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
    if (textoActual && textoActual.trim()) {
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
function insertarCelda(xml, ref, valor, esNumero) {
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

// Diligencia un .xlsx según las escrituras agrupadas por id (hojaN!Ref o hojaN!A1:B2).
function diligenciarXlsx(buffer, escrituras) {
  const archivosZip = unzipSync(new Uint8Array(buffer));
  const hojas = listarHojas(archivosZip);
  const compartidos = textosCompartidos(archivosZip);

  // Las casillas condicionales comparan con el tipo impreso a la derecha de la
  // celda, algo que hoy solo sabe resolver el escritor de Word.
  const aplicables = escrituras.filter((escritura) => {
    if (!escritura.casillaCondicional) return true;
    console.warn(`[motor] '${escritura.entrada.objetivo}': casilla condicional sin soporte en xlsx; no se marca.`);
    return false;
  });

  const porHoja = new Map();
  for (const { entrada, valor } of aplicables) {
    // El id de un área combinada es su rango; se escribe en el ancla (primera celda).
    const coincide = entrada.objetivo.match(/^hoja(\d+)!([A-Z]+[0-9]+)(?::[A-Z]+[0-9]+)?$/);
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
        xml = escribirCelda(xml, item.ref, item.valor, item.esNumero, compartidos);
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
    const crudo = resolverRuta(datos, entrada.ruta);
    if (crudo === null || crudo === undefined || crudo === '') {
      console.warn(`[motor] Sin dato para '${entrada.ruta}' (${entrada.objetivo}): se deja en blanco.`);
      continue;
    }

    // Casilla de selección con valor textual (p. ej. el tipo de vinculación):
    // la X no puede decidirse aquí, porque depende del tipo impreso junto a
    // la casilla en el propio documento. La escritura viaja pendiente y el
    // escritor la resuelve comparando el vecino del lado que indica la
    // transformación («x»: el impreso está a la derecha; «x_izquierda»: a la
    // izquierda). Solo .docx tiene vecinos de celda.
    if ((entrada.transformacion === 'x' || entrada.transformacion === 'x_izquierda') && typeof crudo !== 'boolean') {
      escrituras.push({ entrada, valor: String(crudo), casillaCondicional: true });
      continue;
    }

    const valor = aplicarTransformacion(crudo, entrada.transformacion, entrada.ruta);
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
