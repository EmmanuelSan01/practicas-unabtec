import { CATALOGOS_POR_RUTA } from './esquema-datos.js';

// Escapa los caracteres que no pueden ir sueltos en el texto de un XML.
export function escaparXml(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Resuelve una ruta de puntos (ej.: estudiante.nombre) sobre el objeto datos.
export function resolverRuta(datos, ruta) {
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
export function normalizarComparacion(texto) {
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
export function coincideCasilla(valor, etiqueta) {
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

export function numeroDeOrdinal(texto) {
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
export function opcionQueCoincide(valor, opciones) {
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

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Aplica una transformación del menú cerrado al valor resuelto.
export function aplicarTransformacion(crudo, transformacion, ruta) {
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
      return `${Number(coincide[3])} de ${MESES_LARGOS[Number(coincide[2]) - 1] || coincide[2]} de ${coincide[1]}`;
    }
    case 'fechaDia':
    case 'fechaMes':
    case 'fechaAnio': {
      // Partes de una fecha ISO para las tres ranuras separadas de la fecha
      // de FO-23 («a los ___ días del mes de ___ de dos mil ___»): el día sin
      // cero a la izquierda, el mes en minúscula y el año de 4 dígitos.
      const coincide = String(crudo).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!coincide) return String(crudo);
      if (transformacion === 'fechaDia') return String(Number(coincide[3]));
      if (transformacion === 'fechaMes') return MESES_LARGOS[Number(coincide[2]) - 1] || coincide[2];
      return coincide[1];
    }
    case 'semestre':
      // FO-37: el control «Semestre» imprime «Semestre» y la palabra de prosa
      // que lo sigue («semestre») forman UNA ranura; el documento debe leerse
      // «Segundo Semestre».
      return crudo == null || crudo === '' ? null : `${crudo} Semestre`;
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
    default: {
      // «fecha+N»: la fecha ISO desplazada N días en formato DD/MM/AAAA
      // (FO-22: los escenarios de práctica llevan la fecha de inicio + 4 días).
      const desplazamiento = String(transformacion).match(/^fecha\+(\d+)$/);
      if (desplazamiento) {
        const coincide = String(crudo).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!coincide) return String(crudo);
        const fecha = new Date(Date.UTC(
          Number(coincide[1]),
          Number(coincide[2]) - 1,
          Number(coincide[3]) + Number(desplazamiento[1])
        ));
        const dia = String(fecha.getUTCDate()).padStart(2, '0');
        const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
        return `${dia}/${mes}/${fecha.getUTCFullYear()}`;
      }
      return crudo == null ? null : String(crudo);
    }
  }
}
