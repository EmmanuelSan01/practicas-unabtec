import { unzipSync, strFromU8 } from 'fflate';

/**
 * Walker compartido de OOXML: extrae una representación ligera y ordenada de
 * los espacios diligenciables de una plantilla. El motor usa exactamente las
 * mismas enumeraciones para escribir por índice, así el id que ve la IA es la
 * posición real donde se escribe el valor.
 */

// Decodifica las entidades XML básicas de un fragmento de texto.
function decodificarXml(texto) {
  return texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Patrones de marcador de relleno: prompts de controles de contenido de
 *  Word, cadenas de X, tokens DD/MMMM/AAAA/nn y frases guía de los formatos. */
const PATRONES_MARCADOR = [
  /Haga clic[^.]{0,80}\.?\s*/,
  /Elija un elemento\.?\s*/,
  /Detallar[^.]{0,80}\.?\s*/,
  /\(\d{2},\d\)/,
  /(?:\b(?:X{2,}|MMMM|AAAA|DD|MM|nn|semestre)\b)(?:\s+(?:de\s+)?\b(?:X{2,}|MMMM|AAAA|DD|MM|nn)\b)*/,
  /número de (\S+) \1/,
  /Nombre del estudiante/,
  /Nombre de la facultad/,
  /Escenario de formación/,
  /Escenario de práctica/,
  /Lugar de expedición del documento/,
  /Número de documento/,
  /tipo de documento/,
  /Número SNIES/,
];

// Devuelve el primer marcador de relleno del texto, o null si no tiene.
function detectarMarcador(texto) {
  for (const patron of PATRONES_MARCADOR) {
    const encontrado = texto.match(patron);
    if (encontrado) return encontrado[0].trim();
  }
  return null;
}

// Todos los marcadores de relleno de un texto, sin repetidos, en orden.
function encontrarMarcadores(texto) {
  const encontrados = [];
  for (const patron of PATRONES_MARCADOR) {
    const patronGlobal = patron.flags.includes('g') ? patron : new RegExp(patron.source, `${patron.flags}g`);
    for (const coincidencia of texto.matchAll(patronGlobal)) {
      const marcador = coincidencia[0].trim();
      if (marcador && !encontrados.includes(marcador)) encontrados.push(marcador);
    }
  }
  return encontrados;
}

// Clasifica el texto de un párrafo: vacío, línea de relleno, marcador o contenido.
function clasificarTexto(texto) {
  const compacto = texto.replace(/\u00A0/g, ' ').trim();
  if (compacto === '') return 'vacio';
  if (/^[\s_.·•\-–—]+$/.test(compacto)) return 'raya';
  if (detectarMarcador(texto)) return 'marcador';
  if (/[_·•\-–—]{3,}\s*$/.test(compacto)) return 'linea';
  return 'texto';
}

/** Concatena el texto de los nodos de texto de un fragmento: `<w:t>` en
 *  .docx y `<t>` en .xlsx (el prefijo w: es exclusivo de Word). */
function textoDeNodos(fragmento, prefijo = 'w:t') {
  const regex = new RegExp(`<${prefijo}(?:\\s[^>]*)?>[\\s\\S]*?</${prefijo}>`, 'g');
  const textos = fragmento.match(regex) || [];
  return decodificarXml(textos.map((t) => t.replace(/<\/?[^>]+>/g, '')).join(''));
}

/**
 * Detecta si una celda es continuación vertical de una combinación (vMerge
 * sin restart): sus párrafos no son diligenciables porque el área visible
 * pertenece a la celda ancla.
 */
function celdaEsContinua(xml, inicioTc) {
  const ventana = xml.slice(inicioTc, inicioTc + 2000);
  const limite = ventana.search(/<w:p\b|<\/w:tc>/);
  const zona = ventana.slice(0, limite === -1 ? ventana.length : limite);
  const vMerge = zona.match(/<w:vMerge\b[^>]*(?:\/>|>)/);
  if (!vMerge) return false;
  return !/w:val\s*=\s*["']restart["']/.test(vMerge[0]);
}

/**
 * Enumera en orden de documento cada párrafo de un XML de Word, con su texto,
 * clasificación, marcadores de relleno, títulos internos de los controles de
 * contenido (alias del SDT), posición de tabla/fila/celda y los offsets exactos
 * del fragmento bruto (para reescribirlo sin reinterpretarlo).
 * @param {string} xml - Contenido de word/document.xml (o header/footer).
 * @returns {Array<{ inicio: number, fin: number, texto: string, clasificacion: string, marcadores: string[] | null, alias: string[], enCelda: boolean, tabla: number, fila: number, celda: number, celdaContinua: boolean }>}
 */
export function enumerarParrafos(xml) {
  const regexEstructura = /<w:tbl\b[^>]*?>|<\/w:tbl>|<w:tr\b[^>]*?>|<\/w:tr>|<w:tc\b[^>]*?>|<\/w:tc>|<w:p\b[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g;
  const bloques = [];
  const pilaTablas = [];
  let contadorTablas = 0;
  let coincidencia;

  while ((coincidencia = regexEstructura.exec(xml)) !== null) {
    const token = coincidencia[0];

    if (token.startsWith('<w:p')) {
      const nivel = pilaTablas.length ? pilaTablas[pilaTablas.length - 1] : null;
      const texto = textoDeNodos(token);
      const clasificacion = clasificarTexto(texto);
      bloques.push({
        inicio: coincidencia.index,
        fin: coincidencia.index + token.length,
        texto,
        clasificacion,
        marcadores: clasificacion === 'marcador' ? encontrarMarcadores(texto) : null,
        // Título interno de cada control de contenido (alias del SDT): la
        // etiqueta más fiable de la ranura, p. ej. «Razón social del escenario».
        controles: (token.match(/<w:sdt\b/g) || []).length,
        alias: [...token.matchAll(/<w:alias w:val="([^"]*)"/g)].map((coincide) => coincide[1]),
        enCelda: Boolean(nivel),
        tabla: nivel ? nivel.id : -1,
        fila: nivel ? nivel.fila : -1,
        celda: nivel ? nivel.celda : -1,
        celdaContinua: Boolean(nivel && nivel.continua),
      });
      continue;
    }

    if (token.startsWith('<w:tbl')) {
      contadorTablas += 1;
      pilaTablas.push({ id: contadorTablas, fila: -1, celda: -1, continua: false });
    } else if (token.startsWith('</w:tbl')) {
      pilaTablas.pop();
    } else if (token.startsWith('<w:tr')) {
      const nivel = pilaTablas[pilaTablas.length - 1];
      if (nivel) {
        nivel.fila += 1;
        nivel.celda = -1;
      }
    } else if (token.startsWith('<w:tc')) {
      const nivel = pilaTablas[pilaTablas.length - 1];
      if (nivel) {
        nivel.celda += 1;
        nivel.continua = celdaEsContinua(xml, coincidencia.index);
      }
    }
  }

  return bloques;
}

// Rutas XML de un .docx con espacios diligenciables (cuerpo, encabezados y pies).
export function rutasDocx(archivosZip) {
  const rutas = [];
  for (const nombre of Object.keys(archivosZip)) {
    const coincide = nombre.match(/^word\/(document|header\d*|footer\d*)\.xml$/);
    if (coincide) rutas.push({ nombre: coincide[1], ruta: nombre });
  }
  rutas.sort((a, b) =>
    a.nombre === 'document' ? -1 : b.nombre === 'document' ? 1 : a.nombre.localeCompare(b.nombre)
  );
  return rutas;
}

// ¿El texto parece una etiqueta (corto y sin puntuación de cierre de frase)?
function esEtiqueta(texto) {
  const compacto = texto.trim();
  return compacto.length > 0 && compacto.length <= 60 && !/[.;,…]\s*$/.test(compacto);
}

// ¿El párrafo vacío tiene un vecino vacío en el cuerpo? Indica espaciado.
function vecinoVacio(bloques, indice) {
  const previo = bloques[indice - 1];
  const siguiente = bloques[indice + 1];
  return (
    (Boolean(previo) && !previo.enCelda && previo.clasificacion === 'vacio') ||
    (Boolean(siguiente) && !siguiente.enCelda && siguiente.clasificacion === 'vacio')
  );
}

// Fragmento de texto alrededor de un patrón (±60 caracteres): da contexto sin repetir párrafos kilométricos.
function ventanaDe(texto, patron) {
  const posicion = texto.indexOf(patron);
  if (posicion < 0) return texto;
  const inicio = Math.max(0, posicion - 60);
  const fin = Math.min(texto.length, posicion + patron.length + 60);
  return `${inicio > 0 ? '…' : ''}${texto.slice(inicio, fin)}${fin < texto.length ? '…' : ''}`;
}

// Estructura de un .docx: párrafos clasificados y candidatos diligenciables.
function estructuraDocx(archivosZip, rutas) {
  const archivos = [];
  const candidatos = [];

  for (const { nombre, ruta } of rutas) {
    const xml = strFromU8(archivosZip[ruta]);
    const bloques = enumerarParrafos(xml);

    // Texto acumulado por celda, para dar contexto a los espacios vacíos.
    const textosCelda = new Map();
    for (const bloque of bloques) {
      if (!bloque.enCelda || !bloque.texto) continue;
      const clave = `${bloque.tabla}:${bloque.fila}:${bloque.celda}`;
      const previo = textosCelda.get(clave) || '';
      textosCelda.set(clave, previo ? `${previo} ${bloque.texto}` : bloque.texto);
    }

    // Filas que ya tienen una ranura con marcador: sus celdas vacías son espaciado.
    const filasConMarcador = new Set();
    for (const bloque of bloques) {
      if (bloque.enCelda && bloque.clasificacion === 'marcador') {
        filasConMarcador.add(`${bloque.tabla}:${bloque.fila}`);
      }
    }

    let anterior = '';
    for (const [indice, bloque] of bloques.entries()) {
      if (bloque.clasificacion === 'texto') {
        // El contexto de los párrafos del cuerpo no debe mezclarse con texto de tablas.
        if (!bloque.enCelda) anterior = bloque.texto;
        continue;
      }
      if (bloque.celdaContinua) continue;

      // Celda vacía en una fila que ya tiene marcador: espaciado, no ranura.
      if (bloque.clasificacion === 'vacio' && bloque.enCelda && filasConMarcador.has(`${bloque.tabla}:${bloque.fila}`)) {
        continue;
      }

      // Párrafo vacío del cuerpo: solo es ranura si sigue a una etiqueta y no
      // forma parte de una serie de vacíos (separadores entre párrafos).
      if (bloque.clasificacion === 'vacio' && !bloque.enCelda) {
        if (!esEtiqueta(anterior) || vecinoVacio(bloques, indice)) continue;
      }

      const contexto = bloque.enCelda
        ? {
          izquierda: textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda - 1}`) || '',
          // Texto de la celda a la derecha: identifica las casillas de selección,
          // que traen el valor impreso (p. ej. el tipo de vinculación) a su derecha.
          derecha: textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda + 1}`) || '',
          arriba: textosCelda.get(`${bloque.tabla}:${bloque.fila - 1}:${bloque.celda}`) || '',
        }
        : { anterior };
      // El título interno del control de Word nombra la ranura — pero solo
      // cuando el párrafo tiene un único control: con varios, la lista
      // completa confunde más de lo que aclara (párrafo 8 de FO-37).
      if (bloque.controles === 1 && bloque.alias && bloque.alias.length === 1 && bloque.alias[0]) {
        contexto.alias = bloque.alias[0];
      }

      const ubicacionCelda = bloque.enCelda
        ? { tabla: bloque.tabla, fila: bloque.fila, celda: bloque.celda }
        : {};

      // Un párrafo con marcadores aporta un candidato por patrón de relleno
      // (documento:8#1, documento:8#2…); el resto aporta un candidato único.
      if (bloque.clasificacion === 'marcador') {
        for (const [posicion, patron] of bloque.marcadores.entries()) {
          candidatos.push({
            id: `${nombre}:${indice}#${posicion + 1}`,
            tipo: 'marcador',
            texto: ventanaDe(bloque.texto, patron),
            patron,
            contexto,
            ...ubicacionCelda,
          });
        }
        continue;
      }

      candidatos.push({
        id: `${nombre}:${indice}`,
        tipo: bloque.enCelda && bloque.clasificacion === 'vacio' ? 'celda' : bloque.clasificacion,
        texto: bloque.texto,
        contexto,
        ...ubicacionCelda,
      });
    }
    archivos.push({ nombre, total: bloques.length });
  }

  return { archivos, candidatos };
}

// Número de columna (1-based) de una referencia tipo B4.
export function columnaDe(ref) {
  const letras = ref.match(/^[A-Z]+/)[0];
  let numero = 0;
  for (const letra of letras) numero = numero * 26 + (letra.charCodeAt(0) - 64);
  return numero;
}

// Número de fila (1-based) de una referencia tipo B4.
export function filaDe(ref) {
  return Number(ref.match(/\d+$/)[0]);
}

// Construye una referencia tipo B4 a partir de fila y columna (1-based).
export function refDe(fila, columna) {
  let letras = '';
  let resto = columna;
  while (resto > 0) {
    const digito = (resto - 1) % 26;
    letras = String.fromCharCode(65 + digito) + letras;
    resto = Math.floor((resto - 1) / 26);
  }
  return `${letras}${fila}`;
}

// Enumera las hojas de un libro con su nombre, ruta XML y estado oculto.
export function listarHojas(archivosZip) {
  const hojas = [];
  const workbook = strFromU8(archivosZip['xl/workbook.xml'] || new Uint8Array());
  for (const hoja of workbook.matchAll(/<sheet\b[^>]*\/?>/g)) {
    hojas.push({
      nombre: (hoja[0].match(/\bname="([^"]*)"/) || [])[1] || '',
      rid: (hoja[0].match(/\br:id="([^"]*)"/) || [])[1] || '',
      oculta: /\bstate="(?:hidden|veryHidden)"/.test(hoja[0]),
    });
  }

  const porRid = new Map();
  const rels = strFromU8(archivosZip['xl/_rels/workbook.xml.rels'] || new Uint8Array());
  for (const relacion of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = (relacion[0].match(/\bId="([^"]*)"/) || [])[1];
    const destino = (relacion[0].match(/\bTarget="([^"]*)"/) || [])[1];
    if (!id || !destino) continue;
    let ruta = destino.replace(/^\//, '');
    if (!ruta.startsWith('xl/')) ruta = `xl/${ruta}`;
    porRid.set(id, ruta);
  }

  return hojas.map((hoja) => ({ nombre: hoja.nombre, archivo: porRid.get(hoja.rid) || null, oculta: hoja.oculta }));
}

// Textos compartidos de un libro (xl/sharedStrings.xml).
export function textosCompartidos(archivosZip) {
  const contenido = archivosZip['xl/sharedStrings.xml'];
  if (!contenido) return [];
  const xml = strFromU8(contenido);
  return [...xml.matchAll(/<si>[\s\S]*?<\/si>/g)].map((si) => textoDeNodos(si[0], 't'));
}

// Texto visible de una celda; null si no tiene valor (celda vacía).
export function textoDeCelda(celda, compartidos) {
  const tipo = (celda.match(/\bt="([^"]+)"/) || [])[1];
  if (tipo === 'inlineStr') return textoDeNodos(celda, 't');
  const valor = (celda.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/) || [])[1];
  if (valor === undefined) return null;
  if (tipo === 's') return compartidos[Number(valor)] ?? '';
  return decodificarXml(valor);
}

// Fusiones de una hoja: refs de continuación (no diligenciables) y rango por ancla.
function fusionesDeHoja(xml) {
  const continuas = new Set();
  const porAncla = new Map();
  for (const fusion of xml.matchAll(/<mergeCell\b[^>]*>/g)) {
    const rango = (fusion[0].match(/\bref="([A-Z]+[0-9]+:[A-Z]+[0-9]+)"/) || [])[1];
    if (!rango) continue;
    const [ancla, fin] = rango.split(':');
    porAncla.set(ancla, rango);
    for (let fila = filaDe(ancla); fila <= filaDe(fin); fila += 1) {
      for (let columna = columnaDe(ancla); columna <= columnaDe(fin); columna += 1) {
        const ref = refDe(fila, columna);
        if (ref !== ancla) continuas.add(ref);
      }
    }
  }
  return { continuas, porAncla };
}

// Texto del primer vecino con valor a la izquierda (máximo 4 columnas).
function vecinoIzquierda(conTexto, ref) {
  const fila = filaDe(ref);
  for (let col = columnaDe(ref) - 1; col >= columnaDe(ref) - 4 && col >= 1; col -= 1) {
    const texto = conTexto.get(refDe(fila, col));
    if (texto) return texto;
  }
  return '';
}

// Texto del primer vecino con valor arriba (máximo 4 filas).
function vecinoArriba(conTexto, ref) {
  const col = columnaDe(ref);
  for (let fila = filaDe(ref) - 1; fila >= filaDe(ref) - 4 && fila >= 1; fila -= 1) {
    const texto = conTexto.get(refDe(fila, col));
    if (texto) return texto;
  }
  return '';
}

// Etiquetas de la misma columna en un rango de ±6 filas: identifican el bloque.
function textoColumna(porColumna, ref) {
  const items = porColumna.get(columnaDe(ref));
  if (!items) return '';
  const fila = filaDe(ref);
  return items
    .filter((item) => Math.abs(item.fila - fila) <= 6)
    .sort((a, b) => a.fila - b.fila)
    .map((item) => item.texto)
    .join(' | ');
}

// Un contexto con letras: sin etiquetas cercanas, la celda es margen decorativo.
function tieneEtiquetas(contexto) {
  return /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}/.test(`${contexto.izquierda} ${contexto.arriba} ${contexto.columna}`);
}

// Estructura de un .xlsx: hojas, celdas con texto, celdas vacías candidatas
// y etiquetas con espacio de relleno en la misma celda («AM:    »).
function estructuraXlsx(archivosZip) {
  const hojas = [];
  const candidatos = [];
  const compartidos = textosCompartidos(archivosZip);

  for (const [indice, hoja] of listarHojas(archivosZip).entries()) {
    // Las hojas ocultas no son parte del formulario visible: se ignoran.
    if (!hoja.archivo || hoja.oculta || !archivosZip[hoja.archivo]) continue;
    const xml = strFromU8(archivosZip[hoja.archivo]);

    const conTexto = new Map();
    const porColumna = new Map();
    const vacias = [];
    const lineas = [];
    for (const celdaCoincide of xml.matchAll(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) {
      const celda = celdaCoincide[0];
      const ref = (celda.match(/\br="([A-Z]+[0-9]+)"/) || [])[1];
      // Las celdas con fórmula nunca se sobrescriben.
      if (!ref || /<f[\s>]/.test(celda)) continue;
      const texto = textoDeCelda(celda, compartidos);
      if (texto !== null && texto.trim()) {
        conTexto.set(ref, texto);
        const col = columnaDe(ref);
        if (!porColumna.has(col)) porColumna.set(col, []);
        porColumna.get(col).push({ fila: filaDe(ref), texto });
        if (/^(.{0,60}[:：])\s{2,}$/.test(texto)) lineas.push({ ref, texto });
      } else if (texto === null) {
        vacias.push(ref);
      }
    }

    const { continuas, porAncla } = fusionesDeHoja(xml);
    const contextoDe = (ref) => ({
      izquierda: vecinoIzquierda(conTexto, ref),
      arriba: vecinoArriba(conTexto, ref),
      columna: textoColumna(porColumna, ref),
    });

    // El id de un área combinada es su rango (hoja0!B13:C13): es lo que el
    // modelo devuelve de forma natural y el motor escribe en el ancla.
    for (const ref of vacias) {
      if (continuas.has(ref)) continue;
      const contexto = contextoDe(ref);
      if (!tieneEtiquetas(contexto)) continue;
      const id = porAncla.has(ref) ? `hoja${indice}!${porAncla.get(ref)}` : `hoja${indice}!${ref}`;
      candidatos.push({ id, tipo: 'celda', texto: '', contexto });
    }
    for (const { ref, texto } of lineas) {
      candidatos.push({ id: `hoja${indice}!${ref}`, tipo: 'linea', texto, contexto: contextoDe(ref) });
    }
    hojas.push({ nombre: hoja.nombre, conTexto: conTexto.size, vacias: vacias.length, lineas: lineas.length });
  }

  return { hojas, candidatos };
}

/**
 * Extrae los candidatos diligenciables de una plantilla.
 * @param {Buffer} buffer - Bytes de la plantilla .docx o .xlsx.
 * @param {string} extension - '.docx' o '.xlsx'.
 * @returns {{ tipo: string, candidatos: Array<{ id: string, tipo: string, texto: string, contexto: object }>, resumen: string }}
 */
export function extraerEstructura(buffer, extension) {
  const archivosZip = unzipSync(new Uint8Array(buffer));

  if (extension === '.docx') {
    const rutas = rutasDocx(archivosZip);
    const { archivos, candidatos } = estructuraDocx(archivosZip, rutas);
    const total = archivos.reduce((suma, archivo) => suma + archivo.total, 0);
    return {
      tipo: 'docx',
      candidatos,
      resumen: `docx: ${archivos.length} archivos, ${total} párrafos, ${candidatos.length} espacios diligenciables.`,
    };
  }

  if (extension === '.xlsx') {
    const { hojas, candidatos } = estructuraXlsx(archivosZip);
    return {
      tipo: 'xlsx',
      candidatos,
      resumen: `xlsx: ${hojas.length} hojas, ${candidatos.length} celdas diligenciables.`,
    };
  }

  const error = new Error(`Extensión no soportada para extracción: ${extension}`);
  error.estado = 415;
  throw error;
}
