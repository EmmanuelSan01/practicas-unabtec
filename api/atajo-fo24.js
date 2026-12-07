/**
 * Atajo específico y removible para GDO02-02-FO-24 («Informe de Seguimiento
 * fase práctica», V9).
 *
 * Problema: el formato trae una hoja de instructivo (~1000 filas) y tres hojas
 * de plantilla («FORMATO IS1/IS2/IS3», índices 2-4 en V9: el índice 1 es una
 * hoja oculta de configuración que el extractor ya ignora, aunque sí desplaza
 * la numeración). La estructura completa son ~480 candidatos y la IA tarda
 * demasiado o se queda sin responder.
 *
 * Solución: recortar los candidatos ANTES de consultar a la IA — solo hojas
 * de plantilla (todo excepto el instructivo, índice 0) y solo sus primeras
 * FILAS_ANALIZADAS filas, donde viven los campos diligenciables (filas 9-12:
 * programa, semestre, estudiante, cohorte, empresa, período y área). El resto
 * de cada hoja es la zona de criterios de calificación y texto libre que
 * redactan estudiante y tutor, fuera del esquema por diseño.
 *
 * El recorte solo reduce lo que la IA ve: el motor escribe únicamente lo que
 * diga el mapa resultante, así que nada fuera de la ventana se toca.
 *
 * RETIRO: cuando exista una solución general (p. ej. poda semántica de
 * candidatos en el extractor), borre este archivo y, en api/download.js, la
 * importación y la llamada marcadas con «atajo FO-24». Un mapa ya generado en
 * cache-plantillas/<attId>/mapa.json sigue funcionando sin este módulo: sus
 * ids son un subconjunto de la estructura completa.
 */

const CODIGO = 'GDO02-02-FO-24';
const FILAS_ANALIZADAS = 12;

/** Fila (1-based) del ancla de un id de candidato xlsx («hoja2!C10:G10» → 10). */
function filaDeId(id) {
  const coincide = String(id).match(/^hoja\d+![A-Z]+(\d+)/);
  return coincide ? Number(coincide[1]) : 0;
}

/**
 * Devuelve la estructura con la que se generará el mapa de un código. Hoy
 * solo interviene en FO-24; cualquier otro código (o un recorte que no dejara
 * nada, señal de que la plantilla cambió de forma) devuelve la estructura
 * intacta.
 * @param {string} codigo - Código del documento solicitado.
 * @param {object} estructura - Salida de extraerEstructura (no se muta).
 * @returns {object} Estructura (misma forma) con la que llamar a obtenerMapa.
 */
export function prepararEstructura(codigo, estructura) {
  if (codigo !== CODIGO || estructura.tipo !== 'xlsx') return estructura;

  const candidatos = estructura.candidatos.filter((candidato) => {
    const hoja = String(candidato.id).match(/^hoja(\d+)!/);
    if (!hoja) return true; // forma desconocida: se conserva (fail-open)
    if (Number(hoja[1]) < 1) return false; // hoja 0: el instructivo
    return filaDeId(candidato.id) <= FILAS_ANALIZADAS;
  });

  if (!candidatos.length) {
    console.warn('[atajo FO-24] El recorte no dejó candidatos; se usa la estructura completa.');
    return estructura;
  }

  console.log(
    `[atajo FO-24] ${estructura.candidatos.length} -> ${candidatos.length} candidatos ` +
    `(hojas de plantilla, filas 1-${FILAS_ANALIZADAS}).`
  );
  return {
    ...estructura,
    candidatos,
    resumen: `${estructura.resumen} · atajo FO-24: ${candidatos.length} candidatos (hojas de plantilla, filas 1-${FILAS_ANALIZADAS}).`,
  };
}
