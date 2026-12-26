import { ranurasInline } from './extractor.js';
import { escaparXml } from './motor-texto.js';

// ==========================================
// DOCX: escritura de párrafos
// ==========================================

// Contenido de texto decodificado de un nodo <w:t>.
export function decodificarTexto(nodo) {
  const crudo = (nodo.match(/^<w:t[^>]*>([\s\S]*)<\/w:t>$/) || [])[1] || '';
  return crudo
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// Atributos de un nodo <w:t>, garantizando xml:space="preserve".
export function atributosDeTexto(nodo) {
  const attrs = (nodo.match(/^<w:t([^>]*)>/) || [])[1] || '';
  return /xml:space=/.test(attrs) ? attrs : `${attrs} xml:space="preserve"`;
}

// Escribe el valor en el primer <w:t> del párrafo, o crea run/texto si no hay.
export function escribirEnParrafo(fragmento, valor) {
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
export function escribirLinea(fragmento, valor) {
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  for (let i = nodos.length - 1; i >= 0; i -= 1) {
    const nodo = nodos[i];
    const decodificado = decodificarTexto(nodo);
    if (/[_·•\-–—]{3,}\s*$/.test(decodificado)) {
      const sinLinea = escaparXml(decodificado.replace(/[_·•\-–—]{3,}\s*$/, ''));
      return fragmento.replace(nodo, () => `<w:t${atributosDeTexto(nodo)}>${sinLinea}${valor}</w:t>`);
    }
  }
  // Sin línea de relleno (etiqueta limpia terminada en «:», FO-20): el valor
  // se añade en un run propio, separado de la etiqueta por un espacio.
  return fragmento.replace(/<\/w:p>$/, () => `<w:r><w:t xml:space="preserve"> ${escaparXml(valor)}</w:t></w:r></w:p>`);
}

// Sustituye por completo el texto de un párrafo con contenido PRECARGADO
// (candidato «valor» del cuerpo: la coordinadora anterior del acta, impresa
// bajo su rótulo de firma). El primer nodo de texto lleva el dato y el resto
// queda vacío: los runs conservan su formato y la estructura del párrafo.
export function escribirValorDocx(fragmento, valor) {
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  if (!nodos.length) return fragmento;
  let salida = '';
  let finPrevio = 0;
  for (const [i, nodo] of nodos.entries()) {
    const posicion = fragmento.indexOf(nodo, finPrevio);
    if (posicion < 0) break;
    const contenido = i === 0 ? valor : '';
    salida += `${fragmento.slice(finPrevio, posicion)}<w:t${atributosDeTexto(nodo)}>${contenido}</w:t>`;
    finPrevio = posicion + nodo.length;
  }
  return salida + fragmento.slice(finPrevio);
}

/** Reemplaza un marcador de relleno (que puede partirse en varios <w:t>)
 *  conservando el resto de la frase. Los nodos se localizan por POSICIÓN real
 *  en el fragmento con un cursor que avanza, nunca con replace por contenido:
 *  un mismo párrafo puede traer varios <w:t> idénticos (los espacios sueltos
 *  de una frase) y replace() escribiría en el primero que encuentre, comiendo
 *  espacios de palabras anteriores (diagnóstico FO-20, 15-dic). */
export function escribirMarcador(fragmento, patron, valor, posicionObjetivo = null) {
  if (!patron) {
    console.warn('[motor] El párrafo no tiene el marcador indicado; no se escribe.');
    return fragmento;
  }
  const nodos = fragmento.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
  const textos = nodos.map((nodo) => decodificarTexto(nodo));
  const unido = textos.join('');
  // En prosa con varias rayas iguales (mismo patrón repetido) el índice de la
  // ranura manda: se escribe en la ocurrencia que está en esa posición, no en
  // la primera del párrafo (FO-23: cédula, programa y estudiante comparten
  // longitudes de raya y `indexOf` las cruzaba).
  let inicioGlobal;
  if (posicionObjetivo != null && unido.startsWith(patron, posicionObjetivo)) {
    inicioGlobal = posicionObjetivo;
  } else if (posicionObjetivo != null) {
    const desde = unido.indexOf(patron, Math.max(0, posicionObjetivo));
    inicioGlobal = desde !== -1 ? desde : unido.indexOf(patron);
  } else {
    inicioGlobal = unido.indexOf(patron);
  }
  if (inicioGlobal === -1) return fragmento;
  const finGlobal = inicioGlobal + patron.length;

  // Hueco de espacios (el día    del mes): el valor se rodea de espacios para
  // no dejarlo pegado a las palabras de alrededor («el día 15 del»).
  const esHueco = /^[\s\u00A0]+$/.test(patron);
  let escrito = esHueco ? ` ${valor} ` : valor;
  if (!esHueco) {
    // Raya o marcador PEGADO a la palabra vecina («Nombre________,» del acta,
    // «XXXXX» pegado a «Coordinador» en la firma): se separa con un espacio
    // para no escribir «NombreEstudiante» — el <w:br/> o la coma del original
    // ya dan el corte visual tras el valor.
    const antes = inicioGlobal > 0 ? unido[inicioGlobal - 1] : '';
    const despues = finGlobal < unido.length ? unido[finGlobal] : '';
    if (/[\p{L}\p{N}]/u.test(antes) && !escrito.startsWith(' ')) escrito = ` ${escrito}`;
    if (/[\p{L}\p{N}]/u.test(despues) && !escrito.endsWith(' ')) escrito += ' ';
  }

  // Posición real de cada nodo en el fragmento, en orden de aparición.
  let cursor = 0;
  const posiciones = nodos.map((nodo) => {
    const posicion = fragmento.indexOf(nodo, cursor);
    cursor = posicion + nodo.length;
    return posicion;
  });

  // Reconstrucción por tramos: nodos previos tal cual, el tramo del patrón
  // reescrito y la cola del fragmento sin tocar.
  let salida = '';
  let finPrevio = 0;
  let offset = 0;
  let valorEscrito = false;
  for (let i = 0; i < nodos.length && finGlobal > offset; i += 1) {
    const nodoIni = offset;
    const nodoFin = nodoIni + textos[i].length;
    const inicioNodo = posiciones[i];
    const finNodo = inicioNodo + nodos[i].length;

    if (nodoFin <= inicioGlobal) {
      salida += fragmento.slice(finPrevio, finNodo);
      finPrevio = finNodo;
    } else {
      const dentroFin = Math.min(finGlobal, nodoFin) - nodoIni;
      let contenido;
      if (!valorEscrito && inicioGlobal >= nodoIni && inicioGlobal < nodoFin) {
        contenido = escaparXml(textos[i].slice(0, inicioGlobal - nodoIni)) + escrito + escaparXml(textos[i].slice(dentroFin));
        valorEscrito = true;
      } else {
        contenido = escaparXml(textos[i].slice(dentroFin));
      }
      const nuevoNodo = `<w:t${atributosDeTexto(nodos[i])}>${contenido}</w:t>`;
      salida += fragmento.slice(finPrevio, inicioNodo) + nuevoNodo;
      finPrevio = finNodo;
    }
    offset = nodoFin;
  }
  salida += fragmento.slice(finPrevio);
  return salida;
}

// Escribe en un párrafo de pura línea (____), limpiando todos los <w:t>.
export function escribirRaya(fragmento, valor) {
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
export function parsearObjetivoDocx(objetivo) {
  const coincide = objetivo.match(/^([A-Za-z0-9_-]+):(\d+)(?:#(\d+))?$/);
  if (!coincide) return null;
  return { nombre: coincide[1], indice: Number(coincide[2]), numero: Number(coincide[3] || 1) };
}

// Escribe un valor en un párrafo según su clasificación y número de marcador.
export function escribirEnBloque(fragmento, bloque, numero, valor, reemplazar = false, posicionObjetivo = null) {
  const escapado = escaparXml(valor);
  // «reemplazar» (candidatos «valor» y las alternativas impresas de una
  // pregunta de opciones): el párrafo completo se sustituye por el dato —
  // también sobre un marcador, cuya alternativa elegida ES el dato entero.
  if (reemplazar && (bloque.clasificacion === 'texto' || bloque.clasificacion === 'marcador')) {
    return escribirValorDocx(fragmento, escapado);
  }
  if (bloque.clasificacion === 'marcador') {
    return escribirMarcador(fragmento, (bloque.marcadores || [])[numero - 1], escapado, posicionObjetivo);
  }
  // Ranuras de relleno INLINE en prosa (FO-23, acta: «...por un lado
  // ___________, identificad(a) con cédula número _______...» — y el
  // compuesto «___(C.C o T.I). _______», que es UNA ranura): el párrafo es
  // clasificación «texto» y el candidato con id #k apunta a su k-ésima
  // ranura. La enumeración la comparte con el extractor: ranurasInline.
  if (bloque.clasificacion === 'texto') {
    const ranuras = ranurasInline(bloque.texto);
    const ranura = ranuras[numero - 1];
    if (ranura) return escribirMarcador(fragmento, ranura.patron, escapado, posicionObjetivo ?? ranura.inicio);
  }
  if (bloque.clasificacion === 'linea') return escribirLinea(fragmento, escapado);
  if (bloque.clasificacion === 'raya') return escribirRaya(fragmento, escapado);
  return escribirEnParrafo(fragmento, escapado);
}
