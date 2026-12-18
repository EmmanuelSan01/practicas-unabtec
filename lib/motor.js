import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { enumerarParrafos, rutasDocx, listarHojas, filaDe, columnaDe, textosCompartidos, textoDeCelda, ranurasInline } from './extractor.js';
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
  return ruta.split('.').reduce((obj, clave) => {
    if (obj == null) return undefined;
    // Índices de arreglo con guarda explícita: una ruta indexada fuera de
    // rango (periodos sin dato en la vinculación) resuelve a undefined y la
    // fila queda en blanco con aviso, sin exponer propiedades del arreglo
    // («length», «map»…) como si fueran datos.
    if (Array.isArray(obj)) {
      const indice = Number(clave);
      if (!Number.isInteger(indice) || indice < 0 || indice >= obj.length) return undefined;
      return obj[indice];
    }
    return obj[clave];
  }, datos);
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

/** Equivalencia numérica de un ordinal del contrato con el literal de una
 *  lista: «Tercero» ↔ «III», «Segundo» ↔ «2», etc. El semestre de FO-24 se
 *  elige de una lista en números romanos (I..VII) y el contrato lo expresa en
 *  palabras («Segundo»); ambas formas son el mismo valor. */
const ORDINALES_NUMERO = {
  primero: 1, primer: 1, segundo: 2, tercero: 3, tercer: 3, cuarto: 4,
  quinto: 5, sexto: 6, septimo: 7, octavo: 8, noveno: 9, decimo: 10,
};
const ROMANOS_NUMERO = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
};

function numeroDeOrdinal(texto) {
  const normalizado = normalizarComparacion(texto);
  if (/^\d+$/.test(normalizado)) return Number(normalizado);
  if (Object.prototype.hasOwnProperty.call(ORDINALES_NUMERO, normalizado)) return ORDINALES_NUMERO[normalizado];
  if (Object.prototype.hasOwnProperty.call(ROMANOS_NUMERO, normalizado)) return ROMANOS_NUMERO[normalizado];
  return null;
}

/** Opción de una lista desplegable que corresponde al valor del dato: primero
 *  igualdad normalizada, luego equivalencia ordinal/romana y, si no, contención
 *  unívoca de palabras (el valor «Tecnología en Desarrollo de Software» casa
 *  con la opción «… Dual»). Sin coincidencia o con más de una candidata, null:
 *  regla 3 del análisis — nunca se escoge una opción arbitraria. */
function opcionQueCoincide(valor, opciones) {
  const objetivo = normalizarComparacion(valor);
  const exacta = opciones.find((opcion) => normalizarComparacion(opcion) === objetivo);
  if (exacta) return exacta;

  const numeroObjetivo = numeroDeOrdinal(valor);
  if (numeroObjetivo !== null) {
    const equivalentes = opciones.filter((opcion) => numeroDeOrdinal(opcion) === numeroObjetivo);
    if (equivalentes.length === 1) return equivalentes[0];
  }

  const palabras = (texto) => normalizarComparacion(texto)
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const delValor = palabras(valor);
  if (!delValor.length) return null;
  const contenidas = opciones.filter((opcion) => {
    const deLaOpcion = palabras(opcion);
    return delValor.every((palabra) => deLaOpcion.includes(palabra));
  });
  return contenidas.length === 1 ? contenidas[0] : null;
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
    case 'x_arriba':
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
  // Sin línea de relleno (etiqueta limpia terminada en «:», FO-20): el valor
  // se añade en un run propio, separado de la etiqueta por un espacio.
  return fragmento.replace(/<\/w:p>$/, () => `<w:r><w:t xml:space="preserve"> ${escaparXml(valor)}</w:t></w:r></w:p>`);
}

// Sustituye por completo el texto de un párrafo con contenido PRECARGADO
// (candidato «valor» del cuerpo: la coordinadora anterior del acta, impresa
// bajo su rótulo de firma). El primer nodo de texto lleva el dato y el resto
// queda vacío: los runs conservan su formato y la estructura del párrafo.
function escribirValorDocx(fragmento, valor) {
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
function escribirMarcador(fragmento, patron, valor, posicionObjetivo = null) {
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
function escribirEnBloque(fragmento, bloque, numero, valor, reemplazar = false, posicionObjetivo = null) {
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
      alternativaCondicional: escritura.alternativaCondicional || false,
      reemplazar: escritura.reemplazar || false,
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
      // En prosa con ranuras inline (clasificación «texto») se escribe de
      // DERECHA a IZQUIERDA con la posición original de cada ranura: así las
      // sustituciones de la derecha no mueven el índice de las de la
      // izquierda y dos rayas del mismo largo no se pisan.
      const ranurasParrafo = bloque.clasificacion === 'texto' ? ranurasInline(bloque.texto) : [];
      const items = [...porIndice.get(indice)].sort((a, b) => {
        if (bloque.clasificacion !== 'texto') return 0;
        const ranuraA = ranurasParrafo[a.numero - 1];
        const ranuraB = ranurasParrafo[b.numero - 1];
        return (ranuraB?.inicio ?? -1) - (ranuraA?.inicio ?? -1);
      });
      let fragmento = xml.slice(bloque.inicio, bloque.fin);
      let escritosParrafo = 0;
      for (const item of items) {
        // Casilla condicional: se marca con X solo cuando el valor del campo
        // corresponde al tipo impreso junto a la casilla, del lado que indica
        // la transformación («x»: a la derecha; «x_izquierda»: a la izquierda;
        // «x_arriba»: al rótulo de la columna, en rejillas de verificación
        // SÍ/NO). La alternativa condicional conserva la opción impresa que
        // coincide con el dato y vacía las demás (FO-22, pago de la ARL).
        if (item.casillaCondicional) {
          let etiqueta = '';
          if (bloque.enCelda) {
            if (item.entrada.transformacion === 'x_arriba') {
              // Rejillas de verificación: el rótulo de la columna («SÍ»/«NO»)
              // puede estar varias filas arriba — entre la cabecera y la fila
              // de la pregunta hay filas de espaciado vacías (FO-22: la
              // cabecera en f18 y la fila de la capacitación en f26). Se
              // camina hacia arriba hasta el primer texto de la columna.
              for (let fila = bloque.fila - 1; fila >= 0 && bloque.fila - fila <= 10; fila -= 1) {
                const texto = textosCelda.get(`${bloque.tabla}:${fila}:${bloque.celda}`) || '';
                if (texto.trim()) {
                  etiqueta = texto;
                  break;
                }
              }
            } else {
              const desplazamiento = item.entrada.transformacion === 'x_izquierda' ? -1 : 1;
              etiqueta = textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda + desplazamiento}`) || '';
            }
          }
          if (!coincideCasilla(item.valor, etiqueta)) {
            console.log(`[motor] '${item.entrada.objetivo}' no corresponde al valor '${item.valor}'; la casilla no se marca.`);
            continue;
          }
          item.valor = 'X';
        } else if (item.alternativaCondicional) {
          // El texto impreso del propio párrafo decide: si la alternativa
          // coincide con el dato, el párrafo entero pasa a ser el dato; si
          // no, se vacía — el documento no muestra opciones que no
          // correspondan a la información registrada.
          const impreso = bloque.clasificacion === 'marcador'
            ? bloque.texto.replace((bloque.marcadores || [])[item.numero - 1] || '', ' ')
            : bloque.texto;
          if (coincideCasilla(item.valor, impreso)) {
            item.reemplazar = true;
          } else {
            console.log(`[motor] '${item.entrada.objetivo}' no corresponde al valor '${item.valor}'; la alternativa impresa se retira.`);
            item.valor = '';
            item.reemplazar = true;
          }
        }
        const posicionObjetivo = bloque.clasificacion === 'texto'
          ? (ranurasParrafo[item.numero - 1]?.inicio ?? null)
          : null;
        // «desplegable» sobre un marcador de prosa (p. ej. el control de
        // «tipo de documento» dentro del párrafo de presentación de FO-37)
        // reemplaza SOLO el hueco del marcador: «reemplazar» aquí significaría
        // sustituir el párrafo completo y borrar toda la prosa que lo rodea.
        const reemplazar = item.reemplazar
          && !(item.entrada.transformacion === 'desplegable' && bloque.clasificacion === 'marcador');
        fragmento = escribirEnBloque(fragmento, bloque, item.numero, item.valor, reemplazar, posicionObjetivo);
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
// el estilo y sin tocar celdas con fórmula. En modo «reemplazar» (candidatos
// «valor» con contenido precargado, p. ej. el programa de FO-24/FO-29) el
// contenido existente se cambia por el dato, no se le añade.
function escribirCelda(xml, ref, valor, esNumero, compartidos, reemplazar) {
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
  for (const { entrada, valor, reemplazar } of aplicables) {
    // El id de un área combinada es su rango; se escribe en el ancla (primera celda).
    const coincide = entrada.objetivo.match(/^hoja(\d+)!([A-Z]+[0-9]+)(?::[A-Z]+[0-9]+)?$/);
    if (!coincide) {
      console.warn(`[motor] Objetivo xlsx no reconocido: '${entrada.objetivo}'.`);
      continue;
    }
    const indice = Number(coincide[1]);
    if (!porHoja.has(indice)) porHoja.set(indice, []);
    porHoja.get(indice).push({ ref: coincide[2], valor, reemplazar: reemplazar || false, esNumero: entrada.transformacion === 'numero' });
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
        xml = escribirCelda(xml, item.ref, item.valor, item.esNumero, compartidos, item.reemplazar);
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
    if ((entrada.transformacion === 'x' || entrada.transformacion === 'x_izquierda' || entrada.transformacion === 'x_arriba') && typeof crudo !== 'boolean') {
      escrituras.push({ entrada, valor: String(crudo), casillaCondicional: true });
      continue;
    }

    // «alternativa»: alternativas IMPRESAS de una pregunta de opciones (la
    // celda de «¿Quién asume el pago de la ARL?» del FO-22 imprime las tres y
    // deja la elegible como placeholder): cuál conservar depende del texto
    // impreso en el propio documento, así que la escritura viaja pendiente y
    // el escritor la resuelve comparando cada párrafo con el dato.
    if (entrada.transformacion === 'alternativa') {
      escrituras.push({ entrada, valor: String(crudo), alternativaCondicional: true });
      continue;
    }

    // «desplegable» (regla 3): el dato se escribe SOLO si casa con una opción
    // de la lista del formato; si nada casa (o dos opciones ambigüas), la
    // celda se deja tal cual. Sin lista resolvible (INDIRECT/#REF! rotos) el
    // valor se escribe tal cual: los catálogos de la aplicación ya usan los
    // literales exactos del formato. Siempre reemplaza el contenido actual.
    if (entrada.transformacion === 'desplegable') {
      if (Array.isArray(entrada.opciones) && entrada.opciones.length) {
        // Rutas codificadas (tipo de documento, nivel de riesgo): el dato
        // viaja como código y la comparación se hace contra su ETIQUETA de
        // catálogo, que es la que la lista del formato nombra.
        const etiqueta = (CATALOGOS_POR_RUTA[entrada.ruta] || {})[crudo] ?? crudo;
        const opcion = opcionQueCoincide(etiqueta, entrada.opciones) || opcionQueCoincide(crudo, entrada.opciones);
        if (!opcion) {
          console.warn(`[motor] '${entrada.objetivo}': el dato no casa con ninguna opción de la lista; se deja sin seleccionar.`);
          continue;
        }
        escrituras.push({ entrada, valor: String(opcion), reemplazar: true });
      } else {
        escrituras.push({ entrada, valor: String(crudo), reemplazar: true });
      }
      continue;
    }

    // «reemplazar»: candidatos «valor» con contenido precargado (el programa
    // de FO-24/FO-29); el texto existente se cambia por el dato.
    if (entrada.transformacion === 'reemplazar') {
      escrituras.push({ entrada, valor: String(crudo), reemplazar: true });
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
