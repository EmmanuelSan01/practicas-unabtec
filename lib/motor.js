import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { enumerarParrafos, rutasDocx, listarHojas, textosCompartidos, ranurasInline } from './extractor.js';
import { CATALOGOS_POR_RUTA } from './esquema-datos.js';
import { resolverRuta, coincideCasilla, opcionQueCoincide, aplicarTransformacion } from './motor-texto.js';
import { parsearObjetivoDocx, escribirEnBloque } from './motor-docx.js';
import { escribirCelda } from './motor-xlsx.js';

/**
 * Flujo común de diligenciamiento: resuelve las rutas del mapa y prepara las
 * escrituras (transformaciones, casillas, alternativas y desplegables); la
 * escritura final la implementa cada subclase según el formato.
 */
class Diligenciador {
  diligenciar(bufferPlantilla, mapa, datos) {
    const escrituras = this.#prepararEscrituras(mapa, datos);

    if (!escrituras.length) {
      console.warn('[motor] Ninguna entrada del mapa tenía datos; se entrega la plantilla sin diligenciar.');
      return { buffer: bufferPlantilla, escritos: 0 };
    }

    return this.escribir(bufferPlantilla, escrituras);
  }

  #prepararEscrituras(mapa, datos) {
    const escrituras = [];
    for (const entrada of mapa.entradas || []) {
      const crudo = resolverRuta(datos, entrada.ruta);

      // «eliminarFinal»: bloque condicional al FINAL del documento (FO-23:
      // panel de firma del representante legal, solo para menores de edad).
      // Con dato, el bloque se conserva y lo llenan sus propias entradas;
      // sin dato (el frontend omite la clave para mayores de edad), la
      // escritura viaja como orden de recortar del objetivo al final del cuerpo.
      if (entrada.transformacion === 'eliminarFinal') {
        const ausente = crudo === null || crudo === undefined || crudo === '';
        if (ausente) escrituras.push({ entrada, valor: '', eliminarFinal: true });
        else console.log(`[motor] '${entrada.ruta}' presente: el bloque final se conserva.`);
        continue;
      }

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
    return escrituras;
  }

  // Método abstracto: cada subclase implementa la escritura de su formato.
  escribir(bufferPlantilla, escrituras) {
    throw new Error('El diligenciador base no implementa escribir().');
  }
}

class DiligenciadorDocx extends Diligenciador {
  // Diligencia un .docx según las escrituras agrupadas por id (archivo:indice#n).
  escribir(buffer, escrituras) {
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
        eliminarFinal: escritura.eliminarFinal || false,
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

      // «eliminarFinal»: panel condicional del final del documento que no
      // aplica (FO-23 sin representante legal: estudiante mayor de edad). Se
      // recorta desde el párrafo objetivo hasta el <w:sectPr> final del cuerpo
      // (se conserva: guarda página y secciones) ANTES de escribir, para que
      // los offsets de los bloques anteriores sigan intactos; las escrituras
      // del tramo eliminado se descartan.
      let indiceCorte = null;
      for (const [indice, items] of porIndice) {
        if (items.some((item) => item.eliminarFinal) && (indiceCorte === null || indice < indiceCorte)) {
          indiceCorte = indice;
        }
      }
      if (indiceCorte !== null) {
        const bloqueCorte = bloques[indiceCorte];
        if (!bloqueCorte) {
          console.warn(`[motor] Índice ${indiceCorte} fuera de rango en '${nombre}': no se elimina el bloque final.`);
        } else {
          const coincidenciaSect = [...xml.matchAll(/<w:sectPr(?:\s|>)/g)].pop();
          const finCorte = coincidenciaSect && coincidenciaSect.index > bloqueCorte.inicio
            ? coincidenciaSect.index
            : xml.lastIndexOf('</w:body>') > bloqueCorte.inicio
              ? xml.lastIndexOf('</w:body>')
              : bloqueCorte.fin;
          xml = xml.slice(0, bloqueCorte.inicio) + xml.slice(finCorte);
          for (const indice of [...porIndice.keys()]) {
            if (indice >= indiceCorte) porIndice.delete(indice);
          }
          console.log(`[motor] Bloque final de '${nombre}' eliminado desde el índice ${indiceCorte}.`);
        }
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
          return (ranuraA?.inicio ?? -1) - (ranuraB?.inicio ?? -1);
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
}

class DiligenciadorXlsx extends Diligenciador {
  // Diligencia un .xlsx según las escrituras agrupadas por id (hojaN!Ref o hojaN!A1:B2).
  escribir(buffer, escrituras) {
    const archivosZip = unzipSync(new Uint8Array(buffer));
    const hojas = listarHojas(archivosZip);
    const compartidos = textosCompartidos(archivosZip);

    // Las casillas condicionales comparan con el tipo impreso a la derecha de la
    // celda, algo que hoy solo sabe resolver el escritor de Word.
    const aplicables = escrituras.filter((escritura) => {
      if (escritura.eliminarFinal) {
        console.warn(`[motor] '${escritura.entrada.objetivo}': eliminarFinal solo aplica a .docx; se omite en xlsx.`);
        return false;
      }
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
}

// Elige la subclase correspondiente a la extensión o falla con 415.
function diligenciadorPara(extension) {
  if (extension === '.docx') return new DiligenciadorDocx();
  if (extension === '.xlsx') return new DiligenciadorXlsx();

  const error = new Error(`Extensión no soportada para diligenciamiento: ${extension}`);
  error.estado = 415;
  throw error;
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
  return diligenciadorPara(extension).diligenciar(bufferPlantilla, mapa, datos);
}
