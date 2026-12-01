import { unzipSync, strFromU8 } from 'fflate';

/**
 * Walker compartido de OOXML: extrae una representación ligera y ordenada de
 * los espacios diligenciables de una plantilla. El motor usa exactamente las
 * mismas enumeraciones para escribir por índice, así el id que ve la IA es la
 * posición real donde se escribe el valor.
 */

/** Decodifica las entidades XML básicas de un fragmento de texto. */
function decodificarXml(texto) {
  return texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Clasifica el texto de un párrafo: vacío, línea de relleno o contenido. */
function clasificarTexto(texto) {
  const compacto = texto.replace(/\u00A0/g, ' ').trim();
  if (compacto === '') return 'vacio';
  if (/^[\s_.·•\-–—]+$/.test(compacto)) return 'raya';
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
 * clasificación, posición de tabla/fila/celda y los offsets exactos del
 * fragmento bruto (para reescribirlo sin reinterpretarlo).
 * @param {string} xml - Contenido de word/document.xml (o header/footer).
 * @returns {Array<{ inicio: number, fin: number, texto: string, clasificacion: string, enCelda: boolean, nivelTabla: number, fila: number, celda: number, celdaContinua: boolean }>}
 */
export function enumerarParrafos(xml) {
  const regexEstructura =
    /<w:tbl\b[^>]*>|<\/w:tbl>|<w:tr\b[^>]*>|<\/w:tr>|<w:tc\b[^>]*>|<\/w:tc>|<w:p\b[^>]*(?:\/>|>[\s\S]*?<\/w:p>)/g;
  const bloques = [];
  const pilaTablas = [];
  let coincidencia;

  while ((coincidencia = regexEstructura.exec(xml)) !== null) {
    const token = coincidencia[0];

    if (token.startsWith('<w:p')) {
      const nivel = pilaTablas.length ? pilaTablas[pilaTablas.length - 1] : null;
      const texto = textoDeNodos(token);
      bloques.push({
        inicio: coincidencia.index,
        fin: coincidencia.index + token.length,
        texto,
        clasificacion: clasificarTexto(texto),
        enCelda: Boolean(nivel),
        nivelTabla: pilaTablas.length - 1,
        fila: nivel ? nivel.fila : -1,
        celda: nivel ? nivel.celda : -1,
        celdaContinua: Boolean(nivel && nivel.continua),
      });
      continue;
    }

    if (token.startsWith('<w:tbl')) {
      pilaTablas.push({ fila: -1, celda: -1, continua: false });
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

/** Rutas XML de un .docx con espacios diligenciables (cuerpo, encabezados y pies). */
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

/** Estructura de un .docx: párrafos clasificados y candidatos diligenciables. */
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
      const clave = `${bloque.nivelTabla}:${bloque.fila}:${bloque.celda}`;
      const previo = textosCelda.get(clave) || '';
      textosCelda.set(clave, previo ? `${previo} ${bloque.texto}` : bloque.texto);
    }

    let anterior = '';
    for (const [indice, bloque] of bloques.entries()) {
      if (bloque.clasificacion === 'texto') {
        anterior = bloque.texto;
        continue;
      }
      if (bloque.celdaContinua) continue;

      const contexto = bloque.enCelda
        ? {
            izquierda: textosCelda.get(`${bloque.nivelTabla}:${bloque.fila}:${bloque.celda - 1}`) || '',
            arriba: textosCelda.get(`${bloque.nivelTabla}:${bloque.fila - 1}:${bloque.celda}`) || '',
          }
        : { anterior };

      candidatos.push({
        id: `${nombre}:${indice}`,
        tipo: bloque.enCelda ? 'celda' : bloque.clasificacion,
        texto: bloque.texto,
        contexto,
      });
    }
    archivos.push({ nombre, total: bloques.length });
  }

  return { archivos, candidatos };
}

/** Número de columna (1-based) de una referencia tipo B4. */
export function columnaDe(ref) {
  const letras = ref.match(/^[A-Z]+/)[0];
  let numero = 0;
  for (const letra of letras) numero = numero * 26 + (letra.charCodeAt(0) - 64);
  return numero;
}

/** Número de fila (1-based) de una referencia tipo B4. */
export function filaDe(ref) {
  return Number(ref.match(/\d+$/)[0]);
}

/** Construye una referencia tipo B4 a partir de fila y columna (1-based). */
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

/** Enumera las hojas de un libro con su nombre y ruta XML dentro del zip. */
export function listarHojas(archivosZip) {
  const hojas = [];
  const workbook = strFromU8(archivosZip['xl/workbook.xml'] || new Uint8Array());
  for (const hoja of workbook.matchAll(/<sheet\b[^>]*\/?>/g)) {
    hojas.push({
      nombre: (hoja[0].match(/\bname="([^"]*)"/) || [])[1] || '',
      rid: (hoja[0].match(/\br:id="([^"]*)"/) || [])[1] || '',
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

  return hojas.map((hoja) => ({ nombre: hoja.nombre, archivo: porRid.get(hoja.rid) || null }));
}

/** Textos compartidos de un libro (xl/sharedStrings.xml). */
function textosCompartidos(archivosZip) {
  const contenido = archivosZip['xl/sharedStrings.xml'];
  if (!contenido) return [];
  const xml = strFromU8(contenido);
  return [...xml.matchAll(/<si>[\s\S]*?<\/si>/g)].map((si) => textoDeNodos(si[0], 't'));
}

/** Texto visible de una celda; null si no tiene valor (celda vacía). */
function textoDeCelda(celda, compartidos) {
  const tipo = (celda.match(/\bt="([^"]+)"/) || [])[1];
  if (tipo === 'inlineStr') return textoDeNodos(celda, 't');
  const valor = (celda.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/) || [])[1];
  if (valor === undefined) return null;
  if (tipo === 's') return compartidos[Number(valor)] ?? '';
  return decodificarXml(valor);
}

/** Celdas de continuación de rangos combinados (mergeCell): no son diligenciables. */
function celdasContinuasDeFusion(xml) {
  const continuas = new Set();
  for (const fusion of xml.matchAll(/<mergeCell\b[^>]*>/g)) {
    const rango = (fusion[0].match(/\bref="([A-Z]+[0-9]+:[A-Z]+[0-9]+)"/) || [])[1];
    if (!rango) continue;
    const [ancla, fin] = rango.split(':');
    for (let fila = filaDe(ancla); fila <= filaDe(fin); fila += 1) {
      for (let columna = columnaDe(ancla); columna <= columnaDe(fin); columna += 1) {
        const ref = refDe(fila, columna);
        if (ref !== ancla) continuas.add(ref);
      }
    }
  }
  return continuas;
}

/** Estructura de un .xlsx: hojas, celdas con texto y celdas vacías candidatas. */
function estructuraXlsx(archivosZip) {
  const hojas = [];
  const candidatos = [];
  const compartidos = textosCompartidos(archivosZip);

  for (const [indice, hoja] of listarHojas(archivosZip).entries()) {
    if (!hoja.archivo || !archivosZip[hoja.archivo]) continue;
    const xml = strFromU8(archivosZip[hoja.archivo]);

    const conTexto = new Map();
    const vacias = [];
    for (const celdaCoincide of xml.matchAll(/<c\b[^>]*(?:\/>|>[\s\S]*?<\/c>)/g)) {
      const celda = celdaCoincide[0];
      const ref = (celda.match(/\br="([A-Z]+[0-9]+)"/) || [])[1];
      // Las celdas con fórmula nunca se sobrescriben.
      if (!ref || /<f[\s>]/.test(celda)) continue;
      const texto = textoDeCelda(celda, compartidos);
      if (texto !== null) conTexto.set(ref, texto);
      else vacias.push(ref);
    }

    const continuas = celdasContinuasDeFusion(xml);
    for (const ref of vacias) {
      if (continuas.has(ref)) continue;
      candidatos.push({
        id: `hoja${indice}!${ref}`,
        tipo: 'celda',
        texto: '',
        contexto: {
          izquierda: conTexto.get(refDe(filaDe(ref), columnaDe(ref) - 1)) || '',
          arriba: conTexto.get(refDe(filaDe(ref) - 1, columnaDe(ref))) || '',
        },
      });
    }
    hojas.push({ nombre: hoja.nombre, conTexto: conTexto.size, vacias: vacias.length });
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
