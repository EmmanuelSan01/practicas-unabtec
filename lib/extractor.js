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
// Secuencia guía de tokens (DD/MM/MMMM/AAAA/nn/semestre y X-runs con borde
// de palabra): sus repeticiones con el MISMO texto se deduplican por texto —
// la primera aparición es la ranura y el resto suele ser prosa (FO-37:
// «…requisos académicos de la Fase Aula en cada semestre», el segundo
// «semestre» del párrafo 10 no es ranura). Los X-runs pegados los cubre el
// patrón relaxed propio de la lista.
const PATRON_SECUENCIA = /(?:\b(?:X{2,}|MMMM|AAAA|DD|MM|nn|semestre)\b)(?:\s+(?:de\s+)?\b(?:X{2,}|MMMM|AAAA|DD|MM|nn)\b)*/;

const PATRONES_MARCADOR = [
  // Control «Semestre» de FO-37: la plantilla imprime el control («Semestre»)
  // seguido de la palabra de prosa «semestre» («estudiando [Semestre] semestre
  // y ha sido…»). El par completo es UNA ranura: el valor la reemplaza entera
  // («Segundo Semestre») en vez de pisar solo la prosa («Semestre Segundo»).
  /\bSemestre[\s\u00A0]+semestre\b/,
  // Máximo del contrato SENA en la carta (FO-37): dos variantes literales, la
  // primera con espacios de no ruptura reales de la plantilla.
  /X{2}[\u00A0 ]+meses[\u00A0 ]+continuos[\u00A0 ]*\([\u00A0 ]*X[\u00A0 ]+años\)/,
  /X años \(X{2}[\u00A0 ]+meses[\u00A0 ]+continuos\)/,
  // Placeholders que incluyen la palabra guía en la plantilla (el dato
  // reemplaza el literal COMPLETO, no solo la racha de X/rayas):
  //   FO-22 firmas: «EMPRESA XXXXXXXXXXXXXXXXXXXXXXXX.»
  //   FO-23 firmas: «Nombre Completo XXXXX» y «Nombre Completo ____»
  //   FO-23 e-mail: «XXXXXXXX @unab.edu.co»
  //   FO-37 controles de contenido: «Programa académico» y «Nombre del Programa»
  //      (este último evita la etiqueta con «:» de FO-22, que no es ranura).
  /\bEMPRESA[\s\u00A0]+X{2,}/,
  /\bNombre Completo[\s\u00A0]+(?:X{2,}|_{3,})/,
  /\bX{2,}[\s\u00A0]*@unab\.edu\.co/,
  /\bPrograma académico\b(?!\s*[:：])/,
  /Nombre del Programa/,
  /Haga clic[^.]{0,80}\.?\s*/,
  /Elija un elemento\.?\s*/,
  /Detallar[^.]{0,80}\.?\s*/,
  /\(\d{2},\d\)/,
  // X-runs: aceptan ir PEGADOS a la palabra siguiente («XXXXXCoordinador» de
  // FO-23: el <w:br/> del original da el salto visual, la concatenación de
  // texto no) además de la forma normal con bordes de palabra.
  /\bX{2,}(?=\b|[A-ZÀ-ÿ(])/,
  PATRON_SECUENCIA,
  // Guías de la carta (FO-37) SIN la palabra que la prosa repite a
  // continuación: «una duración de {número de semanas} semanas cada una» —
  // el patrón debe ser solo la guía, o el dato se comería el «semanas»
  // impreso y la carta quedaría «una duración de 10 cada una» (16-dic).
  /número de semanas/,
  /número de prácticas/,
  /Nombre del estudiante/,
  /Nombre de la facultad/,
  /Nombre del Director o Coordinadora del Programa/,
  /Escenario de formación/,
  /Escenario de práctica/,
  /Lugar de expedición del documento/,
  /Número de documento/,
  /tipo de documento/,
  /Número SNIES/,
  // «Contacto: #######» del acta (FO-23): almohadillas como placeholder.
  /#{3,}/,
];

// Etiquetas institucionales PELADAS (sin «:» ni raya) cuyo valor se escribe a
// continuación del texto (FO-37: «Cargo» bajo la firma de la coordinadora).
// Lista curada como PATRONES_MARCADOR: si un formato nuevo trae una etiqueta
// así, añádela aquí — una palabra suelta no puede detectarse por heurística
// sin convertir en candidato cualquier título corto del documento.
const ETIQUETAS_SIN_MARCA = [
  /^cargo$/i,
];

// Devuelve el primer marcador de relleno del texto, o null si no tiene.
function detectarMarcador(texto) {
  for (const patron of PATRONES_MARCADOR) {
    const encontrado = texto.match(patron);
    if (encontrado) return encontrado[0].trim();
  }
  // Espacios de relleno (3 o más): «el día    del mes    del año» del FO-20.
  // El fragmento se conserva TAL CUAL, sin recortar: es el tramo exacto que el
  // motor sustituye dentro de la frase.
  const espacios = texto.match(/[\u00A0 ]{3,}/);
  if (espacios) return espacios[0];
  return null;
}

// Todos los marcadores de relleno de un texto, en orden de aparición. La
// deduplicación es por SOLAPE de posiciones, no por texto: dos marcadores
// idénticos en posiciones distintas son ranuras distintas (los dos «XX» del
// máximo SENA del FO-37), y cuando un patrón literal contiene a otro genérico
// — el «XX» dentro de «XX meses continuos (X años)» — gana el más largo.
// EXCEPCIÓN: las secuencias guía (PATRON_SECUENCIA) se deduplican también
// por texto, porque su repetición suele ser prosa y no otra ranura.
function encontrarMarcadores(texto) {
  const spans = [];
  for (const patron of PATRONES_MARCADOR) {
    const patronGlobal = patron.flags.includes('g') ? patron : new RegExp(patron.source, `${patron.flags}g`);
    for (const coincidencia of texto.matchAll(patronGlobal)) {
      if (!coincidencia[0].trim()) continue;
      spans.push({
        marcador: coincidencia[0],
        inicio: coincidencia.index,
        fin: coincidencia.index + coincidencia[0].length,
        esGuia: patron === PATRON_SECUENCIA,
      });
    }
  }
  // Los espacios de relleno se agregan TODOS (sin deduplicar): dos huecos del
  // mismo largo son ranuras distintas — el día y el mes del FO-20 miden
  // igual — y el motor los va llenando en orden, uno por escritura.
  for (const coincidencia of texto.matchAll(/[\u00A0 ]{3,}/g)) {
    spans.push({ marcador: coincidencia[0], inicio: coincidencia.index, fin: coincidencia.index + coincidencia[0].length, esGuia: false });
  }

  spans.sort((a, b) => (a.inicio - b.inicio) || ((b.fin - b.inicio) - (a.fin - a.inicio)));
  const encontrados = [];
  let finVisto = -1;
  const guiasVistas = new Set();
  for (const span of spans) {
    if (span.inicio < finVisto) {
      // Una guía subsumida por un patrón más largo (el «semestre» de prosa
      // dentro de «Semestre semestre» de FO-37) ya quedó consumida: se marca
      // como vista para que su repetición posterior en la prosa no se ofrezca
      // como ranura nueva.
      if (span.esGuia) guiasVistas.add(span.marcador);
      continue;
    }
    if (span.esGuia) {
      if (guiasVistas.has(span.marcador)) continue;
      guiasVistas.add(span.marcador);
    }
    encontrados.push(span.marcador);
    finVisto = span.fin;
  }
  return encontrados;
}

// Compuestos de rayas: un literal que CONTIENE varias rayas y la aclaración
// impresa entre ellas es UNA ranura (FO-23: «___(C.C o T.I). _______» — el
// número de documento del estudiante reemplaza el placeholder COMPLETO, con
// la aclaración del tipo incluida; regla de labels.md del 16-dic).
const PATRONES_RAYA_COMPUESTA = [
  /_{2,}\(C\.C o T\.I\)\.\s*_{2,}/,
];

/** Ranuras inline de un párrafo de prosa, en orden de aparición: las rayas
 *  de relleno y los compuestos (que subsumen las rayas que contienen). La
 *  comparten extractor y motor para que el id #k del candidato apunte al
 *  mismo hueco que escribe el escritor. */
export function ranurasInline(texto) {
  const compuestos = [];
  for (const patron of PATRONES_RAYA_COMPUESTA) {
    const global = patron.flags.includes('g') ? patron : new RegExp(patron.source, `${patron.flags}g`);
    for (const coincide of texto.matchAll(global)) {
      compuestos.push({ patron: coincide[0], inicio: coincide.index, largo: coincide[0].length });
    }
  }
  const dentroDeCompuesto = (inicio) => compuestos.some((c) => inicio >= c.inicio && inicio < c.inicio + c.largo);
  const ranuras = [];
  for (const coincide of texto.matchAll(/_{3,}/g)) {
    if (!dentroDeCompuesto(coincide.index)) {
      ranuras.push({ patron: coincide[0], inicio: coincide.index, largo: coincide[0].length });
    }
  }
  for (const compuesto of compuestos) ranuras.push(compuesto);
  ranuras.sort((a, b) => a.inicio - b.inicio);
  return ranuras;
}

// Clasifica el texto de un párrafo: vacío, línea de relleno, marcador o contenido.
function clasificarTexto(texto) {
  const compacto = texto.replace(/\u00A0/g, ' ').trim();
  if (compacto === '') return 'vacio';
  if (/^[\s_.·•\-–—]+$/.test(compacto)) return 'raya';
  if (detectarMarcador(texto)) return 'marcador';
  if (/[_·•\-–—]{3,}\s*$/.test(compacto)) return 'linea';
  // Los rótulos de firma («Firma de…», «Firma del…») no son ranuras: el
  // nombre/cargo del firmante se llena en los placeholders de su bloque.
  if (/^firmas?\b/i.test(compacto)) return 'texto';
  // Etiqueta limpia que termina en «:» (FO-20: «Nombre Completo:», «Cargo:»):
  // el valor se escribe a continuación, en el mismo párrafo — la convención
  // «Escribir texto adyacente al label» de los compromisos y actas.
  if (/^[\wÁÉÍÓÚÜÑáéíóúüñ()/.,&'\- ]{2,48}:$/.test(compacto)) return 'linea';
  // Etiqueta pelada curada (FO-37: «Cargo» bajo la firma de la coordinadora):
  // misma convención — el valor se escribe a continuación del texto.
  if (ETIQUETAS_SIN_MARCA.some((patron) => patron.test(compacto))) return 'linea';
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

// Ventana alrededor de una posición exacta (para rayas repetidas, donde el
// indexOf de ventanaDe siempre mostraría la primera).
function ventanaEn(texto, inicioPatron, largoPatron) {
  const inicio = Math.max(0, inicioPatron - 60);
  const fin = Math.min(texto.length, inicioPatron + largoPatron + 60);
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
    const celdasContinuas = new Set();
    for (const bloque of bloques) {
      if (!bloque.enCelda) continue;
      if (bloque.celdaContinua) celdasContinuas.add(`${bloque.tabla}:${bloque.fila}:${bloque.celda}`);
      if (!bloque.texto) continue;
      const clave = `${bloque.tabla}:${bloque.fila}:${bloque.celda}`;
      const previo = textosCelda.get(clave) || '';
      textosCelda.set(clave, previo ? `${previo} ${bloque.texto}` : bloque.texto);
    }

    // Texto del rótulo inmediato arriba en la tabla. Si la celda de arriba es
    // continuación de una combinación vertical (vMerge cont), se sube hasta
    // su celda ancla: una columna encabezada por «Semestre» en una cabecera
    // combinada de dos filas conserva ese rótulo en las filas de datos.
    const textoArriba = (tabla, fila, celda) => {
      if (fila <= 0) return '';
      let f = fila - 1;
      while (f > 0 && celdasContinuas.has(`${tabla}:${f}:${celda}`)) f -= 1;
      return textosCelda.get(`${tabla}:${f}:${celda}`) || '';
    };

    // Filas que ya tienen una ranura con marcador: sus celdas vacías son espaciado.
    const filasConMarcador = new Set();
    for (const bloque of bloques) {
      if (bloque.enCelda && bloque.clasificacion === 'marcador') {
        filasConMarcador.add(`${bloque.tabla}:${bloque.fila}`);
      }
    }

    // Texto del siguiente párrafo con contenido del cuerpo: en los bloques de
    // firma, el título que identifica al firmante va DEBAJO del espacio del
    // nombre («Nombre Completo ___» y el título en el párrafo siguiente), y
    // el contexto «anterior» arrastra el título de la celda previa.
    const siguienteDe = new Array(bloques.length).fill('');
    let acumulado = '';
    for (let i = bloques.length - 1; i >= 0; i -= 1) {
      siguienteDe[i] = acumulado;
      const bloquePosterior = bloques[i];
      if (!bloquePosterior.enCelda && bloquePosterior.clasificacion !== 'vacio' && bloquePosterior.texto.trim()) {
        acumulado = bloquePosterior.texto;
      }
    }

    let anterior = '';
    for (const [indice, bloque] of bloques.entries()) {
      // Los encabezados y pies de los formatos institucionales son mobiliario
      // del documento (Código, Versión, Fecha de emisión, Hoja, Elaboró,
      // Revisó, Aprobó) — ya traen sus valores y NINGÚN dato del esquema vive
      // ahí: no se ofrecen como candidatos (la corrida del 15-dic con thinking
      // escribió el SNIES sobre el código del formato).
      if (nombre !== 'document') continue;
      if (bloque.clasificacion === 'texto') {
        // El contexto de los párrafos del cuerpo no debe mezclarse con texto de tablas.
        if (!bloque.enCelda) {
          // Prosa con ranuras de relleno INLINE (FO-23, acta: «...por un lado
          // ___________, identificad(a) con cédula número _______...»; el
          // compuesto «___(C.C o T.I). _______» es UNA ranura): cada ranura
          // es tipo marcador con el tramo exacto como patrón.
          const ranuras = ranurasInline(bloque.texto);
          for (const [posicion, ranura] of ranuras.entries()) {
            candidatos.push({
              id: `${nombre}:${indice}#${posicion + 1}`,
              tipo: 'marcador',
              texto: ventanaEn(bloque.texto, ranura.inicio, ranura.largo),
              patron: ranura.patron,
              contexto: { anterior, siguiente: siguienteDe[indice] },
            });
          }
          anterior = bloque.texto;
        }
        continue;
      }
      if (bloque.celdaContinua) continue;

      // Celda vacía en una fila que ya tiene marcador: espaciado, no ranura.
      // EXCEPCIÓN: la celda tiene rótulo de columna ENCIMA (la rejilla SÍ/NO
      // de FO-22: la fila de afiliación lleva los marcadores de las
      // observaciones y sus casillas SÍ/NO son cajas reales bajo los
      // rótulos «SÍ»/«NO»/«FECHAS / RIESGO ARL» de la fila anterior).
      if (bloque.clasificacion === 'vacio' && bloque.enCelda && filasConMarcador.has(`${bloque.tabla}:${bloque.fila}`)) {
        const rotuloArriba = (textosCelda.get(`${bloque.tabla}:${bloque.fila - 1}:${bloque.celda}`) || '').trim();
        if (!rotuloArriba) continue;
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
          arriba: textoArriba(bloque.tabla, bloque.fila, bloque.celda),
          // Texto de la PROPIA celda: en los bloques de firma, el título del
          // firmante y su rótulo viven en la misma celda que la ranura (FO-22:
          // «Firma del estudiante / Nombre y apellidos: / XXXXX» en una celda)
          // y los vecinos no dicen nada — sin este contexto el modelo no sabe
          // de quién es la firma.
          celda: textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda}`) || '',
        }
        : { anterior, siguiente: siguienteDe[indice] };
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
        // Listas de los controles de contenido de Word (comboBox/dropDownList
        // a nivel de run dentro del párrafo): los ítems declarados del control
        // que MUESTRA el propio patrón son las opciones permitidas del espacio
        // (FO-37: la guía «tipo de documento» vive en un comboBox con sus 4
        // ítems; el dato se escribe dentro del control, que sobrevive — el
        // motor solo toca los nodos de texto). El emparejamiento con el
        // patrón es POSICIONAL: la posición de texto de cada patrón (en orden
        // de aparición, con cursor para los repetidos idénticos) contra el
        // tramo de texto que muestra cada control — un find por TEXTO
        // emparejaría el mismo control con varios marcadores idénticos del
        // párrafo y les daría las opciones que no son suyas.
        const tramo = xml.slice(bloque.inicio, bloque.fin);
        const controlesLista = [];
        if (/<w:(?:dropDownList|comboBox)\b/.test(tramo)) {
          // Nodos de texto del párrafo con su posición en el concatenado
          // (que es bloque.texto): traducen offsets XML a posiciones.
          const nodosTexto = [];
          let acumulado = 0;
          for (const nodo of tramo.matchAll(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g)) {
            const texto = decodificarXml(nodo[0].replace(/<\/?[^>]+>/g, ''));
            nodosTexto.push({ xmlInicio: nodo.index, texto, textoInicio: acumulado });
            acumulado += texto.length;
          }
          for (const control of tramo.matchAll(/<w:(dropDownList|comboBox)\b[\s\S]*?<\/w:\1>/g)) {
            const items = [...control[0].matchAll(/<w:listItem\b[^>]*\/?>/g)]
              .map((i) => {
                const valor = (i[0].match(/w:displayText="([^"]*)"/) || [])[1];
                return valor ? decodificarXml(valor) : '';
              })
              .filter(Boolean);
            if (!items.length) continue;
            const finControl = control.index + control[0].length;
            const resto = tramo.slice(finControl);
            const cierre = resto.indexOf('</w:sdt>');
            const limite = cierre >= 0 ? finControl + cierre : tramo.length;
            const nodosControl = nodosTexto.filter((n) => n.xmlInicio > finControl && n.xmlInicio < limite);
            if (!nodosControl.length) continue;
            controlesLista.push({
              items,
              desde: nodosControl[0].textoInicio,
              hasta: nodosControl[0].textoInicio + nodosControl.reduce((suma, n) => suma + n.texto.length, 0),
            });
          }
        }
        // Posición de texto de cada patrón, en orden de aparición: el cursor
        // evita que dos patrones repetidos idénticos caigan en la primera
        // coincidencia.
        let cursor = 0;
        const posiciones = bloque.marcadores.map((patron) => {
          const posicion = bloque.texto.indexOf(patron, cursor);
          cursor = posicion >= 0 ? posicion + patron.length : bloque.texto.length;
          return posicion;
        });
        for (const [posicion, patron] of bloque.marcadores.entries()) {
          const posicionPatron = posiciones[posicion];
          const control = patron && posicionPatron >= 0
            ? controlesLista.find((c) => posicionPatron >= c.desde && posicionPatron < c.hasta)
            : null;
          candidatos.push({
            id: `${nombre}:${indice}#${posicion + 1}`,
            tipo: 'marcador',
            texto: ventanaDe(bloque.texto, patron),
            patron,
            contexto: control ? { ...contexto, opciones: control.items } : contexto,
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

    // --- Rótulos pelados cuyo dato vive en la ranura SIGUIENTE ---
    // Una etiqueta limpia SIN raya («Encargado de la práctica del estudiante:»,
    // «Nombre y apellidos:») puede ser un rótulo: su valor no se escribe tras
    // ella sino en la ranura de abajo — la casilla vacía del encabezado de
    // FO-22, el marcador pelado de una firma, o un VALOR precargado (la
    // coordinadora que traía impresa el acta bajo su rótulo). No se ofrecen
    // como ranura: el modelo escribiría el dato dos veces (junto al rótulo y
    // en su caja real). Los rótulos con raya propia, las etiquetas apiladas
    // (FO-20: «Nombre Completo:» seguida de «Documento de identidad:») y los
    // marcadores con palabra propia (FO-37: «Cargo» + «Programa XXXX», datos
    // distintos) se conservan.
    const indicesConCandidato = new Set();
    for (const candidato of candidatos) {
      if (!String(candidato.id).startsWith(`${nombre}:`)) continue;
      indicesConCandidato.add(Number(String(candidato.id).split(':')[1].split('#')[0]));
    }
    for (let k = candidatos.length - 1; k >= 0; k -= 1) {
      const candidato = candidatos[k];
      if (!String(candidato.id).startsWith(`${nombre}:`) || candidato.tipo !== 'linea') continue;
      const indice = Number(String(candidato.id).split(':')[1]);
      const bloque = bloques[indice];
      if (!bloque) continue;
      // ¿Etiqueta pelada? Con raya de relleno el valor va DENTRO del párrafo.
      if (/[_·•\-–—]{3,}\s*$/.test(bloque.texto.replace(/\u00A0/g, ' ').trim())) continue;
      // El párrafo posterior en orden de documento es la ranura candidata: en
      // las tablas (todo el cuerpo de FO-22) la caja sigue al rótulo celda a
      // celda, igual que en el cuerpo los marcadores siguen a su etiqueta.
      const posterior = bloques[indice + 1];
      if (!posterior) continue;
      if (posterior.clasificacion === 'linea' || posterior.clasificacion === 'raya') continue;

      if (posterior.clasificacion === 'vacio') {
        // La casilla vacía inmediata es la caja del rótulo (FO-22: 13 tras
        // «Encargado de la práctica del estudiante:»); si es una serie de
        // vacíos no hay caja y el valor va tras la etiqueta.
        if (indicesConCandidato.has(indice + 1)) candidatos.splice(k, 1);
        continue;
      }
      if (posterior.clasificacion === 'texto' && !indicesConCandidato.has(indice + 1) && !/_{3,}/.test(posterior.texto)) {
        // Valor precargado: el párrafo completo se REEMPLAZA (la coordinadora
        // anterior del acta, impresa bajo su rótulo de firma).
        candidatos.splice(k, 1);
        candidatos.push({
          id: `${nombre}:${indice + 1}`,
          tipo: 'valor',
          texto: posterior.texto,
          contexto: {
            anterior: bloque.texto.trim(),
            siguiente: siguienteDe[indice + 1],
            // El título del firmante vive en la misma celda que el valor
            // precargado (FO-22: «Firma del responsable en el programa UNAB /
            // Nombre y apellidos: / TATIANA…»).
            celda: posterior.enCelda
              ? (textosCelda.get(`${posterior.tabla}:${posterior.fila}:${posterior.celda}`) || '')
              : '',
          },
        });
        continue;
      }
      if (indicesConCandidato.has(indice + 1)) {
        // Ranura debajo: si es un marcador PELADO (solo el placeholder, sin
        // palabra propia) el dato vive allí y el rótulo no es ranura — firmas
        // del FO-22 («Nombre y apellidos:» + X pelado); si el marcador trae
        // su propia etiqueta es OTRO dato y la etiqueta se conserva (FO-37:
        // «Cargo» + «Programa XXXX»). Un párrafo de prosa con ranuras propias
        // es una sección y la etiqueta es su título (FO-23: «DÉCIMA.
        // CONSENTIMIENTO DEL ESTUDIANTE:»).
        const esMarcadorPelado = posterior.clasificacion === 'marcador'
          && /^[\sX_.·•\-–—#()]*$/.test(posterior.texto.replace(/\u00A0/g, ' '));
        const esSeccion = posterior.clasificacion === 'texto';
        if (esMarcadorPelado || esSeccion) candidatos.splice(k, 1);
      }
    }

    // --- Alternativas impresas de una pregunta de opciones ---
    // Una pregunta de opciones imprime en su celda de respuesta las
    // alternativas NO diligenciables y deja la elegible como placeholder
    // (FO-22: «¿Quién asume el pago de la ARL?» con «UNAB (Certificado…)»,
    // «XXXX (Durante el tiempo de vigencia…)» y «UNAB (Posterior al
    // vencimiento…)»). Los párrafos de texto impresos junto al placeholder
    // en la MISMA celda se ofrecen como «valor»: la transformación
    // «alternativa» conserva solo la opción que coincide con el dato y
    // vacía las demás.
    const celdasConMarcador = new Set();
    for (const bloque of bloques) {
      if (bloque.enCelda && bloque.clasificacion === 'marcador') {
        celdasConMarcador.add(`${bloque.tabla}:${bloque.fila}:${bloque.celda}`);
      }
    }
    const indicesConCandidatoTotal = new Set();
    for (const candidato of candidatos) {
      if (!String(candidato.id).startsWith(`${nombre}:`)) continue;
      indicesConCandidatoTotal.add(Number(String(candidato.id).split(':')[1].split('#')[0]));
    }
    for (const [indice, bloque] of bloques.entries()) {
      if (!bloque.enCelda || bloque.clasificacion !== 'texto') continue;
      const clave = `${bloque.tabla}:${bloque.fila}:${bloque.celda}`;
      if (!celdasConMarcador.has(clave) || indicesConCandidatoTotal.has(indice)) continue;
      candidatos.push({
        id: `${nombre}:${indice}`,
        tipo: 'valor',
        texto: bloque.texto,
        contexto: {
          izquierda: textosCelda.get(`${bloque.tabla}:${bloque.fila}:${bloque.celda - 1}`) || '',
          arriba: textosCelda.get(`${bloque.tabla}:${bloque.fila - 1}:${bloque.celda}`) || '',
          celda: textosCelda.get(clave) || '',
        },
        tabla: bloque.tabla,
        fila: bloque.fila,
        celda: bloque.celda,
      });
    }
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

// Estilos de celda con algún borde visible: en los formatos .xlsx las cajas
// diligenciables reales están delimitadas por borde; las celdas vacías sin
// borde son espaciado/plantilla repetida del formato (FO-29: las filas y
// columnas espejo bajo las cajas reales tienen borderId 0). Devuelve null si
// el libro no trae estilos (en ese caso no se filtra).
function estilosConBorde(archivosZip) {
  const contenido = archivosZip['xl/styles.xml'];
  if (!contenido) return null;
  const xml = strFromU8(contenido);
  const bloqueBordes = (xml.match(/<borders\b[^>]*>([\s\S]*?)<\/borders>/) || [])[1];
  if (!bloqueBordes) return null;
  const bordes = (bloqueBordes.match(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g) || []).map((borde) =>
    /<(?:left|right|top|bottom)\b[^>]*\bstyle="(?!none\b)[^"]+"/.test(borde)
  );
  const bloqueXfs = (xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1];
  if (!bloqueXfs) return null;
  const xfs = bloqueXfs.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
  const conBorde = new Set();
  xfs.forEach((xf, indice) => {
    const borderId = Number((xf.match(/\bborderId="(\d+)"/) || [])[1] || 0);
    if (bordes[borderId]) conBorde.add(indice);
  });
  // Sin ningún estilo con borde no se filtra (un formato sin bordes sigue
  // funcionando: fail-open).
  return conBorde.size ? conBorde : null;
}

// Fusiones de una hoja: refs de continuación (no diligenciables), rango por
// ancla y ancla que cubre cada ref combinada (resolver el rótulo vecino).
function fusionesDeHoja(xml) {
  const continuas = new Set();
  const porAncla = new Map();
  const anclaDe = new Map();
  for (const fusion of xml.matchAll(/<mergeCell\b[^>]*>/g)) {
    const rango = (fusion[0].match(/\bref="([A-Z]+[0-9]+:[A-Z]+[0-9]+)"/) || [])[1];
    if (!rango) continue;
    const [ancla, fin] = rango.split(':');
    porAncla.set(ancla, rango);
    for (let fila = filaDe(ancla); fila <= filaDe(fin); fila += 1) {
      for (let columna = columnaDe(ancla); columna <= columnaDe(fin); columna += 1) {
        const ref = refDe(fila, columna);
        anclaDe.set(ref, ancla);
        if (ref !== ancla) continuas.add(ref);
      }
    }
  }
  return { continuas, porAncla, anclaDe };
}

// ¿El texto es un rótulo corto (etiqueta) y no prosa, nota legal ni título
// kilométrico? Los contextos y la liveness de candidatos xlsx se apoyan en
// rótulos reales: el aviso de privacidad o el título del formato no son
// etiquetas de campos.
function esRotuloCorto(texto) {
  const compacto = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!compacto || compacto.length > 79) return false;
  return /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}/.test(compacto);
}

// Normalización para reconocer los rótulos del mobiliario del formato
// (Código/Versión/Fecha/Hoja): minúsculas, sin tildes ni «:» final.
function normalizarRotulo(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[:：]\s*$/, '')
    .trim();
}

// Rótulos del mobiliario de cabecera de los formatos institucionales: no son
// etiquetas de datos y no deben mantener vivos candidatos ni entrar al contexto.
const ROTULOS_MOBILIARIO = new Set([
  'codigo', 'version', 'fecha', 'hoja',
  'fecha de emision', 'elaboro', 'reviso', 'aprobo',
]);

// Texto del vecino inmediato a la izquierda. Si esa celda es continuación de
// un rango combinado se resuelve el texto de su ancla (FO-29: rótulo
// combinado B62:C62 y caja D62). Una celda vacía no combinada corta la
// búsqueda: no se salta a otra etiqueta más lejana del renglón (FO-30: la
// caja de D30 no hereda el rótulo de C30 para E30/F30).
function vecinoIzquierda(conTexto, ref, anclaDe) {
  const fila = filaDe(ref);
  const col = columnaDe(ref) - 1;
  if (col < 1) return '';
  const refIzq = refDe(fila, col);
  const ancla = anclaDe?.get(refIzq);
  const refTexto = ancla && ancla !== refIzq ? ancla : refIzq;
  const texto = conTexto.get(refTexto);
  if (!texto) return '';
  return esRotuloCorto(texto) ? texto : '';
}

// Texto del primer vecino con valor arriba (máximo 8 filas: las tablas de
// rotación de 8 filas quedan a 7-8 filas de su encabezado).
function vecinoArriba(conTexto, ref) {
  const col = columnaDe(ref);
  const filaRef = filaDe(ref);
  for (let fila = filaRef - 1; fila >= filaRef - 8 && fila >= 1; fila -= 1) {
    const texto = conTexto.get(refDe(fila, col));
    if (texto) return esRotuloCorto(texto) ? texto : '';
  }
  return '';
}

// Etiquetas de la misma columna en un rango de ±6 filas: identifican el bloque.
// Con soloArriba se limita a las etiquetas por encima de la celda (liveness:
// una etiqueta de más abajo no convierte en ranura un margen vacío).
function textoColumna(porColumna, ref, soloArriba = false) {
  const items = porColumna.get(columnaDe(ref));
  if (!items) return '';
  const fila = filaDe(ref);
  return items
    .filter((item) => (soloArriba ? item.fila < fila && fila - item.fila <= 6 : Math.abs(item.fila - fila) <= 6))
    .sort((a, b) => a.fila - b.fila)
    .map((item) => item.texto)
    .join(' | ');
}

// Un contexto con rótulos reales: sin etiqueta cercana, la celda es margen decorativo.
function tieneEtiquetas(contexto) {
  return esRotuloCorto(contexto.izquierda)
    || esRotuloCorto(contexto.arriba)
    || String(contexto.columna || '').split(' | ').some((parte) => esRotuloCorto(parte));
}

// Estructura de un .xlsx: hojas, celdas con texto, celdas vacías candidatas
// y etiquetas con espacio de relleno en la misma celda («AM:    »).
// Validaciones de lista de una hoja: cada sqref con su formula1. Los libros
// modernos guardan las listas en el bloque extendido x14:dataValidations
// (FO-24: los desplegables de Semestre/Cohorte/Período de práctica viven solo
// ahí), con sqref y formula1 como elementos hijos y la fórmula dentro de
// <xm:f>; se aceptan ambas formas.
function validacionesDeHoja(xml) {
  const validaciones = [];
  const regex = /<(?:[A-Za-z][\w.-]*:)?dataValidation\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:[A-Za-z][\w.-]*:)?dataValidation>)/g;
  for (const bloque of xml.matchAll(regex)) {
    const nodo = bloque[0];
    if (!/type="list"/.test(nodo)) continue;
    const sqref = (nodo.match(/\bsqref="([^"]+)"/) || [])[1]
      || (nodo.match(/<(?:[A-Za-z][\w.-]*:)?sqref\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z][\w.-]*:)?sqref>/) || [])[1];
    if (!sqref) continue;
    let formula = (nodo.match(/<(?:(?:[A-Za-z][\w.-]*:)?)formula1\b[^>]*>([\s\S]*?)<\/(?:(?:[A-Za-z][\w.-]*:)?)formula1>/) || [])[1];
    if (formula) {
      const embebida = formula.match(/<(?:[A-Za-z][\w.-]*:)?f\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z][\w.-]*:)?f>/);
      if (embebida) formula = embebida[1];
    }
    validaciones.push({ sqref: sqref.trim(), formula: formula ? decodificarXml(formula.trim()) : null });
  }
  return validaciones;
}

// Expande un sqref («C12:G12 B15») en referencias individuales.
function refsDeSqref(sqref) {
  const refs = [];
  for (const parte of sqref.split(/\s+/)) {
    const coincide = parte.match(/^([A-Z]+[0-9]+)(?::([A-Z]+[0-9]+))?$/);
    if (!coincide) continue;
    if (!coincide[2]) {
      refs.push(coincide[1]);
      continue;
    }
    const desde = { col: columnaDe(coincide[1]), fila: filaDe(coincide[1]) };
    const hasta = { col: columnaDe(coincide[2]), fila: filaDe(coincide[2]) };
    for (let fila = desde.fila; fila <= hasta.fila; fila += 1) {
      for (let col = desde.col; col <= hasta.col; col += 1) {
        refs.push(refDe(fila, col));
      }
    }
  }
  return refs;
}

/** Contexto del libro para resolver las opciones de las listas desplegables:
 *  nombres definidos (xl/workbook.xml) y lectura de rangos en cualquier hoja. */
function contextoDeLibro(archivosZip, compartidos) {
  const nombres = new Map();
  const libro = archivosZip['xl/workbook.xml'] ? strFromU8(archivosZip['xl/workbook.xml']) : '';
  for (const definido of libro.matchAll(/<definedName\b[^>]*name="([^"]+)"[^>]*>([^<]*)<\/definedName>/g)) {
    if (definido[1].startsWith('_xlnm.')) continue;
    nombres.set(definido[1], definido[2]);
  }
  const hojaPorNombre = new Map(listarHojas(archivosZip).map((hoja) => [hoja.nombre, hoja]));

  /** Textos de un rango «Hoja1!$K$11:$K$14» o «$F$102:$F$104»; null si no resuelve. */
  function leerRango(objetivo) {
    const coincide = String(objetivo).match(
      /^(?:'([^']+)'!|([A-Za-z0-9_]+)!)?(\$?[A-Z]+\$?\d+)(?::\$?([A-Z]+\$?\d+))?$/
    );
    if (!coincide) return null;
    const nombreHoja = coincide[1] || coincide[2];
    const hoja = nombreHoja ? hojaPorNombre.get(nombreHoja) : null;
    if (!hoja || !hoja.archivo || !archivosZip[hoja.archivo]) return null;
    const xml = strFromU8(archivosZip[hoja.archivo]);
    const limpiar = (ref) => ref.replace(/\$/g, '');
    const desde = limpiar(coincide[3]);
    const hasta = coincide[4] ? limpiar(coincide[4]) : desde;
    const textos = [];
    for (let fila = filaDe(desde); fila <= filaDe(hasta); fila += 1) {
      for (let col = columnaDe(desde); col <= columnaDe(hasta); col += 1) {
        const ref = refDe(fila, col);
        const celda = xml.match(new RegExp(`<c\\b[^>]*?\\br="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`));
        if (!celda) continue;
        const texto = textoDeCelda(celda[0], compartidos);
        if (texto && texto.trim()) textos.push(texto.trim());
      }
    }
    return textos.length ? textos : null;
  }

  /** Opciones de una formula1 de lista: literal «"A,B,C"», rango o nombre
   *  definido. INDIRECT y #REF! no son resolvibles: null (regla 3 con el
   *  valor literal del catálogo, sin verificación contra la lista). */
  function opcionesDeValidacion(formula) {
    if (!formula) return null;
    const limpio = formula.trim();
    const literal = limpio.match(/^"([\s\S]*)"$/);
    if (literal) return literal[1].split(',').map((texto) => texto.trim()).filter(Boolean);
    if (/^#REF!/.test(limpio) || /^INDIRECT\(/i.test(limpio)) return null;
    const directo = leerRango(limpio);
    if (directo) return directo;
    const nombre = nombres.get(limpio);
    if (nombre) return leerRango(nombre);
    return null;
  }

  /** Opciones de un «selector por nombre»: cuando el valor precargado de una
   *  celda ES un nombre definido del libro (sanitizado — espacios a raya
   *  baja, mayúsculas y tildes de lado), la celda elige dentro de su FAMILIA
   *  de nombres definidos. La pertenencia la decide una RELACIÓN del libro,
   *  no la simple presencia: los nombres que apuntan a la MISMA HOJA y a la
   *  misma fila inicial del rango (las columnas hermanas de la hoja de
   *  configuración — FO-24: cada programa con su lista de áreas en una
   *  columna propia, todas desde la fila 11 de Hoja1; la validación de la
   *  plantilla viaja rota de SuiteVE con #REF! en el INDIRECT, pero la
   *  familia sigue declarada en el archivo y es la lista permitida del
   *  programa). Un nombre definido ajeno a esa relación no aparece como
   *  opción. */
  function opcionesSelectoras(texto) {
    if (!texto) return null;
    const normalizar = (t) => String(t)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const objetivo = normalizar(texto);
    if (!objetivo) return null;
    const claves = [...nombres.keys()];
    const propia = claves.find((n) => normalizar(n) === objetivo);
    if (!propia) return null;
    const rangoDe = (valor) => {
      const coincide = String(valor).match(/^(?:'([^']+)'!|([A-Za-z0-9_]+)!)?\$?[A-Z]+\$?(\d+)/);
      return coincide ? { hoja: coincide[1] || coincide[2] || '', fila: coincide[3] } : null;
    };
    const rangoPropio = rangoDe(nombres.get(propia));
    if (!rangoPropio) return null;
    const familia = claves
      .filter((n) => {
        const rango = rangoDe(nombres.get(n));
        return Boolean(rango) && rango.hoja === rangoPropio.hoja && rango.fila === rangoPropio.fila;
      })
      .map((n) => n.replace(/_/g, ' '));
    return familia.length ? familia : null;
  }

  return { opcionesDeValidacion, opcionesSelectoras };
}

function estructuraXlsx(archivosZip) {
  const hojas = [];
  const candidatos = [];
  const compartidos = textosCompartidos(archivosZip);
  const libro = contextoDeLibro(archivosZip, compartidos);
  const estilosBorde = estilosConBorde(archivosZip);

  for (const [indice, hoja] of listarHojas(archivosZip).entries()) {
    // Las hojas ocultas no son parte del formulario visible: se ignoran.
    if (!hoja.archivo || hoja.oculta || !archivosZip[hoja.archivo]) continue;
    const xml = strFromU8(archivosZip[hoja.archivo]);

    const conTexto = new Map();
    const vacias = [];
    const vaciasConBorde = new Set();
    const refsConBorde = new Set();
    for (const celdaCoincide of xml.matchAll(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) {
      const celda = celdaCoincide[0];
      const ref = (celda.match(/\br="([A-Z]+[0-9]+)"/) || [])[1];
      // Las celdas con fórmula nunca se sobrescriben.
      if (!ref || /<f[\s>]/.test(celda)) continue;
      const conBorde = !estilosBorde
        || estilosBorde.has(Number((celda.match(/\bs="(\d+)"/) || [])[1] || 0));
      if (conBorde) refsConBorde.add(ref);
      const texto = textoDeCelda(celda, compartidos);
      if (texto !== null && texto.trim()) {
        conTexto.set(ref, texto);
      } else if (texto === null) {
        vacias.push(ref);
        if (conBorde) vaciasConBorde.add(ref);
      }
    }

    const { continuas, porAncla, anclaDe } = fusionesDeHoja(xml);

    // Mobiliario de cabecera (Código/Versión/Fecha/Hoja y sus valores): se
    // detecta como bloque vertical de ≥2 rótulos en la zona superior y se
    // retira de los mapas de texto para que no cuente como etiqueta cercana
    // ni contamine el contexto («Fecha:» de una firma en fila 31 no es
    // mobiliario porque no tiene hermanos en la cabecera).
    const mobiliario = new Set();
    for (const [ref, texto] of conTexto) {
      if (filaDe(ref) > 12) continue;
      const normalizado = normalizarRotulo(texto);
      if (!ROTULOS_MOBILIARIO.has(normalizado)) continue;
      const col = columnaDe(ref);
      const fila = filaDe(ref);
      let hermanos = 0;
      for (const [otroRef, otroTexto] of conTexto) {
        if (otroRef === ref) continue;
        if (columnaDe(otroRef) !== col || Math.abs(filaDe(otroRef) - fila) > 6) continue;
        if (ROTULOS_MOBILIARIO.has(normalizarRotulo(otroTexto))) hermanos += 1;
      }
      if (!hermanos) continue;
      mobiliario.add(ref);
      const rango = porAncla.get(ref);
      const refFin = rango ? rango.split(':')[1] : ref;
      for (let columna = columnaDe(refFin) + 1; columna <= columnaDe(refFin) + 3; columna += 1) {
        const refValor = refDe(filaDe(refFin), columna);
        if (conTexto.has(refValor)) {
          mobiliario.add(refValor);
          break;
        }
      }
    }
    for (const ref of mobiliario) conTexto.delete(ref);

    // Solo los rótulos cortos alimentan el contexto de columna: el aviso de
    // privacidad o el título del formato no identifican bloque ni campo.
    const porColumna = new Map();
    for (const [ref, texto] of conTexto) {
      if (!esRotuloCorto(texto)) continue;
      const col = columnaDe(ref);
      if (!porColumna.has(col)) porColumna.set(col, []);
      porColumna.get(col).push({ fila: filaDe(ref), texto });
    }

    const lineas = [];
    const lineasConCaja = [];
    const etiquetasLinea = [];
    const vaciasSet = new Set(vacias);
    // ¿La etiqueta tiene una caja aparte (a su derecha o debajo) donde va el
    // valor? Una caja es una celda vacía no combinada (o ancla combinada vacía).
    const tieneCajaAparte = (ref) => {
      const rango = porAncla.get(ref);
      const [refIni, refFin] = rango ? rango.split(':') : [ref, ref];
      const filaIni = filaDe(refIni);
      const filaFin = filaDe(refFin);
      const colIni = columnaDe(refIni);
      const colFin = columnaDe(refFin);
      const siguienteDerecha = refDe(filaIni, colFin + 1);
      if (vaciasSet.has(siguienteDerecha) && !continuas.has(siguienteDerecha)) return true;
      const filaAbajo = filaFin + 1;
      for (let columna = colIni; columna <= colFin; columna += 1) {
        const abajo = refDe(filaAbajo, columna);
        if (vaciasSet.has(abajo) && !continuas.has(abajo)) return true;
      }
      return false;
    };
    for (const [ref, texto] of conTexto) {
      if (/^(.{0,60}[:：])\s{2,}$/.test(texto)) {
        // Rótulo con relleno («PROGRAMA:  », «Semestre:     ») con una caja
        // bordeada a su derecha (FO-29 C9:E9 / G9:H9; FO-24 C9:G9 y también
        // los rótulos combinados H9:L9/H10:L10/H11:L11 con su desplegable
        // M9:P9/M10:P10/M11:P11): la ranura es la caja, no la etiqueta; no se
        // ofrece la línea. La búsqueda parte del FIN del rango combinado del
        // rótulo (columna L → M), no de su primera celda.
        const rangoEtiqueta = porAncla.get(ref);
        const refFin = rangoEtiqueta ? rangoEtiqueta.split(':')[1] : ref;
        const vecino = refDe(filaDe(refFin), columnaDe(refFin) + 1);
        const esCajaVecina = refsConBorde.has(vecino) && (porAncla.has(vecino) || conTexto.has(vecino));
        if (esCajaVecina) {
          // La etiqueta no es ranura, pero su caja vecina con valor
          // precargado (FO-24/FO-29 «Programa académico» C9:G9/C9:E9) sí
          // debe ofrecerse como candidato «valor».
          lineasConCaja.push({ ref, texto });
          continue;
        }
        lineas.push({ ref, texto });
        continue;
      }
      // Etiqueta limpia terminada en «:» SIN caja aparte (FO-30: «Nombre
      // Estudiante:» en celda combinada B10:F10): el valor se escribe a
      // continuación, en la misma celda — espejo del caso docx. Una etiqueta
      // con caja vacía al lado o debajo (FO-29 B62 «Días de práctica:» con
      // D62, o B30 «NECESIDAD:» con B31:N32) deja que esa caja sea la ranura.
      const compacto = texto.replace(/\u00A0/g, ' ').trim();
      if (/^[\wÁÉÍÓÚÜÑáéíóúüñ()/.,&'\- ]{2,60}[:：]$/.test(compacto) && !tieneCajaAparte(ref)) {
        etiquetasLinea.push({ ref, texto });
      }
    }

    const contextoDe = (ref) => ({
      izquierda: vecinoIzquierda(conTexto, ref, anclaDe),
      arriba: vecinoArriba(conTexto, ref),
      columna: textoColumna(porColumna, ref),
    });

    // Opciones de las listas desplegables por celda (solo las resolvibles:
    // literales, rangos y nombres definidos; INDIRECT/#REF! quedan sin lista).
    const opcionesPorRef = new Map();
    for (const validacion of validacionesDeHoja(xml)) {
      const opciones = libro.opcionesDeValidacion(validacion.formula);
      if (!opciones) continue;
      for (const ref of refsDeSqref(validacion.sqref)) opcionesPorRef.set(ref, opciones);
    }

    // El id de un área combinada es su rango (hoja0!B13:C13): es lo que el
    // modelo devuelve de forma natural y el motor escribe en el ancla.
    let valores = 0;
    for (const ref of vacias) {
      if (continuas.has(ref)) continue;
      // Caja real: celda con borde (o con lista desplegable propia); las
      // vacías sin borde son plantilla/espaciado, no ranuras.
      if (!vaciasConBorde.has(ref) && !opcionesPorRef.has(ref)) continue;
      const contexto = contextoDe(ref);
      // Liveness: la celda debe tener un rótulo corto a la izquierda, arriba
      // o en la columna pero SOLO por encima (un rótulo de filas inferiores no
      // convierte en ranura un margen vacío).
      const columnaArriba = textoColumna(porColumna, ref, true);
      if (!tieneEtiquetas({ ...contexto, columna: columnaArriba })) continue;
      if (opcionesPorRef.has(ref)) contexto.opciones = opcionesPorRef.get(ref);
      const id = porAncla.has(ref) ? `hoja${indice}!${porAncla.get(ref)}` : `hoja${indice}!${ref}`;
      candidatos.push({ id, tipo: 'celda', texto: '', contexto });
    }
    for (const { ref, texto } of [...lineas, ...etiquetasLinea]) {
      candidatos.push({ id: `hoja${indice}!${ref}`, tipo: 'linea', texto, contexto: contextoDe(ref) });
    }

    // Candidatos «valor»: celdas CON contenido que se reemplazan por completo.
    // Dos orígenes: el vecino derecho de una etiqueta «linea» que ya trae un
    // valor precargado (el programa de FO-24/FO-29 viene así de SuiteVE) y las
    // celdas con lista desplegable propia que traen valor (FO-29 C9).
    const refsLinea = new Set([...lineas, ...etiquetasLinea].map((linea) => linea.ref));
    const conValor = new Set();
    const agregarValor = (ref) => {
      if (conValor.has(ref) || refsLinea.has(ref) || continuas.has(ref)) return;
      conValor.add(ref);
      const contexto = contextoDe(ref);
      contexto.contenido = conTexto.get(ref);
      if (opcionesPorRef.has(ref)) contexto.opciones = opcionesPorRef.get(ref);
      else {
        // Sin validación resolvible: si el valor precargado nombra un rango
        // definido del libro, la familia de nombres definidos es su lista
        // permitida (la celda «selectora» de FO-24).
        const familia = libro.opcionesSelectoras(conTexto.get(ref));
        if (familia) contexto.opciones = familia;
      }
      const id = porAncla.has(ref) ? `hoja${indice}!${porAncla.get(ref)}` : `hoja${indice}!${ref}`;
      candidatos.push({ id, tipo: 'valor', texto: conTexto.get(ref), contexto });
      valores += 1;
    };
    for (const { ref } of [...lineas, ...lineasConCaja]) {
      const vecino = refDe(filaDe(ref), columnaDe(ref) + 1);
      if (conTexto.has(vecino)) agregarValor(vecino);
    }
    for (const ref of opcionesPorRef.keys()) {
      if (conTexto.has(ref)) agregarValor(ref);
    }
    // (16-dic) Las celdas con validación NO resoluble (INDIRECT/#REF! rotos
    // de SuiteVE) que traen valor precargado también son candidatas «valor»:
    // la validación las declara parte del formulario aunque su lista no se
    // pueda leer — el valor precargado debe poder reemplazarse (y alimentar
    // a opcionesSelectoras) aunque la referencia no aparezca en
    // opcionesPorRef ni sea vecina de una etiqueta «linea».
    for (const validacion of validacionesDeHoja(xml)) {
      for (const ref of refsDeSqref(validacion.sqref)) {
        if (conTexto.has(ref)) agregarValor(ref);
      }
    }
    hojas.push({ nombre: hoja.nombre, conTexto: conTexto.size, vacias: vacias.length, lineas: lineas.length + etiquetasLinea.length, valores });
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
    const valores = hojas.reduce((total, hoja) => total + (hoja.valores || 0), 0);
    return {
      tipo: 'xlsx',
      candidatos,
      resumen: `xlsx: ${hojas.length} hojas, ${candidatos.length} celdas diligenciables${valores ? `, ${valores} valores precargados` : ''}.`,
    };
  }

  const error = new Error(`Extensión no soportada para extracción: ${extension}`);
  error.estado = 415;
  throw error;
}
