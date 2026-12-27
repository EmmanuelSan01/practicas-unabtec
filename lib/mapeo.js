import dedent from 'dedent';
import * as plantillas from './plantillas.js';
import { MAPAS_BASE } from './mapas-base.js';

// ==========================================
// CONSTANTES Y CONFIGURACIÓN
// ==========================================

// Menú cerrado de transformaciones que el modelo puede elegir.
const TRANSFORMACIONES = ['ninguna', 'mayusculas', 'minusculas', 'fecha', 'fechaLarga', 'pesos', 'numero', 'si_no', 'x', 'x_izquierda', 'x_arriba', 'alternativa', 'lista', 'jornada', 'catalogo', 'reemplazar', 'desplegable'];
const TRANSFORMACIONES_VALIDAS = new Set(TRANSFORMACIONES);

// Auditoría por campo tras el mapa (0 la desactiva; por defecto activa —
// la etapa de entrega prioriza la precisión sobre la latencia).
const AUDITORIA_ACTIVA = (process.env.MAPEO_AUDITORIA ?? '1') !== '0';

// Filas que el esquema modela para las tablas repetitivas CON datos por fila:
// periodos de práctica de la vinculación y rotación por áreas del plan.
const CAMPOS_PERIODO = ['semestre', 'inicioClases', 'finClases', 'inicioFasePractica', 'finFasePractica', 'areaRotacion'];
const CAMPOS_ROTACION = ['area', 'actividades', 'dias', 'tutor', 'objetivo'];
const FILAS_PERIODO = 4;
const FILAS_ROTACION = 8;

/** Rutas indexadas de las tablas repetitivas (practica.periodos.0.semestre…). */
function rutasIndexadas() {
  const rutas = [];
  for (let i = 0; i < FILAS_PERIODO; i += 1) {
    for (const campo of CAMPOS_PERIODO) rutas.push(`practica.periodos.${i}.${campo}`);
  }
  for (let i = 0; i < FILAS_ROTACION; i += 1) {
    for (const campo of CAMPOS_ROTACION) rutas.push(`practica.rotaciones.${i}.${campo}`);
  }
  return rutas;
}

const NOMBRE_ESQUEMA = 'mapa_diligenciamiento';
const MAX_TOKENS_SALIDA = 4096;
// Intento 1 en limpio; 2, con la retroalimentación del diagnóstico; 3, otra vez
// en limpio: reintentar CON retroalimentación degrada la respuesta de este
// modelo (repetía la ruta 16 veces tras el reproche), pero otra corrida fresca
// aprovecha la varianza entre corridas.
const MAX_INTENTOS = 3;
const URL_BASE_POR_DEFECTO = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const MODELO_POR_DEFECTO = 'gemini-3-flash-preview';

// Espera ante un HTTP 429 del endpoint (límite de peticiones por minuto): se
// usa lo que el endpoint declara (Retry-After o el aviso del cuerpo), con
// tope de 60 s y default prudente si no declara nada.
const TOPE_ESPERA_429 = 60;
const ESPERA_429_POR_DEFECTO = 15;

// Formato de respuesta pedido al endpoint: json_object (default), json_schema o ninguno.
const FORMATO_RESPUESTA = (process.env.MAPEO_RESPONSE_FORMAT || 'json_object').toLowerCase();
const CON_FORMATO = FORMATO_RESPUESTA !== 'ninguno';

// MAPEO_THINKING del .env (o '1' por defecto): '0' intenta desactivarlo en
// cualquier plantilla, .docx incluida (15-dic: históricamente solo .xlsx —
// el FO-29 sin thinking sobre-mapeó en la primera corrida —, pero las
// regeneraciones docx del 15-dic mostraron varianza severa CON thinking, así
// que el parámetro se mide de nuevo contra el pipeline actual: auditoría por
// campo, reparaciones y contexto «siguiente»). El endpoint decide: si
// rechaza la configuración (HTTP 400), la cascada degrada al modo nativo.
function debeDesactivarThinking(tipo) {
  return (process.env.MAPEO_THINKING ?? '1') === '0';
}

/**
 * Cascada de configuraciones, de la más completa a la mínima. Ante un HTTP 400
 * se degrada un nivel y el aceptado queda memoizado por proceso y modo.
 */
const NIVELES_BASE = [
  { nombre: 'formatoYThinking', formato: true, sinThinking: true },
  { nombre: 'soloFormato', formato: true, sinThinking: false },
  { nombre: 'soloThinking', formato: false, sinThinking: true },
  { nombre: 'minimo', formato: false, sinThinking: false },
].filter((nivel) => !nivel.formato || CON_FORMATO);

// Reglas de sanidad: cobertura masiva de rutas LLANAS o repeticiones en serie
// de una ruta son basura del modelo. Las rutas indexadas de las tablas por
// fila (practica.periodos.N.*, practica.rotaciones.N.*) quedan EXENTAS del
// conteo de cobertura: son el mapeo legítimo de «Datos de la práctica» y de
// la rotación (FO-37: 24 celdas de periodos + 17 de carta = 41 de 63, un mapa
// completo que el umbral plano rechazaba en la regeneración del 15-dic).
// La cobertura plana solo se evalúa en plantillas con suficientes candidatos:
// el atajo FO-24 deja ~30 (7 campos legítimos por hoja) y marcar 21 entradas
// válidas supera el 60 % sin ser sobre-mapeo (falso positivo del 18-dic).
// El resto de formatos ronda los 58-61+ candidatos, así que 40 conserva la
// red de sanidad donde importa.
const MIN_CANDIDATOS_PARA_COBERTURA = 40;
const COBERTURA_MAXIMA = 0.6;
const MAX_REPETICIONES_POR_RUTA = 8;

/** ¿Ruta indexada de una tabla por fila (exenta de cobertura y repetición)? */
function esRutaIndexada(ruta) {
  return /^practica\.(periodos|rotaciones)\.\d+\./.test(String(ruta));
}

// ==========================================
// ESTADO EN MEMORIA (por proceso)
// ==========================================

/** Generaciones en curso, para que N solicitudes simultáneas de un mismo
 *  attId nuevo compartan una única llamada a la IA. */
const mapasEnProceso = new Map();

const nivelAceptadoPorModo = { endpoint: null, sinThinking: null };

// Un JSON inválido en la primera llamada pasa los reintentos a esquema estricto.
let preferirEstricto = false;

// Si el endpoint rechaza el esquema estricto (HTTP 400) no se vuelve a intentar
// en este proceso: cada intento fallido costaría un viaje de red inútil.
let estrictoSoportado = true;

// ==========================================
// PROMPT
// ==========================================

/** Mensaje de sistema estático: idéntico en cada llamada para que el
 *  endpoint reutilice el prefijo cacheado; solo los candidatos son dinámicos. */
function mensajeSistema(esquema, rutas) {
  return dedent`
    Eres un asistente que mapea espacios diligenciables de formularios institucionales (Word o Excel) con los campos de un esquema de datos JSON.
    Recibirás "documento": { codigo, version, candidatos }, donde cada candidato es un espacio diligenciable con su id, su tipo y el contexto (texto de la etiqueta vecina). En los candidatos del cuerpo (Word, sin celda), "contexto.siguiente" trae el texto del párrafo posterior: en los bloques de firma, el cargo o título que identifica al firmante suele ir DEBAJO del espacio del nombre («Nombre Completo ___» y el título en el párrafo siguiente) — usa ambos lados para identificar a quién pertenece cada firma. En los candidatos en celda, "contexto.celda" trae el texto de la PROPIA celda: cuando el título del firmante y su rótulo viven en la misma celda que la ranura (FO-22: «Firma del estudiante / Nombre y apellidos: / XXXXX»), es la única pista de quién firma. El esquema con las entidades y sus campos descritos está al final de este mensaje.
    Tipos de candidato:
    - "celda": ranura vacía junto a una etiqueta (en contexto.izquierda, contexto.arriba o —en Word— contexto.derecha, el texto de la celda de la derecha; en Excel, contexto.columna lista las demás etiquetas de esa columna: úsalo para identificar el bloque, p. ej. estudiante vs. tutor vs. docente de práctica). Con texto a ambos lados, la etiqueta de una celda es la que nombra SU dato: un rótulo a la derecha que termina en «:» pertenece a la celda siguiente, no a esta (solo el valor impreso de una casilla de selección, sin «:», se lee a la derecha). Cuando el id es un rango (hoja0!B13:C13) la ranura es un área combinada del formato: prefíerela sobre celdas sueltas que compartan la misma etiqueta. Si contexto.alias aparece, es el título interno del control de Word (p. ej. «Razón social del escenario»): úsalo como etiqueta del campo — manda sobre el texto circundante. Las casillas de selección (celdas vacías con el valor impreso a su derecha, p. ej. «Convenio», «Contrato laboral») SÍ se mapean: una entrada por casilla, todas al mismo campo con la transformación "x" — o con "x_izquierda" cuando el valor impreso está a la IZQUIERDA de la casilla — y el escritor marcará únicamente la que coincida con el dato.
    - "vacio": párrafo vacío del cuerpo, tras una etiqueta (contexto.anterior).
    - "raya": línea de relleno (___).
    - "linea": etiqueta con espacio para completar en el mismo sitio ("Etiqueta: ___" en Word, o una celda tipo "AM:    " o un rótulo terminado en «:» como «Nombre Estudiante:» en Excel): el valor se escribe a continuación de la etiqueta (en la misma celda).
    - "marcador": texto de muestra con un patrón de relleno; el campo "patron" es el fragmento EXACTO que se sustituye (cadenas de X, tokens como "DD de MMMM de AAAA" o "(00,0)", o el prompt de un control de contenido de Word como "Haga clic o pulse aquí para escribir texto." / "Elija un elemento."): el resto de la frase se conserva; el campo "texto" puede estar recortado al entorno del patrón.
    - "valor": celda de Excel o PÁRRAFO de Word con contenido PRECARGADO que se REEMPLAZA por completo (contexto.contenido o el propio texto es lo que trae: el programa de otro programa académico en Excel, o la persona que dejó impresa el acta bajo su rótulo de firma en Word). Se mapea igual que cualquier campo; la transformación decide cómo se escribe.
    Devuelve "entradas" que relacionen cada espacio diligenciable con exactamente una ruta del esquema y una transformación. Mapea una vez cada campo de los bloques de datos del formato (estudiante, empresa, práctica, tutor empresarial y la sesión estática del coordinador y del programa: rutas "sesion.*") y nada más: ni espaciado, ni texto libre, ni campos que no estén en el esquema. Ante un espacio genuinamente ambiguo, omítelo: una entrada equivocada daña el documento y una omitida se completa a mano.
    Reglas:
    1. Usa ids y rutas EXACTOS de lo recibido; nunca inventes. Un mismo id no puede repetirse; una misma ruta sí puede mapearse a varios espacios cuando el formato pide ese dato en varios lugares. Los ids con sufijo #n ("document:8#1", "document:8#2") son patrones distintos dentro del mismo párrafo: cada uno se mapea por separado.
    2. NO repitas un mismo dato en las filas de tablas repetitivas (calendarios por semanas, listados de varios practicantes, secciones alternativas por tipo de vinculación): si el esquema no tiene el dato concreto de esa fila, déjala vacía. EXCEPCIÓN: las tablas «Datos de la práctica» (Semestre de la práctica, Fase Aula, Fase Práctica, Áreas de Rotación) y la tabla de rotación (Actividades, Días, Tutor/Instructor, Objetivo) sí llevan un dato DISTINTO por fila: mapea la fila 1 con el índice 0, la 2 con el 1, y así sucesivamente (p. ej. fila 1 → "practica.periodos.0.semestre", fila 3 → "practica.rotaciones.2.objetivo"), hasta agotar las filas de la tabla. En «Datos de la práctica» mapea TODAS las columnas de cada fila ocupada, no solo las fechas: FO-37 tiene 6 celdas por fila — celda 0 Semestre ('practica.periodos.N.semestre'), celda 1 inicio de clases ('inicioClases'), celda 2 fin de clases ('finClases'), celda 3 inicio de fase práctica ('inicioFasePractica'), celda 4 fin de fase práctica ('finFasePractica'), celda 5 Áreas de Rotación ('areaRotacion'); FO-23 tiene 4 — celda 0 'semestre', celda 1 'inicioFasePractica', celda 2 'finFasePractica', celda 3 'areaRotacion' —. Las celdas 0 y última pueden no traer contexto arriba/izquierda: mapéalas igual por su fila y número de celda; no omitas ninguna columna. Las rutas indexadas son SOLO para las filas de esas tablas: las casillas de encabezado («Área de la empresa donde realizará la práctica», «Semestre o periodo») toman la ruta LLANA del esquema (p. ej. "practica.cursoPractica", "practica.semestre"), nunca la indexada del primer periodo. Las casillas de selección no son tablas repetitivas: cada casilla con su valor impreso a la derecha es una opción del MISMO campo y se mapea con "x" — o con "x_arriba" cuando el valor impreso está ENCIMA de la casilla (rejillas de verificación con columnas SÍ/NO: la celda de cada fila se marca comparando el rótulo de su columna). Las alternativas IMPRESAS de una pregunta de opciones (varias líneas de texto en la celda de respuesta, con el placeholder entre ellas, p. ej. «¿Quién asume el pago de la ARL?») se mapean TODAS al mismo campo con "alternativa": el escritor conservará la que coincida con el dato y vaciará las demás. Mapea TODOS los candidatos impresos de esa pregunta — los párrafos «valor» impresos Y el marcador/placeholder de la opción elegible, si lo hay — a la misma ruta con "alternativa": si omites un párrafo impreso, su texto queda visible en el documento. En las rejillas de verificación, cada fila que corresponde a un campo del esquema mapea TAMBIÉN sus celdas propias (fechas, nivel de riesgo, observaciones o fecha de certificación) aunque no traigan etiqueta propia: la fila se identifica por la pregunta de la primera columna. Si un área combinada y celdas sueltas comparten la misma etiqueta, mapea solo el área combinada: las celdas sueltas de más son otro practicante u otro periodo. Si mapeaste una etiqueta "linea", no añadas con la misma ruta el área vacía que la tenga como contexto: si el área está DEBAJO de la etiqueta es el mismo espacio visual (el valor se escribe a continuación de la etiqueta y el área queda vacía); si está AL LADO en la misma fila, el área es la caja de respuesta y la etiqueta solo el rótulo — mapea únicamente el área. La misma geometría aplica a las celdas de las tablas de Word: junto a una etiqueta de celda, la celda vacía vecina es la caja de respuesta. En el cuerpo del documento (sin tabla) la etiqueta "linea" ES la ranura: el valor se escribe a continuación de la etiqueta.
    3. Ignora los espacios que no correspondan a ningún campo del esquema: radicados («No. Rad.»), las cabeceras del formato (Código, Versión, Fecha de emisión, Hoja: metadatos del documento, ya traen valor), las RAYAS de firma en blanco (las líneas donde el firmante pone su puño) y el texto libre que redacta el estudiante cuando el esquema no lo modele. Simplemente no los incluyas; y sus ranuras vacías tampoco se reutilizan para otros campos: quedan en blanco. PERO los espacios de nombre, cargo, programa o contacto DENTRO de los bloques de firma (placeholders de X, frases guía o rayas entre palabra y palabra) SÍ son datos del esquema: mapea cada uno al firmante que identifica su bloque. Las rejillas de verificación por condiciones (cada fila una condición con casillas SÍ/NO) se diligencian a mano: ignora sus casillas SÍ/NO, pero SÍ mapea las celdas de la fila que el esquema modele (fechas, nivel de riesgo, el nombre de la ARL, quién la paga y la fecha de certificación) y la fila cuyo texto nombre un campo concreto; cada campo de la rejilla solo diligencia su propia fila. Tampoco mapees huecos de espacios dentro de prosa legal o narrativa que no correspondan a un dato del esquema: quedan en blanco. Las casillas de horario solo son las que tienen rótulo propio («AM:», «PM:», «Sábados:»); el texto fijo «Lunes a Viernes.» y las celdas vacías sueltas bajo «Hora:» o junto al encabezado «HORARIO DE LA JORNADA DE PRÁCTICA:» son espaciado del formato y quedan en blanco. En la rejilla «ASPECTOS A VERIFICAR» de FO-22, la fila de afiliación a la ARL (la que pregunta «¿El estudiante se encuentra afiliado a la ARL…?») tiene el bloque «FECHAS / RIESGO ARL» dividido en celdas: mapea fechaInicio a la celda con ese encabezado arriba (primera de la fila), fechaFin a la celda inmediatamente debajo en la misma columna (misma celda, fila siguiente) y nivelRiesgo (transformación "catalogo") a la celda inmediatamente contigua a la derecha de la de fechaFin: misma fila y número de celda de fechaFin + 1 (si fechaFin es fila 20 celda 3, nivelRiesgo es fila 20 celda 4, NO la celda 5 ni la de OBSERVACIONES); las celdas de OBSERVACIONES y las demás quedan en blanco. Los candidatos en celdas traen tabla/fila/celda: úsalos para identificar esa geometría. Una misma ruta no debe aparecer en más de 8 espacios del mapa: si crees necesitarlo, casi todas esas ranuras son manuales. Los datos del coordinador, de la facultad, del programa académico, del SNIES, de la modalidad y de la fecha actual SÍ están en el esquema (rutas "sesion.*"): mapea sus espacios como cualquier otro campo.
    4. Si un candidato sigue pareciendo espaciado o margen del formato, no lo incluyas.
    5. En "marcador" elige la transformación que produzca el texto natural del patrón: "fecha" para patrones tipo DD/MM/AAAA, "fechaLarga" para "DD de MMMM de AAAA", "numero" para "(00,0)", "pesos" para montos.
    6. Transformaciones: "ninguna" por defecto; "mayusculas"/"minusculas" cuando el formato pide el texto en mayúsculas o minúsculas; "fecha" (ISO -> DD/MM/AAAA); "fechaLarga" (ISO -> "D de mes de AAAA"); "pesos" (COP con formato); "numero" (cifra plana); "si_no" (Sí/No); "x" (marcar casilla: con valores booleanos escribe X si es verdadero; con textos —p. ej. el tipo de vinculación— escribe X solo en la casilla cuyo valor impreso a la DERECHA coincida con el dato, de modo que únicamente se marque la opción correcta); "x_izquierda" (igual que "x", pero para casillas cuyo valor impreso está a la IZQUIERDA de la casilla); "x_arriba" (igual que "x", pero para casillas cuyo valor impreso está ENCIMA, en el rótulo de la columna: rejillas SÍ/NO); "alternativa" (para las alternativas IMPRESAS de una pregunta de opciones: el escritor conserva la que coincide con el dato y vacía las demás); "lista" (arreglo a texto separado por comas); "jornada" ({ inicio, fin } -> "inicio a fin"); "catalogo" (código a etiqueta, para tipo de documento y nivel de riesgo); "reemplazar" (para candidatos "valor": sustituye el contenido precargado por el dato); "desplegable" (el espacio es una lista desplegable: cuando el contexto trae "opciones", el motor escoge de esa lista la opción que corresponde al dato y lo escribe reemplazando; úsala también en candidatos "valor" con "opciones", p. ej. el programa académico de la lista de FO-29; para los campos codificados con catálogo —'estudiante.tipoDocumento' y 'practica.nivelRiesgo'— usa SIEMPRE "catalogo", no "desplegable", aunque el candidato traiga "opciones"; una lista de numerales romanos corresponde a los ordinales del esquema — «Segundo» ↔ «II» — y se empareja igual). Si un candidato trae "opciones" cuya lista es claramente ajena al formato que describe el esquema del campo (p. ej. ordinales de otro catálogo donde el contrato pide un identificador de 6 dígitos), NO uses "desplegable": usa "ninguna" para escribir el dato literal en la celda. En las celdas de lista desplegable el valor va en la celda con "opciones" (la caja adyacente al rótulo), nunca a continuación del texto del rótulo.
    7. Antes de elegir la ruta, identifica a qué entidad pertenece el espacio mirando el bloque que lo contiene (en Excel, contexto.columna lista las demás etiquetas del bloque). Cuando haya varios bloques de persona lado a lado, distínguelos por su etiqueta peculiar: el bloque con "CARGO" es el tutor empresarial ("practica.tutorEmpresarial*"), el bloque con "COHORTE" es el estudiante ("estudiante.*") y el bloque con "TELÉFONO INSTITUCIONAL" es el docente de práctica de la UNAB, que es la coordinadora del programa ("sesion.coordinadorNombre", "sesion.coordinadorMovil", "sesion.coordinadorTelefonoInstitucional", "sesion.coordinadorCorreo"); el bloque titulado "PERSONA DE CONTACTO" es el jefe de gestión humana ("empresa.jefeGestionHumana*"), nunca el tutor. Dentro de un bloque, cada ranura se mapea por su propia etiqueta vecina (p. ej. "NOMBRE COMPLETO" es el nombre, "NÚMERO DE CONTACTO" el teléfono, "CORREO ELECTRÓNICO" el correo); la etiqueta que identifica el bloque no sustituye a las demás. La etiqueta inmediata de la ranura (contexto.arriba o contexto.izquierda) decide el CAMPO: «NÚMERO DE CONTACTO:» es el móvil/teléfono de contacto del bloque, «TELÉFONO INSTITUCIONAL:» es coordinadorTelefonoInstitucional, «CORREO ELECTRÓNICO:» es el correo del bloque y «EMPRESA FORMADORA:» es empresa.nombre; la columna solo decide la ENTIDAD del bloque. No corras las etiquetas de una columna a la fila siguiente. La jornada y la dirección de la organización son "empresa.jornada" y "empresa.direccion". La casilla «Periodo de Práctica» (FO-29) y la de «Período de práctica» (FO-24) de los encabezados son SIEMPRE "practica.periodoAcademico" (el identificador de 6 dígitos del periodo académico en que se cursa la práctica); "practica.periodoPractica" es la CANTIDAD de periodos (1 a 4) y no es el dato de esas casillas. En FO-37 los controles de contenido «Programa académico» y «Nombre del Programa» son "sesion.programa". En el intro del acta (FO-23) el orden de las rayas es CONTRATO: document:3#1 («por un lado ___») = empresa.jefeGestionHumanaNombre; #2 (cédula del jefe) = empresa.jefeGestionHumanaDocumento; #3 («Jefe de Gestión Humana y Persona de Contacto de la Empresa ___») = empresa.nombre; #4 («Nombre ___») = sesion.coordinadorNombre; #5 (cédula de la coordinadora) = sesion.coordinadorDocumento; #6 y #7 = sesion.programa; #8 = estudiante.nombre; #9 = estudiante.numeroDocumento; #10 = estudiante.lugarExpedicion. NO intercambies la empresa con el jefe de gestión humana. Cada candidato se mapea por la etiqueta INMEDIATA que lo titula (contexto.arriba o contexto.izquierda): en cajas combinadas grandes, no corras las rutas una fila (la caja que está bajo «NECESIDAD:» es la necesidad, la de «DESCRIPCIÓN:» la descripción, etc.). Si ninguna ruta de la lista encaja con la entidad del bloque, no mapees el espacio.
    Rutas válidas del esquema (usa solo estas, escritas exactamente igual): ${rutas.join(', ')}. Además, para las tablas por fila usa índices: "practica.periodos.0" a "practica.periodos.3" con los campos ${CAMPOS_PERIODO.join('/')}, y "practica.rotaciones.0" a "practica.rotaciones.7" con los campos ${CAMPOS_ROTACION.join('/')}.
    Formato de respuesta: únicamente un objeto JSON {"entradas": [...]}, donde cada entrada es una tupla [id, ruta, transformacion] con el id exacto de un candidato, una ruta válida y una transformación de la lista anterior.
    Ejemplo de formato (ids ficticios, no copies sus rutas): {"entradas":[["hoja9!A1:B1","empresa.nombre","ninguna"],["document:999#1","estudiante.fechaNacimiento","fecha"],["document:888","practica.tipoVinculacion","x"],["hoja2!C9","sesion.programa","desplegable"],["hoja0!B27","practica.periodos.0.semestre","ninguna"]]}
    Esquema de datos:
    ${JSON.stringify(esquema)}
  `;
}

// Todas las rutas del esquema en notación de puntos (entidad.campo).
function rutasDelEsquema(esquema) {
  return Object.entries(esquema).flatMap(([entidad, { campos }]) =>
    campos.map((campo) => `${entidad}.${campo.nombre}`)
  );
}

// ==========================================
// INTERPRETACIÓN Y VALIDACIÓN DE LA RESPUESTA
// ==========================================

function crearError(mensaje, estado) {
  const error = new Error(mensaje);
  error.estado = estado;
  return error;
}

/** JSON.parse con respaldo: si el modelo antepone o añade texto alrededor del
 *  JSON, se rescata el tramo entre el primer y el último delimitador en lugar
 *  de gastar una segunda llamada completa a la IA. */
function parsearJson(texto) {
  try {
    return JSON.parse(texto);
  } catch (error) {
    const inicio = texto.search(/[[{]/);
    const fin = Math.max(texto.lastIndexOf('}'), texto.lastIndexOf(']'));
    if (inicio === -1 || fin <= inicio) throw error;
    return JSON.parse(texto.slice(inicio, fin + 1));
  }
}

/** Extrae las entradas del contenido de la respuesta: descarta razonamiento
 *  embebido <think> y vallas de código antes de parsear. */
function extraerEntradas(contenido) {
  const limpio = contenido
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const datos = parsearJson(limpio);
  const brutas = Array.isArray(datos) ? datos : datos?.entradas;
  if (!Array.isArray(brutas)) throw new Error('no contiene el arreglo "entradas".');
  return brutas;
}

/** Acepta tuplas [id, ruta, transformacion] u objetos {objetivo, ruta, transformacion}. */
function normalizarEntrada(item) {
  if (Array.isArray(item)) {
    return item.length === 3 ? { objetivo: item[0], ruta: item[1], transformacion: item[2] } : null;
  }
  if (item && typeof item === 'object') {
    return { objetivo: item.objetivo, ruta: item.ruta, transformacion: item.transformacion };
  }
  return null;
}

/** Normaliza y depura la respuesta de la IA contra ids, rutas y transformaciones válidas. */
function validarEntradas(brutas, idsCandidatos, rutasValidas) {
  const validas = [];
  const descartadas = [];
  const vistos = new Set();

  for (const item of brutas) {
    const entrada = normalizarEntrada(item);
    if (!entrada) {
      const descarte = 'formato de entrada inválido (se esperaba tupla de 3 elementos u objeto)';
      console.warn(`[mapa] Se descarta entrada: ${descarte}.`);
      descartadas.push(descarte);
      continue;
    }

    const { objetivo, ruta, transformacion } = entrada;
    let descarte = null;
    if (!idsCandidatos.has(objetivo)) descarte = 'no es un id candidato válido';
    else if (vistos.has(objetivo)) descarte = 'id duplicado en la respuesta';
    else if (!rutasValidas.has(ruta)) descarte = `ruta '${ruta}' fuera del esquema`;
    else if (!TRANSFORMACIONES_VALIDAS.has(transformacion)) descarte = `transformación '${transformacion}' desconocida`;

    if (descarte) {
      console.warn(`[mapa] Se descarta '${objetivo}': ${descarte}.`);
      descartadas.push(`'${objetivo}': ${descarte}`);
      continue;
    }
    vistos.add(objetivo);
    validas.push({ objetivo, ruta, transformacion });
  }
  return { validas, descartadas };
}

/** Devuelve el diagnóstico del mapa si tiene entradas descartadas o sobre-mapeo, o null si es válido y sano. */
function sanidadMapa(entradas, totalCandidatos, descartadas = []) {
  const problemas = [];
  const instrucciones = [];

  if (descartadas.length > 0) {
    const muestra = descartadas.slice(0, 10).join('; ');
    const extra = descartadas.length > 10 ? ` (+${descartadas.length - 10} más)` : '';
    const detalle = `${descartadas.length} entrada(s) inválida(s) descartada(s): ${muestra}${extra}`;
    problemas.push(detalle);
    instrucciones.push(
      `Tu respuesta anterior tuvo ${detalle}. Corrige esas entradas usando únicamente ids de candidatos existentes (sin duplicados), rutas válidas del esquema y transformaciones permitidas.`
    );
  }

  let sobreMapeo = null;
  const llanas = entradas.filter((entrada) => !esRutaIndexada(entrada.ruta));
  if (totalCandidatos >= MIN_CANDIDATOS_PARA_COBERTURA && llanas.length > totalCandidatos * COBERTURA_MAXIMA) {
    sobreMapeo = `cubre ${llanas.length} de ${totalCandidatos} espacios con rutas llanas (más del ${COBERTURA_MAXIMA * 100}%, sin contar las filas de tablas por fila)`;
  } else {
    const porRuta = new Map();
    for (const { ruta } of llanas) porRuta.set(ruta, (porRuta.get(ruta) || 0) + 1);
    for (const [ruta, veces] of porRuta) {
      if (veces > MAX_REPETICIONES_POR_RUTA) {
        sobreMapeo = `repite la ruta '${ruta}' ${veces} veces`;
        break;
      }
    }
  }

  if (sobreMapeo) {
    problemas.push(`sobre-mapeo (${sobreMapeo})`);
    instrucciones.push(
      `Tu respuesta anterior ${sobreMapeo}: eso es sobre-mapeo. Mapea solo los espacios cuya etiqueta vecina identifique un campo del esquema, una vez cada uno; omite espaciado, tablas repetitivas y texto libre.`
    );
  }

  if (!problemas.length) return null;
  return {
    motivo: problemas.join(' y '),
    retroalimentacion: instrucciones.join(' '),
  };
}

// ==========================================
// REPARACIONES DETERMINISTAS DEL MAPA
// ==========================================

/** Texto comparable para las reparaciones: minúsculas, sin tildes, espacios compactados. */
function normalizarParaReparar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

/** Región de un id: la hoja en xlsx («hoja2!B13:C13» → «hoja2») o el archivo en docx («header1:7» → «header1»). */
function regionDeId(id) {
  const texto = String(id);
  const corte = texto.search(/[!:]/);
  return corte === -1 ? texto : texto.slice(0, corte);
}

/** Contexto comparable de un candidato: la vecindad completa, normalizada. */
function contextoComparable(candidato) {
  const { contexto = {} } = candidato;
  return [
    contexto.izquierda,
    contexto.arriba,
    contexto.derecha,
    contexto.columna,
    contexto.anterior,
  ].map(normalizarParaReparar).join('¦');
}

/** Rótulo propio corto de una celda xlsx: texto breve (no prosa/nota) en
 *  contexto.izquierda o contexto.arriba. Ayuda a distinguir la caja real de
 *  las celdas espejo que solo se apoyan en una nota larga o en la columna. */
function rotuloPropioDe(candidato) {
  if (!candidato) return '';
  const { contexto = {} } = candidato;
  for (const valor of [contexto.izquierda, contexto.arriba]) {
    const normalizado = normalizarParaReparar(valor);
    if (!normalizado || normalizado.length > 79) continue;
    if (/[a-z]{3,}/.test(normalizado)) return normalizado;
  }
  return '';
}

/** Clave de celda (tabla:fila:celda) para candidatos en celdas de tabla (.docx), o null si no aplica. */
function identidadCelda(candidato) {
  if (candidato.tabla == null || candidato.fila == null || candidato.celda == null) return null;
  return `${candidato.tabla}:${candidato.fila}:${candidato.celda}`;
}

/** Coordenadas de tabla de un candidato docx, o null si no está en una celda. */
function coordsDeTabla(candidato) {
  const identidad = identidadCelda(candidato);
  if (!identidad) return null;
  const [tabla, fila, celda] = identidad.split(':').map(Number);
  return { tabla, fila, celda };
}

/** Referencia de celda de un id xlsx: hoja, columna y fila de origen y fin. */
function refDeId(id) {
  const coincide = String(id).match(/^hoja(\d+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!coincide) return null;
  const letrasANumero = (letras) => [...letras].reduce((n, letra) => n * 26 + (letra.charCodeAt(0) - 64), 0);
  const desde = { col: letrasANumero(coincide[2]), fila: Number(coincide[3]) };
  const hasta = coincide[4]
    ? { col: letrasANumero(coincide[4]), fila: Number(coincide[5]) }
    : desde;
  return { hoja: coincide[1], desde, hasta, esRango: Boolean(coincide[4]) };
}

/** Geometría de la redundancia entre una etiqueta `linea` y otra ranura que
 *  comparte su texto con la misma ruta: 'debajo' (la otra ranura está en la
 *  fila siguiente: la linea es la ranura real y el área de abajo es decorativa
 *  — FO-24, «Período de práctica:» H11 frente al área sin borde H12:L12),
 *  'alLado' (comparten fila: el área es la caja de respuesta y la linea es solo
 *  el rótulo — FO-24, «Nombre Estudiante:» B10 frente a C10:G10), o null si no
 *  hay redundancia. En Word la misma geometría se aplica con las coordenadas
 *  de tabla (tabla:fila:celda); sin referencias ni tabla (cuerpo del docx) se
 *  devuelve 'sinGeometria' y se conserva el comportamiento histórico (gana la
 *  linea — el valor va «adyacente al label»). */
function geometriaRedundanteConLinea(propia, idPropia, idOtra, candidata, etiqueta) {
  if (regionDeId(idOtra) !== regionDeId(idPropia)) return null;
  const contexto = candidata.contexto || {};
  const contiene = (valor) => Boolean(valor && normalizarParaReparar(valor).includes(etiqueta));

  const refPropia = refDeId(idPropia);
  const refOtra = refDeId(idOtra);
  if (refPropia && refOtra) {
    const solapaCols = refOtra.desde.col <= refPropia.hasta.col && refOtra.hasta.col >= refPropia.desde.col;
    const solapaFilas = refOtra.desde.fila <= refPropia.hasta.fila && refOtra.hasta.fila >= refPropia.desde.fila;
    if (refOtra.desde.fila === refPropia.hasta.fila + 1 && solapaCols && contiene(contexto.arriba)) return 'debajo';
    if (refOtra.desde.col === refPropia.hasta.col + 1 && solapaFilas && contiene(contexto.izquierda)) return 'alLado';
    if (refOtra.hasta.col + 1 === refPropia.desde.col && solapaFilas && contiene(contexto.derecha)) return 'alLado';
    return null;
  }

  // Celdas de tabla de Word: geometría por coordenadas tabla:fila:celda. La
  // celda vecina de la derecha es la caja de respuesta (gana el área); la de
  // abajo, decoración (gana la linea).
  const tablaLinea = coordsDeTabla(propia);
  const tablaOtra = coordsDeTabla(candidata);
  if (tablaLinea && tablaOtra && tablaLinea.tabla === tablaOtra.tabla) {
    if (tablaOtra.fila === tablaLinea.fila && Math.abs(tablaOtra.celda - tablaLinea.celda) === 1) {
      if (contiene(contexto.izquierda) || contiene(contexto.derecha)) return 'alLado';
    }
    if (tablaOtra.celda === tablaLinea.celda && Math.abs(tablaOtra.fila - tablaLinea.fila) === 1 && contiene(contexto.arriba)) {
      return 'debajo';
    }
    return null;
  }

  return [contexto.izquierda, contexto.arriba, contexto.derecha, contexto.anterior].some(contiene) ? 'sinGeometria' : null;
}

/** Info de una entrada en tabla repetitiva indexada: familia, índice, campo,
 *  identidad física de la tabla/columna y fila. Null si no aplica. */
function infoTablaIndexada(entrada, candidato, tipo) {
  const coincide = String(entrada.ruta).match(/^practica\.(periodos|rotaciones)\.(\d+)\.(\w+)$/);
  if (!coincide || !candidato) return null;
  const familia = coincide[1];
  const indice = Number(coincide[2]);
  if (candidato.tabla != null && candidato.fila != null) {
    const region = regionDeId(entrada.objetivo);
    return {
      familia, indice, campo: coincide[3], region,
      tabla: candidato.tabla, fila: candidato.fila, celda: candidato.celda,
      clave: `${region}|${familia}|tabla${candidato.tabla}`,
    };
  }
  if (tipo !== 'xlsx') return null;
  const ref = refDeId(entrada.objetivo);
  if (!ref) return null;
  const cols = `${ref.desde.col}-${ref.hasta.col}`;
  const etiqueta = normalizarParaReparar(candidato.contexto?.arriba || candidato.contexto?.izquierda || '');
  return {
    familia, indice, campo: coincide[3], region: ref.hoja, hoja: ref.hoja,
    fila: ref.desde.fila, cols, etiqueta,
    clave: `${ref.hoja}|${familia}|col${cols}|${etiqueta}`,
  };
}

/** Filas físicas canónicas de la tabla a la que pertenece una entrada
 *  indexada (primeras FILAS_PERIODO / FILAS_ROTACION filas con candidatos). */
function filasCanonicasDe(info, candidatos, tipo) {
  const filas = new Set();
  if (info.tabla != null) {
    for (const candidato of candidatos) {
      if (candidato.tabla == null || candidato.fila == null) continue;
      if (regionDeId(candidato.id) !== info.region || candidato.tabla !== info.tabla) continue;
      filas.add(candidato.fila);
    }
  } else if (tipo === 'xlsx' && info.hoja != null) {
    for (const candidato of candidatos) {
      if (candidato.tipo !== 'celda') continue;
      const ref = refDeId(candidato.id);
      if (!ref || ref.hoja !== info.hoja) continue;
      if (`${ref.desde.col}-${ref.hasta.col}` !== info.cols) continue;
      const etiqueta = normalizarParaReparar(candidato.contexto?.arriba || candidato.contexto?.izquierda || '');
      if (etiqueta !== info.etiqueta) continue;
      filas.add(ref.desde.fila);
    }
  }
  const limite = info.familia === 'periodos' ? FILAS_PERIODO : FILAS_ROTACION;
  return [...filas].sort((a, b) => a - b).slice(0, limite);
}

/** Candidato equivalente al de una entrada en otra fila física de la misma
 *  tabla/columna (para reubicar una fila corrida). */
function candidatoEnFila(info, fila, candidatos, tipo) {
  if (info.tabla != null) {
    return candidatos.find((candidato) =>
      candidato.tabla === info.tabla
      && candidato.celda === info.celda
      && candidato.fila === fila
      && regionDeId(candidato.id) === info.region
    ) || null;
  }
  if (tipo === 'xlsx' && info.hoja != null) {
    return candidatos.find((candidato) => {
      if (candidato.tipo !== 'celda') return false;
      const ref = refDeId(candidato.id);
      if (!ref || ref.hoja !== info.hoja || ref.desde.fila !== fila) return false;
      if (`${ref.desde.col}-${ref.hasta.col}` !== info.cols) return false;
      const etiqueta = normalizarParaReparar(candidato.contexto?.arriba || candidato.contexto?.izquierda || '');
      return etiqueta === info.etiqueta;
    }) || null;
  }
  return null;
}

/**
 * Canonicaliza las rutas indexadas de las tablas por fila (periodos y
 * rotaciones): la fila física 1 de la tabla es el índice 0. Corrige sin IA
 * los dos corrimientos que el modelo comete ocasionalmente: índice corrido
 * sobre filas canónicas (p. ej. fila 1 → índice 1) o filas corridas hacia
 * abajo con índices desde 0 (FO-29: filas 52..58 → índices 0..6 en vez de
 * filas 51..57). Si la forma del grupo no es reconocible, lo deja intacto
 * para la auditoría/validación posterior.
 */
function canonicalizarTablasIndexadas(entradas, candidatos, tipo) {
  const notas = [];
  const porId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  const grupos = new Map();
  for (const entrada of entradas) {
    const info = infoTablaIndexada(entrada, porId.get(entrada.objetivo), tipo);
    if (!info) continue;
    if (!grupos.has(info.clave)) grupos.set(info.clave, []);
    grupos.get(info.clave).push({ entrada, info });
  }

  for (const [clave, items] of grupos) {
    const rows = filasCanonicasDe(items[0].info, candidatos, tipo);
    if (!rows.length) continue;
    const filasPorIndice = new Map();
    const indicesPorFila = new Map();
    for (const { info } of items) {
      if (!filasPorIndice.has(info.indice)) filasPorIndice.set(info.indice, new Set());
      filasPorIndice.get(info.indice).add(info.fila);
      if (!indicesPorFila.has(info.fila)) indicesPorFila.set(info.fila, new Set());
      indicesPorFila.get(info.fila).add(info.indice);
    }
    const filas = [...indicesPorFila.keys()].sort((a, b) => a - b);
    const indices = [...filasPorIndice.keys()].sort((a, b) => a - b);
    const yaCanonico = items.every(({ info }) => rows[info.indice] === info.fila);
    if (yaCanonico) continue;

    const filasDesdeInicio = filas.every((fila, i) => rows[i] === fila)
      && filas.every((fila) => indicesPorFila.get(fila).size === 1);
    const indicesDesdeCero = indices.every((indice, i) => indice === i)
      && indices.every((indice) => filasPorIndice.get(indice).size === 1);

    if (filasDesdeInicio) {
      let cambios = 0;
      for (const { entrada, info } of items) {
        const esperado = rows.indexOf(info.fila);
        if (esperado === -1 || esperado === info.indice) continue;
        entrada.ruta = entrada.ruta.replace(
          /^practica\.(periodos|rotaciones)\.\d+\./,
          `practica.${info.familia}.${esperado}.`
        );
        cambios += 1;
      }
      if (cambios) notas.push(`tabla ${items[0].info.familia} (${clave}): ${cambios} índice(s) reajustado(s) a su fila canónica`);
      continue;
    }

    if (indicesDesdeCero) {
      const entradasGrupo = new Set(items.map((item) => item.entrada));
      const objetivosAjenos = new Set(
        entradas.filter((entrada) => !entradasGrupo.has(entrada)).map((entrada) => entrada.objetivo)
      );
      const cambios = [];
      const objetivosDestino = new Set();
      for (const item of items) {
        const filaObjetivo = rows[item.info.indice];
        if (filaObjetivo === undefined || filaObjetivo === item.info.fila) continue;
        const candidato = candidatoEnFila(item.info, filaObjetivo, candidatos, tipo);
        if (!candidato || objetivosAjenos.has(candidato.id) || objetivosDestino.has(candidato.id)) {
          cambios.length = 0;
          break;
        }
        cambios.push({ ...item, objetivo: candidato.id });
        objetivosDestino.add(candidato.id);
      }
      if (cambios.length) {
        for (const cambio of cambios) cambio.entrada.objetivo = cambio.objetivo;
        notas.push(`tabla ${items[0].info.familia} (${clave}): ${cambios.length} entrada(s) reubicada(s) a su fila canónica`);
      }
    }
  }
  return notas;
}

/**
 * Reparaciones deterministas sobre el mapa recién generado, sin gastar otra
 * llamada a la IA: corrigen los defectos que el modelo repite corrida tras
 * corrida (diagnóstico de las regeneraciones del 7-dic):
 *
 * 1. Ranura duplicada: el modelo mapea una etiqueta «linea» y además el área
 *    que la tiene como contexto con la misma ruta. La geometría decide quién
 *    queda: el área DEBAJO de la linea es decorativa y se conserva la linea
 *    (FO-24: «Período de práctica:» H11 frente al área sin borde H12:L12); el
 *    área AL LADO en la misma fila es la caja de respuesta y se conserva el
 *    área (FO-24: «Nombre Estudiante:» B10 frente a C10:G10 — la regeneración
 *    del 7-dic por la tarde mostró que conservar la linea escribía el valor
 *    junto al rótulo en una columna estrecha y dejaba la caja real vacía).
 * 2. Misma ranura visual dos veces: dos candidatos de la misma región con
 *    contexto idéntico comparten la ranura (FO-22: los párrafos 38 y 39 de la
 *    misma celda). Se conserva el primero.
 * 3. Celda suelta de la fila de la etiqueta (xlsx): el modelo mapea la celda
 *    vacía junto a la etiqueta en su MISMA fila (FO-29: C12 junto a «PERIODO
 *    DE PRÁCTICA:») en lugar del área combinada bajo ella (B13:C13). Se
 *    promueve la entrada al ancla combinada cuando existe sin mapear, o se
 *    descarta si el ancla ya está mapeada.
 * 4. Ruta llana repetida en serie (FO-22: la rejilla de verificación SÍ/NO
 *    completa mapeada a 'practica.arl'): se conservan las entradas cuya
 *    etiqueta vecina nombra el campo de la ruta y, si ninguna, la primera.
 *
 * Se aplican ANTES de la sanidad y no cuentan como errores del modelo.
 * @param {Array} entradas - Entradas validadas por validarEntradas.
 * @param {Array} candidatos - Candidatos que vio la IA (con su contexto).
 * @param {string} [tipo] - Tipo de estructura ('xlsx' habilita la regla 3).
 * @returns {{ entradas: Array, notas: string[] }}
 */
export function repararMapa(entradas, candidatos, tipo = 'xlsx') {
  const porId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  const notas = [];
  let resultado = entradas.map((entrada) => ({ ...entrada }));
  const descartadas = new Set();

  // --- 1. etiqueta «linea» + ranura que comparte su texto con la misma ruta ---
  for (const entrada of resultado) {
    const propia = porId.get(entrada.objetivo);
    if (!propia || propia.tipo !== 'linea' || descartadas.has(entrada.objetivo)) continue;
    const etiqueta = normalizarParaReparar(propia.texto);
    if (!etiqueta) continue;
    for (const otra of resultado) {
      if (otra === entrada || otra.ruta !== entrada.ruta || descartadas.has(otra.objetivo)) continue;
      const candidata = porId.get(otra.objetivo);
      if (!candidata || candidata === propia) continue;
      const geometria = geometriaRedundanteConLinea(propia, entrada.objetivo, otra.objetivo, candidata, etiqueta);
      if (!geometria) continue;
      if (geometria === 'alLado') {
        // La otra ranura comparte fila con la etiqueta: es la caja de respuesta
        // y la linea es solo el rótulo (FO-24: B10 «Nombre Estudiante:» frente
        // a C10:G10; en Word, la celda vecina de la derecha). Se conserva la
        // caja y la etiqueta queda fuera.
        descartadas.add(entrada.objetivo);
        notas.push(`rótulo «${entrada.objetivo}» fuera: su caja «${otra.objetivo}» queda con la ruta (${otra.ruta})`);
        break;
      }
      // 'debajo' (xlsx/docx en tabla) y 'sinGeometria' (cuerpo del docx): la
      // linea es la ranura y la otra es decorativa — gana la linea.
      descartadas.add(otra.objetivo);
      notas.push(`misma ranura que «${entrada.objetivo}»: fuera «${otra.objetivo}» (${otra.ruta})`);
    }
  }

  // --- 2. misma ranura visual: región, celda y contexto idénticos con la misma ruta ---
  for (let i = 0; i < resultado.length; i += 1) {
    const base = porId.get(resultado[i].objetivo);
    if (!base || descartadas.has(resultado[i].objetivo)) continue;
    const celdaBase = identidadCelda(base);
    const contextoBase = contextoComparable(base);
    if (!celdaBase || !contextoBase.replace(/¦/g, '')) continue;
    // El TEXTO del candidato también debe ser el mismo: tres PÁRRAFOS
    // distintos dentro de una celda son tres ranuras visuales distintas
    // aunque compartan el contexto — sin esta guarda la reparación dejaba
    // una sola de las alternativas impresas del pago de la ARL (16-dic).
    // Los duplicados reales (párrafos 38/39 de FO-22) son celdas vacías:
    // texto '' == '' y la reparación sigue aplicando.
    const textoBase = String(base.texto || '').trim();
    for (let j = i + 1; j < resultado.length; j += 1) {
      const otra = resultado[j];
      if (otra.ruta !== resultado[i].ruta || descartadas.has(otra.objetivo)) continue;
      if (regionDeId(otra.objetivo) !== regionDeId(resultado[i].objetivo)) continue;
      const candidata = porId.get(otra.objetivo);
      if (
        candidata
        && identidadCelda(candidata) === celdaBase
        && contextoComparable(candidata) === contextoBase
        && String(candidata.texto || '').trim() === textoBase
      ) {
        descartadas.add(otra.objetivo);
        notas.push(`misma ranura que «${resultado[i].objetivo}»: fuera «${otra.objetivo}» (${otra.ruta})`);
      }
    }
  }

  resultado = resultado.filter((entrada) => !descartadas.has(entrada.objetivo));

  // --- 3. celda suelta junto a la etiqueta -> ancla combinada (solo xlsx) ---
  if (tipo === 'xlsx') {
    const fuera = new Set();
    for (const entrada of resultado) {
      const suelta = porId.get(entrada.objetivo);
      if (!suelta || suelta.tipo !== 'celda') continue;
      const refSuelta = refDeId(entrada.objetivo);
      if (!refSuelta || refSuelta.esRango) continue;
      const etiquetaIzq = normalizarParaReparar(suelta.contexto?.izquierda);
      const etiquetaArriba = normalizarParaReparar(suelta.contexto?.arriba);
      if (!etiquetaIzq && !etiquetaArriba) continue;

      const gemela = candidatos.find((candidato) => {
        if (candidato.id === entrada.objetivo || candidato.tipo !== 'celda') return false;
        const ref = refDeId(candidato.id);
        if (!ref || !ref.esRango || ref.hoja !== refSuelta.hoja) return false;
        if (Math.abs(ref.desde.fila - refSuelta.desde.fila) > 1) return false;
        if (refSuelta.desde.col < ref.desde.col || refSuelta.desde.col > ref.hasta.col) return false;
        const contexto = candidato.contexto || {};
        return (etiquetaIzq && etiquetaIzq === normalizarParaReparar(contexto.arriba))
          || (etiquetaArriba && etiquetaArriba === normalizarParaReparar(contexto.izquierda));
      });
      if (!gemela) continue;

      const yaMapeada = resultado.some((otra) => otra !== entrada && otra.objetivo === gemela.id && !fuera.has(otra.objetivo));
      if (yaMapeada) {
        fuera.add(entrada.objetivo);
        notas.push(`celda suelta «${entrada.objetivo}» fuera: su ancla combinada «${gemela.id}» ya está mapeada (${entrada.ruta})`);
      } else {
        notas.push(`celda suelta «${entrada.objetivo}» promovida al ancla combinada «${gemela.id}» (${entrada.ruta})`);
        entrada.objetivo = gemela.id;
      }
    }
    resultado = resultado.filter((entrada) => !fuera.has(entrada.objetivo));

    // Dos entradas promovidas al mismo ancla: se conserva la primera.
    const vistos = new Set();
    resultado = resultado.filter((entrada) => {
      if (vistos.has(entrada.objetivo)) {
        notas.push(`ancla «${entrada.objetivo}» repetida tras promover: se conserva la primera (${entrada.ruta})`);
        return false;
      }
      vistos.add(entrada.objetivo);
      return true;
    });
  }

  // --- 3b. espejos xlsx: misma hoja + misma ruta ---
  // El modelo escribe el dato en su caja combinada correcta Y en celdas
  // sueltas vecinas que comparten etiqueta/columna (FO-29, 17-dic: ~40
  // espejos en las columnas D/G/J/O y bajo las cajas; FO-30: la firma del
  // tutor ×7 y la fecha ×4). Se conservan solo las anclas combinadas; sin
  // ancla, las celdas con rótulo propio corto desplazan a las que solo se
  // apoyan en una nota larga, y una serie horizontal de celdas sueltas de la
  // misma fila se reduce a la más cercana a su rótulo. Exentas las casillas
  // condicionales y las alternativas impresas: sus repeticiones legítimas
  // traen texto impreso propio como contexto.
  if (tipo === 'xlsx') {
    const exentas = new Set(['x', 'x_izquierda', 'x_arriba', 'alternativa']);
    const grupos = new Map();
    for (const entrada of resultado) {
      if (exentas.has(entrada.transformacion)) continue;
      const ref = refDeId(entrada.objetivo);
      if (!ref) continue;
      const clave = `${ref.hoja}|${entrada.ruta}`;
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push({ entrada, ref });
    }
    const fueraEspejo = new Set();
    for (const items of grupos.values()) {
      if (items.length < 2) continue;
      // Si la misma ruta ya tiene una casilla «linea» (etiqueta con espacio
      // propio, p. ej. «AM:    » / «Semestre:     »), las celdas vacías de
      // esa ruta en la hoja son espejos/espaciado del formato —incluida la
      // caja combinada gemela: FO-24 tiene H9:L9 «Semestre:     » (linea) y
      // M9:P9 vacía al lado; el mapa curado usa la linea.
      const lineas = items.filter(({ entrada }) => porId.get(entrada.objetivo)?.tipo === 'linea');
      if (lineas.length > 0) {
        for (const item of items) {
          const candidato = porId.get(item.entrada.objetivo);
          if (!candidato || candidato.tipo !== 'celda') continue;
          fueraEspejo.add(item.entrada.objetivo);
          notas.push(
            `celda espejo «${item.entrada.objetivo}» fuera: la ruta ${item.entrada.ruta} ya tiene casilla propia en «${lineas[0].entrada.objetivo}»`
          );
        }
        continue;
      }

      const anclas = items.filter(({ ref }) => ref.esRango);
      if (anclas.length > 0) {
        const nombresAnclas = anclas.map((ancla) => ancla.entrada.objetivo).join(', ');
        for (const item of items) {
          if (item.ref.esRango) continue;
          const candidato = porId.get(item.entrada.objetivo);
          if (!candidato || candidato.tipo !== 'celda') continue;
          fueraEspejo.add(item.entrada.objetivo);
          notas.push(
            `espejo xlsx «${item.entrada.objetivo}» fuera: la ruta ${item.entrada.ruta} ya vive en el ancla combinada (${nombresAnclas})`
          );
        }
        continue;
      }

      const conRotulo = items.filter(({ entrada }) => Boolean(rotuloPropioDe(porId.get(entrada.objetivo))));
      if (conRotulo.length > 0 && conRotulo.length < items.length) {
        const conservar = new Set(conRotulo.map(({ entrada }) => entrada.objetivo));
        for (const item of items) {
          if (conservar.has(item.entrada.objetivo)) continue;
          const candidato = porId.get(item.entrada.objetivo);
          if (!candidato || candidato.tipo !== 'celda') continue;
          fueraEspejo.add(item.entrada.objetivo);
          notas.push(
            `celda pelada «${item.entrada.objetivo}» fuera: la ruta ${item.entrada.ruta} ya tiene una celda con rótulo propio`
          );
        }
        continue;
      }

      // Series horizontales de celdas sueltas de la misma fila con la misma
      // ruta (FO-30: D30:F30 «Nombre del Tutor:», H30:K30 «Firma del Tutor:»):
      // se conserva solo la primera columna (la más cercana al rótulo).
      const porFila = new Map();
      for (const item of items) {
        if (item.ref.esRango) continue;
        const candidato = porId.get(item.entrada.objetivo);
        if (!candidato || candidato.tipo !== 'celda') continue;
        if (!porFila.has(item.ref.desde.fila)) porFila.set(item.ref.desde.fila, []);
        porFila.get(item.ref.desde.fila).push(item);
      }
      for (const filaItems of porFila.values()) {
        if (filaItems.length < 2) continue;
        const ordenados = [...filaItems].sort((a, b) => a.ref.desde.col - b.ref.desde.col);
        const primero = ordenados[0];
        for (const item of ordenados.slice(1)) {
          fueraEspejo.add(item.entrada.objetivo);
          notas.push(
            `celda espejo «${item.entrada.objetivo}» fuera: en la fila ${item.ref.desde.fila} la ruta ${item.entrada.ruta} se conserva en «${primero.entrada.objetivo}»`
          );
        }
      }
    }
    if (fueraEspejo.size) {
      resultado = resultado.filter((entrada) => !fueraEspejo.has(entrada.objetivo));
    }
  }

  // --- 4. ruta llana repetida en serie (patológica) ---
  // Una misma ruta LLANA (no indexada) repetida más del máximo de la sanidad
  // es el defecto que el modelo repite corrida tras corrida (FO-22: la rejilla
  // de verificación SÍ/NO completa mapeada a 'practica.arl', ×38/×17/×38 en
  // los tres intentos del 15-dic). Se conservan solo las entradas cuya
  // etiqueta vecina nombra el campo de la ruta; si ninguna, la primera. Lo
  // que queda pasa después por la auditoría por campo, que retira lo que no
  // corresponda.
  {
    const porRuta = new Map();
    for (const entrada of resultado) {
      if (esRutaIndexada(entrada.ruta)) continue;
      porRuta.set(entrada.ruta, (porRuta.get(entrada.ruta) || 0) + 1);
    }
    for (const [ruta, veces] of porRuta) {
      if (veces <= MAX_REPETICIONES_POR_RUTA) continue;
      const serie = resultado.filter((entrada) => entrada.ruta === ruta);
      const campo = (ruta.split('.').pop() || ruta)
        .replace(/([a-záéíóúüñ])([A-ZÁÉÍÓÚÜÑ])/g, '$1 $2')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const palabrasCampo = new Set(campo.split(/[^a-zñ0-9]+/).filter((palabra) => palabra.length > 1));
      const nombraElCampo = (entrada) => {
        const candidata = porId.get(entrada.objetivo);
        const texto = normalizarParaReparar(
          [candidata?.texto, ...Object.values(candidata?.contexto || {})].join(' ')
        );
        return [...palabrasCampo].some((palabra) => new RegExp(`\\b${palabra}\\b`).test(texto));
      };
      const conservadas = serie.filter(nombraElCampo);
      const definitivas = conservadas.length ? conservadas : serie.slice(0, 1);
      const conservar = new Set(definitivas.map((entrada) => entrada.objetivo));
      const fuera = new Set(serie.filter((entrada) => !conservar.has(entrada.objetivo)).map((entrada) => entrada.objetivo));
      if (!fuera.size) continue;
      resultado = resultado.filter((entrada) => !fuera.has(entrada.objetivo));
      notas.push(
        `ruta '${ruta}' repetida ${veces} veces: se conservan ${conservar.size} (${[...conservar].join(', ')}), fuera ${fuera.size}`
      );
    }
  }

  // --- 4b. casillas x_arriba: solo la fila de la pregunta del campo ---
  // Las casillas condicionales x_arriba de un mismo campo pueden repetirse en
  // la MISMA fila (columnas SÍ/NO: solo una coincide con el dato), pero no en
  // otra fila de la rejilla (FO-22: la casilla SÍ de la fila de inducción no
  // es afiliadoArl). Se conservan las entradas cuyo contexto nombra el campo.
  {
    const porRuta = new Map();
    for (const entrada of resultado) {
      if (entrada.transformacion !== 'x_arriba') continue;
      if (!porRuta.has(entrada.ruta)) porRuta.set(entrada.ruta, []);
      porRuta.get(entrada.ruta).push(entrada);
    }
    for (const [ruta, serie] of porRuta) {
      if (serie.length < 2) continue;
      const campo = (ruta.split('.').pop() || ruta)
        .replace(/([a-záéíóúüñ])([A-ZÁÉÍÓÚÜÑ])/g, '$1 $2')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const palabrasCampo = campo.split(/[^a-zñ0-9]+/).filter((palabra) => palabra.length > 1);
      const nombraElCampo = (entrada) => {
        const candidata = porId.get(entrada.objetivo);
        const texto = normalizarParaReparar(
          [candidata?.texto, ...Object.values(candidata?.contexto || {})].join(' ')
        );
        return palabrasCampo.some((palabra) => new RegExp(`\\b${palabra}\\b`).test(texto));
      };
      const conservadas = serie.filter(nombraElCampo);
      if (!conservadas.length || conservadas.length === serie.length) continue;
      const conservar = new Set(conservadas.map((entrada) => entrada.objetivo));
      const fuera = serie.filter((entrada) => !conservar.has(entrada.objetivo)).map((entrada) => entrada.objetivo);
      resultado = resultado.filter((entrada) => !fuera.includes(entrada.objetivo));
      notas.push(`casillas x_arriba fuera de la fila del campo '${ruta}': fuera ${fuera.join(', ')}`);
    }
  }

  // --- 5. transformación «x» sobre un marcador de texto ---
  // Los X-runs DENTRO de las frases son placeholders de texto a reemplazar
  // (FO-22: «¿Quién asume el pago de la ARL? XXXXXXXXXXXXXXXXXXXXXXXXXXXX»),
  // no casillas de selección: las casillas reales son CELDAS con el valor
  // impreso a su lado. El modelo alterna entre «ninguna» y «x» en cada corrida
  // y con «x» el motor no escribe nada (no hay valor impreso que comparar).
  let normalizadasX = 0;
  for (const entrada of resultado) {
    if (entrada.transformacion !== 'x' && entrada.transformacion !== 'x_izquierda') continue;
    const candidata = porId.get(entrada.objetivo);
    if (candidata && candidata.tipo === 'marcador') {
      entrada.transformacion = 'ninguna';
      normalizadasX += 1;
    }
  }
  if (normalizadasX) notas.push(`transformación «x» sobre ${normalizadasX} marcador(es) de texto → «ninguna»`);

  // Los candidatos «valor» (contenido precargado que se reemplaza por
  // completo) siempre se escriben con «reemplazar», aunque el modelo diga
  // «ninguna»: así no quedan restos del texto anterior entre runs.
  let valoresNormalizados = 0;
  for (const entrada of resultado) {
    if (entrada.transformacion !== 'ninguna') continue;
    const candidata = porId.get(entrada.objetivo);
    if (candidata && candidata.tipo === 'valor') {
      entrada.transformacion = 'reemplazar';
      valoresNormalizados += 1;
    }
  }
  if (valoresNormalizados) notas.push(`${valoresNormalizados} candidato(s) «valor» con transformación «ninguna» → «reemplazar»`);

  // «reemplazar» sobre un marcador reemplazaría el párrafo completo (se
  // comería la prosa que rodea al patrón); un marcador siempre sustituye solo
  // su patrón, así que se normaliza a «ninguna».
  let marcadoresNormalizados = 0;
  for (const entrada of resultado) {
    if (entrada.transformacion !== 'reemplazar') continue;
    const candidata = porId.get(entrada.objetivo);
    if (candidata && candidata.tipo === 'marcador') {
      entrada.transformacion = 'ninguna';
      marcadoresNormalizados += 1;
    }
  }
  if (marcadoresNormalizados) notas.push(`${marcadoresNormalizados} marcador(es) con transformación «reemplazar» → «ninguna»`);

  // Una celda con lista desplegable cuya lista no contiene ningún valor con
  // la forma del contrato (FO-24: la lista de «Cohorte» trae ordinales
  // ajenos, no identificadores de 6 dígitos) no puede escribirse con
  // «desplegable» —el motor la dejaría vacía—: se escribe el dato literal en
  // esa misma celda con «ninguna».
  let desplegablesNormalizados = 0;
  for (const entrada of resultado) {
    if (entrada.transformacion !== 'desplegable') continue;
    const candidata = porId.get(entrada.objetivo);
    const opciones = candidata?.contexto?.opciones;
    if (!Array.isArray(opciones) || !opciones.length) continue;
    const listaSinFormato = entrada.ruta === 'estudiante.cohorte'
      && !opciones.some((opcion) => /^\d{6}$/.test(String(opcion).trim()));
    if (listaSinFormato) {
      entrada.transformacion = 'ninguna';
      desplegablesNormalizados += 1;
    }
  }
  if (desplegablesNormalizados) notas.push(`${desplegablesNormalizados} celda(s) «desplegable» con lista ajena al contrato → «ninguna» (escritura literal)`);

  // --- 6. filas canónicas de las tablas indexadas (periodos/rotaciones) ---
  notas.push(...canonicalizarTablasIndexadas(resultado, candidatos, tipo));

  return { entradas: resultado, notas };
}

// ==========================================
// LLAMADAS AL MODELO
// ==========================================

const payloadBase = (modelo, mensajes) => ({
  model: modelo,
  messages: mensajes,
  temperature: 0, // decodificación determinista
  max_tokens: MAX_TOKENS_SALIDA,
});

// Esquema de salida en tuplas, sin strict ni enums: guía la forma sin máscaras gramaticales pesadas.
const ESQUEMA_TUPLAS = {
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

/** Esquema estricto de objetos con enums: el contrato histórico, probado con
 *  Gemini, que el endpoint impone por gramática cuando el modelo no logra
 *  un JSON válido por sí mismo. */
function esquemaRespuestaEstricto(rutas) {
  return {
    type: 'object',
    properties: {
      entradas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            objetivo: { type: 'string', description: 'id exacto del espacio que se diligencia' },
            ruta: { type: 'string', enum: rutas },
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
}

/** Esquema estricto de la auditoría: objetos {id, motivo} para que el
 *  endpoint imponga gramática cuando la primera respuesta no parsea. */
function esquemaAuditoriaEstricto() {
  return {
    type: 'object',
    properties: {
      errores: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'id exacto de la entrada señalada' },
            motivo: { type: 'string', description: 'motivo breve, máximo 15 palabras' },
          },
          required: ['id', 'motivo'],
          additionalProperties: false,
        },
      },
    },
    required: ['errores'],
    additionalProperties: false,
  };
}

/** Payload de un nivel de la cascada sobre la base común. */
function armarPayload(nivel, modelo, mensajes) {
  const payload = payloadBase(modelo, mensajes);
  if (nivel.formato) {
    payload.response_format =
      FORMATO_RESPUESTA === 'json_schema'
        ? { type: 'json_schema', json_schema: { name: NOMBRE_ESQUEMA, schema: ESQUEMA_TUPLAS } }
        : { type: 'json_object' };
  }
  if (nivel.sinThinking) {
    payload.reasoning_effort = 'none';
    payload.chat_template_kwargs = { enable_thinking: false };
  }
  return payload;
}

/** Segundos que el endpoint pide esperar ante un HTTP 429: la cabecera
 *  estándar Retry-After o el aviso del cuerpo («retry in N seconds» /
 *  «N 秒后重试»), con un default prudente si no declara nada y tope de 60 s —
 *  esperar más de un minuto por un reintento no compensa. */
function segundosDeEspera429(respuesta, detalle) {
  const cabecera = Number(respuesta.headers.get('retry-after'));
  if (Number.isFinite(cabecera) && cabecera > 0) return Math.min(cabecera, TOPE_ESPERA_429);
  const texto = String(detalle || '');
  const patrones = [/retry in (\d+)\s*seconds?/i, /(\d+)\s*秒后重试/, /retry (?:after|in)\s*([\d.]+)\s*s\b/i];
  for (const patron of patrones) {
    const coincide = texto.match(patron);
    if (coincide) return Math.min(Number(coincide[1]), TOPE_ESPERA_429);
  }
  return ESPERA_429_POR_DEFECTO;
}

/** Envía un payload y devuelve el contenido del mensaje de la respuesta; el
 *  HTTP 400 se conserva como señal para la cascada y el resto falla como 502.
 *  Ante un 429 (límite de peticiones) se espera lo que el endpoint declara y
 *  se reintenta UNA vez antes de fallar: un mapa frío suma varias llamadas
 *  (generación + auditoría, a veces reparación) y el lote de documentos
 *  supera el límite por minuto del endpoint — sin esto, todo documento frío
 *  tras los primeros cae en 502. */
async function enviarPayload({ url, apiKey }, payload) {
  const solicitar = () => fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let respuesta = await solicitar();
  if (respuesta.status === 429) {
    const aviso = await respuesta.text().catch(() => '');
    const segundos = segundosDeEspera429(respuesta, aviso);
    console.warn(`[ia] HTTP 429 (límite de peticiones del endpoint); se espera ${segundos}s y se reintenta una vez.`);
    await new Promise((resolver) => setTimeout(resolver, segundos * 1000));
    respuesta = await solicitar();
  }
  if (respuesta.ok) {
    const cuerpo = await respuesta.json();
    return cuerpo.choices?.[0]?.message?.content || '';
  }
  const detalle = await respuesta.text().catch(() => '');
  throw crearError(
    `La IA respondió HTTP ${respuesta.status} al generar el mapa. ${detalle.slice(0, 300)}`,
    respuesta.status === 400 ? 400 : 502
  );
}

/** Llama al modelo recorriendo la cascada (el nivel memoizado primero, sin
 *  repetirlo si falla) y memoizando el primer nivel que el endpoint acepte. */
async function llamarModelo(ia, mensajes, desactivarThinking = false) {
  const niveles = NIVELES_BASE.filter((nivel) => !nivel.sinThinking || desactivarThinking);
  const claveModo = desactivarThinking ? 'sinThinking' : 'endpoint';
  const aceptado = nivelAceptadoPorModo[claveModo];
  const orden = aceptado && niveles.includes(aceptado)
    ? [aceptado, ...niveles.filter((n) => n !== aceptado)]
    : niveles;
  let ultimoError;

  for (const nivel of orden) {
    try {
      const contenido = await enviarPayload(ia, armarPayload(nivel, ia.modelo, mensajes));
      nivelAceptadoPorModo[claveModo] = nivel;
      return contenido;
    } catch (error) {
      if (error.estado !== 400) throw error;
      console.warn(`[mapa] El endpoint rechazó el nivel '${nivel.nombre}' (HTTP 400); se degrada la configuración.`);
      if (nivel === nivelAceptadoPorModo[claveModo]) nivelAceptadoPorModo[claveModo] = null;
      ultimoError = error;
    }
  }
  ultimoError.estado = 502;
  throw ultimoError;
}

/** Reintento endurecido con el esquema estricto; si el endpoint no lo acepta,
 *  se recuerda y se recurre a la configuración ya memoizada. */
async function llamarEstricto(ia, mensajes, rutas, desactivarThinking = false) {
  if (!estrictoSoportado) return llamarModelo(ia, mensajes, desactivarThinking);

  const payload = {
    ...payloadBase(ia.modelo, mensajes),
    response_format: {
      type: 'json_schema',
      json_schema: { name: NOMBRE_ESQUEMA, strict: true, schema: esquemaRespuestaEstricto(rutas) },
    },
  };
  try {
    return await enviarPayload(ia, payload);
  } catch (error) {
    if (error.estado !== 400) throw error;
    console.warn('[mapa] El endpoint rechazó el esquema estricto; se usa la configuración aceptada.');
    estrictoSoportado = false;
    return llamarModelo(ia, mensajes, desactivarThinking);
  }
}

/** Reintento endurecido de la auditoría con esquema estricto; si el endpoint
 *  no lo acepta (HTTP 400), se recurre a la configuración ya memoizada. */
async function llamarEstrictoAuditoria(ia, mensajes, desactivarThinking = false) {
  if (!estrictoSoportado) return llamarModelo(ia, mensajes, desactivarThinking);
  const payload = {
    ...payloadBase(ia.modelo, mensajes),
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'auditoria_mapa', strict: true, schema: esquemaAuditoriaEstricto() },
    },
  };
  try {
    return await enviarPayload(ia, payload);
  } catch (error) {
    if (error.estado !== 400) throw error;
    console.warn('[auditoria] El endpoint rechazó el esquema estricto; se usa la configuración aceptada.');
    estrictoSoportado = false;
    return llamarModelo(ia, mensajes, desactivarThinking);
  }
}

// ==========================================
// AUDITORÍA POR CAMPO (post-mapa)
// ==========================================

/** Mensaje de sistema de la auditoría: estático, por las mismas razones de
 *  caché de prefijo que el mensaje de mapeo. */
function mensajeSistemaAuditoria(esquema) {
  return dedent`
    Eres un auditor de mapas de diligenciamiento de formularios institucionales. Recibirás "documento": { codigo, version, entradas }, donde cada entrada relaciona un espacio diligenciable (id, tipo, texto, patron y contexto de etiqueta vecina) con una ruta del esquema y una transformación. El campo "patron", cuando aparece, es el fragmento EXACTO del espacio y está dentro del texto mostrado: identifica con él QUÉ parte de la frase se diligencia — en las rayas de una misma frase y en los X pegados a las palabras es la única forma de no confundir la ranura con la vecina. El esquema con las entidades y sus campos descritos está al final.
    Verifica que CADA entrada asigna el dato correcto al espacio: compara la etiqueta del espacio (contexto.izquierda/arriba/derecha/celda/columna/anterior/siguiente, alias o el propio texto, con el patron como referencia exacta del hueco) con la descripción del campo de la ruta, dentro del bloque que contiene al espacio (estudiante, empresa, práctica, tutor empresarial o sesión del coordinador y del programa). En los bloques de firma, el título del firmante puede estar en "contexto.siguiente" o en "contexto.celda" (dentro de la propia celda, junto al espacio), y "contexto.anterior" puede arrastrar el título de la celda PREVIA: identifica el bloque completo antes de señalar.
    Revisa TODAS las entradas una por una: no devuelvas {"errores": []} sin comparar la etiqueta literal de cada espacio con la descripción de su ruta. En formatos con bloques de persona en columnas, la columna con «CARGO» es el tutor empresarial, la de «COHORTE» el estudiante, la de «TELÉFONO INSTITUCIONAL» el docente/coordinadora y la titulada «PERSONA DE CONTACTO» el jefe de gestión humana: si una celda de la columna CARGO tiene ruta empresa.jefeGestionHumanaNombre o una de PERSONA DE CONTACTO tiene ruta de tutor, es error. La etiqueta inmediata del espacio (contexto.arriba o contexto.izquierda) decide el campo y contexto.columna solo la entidad: si un candidato con contexto.arriba «NÚMERO DE CONTACTO:» tiene ruta de teléfono institucional o correo, uno con «TELÉFONO INSTITUCIONAL:» tiene ruta de correo o móvil, o uno con «EMPRESA FORMADORA:» tiene ruta sesion.programa, es error. En el intro del acta FO-23 el orden de las rayas es contrato: document:3#1 («por un lado ___») es empresa.jefeGestionHumanaNombre y document:3#3 («…Empresa ___») es empresa.nombre; si están invertidos (3#1→empresa.nombre o 3#3→empresa.jefeGestionHumanaNombre), es error y hay que señalarlo. También es error una etiqueta «CARGO:» asignada a un campo de nombre, una celda vacía sin rótulo propio que duplica un campo ya mapeado en una casilla con rótulo explícito («AM:», «PM:») o que nace de un texto fijo/plantilla («Lunes a Viernes.»). En FO-29, el horario solo va en las casillas «AM:», «PM:» y la caja de «Sábados:»; las celdas vacías bajo «Hora:»/«Lunes a Viernes:» o junto al encabezado «HORARIO DE LA JORNADA DE PRÁCTICA:» no son practica.diasTrabajo ni horario.
    En las tablas por fila (rutas indexadas «practica.periodos.N.*» y «practica.rotaciones.N.*»), la correspondencia fila→índice es CONTRATO: la fila 1 es el índice 0, la fila 2 el índice 1, etc. NUNCA reasignes índices por leer la prosa o el contenido de las celdas: solo señala una fila si su ETIQUETA LITERAL (encabezado o rótulo del propio espacio) demuestra que no le corresponde ese índice. No propongas corrimientos de tabla («es del periodo 1, no del 0») cuando el espacio está en la fila 1 de la tabla.
    Señala SOLO las entradas donde el espacio NO corresponde al campo de su ruta, con EVIDENCIA LITERAL de su etiqueta/contexto: etiqueta que nombra otro dato, bloque de otra persona, ranura de un campo excluido (firmas, radicados, huecos de espacios en prosa legal), fila de tabla repetitiva mal indexada, celda de una rejilla de verificación cuya PREGUNTA (la etiqueta de la fila, contexto.izquierda) no corresponde al campo de la ruta — cada campo de la rejilla solo diligencia su propia fila, y las filas sin campo en el esquema quedan sin mapear —, o transformación imposible para el tipo del dato (p. ej. "fecha" sobre una ruta que no es fecha).
    Compara también la SEMÁNTICA y las UNIDADES contra la descripción del contrato: días ≠ semanas (la casilla «Días de práctica» es practica.duracionDias, no practica.duracionSemanas), periodo académico de encabezado ≠ cantidad de periodos (las casillas «Periodo de Práctica» de FO-29 y «Período de práctica» de FO-24 son practica.periodoAcademico, el identificador de 6 dígitos, NO practica.periodoPractica), fecha de inicio ≠ fecha de fin, teléfono ≠ correo, nombre ≠ documento, etc.
    Ante la duda razonable, NO señales: una entrada señalada equivocadamente se pierde del mapa.
    Formato de respuesta: únicamente JSON {"errores": [[id, "motivo"], ...]}. El motivo debe ser BREVE (máximo 15 palabras): etiqueta real y campo esperado. Si todo corresponde, devuelve {"errores": []}.
    Esquema de datos:
    ${JSON.stringify(esquema)}
  `;
}

/** Parsea la respuesta de la auditoría (tuplas [id, motivo] u objetos
 *  {id, motivo}); si no trae el arreglo «errores» lanza para reintentar. */
function parsearErroresAuditoria(contenido, idsValidos) {
  const datos = parsearJson(extraerJsonAuditoria(contenido));
  if (!datos || !Array.isArray(datos.errores)) {
    throw new Error('no contiene el arreglo "errores".');
  }
  return datos.errores.flatMap((item) => {
    let id = '';
    let motivo = '';
    if (Array.isArray(item)) {
      id = String(item[0] ?? '');
      motivo = String(item[1] ?? '');
    } else if (item && typeof item === 'object') {
      id = String(item.id ?? item.objetivo ?? '');
      motivo = String(item.motivo ?? '');
    }
    if (!idsValidos.has(id)) return [];
    return [{ id, motivo: motivo.trim() || 'sin motivo' }];
  });
}

/** Identidad física de una entrada en una tabla repetitiva: familia, tabla
 *  (docx) o hoja (xlsx), fila y índice de la ruta. Null si no es indexada. */
function tablaFisicaDeEntrada(entrada, candidato) {
  const coincide = String(entrada.ruta).match(/^practica\.(periodos|rotaciones)\.(\d+)\./);
  if (!coincide || !candidato) return null;
  const familia = coincide[1];
  const indice = Number(coincide[2]);
  if (candidato.tabla != null && candidato.fila != null) {
    return {
      clave: `${regionDeId(entrada.objetivo)}|${familia}|tabla${candidato.tabla}`,
      familia,
      fila: candidato.fila,
      indice,
    };
  }
  const ref = refDeId(entrada.objetivo);
  if (ref) {
    return {
      clave: `${ref.hoja}|${familia}`,
      familia,
      fila: ref.desde.fila,
      indice,
    };
  }
  return null;
}

/** Guardia determinista post-arreglo dirigido (sin llamadas de IA): en las
 *  tablas por fila la correspondencia fila→índice es contrato y un índice no
 *  puede caer en dos filas. Si la reparación dirigida rompe las rutas
 *  indexadas de una tabla, se restauran las entradas originales de ESA tabla
 *  (FO-23, 17-dic: el auditor alucinó un corrimiento de la tabla de periodos
 *  y el arreglo dirigido desplazó los índices y duplicó filas). */
function validarReparacionDirigida(originales, reparadas, porId, codigo) {
  const infoDe = (entrada) => tablaFisicaDeEntrada(entrada, porId.get(entrada.objetivo));
  const agrupar = (lista) => {
    const grupos = new Map();
    for (const entrada of lista) {
      const info = infoDe(entrada);
      if (!info) continue;
      if (!grupos.has(info.clave)) grupos.set(info.clave, { familia: info.familia, items: [] });
      grupos.get(info.clave).items.push({ entrada, ...info });
    }
    return grupos;
  };
  const gruposOriginales = agrupar(originales);
  const gruposReparadas = agrupar(reparadas);
  const restauradas = new Set();

  for (const [clave, grupo] of gruposReparadas) {
    const original = gruposOriginales.get(clave);
    const filasPorIndice = new Map();
    const indicesPorFila = new Map();
    for (const item of grupo.items) {
      if (!filasPorIndice.has(item.indice)) filasPorIndice.set(item.indice, new Set());
      filasPorIndice.get(item.indice).add(item.fila);
      if (!indicesPorFila.has(item.fila)) indicesPorFila.set(item.fila, new Set());
      indicesPorFila.get(item.fila).add(item.indice);
    }
    let viola = [...filasPorIndice.values()].some((filas) => filas.size > 1)
      || [...indicesPorFila.values()].some((indices) => indices.size > 1);

    // Orden canónico: filas ascendentes→índices ascendentes desde 0.
    const filasOrden = [...indicesPorFila.keys()].sort((a, b) => a - b);
    const indicesOrden = filasOrden.map((fila) => [...indicesPorFila.get(fila)][0]);
    if (indicesOrden.some((indice, i) => i > 0 && indice <= indicesOrden[i - 1])) viola = true;
    if (indicesOrden.length && indicesOrden[0] !== 0) viola = true;

    // Mapa original (si era canónico) como referencia: la reparación no
    // puede cambiar la fila de un índice ni el índice de una fila.
    if (!viola && original) {
      const originalPorFila = new Map();
      const originalPorIndice = new Map();
      let originalCanonico = true;
      for (const item of original.items) {
        if (originalPorFila.has(item.fila) && originalPorFila.get(item.fila) !== item.indice) originalCanonico = false;
        if (originalPorIndice.has(item.indice) && originalPorIndice.get(item.indice) !== item.fila) originalCanonico = false;
        originalPorFila.set(item.fila, item.indice);
        originalPorIndice.set(item.indice, item.fila);
      }
      const filasOrig = [...originalPorFila.keys()].sort((a, b) => a - b);
      if (filasOrig.some((fila, i) => originalPorFila.get(fila) !== i)) originalCanonico = false;
      if (originalCanonico) {
        for (const item of grupo.items) {
          if (originalPorFila.has(item.fila) && originalPorFila.get(item.fila) !== item.indice) viola = true;
          if (originalPorIndice.has(item.indice) && originalPorIndice.get(item.indice) !== item.fila) viola = true;
        }
      }
    }

    if (viola) {
      restauradas.add(clave);
      console.warn(
        `[auditoria] ${codigo}: la reparación dirigida rompió el orden canónico de las rutas indexadas ` +
        `(${grupo.familia}, ${clave}); se conservan las entradas originales de esa tabla.`
      );
    }
  }

  if (!restauradas.size) return reparadas;
  const claveDe = (entrada) => infoDe(entrada)?.clave || null;
  const resultado = reparadas.filter((entrada) => !restauradas.has(claveDe(entrada)));
  for (const entrada of originales) {
    if (restauradas.has(claveDe(entrada))) resultado.push(entrada);
  }
  return resultado;
}

/** Segunda pasada de calidad: audita cada entrada contra la etiqueta real del
 *  espacio y re-mapea de forma dirigida las señaladas. El tiempo es el del
 *  trabajo real de la IA (una llamada de auditoría y, si hay señalamientos,
 *  una de reparación); sin retardos artificiales. Si la auditoría no puede
 *  ejecutarse (JSON inválido tras el reintento estricto, error de red o
 *  HTTP), se lanza 502 fail-closed: ningún mapa sin verificar llega a un
 *  documento. Si la reparación dirigida falla, las entradas señaladas se
 *  retiran del mapa: una omitida se completa a mano, una equivocada daña el
 *  documento. */
async function auditarMapa({ ia, codigo, version, entradas, candidatos, esquema, rutasPlanas, rutasValidas, tipo, desactivarThinking }) {
  if (!entradas.length) return entradas;
  const porId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  const auditables = entradas.flatMap((entrada) => {
    const candidato = porId.get(entrada.objetivo);
    if (!candidato) return [];
    return [{
      id: entrada.objetivo,
      tipo: candidato.tipo,
      texto: candidato.texto,
      patron: candidato.patron,
      contexto: candidato.contexto,
      ruta: entrada.ruta,
      transformacion: entrada.transformacion,
    }];
  });

  const idsValidos = new Set(entradas.map((entrada) => entrada.objetivo));
  const mensajesAuditoria = [
    { role: 'system', content: mensajeSistemaAuditoria(esquema) },
    { role: 'user', content: JSON.stringify({ codigo, version, entradas: auditables }) },
  ];
  const inicioAuditoria = Date.now();
  let senaladas;
  try {
    const contenido = await llamarModelo(ia, mensajesAuditoria, desactivarThinking);
    try {
      senaladas = parsearErroresAuditoria(contenido, idsValidos);
    } catch (error) {
      console.warn(`[auditoria] ${codigo}: respuesta sin JSON válido (${error.message}); se reintenta con el esquema estricto.`);
      const contenidoEstricto = await llamarEstrictoAuditoria(ia, [
        ...mensajesAuditoria,
        {
          role: 'user',
          content:
            'La respuesta anterior no fue JSON válido o no trajo el arreglo "errores". ' +
            'Devuelve ÚNICAMENTE JSON con este contrato: {"errores":[{"id":"<id exacto>","motivo":"<máximo 15 palabras>"}]} ' +
            '(o {"errores":[]} si todo corresponde).',
        },
      ], desactivarThinking);
      senaladas = parsearErroresAuditoria(contenidoEstricto, idsValidos);
    }
  } catch (error) {
    const fallo = crearError(
      `La auditoría por campo de '${codigo}' no pudo completarse (${error.message}); no se guardó el mapa.`,
      502
    );
    console.warn(`[auditoria] ${codigo}: ${fallo.message}`);
    throw fallo;
  }
  const segundosAuditoria = ((Date.now() - inicioAuditoria) / 1000).toFixed(1);

  if (!senaladas.length) {
    console.log(`[auditoria] ${codigo}: ${entradas.length} entradas verificadas en ${segundosAuditoria}s; sin señalamientos.`);
    return entradas;
  }
  console.warn(
    `[auditoria] ${codigo}: ${senaladas.length} entrada(s) señalada(s) en ${segundosAuditoria}s — ` +
    senaladas.map((senalada) => `${senalada.id} (${senalada.motivo})`).join('; ')
  );

  const idsSenalados = new Set(senaladas.map((senalada) => senalada.id));
  const retroalimentacion = senaladas.map((senalada) => `- ${senalada.id}: ${senalada.motivo}`).join('\n');

  // Reparación dirigida: re-mapear SOLO los candidatos señalados.
  const inicioReparacion = Date.now();
  try {
    const contenido = await llamarModelo(ia, [
      { role: 'system', content: mensajeSistema(esquema, rutasPlanas) },
      { role: 'user', content: JSON.stringify({ codigo, version, candidatos: senaladas.map((senalada) => porId.get(senalada.id)) }) },
      {
        role: 'user',
        content:
          `El mapeo anterior asignó mal estas entradas:\n${retroalimentacion}\n` +
          `Vuelve a mapear ÚNICAMENTE los candidatos anteriores. Casi todos SÍ corresponden a un campo del esquema: ` +
          `identifica el dato por su etiqueta, su bloque y su contexto (incluido "contexto.siguiente", el título del ` +
          `firmante debajo del espacio) y asigna la ruta CORRECTA con su transformación. ` +
          `En las tablas por fila la fila 1 corresponde al índice 0, la fila 2 al 1, etc.: NO cambies el índice de una fila ` +
          `si su rótulo o su posición no cambian. ` +
          `Omite un candidato solo si es genuinamente ajeno al esquema (raya de firma en blanco, radicado, ` +
          `columna SÍ/NO de verificación manual, hueco de espacios en prosa legal, texto libre). ` +
          `Responde con el formato de siempre: {"entradas": [[id, ruta, transformacion], ...]}.`,
      },
    ], desactivarThinking);
    const brutas = extraerEntradas(contenido);
    const { validas } = validarEntradas(brutas, idsSenalados, rutasValidas);
    const { entradas: rehechas } = repararMapa(validas, candidatos, tipo);
    const rehechasValidas = rehechas.filter((entrada) => idsSenalados.has(entrada.objetivo));

    const conservadas = entradas.filter((entrada) => !idsSenalados.has(entrada.objetivo));
    const reparadas = validarReparacionDirigida(entradas, [...conservadas, ...rehechasValidas], porId, codigo);
    const segundosReparacion = ((Date.now() - inicioReparacion) / 1000).toFixed(1);
    console.log(
      `[auditoria] ${codigo}: reparación dirigida en ${segundosReparacion}s — ` +
      `${rehechasValidas.length} re-mapeada(s), ${idsSenalados.size - rehechasValidas.length} retirada(s).`
    );
    return reparadas;
  } catch (error) {
    console.warn(
      `[auditoria] ${codigo}: la reparación dirigida falló (${error.message}); ` +
      `las ${idsSenalados.size} entrada(s) señalada(s) se retiran del mapa.`
    );
    return entradas.filter((entrada) => !idsSenalados.has(entrada.objetivo));
  }
}

/** Limpia vallas de código y razonamiento embebido antes de parsear la
 *  respuesta de auditoría (el formato es un objeto, no el de tuplas). */
function extraerJsonAuditoria(contenido) {
  return contenido
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
}

// ==========================================
// GENERACIÓN DEL MAPA
// ==========================================

function configuracionIA() {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    throw crearError(
      'El servidor no tiene GEMINI_API_KEY configurada; no se puede generar el mapa de una versión nueva (las versiones ya mapeadas siguen funcionando).',
      500
    );
  }
  const baseUrl = (process.env.GEMINI_BASE_URL || URL_BASE_POR_DEFECTO).replace(/\/?$/, '/');
  return {
    apiKey,
    modelo: process.env.GEMINI_MODEL || MODELO_POR_DEFECTO,
    url: `${baseUrl}chat/completions`,
  };
}

/**
 * Pide las entradas a la IA con hasta MAX_INTENTOS intentos: la primera va en
 * limpio; si el mapa es insano, la segunda corrige con retroalimentación y la
 * tercera arranca de nuevo en limpio (reintentar con retroalimentación degradó
 * la respuesta en los diagnósticos reales). Antes de la sanidad, el mapa pasa
 * por repararMapa, que corrige sin otra llamada los defectos estructurales
 * recurrentes. Siempre devuelve entradas validadas y reparadas, o lanza 502.
 */
async function pedirEntradas({ ia, mensajes, attId, codigo, candidatos, rutas, tipo, desactivarThinking }) {
  const idsCandidatos = new Set(candidatos.map((c) => c.id));
  const rutasValidas = new Set(rutas);
  let usarEstricto = preferirEstricto;
  let mensajesIntento = mensajes;

  for (let intento = 1; intento <= MAX_INTENTOS; intento += 1) {
    const esUltimo = intento === MAX_INTENTOS;
    const contenido = usarEstricto
      ? await llamarEstricto(ia, mensajesIntento, rutas, desactivarThinking)
      : await llamarModelo(ia, mensajesIntento, desactivarThinking);

    let brutas;
    try {
      brutas = extraerEntradas(contenido);
    } catch (error) {
      if (esUltimo) {
        throw crearError(`La respuesta de la IA no es JSON válido para '${codigo}': ${error.message}`, 502);
      }
      preferirEstricto = true;
      usarEstricto = true;
      console.warn(`[mapa] ${codigo}: la respuesta no fue JSON válido; se reintenta con esquema estricto.`);
      continue;
    }

    const { validas, descartadas } = validarEntradas(brutas, idsCandidatos, rutasValidas);
    const { entradas: reparadas, notas } = repararMapa(validas, candidatos, tipo);
    if (notas.length > 0) {
      console.log(`[mapa] ${codigo}: reparaciones automáticas — ${notas.join(' · ')}`);
    }
    const diagnostico = sanidadMapa(reparadas, candidatos.length, descartadas);
    if (!diagnostico) return reparadas;

    if (esUltimo) {
      throw crearError(
        `El mapa generado para '${codigo}' fue rechazado (${diagnostico.motivo}). ` +
        `No se guardó nada y el documento no se modificó. Reintenta (el modelo varía entre corridas) o curar cache-plantillas/${attId}/mapa.json a mano.`,
        502
      );
    }
    usarEstricto = false;
    mensajesIntento = intento === 1
      ? [...mensajes, { role: 'user', content: diagnostico.retroalimentacion }]
      : mensajes;
    console.warn(
      `[mapa] ${codigo}: mapa rechazado (${diagnostico.motivo}); ` +
      `${intento === 1 ? 'se reintenta con retroalimentación' : 'se reintenta desde cero'}.`
    );
  }
}

// Llama a la IA con salida estructurada y persiste el mapa resultante.
async function generarMapa(attId, { codigo, version, estructura, esquema, rutas }) {
  const { candidatos } = estructura;
  const armarMapa = (modelo, entradas) => ({
    attId: String(attId),
    codigo,
    version: version || null,
    generado: new Date().toISOString(),
    modelo,
    entradas,
  });

  // Sin espacios diligenciables no hay nada que mapear: mapa vacío persistido.
  if (!candidatos.length) {
    console.warn(`[mapa] ${codigo}: la plantilla no tiene espacios diligenciables.`);
    const mapaVacio = armarMapa(null, []);
    await plantillas.guardarMapa(attId, mapaVacio);
    return mapaVacio;
  }

  // Rutas planas para el prompt; completas (con las indexadas de periodos y
  // rotaciones) para validar y para el enum del esquema estricto.
  const rutasPlanas = rutas;
  const rutasCompletas = [...rutasPlanas, ...rutasIndexadas()];
  const rutasValidas = new Set(rutasCompletas);

  const ia = configuracionIA();
  const desactivarThinking = debeDesactivarThinking(estructura.tipo);
  const mensajes = [
    { role: 'system', content: mensajeSistema(esquema, rutasPlanas) },
    { role: 'user', content: JSON.stringify({ codigo, version, candidatos }) },
  ];

  console.log(
    `[mapa] ${codigo}: generando mapa con ${ia.modelo} (attId ${attId}, ${candidatos.length} candidatos, thinking ${desactivarThinking ? 'desactivado' : 'del endpoint'})...`
  );
  const inicio = Date.now();

  const entradas = await pedirEntradas({ ia, mensajes, attId, codigo, candidatos, rutas: rutasCompletas, tipo: estructura.tipo, desactivarThinking });

  // Las opciones de las listas desplegables se copian DETERMINISTAMENTE del
  // contexto del candidato (nunca las transcribe el modelo).
  const porId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  for (const entrada of entradas) {
    if (entrada.transformacion !== 'desplegable') continue;
    const opciones = porId.get(entrada.objetivo)?.contexto?.opciones;
    if (Array.isArray(opciones) && opciones.length) entrada.opciones = opciones;
  }

  let finales = entradas;
  if (AUDITORIA_ACTIVA) {
    finales = await auditarMapa({
      ia, codigo, version,
      entradas,
      candidatos,
      esquema,
      rutasPlanas,
      rutasValidas,
      tipo: estructura.tipo,
      desactivarThinking,
    });
  }

  if (!finales.length) {
    throw crearError(
      `La IA no identificó campos diligenciables para '${codigo}'; revisa el prompt o borra cache-plantillas/${attId}/ y reintenta.`,
      502
    );
  }

  const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
  const mapa = armarMapa(ia.modelo, finales);
  await plantillas.guardarMapa(attId, mapa);
  console.log(`[mapa] ${codigo}: mapa guardado con ${finales.length} entradas en cache-plantillas/${attId}/mapa.json (${segundos}s).`);

  // Alarma de regresión (solo log, sin restauración automática): comparar con
  // la semilla del attId en lib/mapas-base.js. Las semillas viejas pueden ser
  // de un esquema anterior y mezclarlas con un mapa nuevo sería peligroso; el
  // aviso sirve para ajustar el prompt o documentar una curación puntual.
  const semilla = MAPAS_BASE[String(attId)];
  if (semilla && Array.isArray(semilla.entradas) && semilla.entradas.length) {
    const vigentes = new Set(finales.map((entrada) => `${entrada.objetivo}|${entrada.ruta}`));
    const perdidas = semilla.entradas.filter((entrada) => !vigentes.has(`${entrada.objetivo}|${entrada.ruta}`));
    if (perdidas.length) {
      const muestra = perdidas.slice(0, 12).map((entrada) => `${entrada.objetivo}→${entrada.ruta}`).join(', ');
      const extra = perdidas.length > 12 ? ` (+${perdidas.length - 12} más)` : '';
      console.warn(
        `[mapa] ${codigo}: la regeneración perdió ${perdidas.length} entrada(s) de la semilla de ${attId}: ` +
        `${muestra}${extra}. No se restaura nada automáticamente; revisa el mapa o ajusta el prompt.`
      );
    }
  }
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

  // Vercel: /tmp arranca vacío en cada instancia fría, así que los mapas de
  // producción viajan como semilla estática (lib/mapas-base.js) para no
  // regenerarlos con IA en cada arranque. Solo con VERCEL definido: en local,
  // borrar la carpeta de cache-plantillas/ debe regenerar con IA, igual que hoy.
  if (process.env.VERCEL) {
    const semilla = MAPAS_BASE[String(attId)];
    if (semilla) {
      console.log(`[mapa] ${codigo}: mapa servido de la semilla de producción (attId ${attId}, ${(semilla.entradas || []).length} entradas).`);
      return semilla;
    }
  }

  const enCurso = mapasEnProceso.get(attId);
  if (enCurso) {
    console.log(`[mapa] ${codigo}: ya hay una generación en curso para attId ${attId}; se reutiliza.`);
    return enCurso;
  }

  const tarea = generarMapa(attId, { codigo, version, estructura, esquema, rutas: rutasDelEsquema(esquema) }).finally(() => {
    mapasEnProceso.delete(attId);
  });
  mapasEnProceso.set(attId, tarea);
  return tarea;
}
