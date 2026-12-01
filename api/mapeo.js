import * as plantillas from './plantillas.js';

/** Menú cerrado de transformaciones que el modelo puede elegir. */
const TRANSFORMACIONES = [
  'ninguna',
  'mayusculas',
  'minusculas',
  'fecha',
  'pesos',
  'numero',
  'si_no',
  'x',
  'lista',
  'jornada',
  'catalogo',
];

/** Generaciones en curso, para que N solicitudes simultáneas de un mismo
 *  attId nuevo compartan una única llamada a la IA. */
const mapasEnProceso = new Map();

const PROMPT_SISTEMA = [
  'Eres un asistente que mapea espacios vacíos de formularios institucionales (Word o Excel) con los campos de un esquema de datos JSON.',
  'Recibirás "documento": los espacios vacíos del formulario (candidatos), cada uno con su id, su tipo y el contexto (texto de la etiquiqueta vecina), y "esquema": las entidades con sus campos descritos.',
  'Devuelve "entradas" que relacionen cada espacio diligenciable con exactamente una ruta del esquema y una transformación.',
  'Reglas:',
  '1. Usa ids y rutas EXACTOS de lo recibido; nunca inventes.',
  '2. Una misma ruta puede mapearse a varios espacios (el dato se repite en el formato), pero un mismo id no puede repetirse.',
  '3. Ignora los espacios que no correspondan a ningún campo (firmas, «elaborado por», fechas de elaboración del formato, numeración de páginas); simplemente no los incluyas.',
  '4. Transformaciones: "ninguna" por defecto; "mayusculas" para nombres propios que el formato pide en mayúsculas; "fecha" para fechas ISO; "pesos" para montos en pesos colombianos; "numero" para cifras planas; "si_no" para respuestas Sí/No; "x" para marcar casillas; "lista" para arreglos de valores; "jornada" para objetos { inicio, fin } de horarios; "catalogo" para códigos con catálogo (tipo de documento o nivel de riesgo).',
  '5. Si el contexto del espacio no coincide con ningún campo del esquema, no lo incluyas.',
  'Responde únicamente JSON conforme al esquema indicado.',
].join(' ');

/** Todas las rutas del esquema en notación de puntos (entidad.campo). */
function rutasDelEsquema(esquema) {
  const rutas = [];
  for (const [entidad, definicion] of Object.entries(esquema)) {
    for (const campo of definicion.campos) rutas.push(`${entidad}.${campo.nombre}`);
  }
  return rutas;
}

/** Depura la respuesta de la IA contra ids, rutas y transformaciones válidas. */
function validarEntradas(brutas, idsCandidatos, rutas) {
  const validas = [];
  const vistos = new Set();
  for (const entrada of brutas || []) {
    if (!entrada || typeof entrada !== 'object') continue;
    const { objetivo, ruta, transformacion } = entrada;
    if (!idsCandidatos.has(objetivo)) {
      console.warn(`[mapa] Se descarta '${objetivo}': no es un id candidato válido.`);
      continue;
    }
    if (vistos.has(objetivo)) {
      console.warn(`[mapa] Se descarta '${objetivo}': id duplicado en la respuesta.`);
      continue;
    }
    if (!rutas.has(ruta)) {
      console.warn(`[mapa] Se descarta '${objetivo}': ruta '${ruta}' fuera del esquema.`);
      continue;
    }
    if (!TRANSFORMACIONES.includes(transformacion)) {
      console.warn(`[mapa] Se descarta '${objetivo}': transformación '${transformacion}' desconocida.`);
      continue;
    }
    vistos.add(objetivo);
    validas.push({ objetivo, ruta, transformacion });
  }
  return validas;
}

/** Llama a la IA con salida estructurada y persiste el mapa resultante. */
async function generarMapa(attId, { codigo, version, estructura, esquema, rutas }) {
  const idsCandidatos = new Set(estructura.candidatos.map((c) => c.id));
  const mapaVacio = {
    attId: String(attId),
    codigo,
    version: version || null,
    generado: new Date().toISOString(),
    modelo: null,
    entradas: [],
  };

  // Sin espacios diligenciables no hay nada que mapear: mapa vacío persistido.
  if (!estructura.candidatos.length) {
    console.warn(`[mapa] ${codigo}: la plantilla no tiene espacios diligenciables.`);
    await plantillas.guardarMapa(attId, mapaVacio);
    return mapaVacio;
  }

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    const error = new Error(
      'El servidor no tiene GEMINI_API_KEY configurada; no se puede generar el mapa de una versión nueva (las versiones ya mapeadas siguen funcionando).'
    );
    error.estado = 500;
    throw error;
  }

  const modelo = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const baseUrl = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/').replace(/\/?$/, '/');
  const url = `${baseUrl}chat/completions`;

  const esquemaRespuesta = {
    type: 'object',
    properties: {
      entradas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            objetivo: { type: 'string', description: 'id exacto del espacio vacío que se diligencia' },
            ruta: { type: 'string', enum: [...rutas] },
            transformacion: { type: 'string', enum: TRANSFORMACIONES },
          },
          required: ['objetivo', 'ruta', 'transformacion'],
          additionalProperties: false,
        },
      },
    },
    required: ['entradas'],
    additionalProperties: false,
  };

  console.log(
    `[mapa] ${codigo}: generando mapa con ${modelo} (attId ${attId}, ${estructura.candidatos.length} candidatos)...`
  );

  const respuesta = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelo,
      messages: [
        { role: 'system', content: PROMPT_SISTEMA },
        {
          role: 'user',
          content: JSON.stringify({
            documento: { codigo, version, candidatos: estructura.candidatos },
            esquema,
          }),
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'mapa_diligenciamiento', strict: true, schema: esquemaRespuesta },
      },
    }),
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    const error = new Error(
      `La IA respondió HTTP ${respuesta.status} al generar el mapa de '${codigo}'. ${detalle.slice(0, 300)}`
    );
    error.estado = 502;
    throw error;
  }

  const cuerpo = await respuesta.json();
  const contenido = (cuerpo.choices?.[0]?.message?.content || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();

  let brutas;
  try {
    brutas = JSON.parse(contenido).entradas;
  } catch (error) {
    const fallo = new Error(`La respuesta de la IA no es JSON válido para '${codigo}': ${error.message}`);
    fallo.estado = 502;
    throw fallo;
  }

  const entradas = validarEntradas(brutas, idsCandidatos, new Set(rutas));
  if (!entradas.length) {
    const error = new Error(
      `La IA no identificó campos diligenciables para '${codigo}'; revisa el prompt o borra cache-plantillas/${attId}/ y reintenta.`
    );
    error.estado = 502;
    throw error;
  }

  const mapa = {
    attId: String(attId),
    codigo,
    version: version || null,
    generado: new Date().toISOString(),
    modelo,
    entradas,
  };

  await plantillas.guardarMapa(attId, mapa);
  console.log(`[mapa] ${codigo}: mapa guardado con ${entradas.length} entradas en cache-plantillas/${attId}/mapa.json.`);
  return mapa;
}

/**
 * Obtiene el mapa de diligenciamiento de una versión: disco, concurrencia en
 * memoria o una única llamada a la IA por attId nuevo.
 * @param {string | number} attId - Versión del documento en SuiteVE.
 * @param {object} contexto - { codigo, version, estructura, esquema }.
 * @returns {Promise<object>} mapa.json de la versión.
 */
export async function obtenerMapa(attId, { codigo, version, estructura, esquema }) {
  const enDisco = await plantillas.leerMapa(attId);
  if (enDisco) {
    console.log(`[mapa] ${codigo}: mapa leído de disco (attId ${attId}, ${(enDisco.entradas || []).length} entradas).`);
    return enDisco;
  }

  const enCurso = mapasEnProceso.get(attId);
  if (enCurso) {
    console.log(`[mapa] ${codigo}: ya hay una generación en curso para attId ${attId}; se reutiliza.`);
    return enCurso;
  }

  const rutas = rutasDelEsquema(esquema);
  const tarea = generarMapa(attId, { codigo, version, estructura, esquema, rutas }).finally(() => {
    mapasEnProceso.delete(attId);
  });
  mapasEnProceso.set(attId, tarea);
  return tarea;
}
