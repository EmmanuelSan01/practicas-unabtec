import dedent from 'dedent';
import * as plantillas from './plantillas.js';

// Menú cerrado de transformaciones que el modelo puede elegir.
const TRANSFORMACIONES = ['ninguna', 'mayusculas', 'minusculas', 'fecha', 'fechaLarga', 'pesos', 'numero', 'si_no', 'x', 'lista', 'jornada', 'catalogo'];

/** Generaciones en curso, para que N solicitudes simultáneas de un mismo
 *  attId nuevo compartan una única llamada a la IA. */
const mapasEnProceso = new Map();

/** Mensaje de sistema estático: idéntico en cada llamada para que el
 *  endpoint reutilice el prefijo cacheado; solo los candidatos son dinámicos. */
function mensajeSistema(esquema, rutas) {
  return dedent`
    Eres un asistente que mapea espacios diligenciables de formularios institucionales (Word o Excel) con los campos de un esquema de datos JSON.
    Recibirás "documento": { codigo, version, candidatos }, donde cada candidato es un espacio diligenciable con su id, su tipo y el contexto (texto de la etiqueta vecina). El esquema con las entidades y sus campos descritos está al final de este mensaje.
    Tipos de candidato:
    - "celda": ranura vacía junto a una etiqueta (en contexto.izquierda o contexto.arriba; en Excel, contexto.columna lista las demás etiquetas de esa columna: úsalo para identificar el bloque, p. ej. estudiante vs. tutor vs. profesor monitor). Cuando el id es un rango (hoja0!B13:C13) la ranura es un área combinada del formato: prefíerela sobre celdas sueltas que compartan la misma etiqueta.
    - "vacio": párrafo vacío del cuerpo, tras una etiqueta (contexto.anterior).
    - "raya": línea de relleno (___).
    - "linea": etiqueta con espacio para completar en el mismo sitio ("Etiqueta: ___" en Word, o una celda tipo "AM:    " en Excel): el valor se escribe a continuación de la etiqueta.
    - "marcador": texto de muestra con un patrón de relleno; el campo "patron" es el fragmento EXACTO que se sustituye (cadenas de X, tokens como "DD de MMMM de AAAA" o "(00,0)", o el prompt de un control de contenido de Word como "Haga clic o pulse aquí para escribir texto." / "Elija un elemento."): el resto de la frase se conserva; el campo "texto" puede estar recortado al entorno del patrón.
    Devuelve "entradas" que relacionen cada espacio diligenciable con exactamente una ruta del esquema y una transformación.
    Reglas:
    1. Usa ids y rutas EXACTOS de lo recibido; nunca inventes. Un mismo id no puede repetirse; una misma ruta sí puede mapearse a varios espacios cuando el formato pide ese dato en varios lugares. Los ids con sufijo #n ("document:8#1", "document:8#2") son patrones distintos dentro del mismo párrafo: cada uno se mapea por separado.
    2. NO repitas un mismo dato en las filas de tablas repetitivas (calendarios por semestre, listados de varios practicantes, secciones alternativas por tipo de vinculación): si el esquema no tiene el dato concreto de esa fila, déjala vacía.
    3. Ignora los espacios que no correspondan a ningún campo: firmas, datos del coordinador o de la universidad (nombre, cargo, móvil, e-mail del responsable del programa), facultad, programa académico, radicados, y las columnas SÍ/NO de verificaciones que diligencia el coordinador. Simplemente no los incluyas.
    4. Si un candidato sigue pareciendo espaciado o margen del formato, no lo incluyas.
    5. En "marcador" elige la transformación que produzca el texto natural del patrón: "fecha" para patrones tipo DD/MM/AAAA, "fechaLarga" para "DD de MMMM de AAAA", "numero" para "(00,0)", "pesos" para montos.
    6. Transformaciones: "ninguna" por defecto; "mayusculas"/"minusculas" cuando el formato pide el texto en mayúsculas o minúsculas; "fecha" (ISO -> DD/MM/AAAA); "fechaLarga" (ISO -> "D de mes de AAAA"); "pesos" (COP con formato); "numero" (cifra plana); "si_no" (Sí/No); "x" (marcar casilla); "lista" (arreglo a texto separado por comas); "jornada" ({ inicio, fin } -> "inicio a fin"); "catalogo" (código a etiqueta, para tipo de documento y nivel de riesgo).
    Rutas válidas del esquema (usa solo estas, escritas exactamente igual): ${rutas.join(', ')}.
    Formato de respuesta: únicamente un objeto JSON {"entradas": [...]}, donde cada entrada es una tupla [id, ruta, transformacion] con el id exacto de un candidato, una ruta válida y una transformación de la lista anterior.
    Ejemplo: {"entradas":[["hoja0!B13:C13","practica.periodoAcademico","ninguna"],["document:8#1","estudiante.nombre","ninguna"]]}
    Esquema de datos:
    ${JSON.stringify(esquema)}
  `;
}

// Todas las rutas del esquema en notación de puntos (entidad.campo).
function rutasDelEsquema(esquema) {
  const rutas = [];
  for (const [entidad, definicion] of Object.entries(esquema)) {
    for (const campo of definicion.campos) rutas.push(`${entidad}.${campo.nombre}`);
  }
  return rutas;
}

// Depura la respuesta de la IA contra ids, rutas y transformaciones válidas.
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

/** Acepta tuplas [id, ruta, transformacion] u objetos {objetivo, ruta,
 *  transformacion} y unifica al formato que espera validarEntradas. */
function normalizarEntradas(brutas) {
  if (!Array.isArray(brutas)) return [];
  const entradas = [];
  for (const item of brutas) {
    if (Array.isArray(item) && item.length === 3) {
      entradas.push({ objetivo: item[0], ruta: item[1], transformacion: item[2] });
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      entradas.push({ objetivo: item.objetivo, ruta: item.ruta, transformacion: item.transformacion });
    }
  }
  return entradas;
}

/** Extrae las entradas del contenido de la respuesta: descarta razonamiento
 *  embebido <think> y vallas de código antes del JSON.parse. */
function extraerEntradas(contenido) {
  const limpio = contenido
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const datos = JSON.parse(limpio);
  const brutas = Array.isArray(datos) ? datos : datos?.entradas;
  if (!Array.isArray(brutas)) throw new Error('no contiene el arreglo "entradas".');
  return brutas;
}

// Formato de respuesta pedido al endpoint: json_object (default), json_schema o ninguno.
const FORMATO_RESPUESTA = (process.env.MAPEO_RESPONSE_FORMAT || 'json_object').toLowerCase();

// Cascada de configuraciones, de la más completa a la mínima. Ante un HTTP
// 400 se degrada un nivel y el aceptado queda memoizado por proceso.
const NIVELES =
  FORMATO_RESPUESTA === 'ninguno'
    ? ['soloThinking', 'minimo']
    : ['formatoYThinking', 'soloFormato', 'soloThinking', 'minimo'];
let nivelAceptado = null;

// Esquema de salida en tuplas, sin strict ni enums: guía la forma sin máscaras gramaticales pesadas.
function esquemaTuplas() {
  return {
    type: 'object',
    properties: {
      entradas: {
        type: 'array',
        items: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
      },
    },
    required: ['entradas'],
    additionalProperties: false,
  };
}

/** Payload de cada nivel sobre la base común: temperature 0 para
 *  decodificación determinista, tope de salida y el formato/extras según el nivel. */
function armarPayload(nivel, modelo, mensajes) {
  const payload = { model: modelo, messages: mensajes, temperature: 0, max_tokens: 4096 };
  if (nivel === 'formatoYThinking' || nivel === 'soloFormato') {
    payload.response_format =
      FORMATO_RESPUESTA === 'json_schema'
        ? { type: 'json_schema', json_schema: { name: 'mapa_diligenciamiento', schema: esquemaTuplas() } }
        : { type: 'json_object' };
  }
  if (nivel === 'formatoYThinking' || nivel === 'soloThinking') {
    payload.reasoning_effort = 'none';
    payload.chat_template_kwargs = { enable_thinking: false };
  }
  return payload;
}

/** Envía un payload y devuelve el contenido del mensaje de la respuesta; el
 *  HTTP 400 se conserva como señal para la cascada y el resto falla como 502. */
async function enviarPayload(url, apiKey, payload) {
  const respuesta = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (respuesta.ok) {
    const cuerpo = await respuesta.json();
    return cuerpo.choices?.[0]?.message?.content || '';
  }
  const detalle = await respuesta.text().catch(() => '');
  const error = new Error(`La IA respondió HTTP ${respuesta.status} al generar el mapa. ${detalle.slice(0, 300)}`);
  error.estado = respuesta.status === 400 ? 400 : 502;
  throw error;
}

// Llama al modelo recorriendo la cascada y memoizando el primer nivel aceptado.
async function llamarModelo(url, apiKey, modelo, mensajes) {
  if (nivelAceptado) {
    try {
      return await enviarPayload(url, apiKey, armarPayload(nivelAceptado, modelo, mensajes));
    } catch (error) {
      if (error.estado !== 400) throw error;
      console.warn(`[mapa] El endpoint rechazó el nivel memoizado '${nivelAceptado}' (HTTP 400); se re-explora la cascada.`);
      nivelAceptado = null;
    }
  }

  let ultimoError;
  for (const nivel of NIVELES) {
    try {
      const contenido = await enviarPayload(url, apiKey, armarPayload(nivel, modelo, mensajes));
      nivelAceptado = nivel;
      return contenido;
    } catch (error) {
      if (error.estado !== 400) throw error;
      console.warn(`[mapa] El endpoint rechazó el nivel '${nivel}' (HTTP 400); se degrada la configuración.`);
      ultimoError = error;
    }
  }
  ultimoError.estado = 502;
  throw ultimoError;
}

// Llama a la IA con salida estructurada y persiste el mapa resultante.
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

  const modelo = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
  const baseUrl = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/').replace(/\/?$/, '/');
  const url = `${baseUrl}chat/completions`;

  const mensajes = [
    { role: 'system', content: mensajeSistema(esquema, rutas) },
    { role: 'user', content: JSON.stringify({ codigo, version, candidatos: estructura.candidatos }) },
  ];

  console.log(
    `[mapa] ${codigo}: generando mapa con ${modelo} (attId ${attId}, ${estructura.candidatos.length} candidatos)...`
  );

  // Un reintento si la respuesta no trae un JSON válido.
  let brutas;
  for (let intento = 1; intento <= 2; intento += 1) {
    const contenido = await llamarModelo(url, apiKey, modelo, mensajes);
    try {
      brutas = extraerEntradas(contenido);
      break;
    } catch (error) {
      if (intento === 2) {
        const fallo = new Error(`La respuesta de la IA no es JSON válido para '${codigo}': ${error.message}`);
        fallo.estado = 502;
        throw fallo;
      }
      console.warn(`[mapa] ${codigo}: la respuesta no fue JSON válido; se reintenta.`);
    }
  }

  const entradas = validarEntradas(normalizarEntradas(brutas), idsCandidatos, new Set(rutas));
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
