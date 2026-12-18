/**
 * Contrato del objeto `datos` que recibe el POST, con una descripción por
 * campo. Es lo ÚNICO que ve el modelo de IA al generar el mapa de
 * diligenciamiento: los valores reales de estudiantes nunca salen de la
 * máquina, porque el mapeo se hace sobre nombres y descripciones.
 */

// Catálogos cerrados del frontend (espejo de TIPOS_DOCUMENTO y NIVELES_RIESGO de js/script.js).
export const CATALOGOS = {
  tipoDocumento: {
    CC: 'Cédula de Ciudadanía',
    CE: 'Cédula de Extranjería',
    TI: 'Tarjeta de Identidad',
    PPT: 'Permiso por Protección Temporal',
    RC: 'Registro Civil',
    PA: 'Pasaporte',
    OT: 'Otro',
  },
  nivelRiesgo: {
    I: 'I · Riesgo mínimo',
    II: 'II · Riesgo bajo',
    III: 'III · Riesgo medio',
    IV: 'IV · Riesgo alto',
    V: 'V · Riesgo máximo',
  },
};

// Rutas que usan la transformación «catalogo» para convertir código en etiqueta.
export const CATALOGOS_POR_RUTA = {
  'estudiante.tipoDocumento': CATALOGOS.tipoDocumento,
  'practica.nivelRiesgo': CATALOGOS.nivelRiesgo,
};

// Inventario de campos por entidad, con tipo y descripción de una línea.
export const ESQUEMA_DATOS = {
  sesion: {
    descripcion: 'Datos estáticos de la sesión del coordinador y del programa académico: no se solicitan en los formularios, la aplicación los arma al generar cada documento.',
    campos: [
      { nombre: 'facultad', tipo: 'texto', descripcion: 'Nombre de la facultad SIN el prefijo «Facultad de»: las plantillas ya lo traen impreso en la prosa («la Facultad de ___ se complace…», FO-37) — con el prefijo el documento duplicaría («la Facultad de Facultad de…»).' },
      { nombre: 'programa', tipo: 'texto', descripcion: 'Programa académico. En celdas con lista desplegable usa la transformación "desplegable": el motor escoge la opción de la lista que corresponde a este programa. En FO-37 llena también los dos controles de contenido «Programa académico» (párrafo de presentación) y «Nombre del Programa» (nota del SENA): ambos son este mismo programa. En el intro del acta (FO-23) llena las DOS rayas «Coordinadora Empresarial del programa de ___» y «la estudiante del Programa de ___»: ambas son el programa académico (no el nombre del estudiante ni el de la empresa).' },
      { nombre: 'snies', tipo: 'texto', descripcion: 'Número de registro SNIES del programa.' },
      { nombre: 'modalidad', tipo: 'texto', descripcion: 'Modalidad del programa (Dual).' },
      { nombre: 'semestresPrograma', tipo: 'numero', descripcion: 'Duración del programa en semestres.' },
      { nombre: 'coordinadorNombre', tipo: 'texto', descripcion: 'Nombre de la coordinadora del programa; firma los documentos y actúa como docente de práctica de la UNAB. Los bloques de firma «Responsable en el programa UNAB» y «responsable UNAB de la práctica» son suyos (reemplazan a cualquier persona que traiga impresa la plantilla). En el intro del acta (FO-23) también comparece: las rayas «…Persona de Contacto de la Empresa {empresa}, Nombre ___» y «…identificada con cédula número ___» llevan su nombre y su cédula — la prosa que sigue («quien actúa como Coordinadora Empresarial…, obrando en calidad de representante de la UNAB») la describe a ELLA, no al jefe de la empresa.' },
      { nombre: 'coordinadorCargo', tipo: 'texto', descripcion: 'Cargo de la coordinadora del programa.' },
      { nombre: 'coordinadorDocumento', tipo: 'texto', descripcion: 'Número de cédula de la coordinadora, solo dígitos.' },
      { nombre: 'coordinadorMovil', tipo: 'texto', descripcion: 'Número de móvil/contacto de la coordinadora: la casilla «NÚMERO DE CONTACTO» de su bloque (no la de «TELÉFONO INSTITUCIONAL»).' },
      { nombre: 'coordinadorTelefonoInstitucional', tipo: 'texto', descripcion: 'Teléfono institucional de la coordinadora, con su extensión cuando aplica: la casilla «TELÉFONO INSTITUCIONAL» de su bloque (no «NÚMERO DE CONTACTO» ni «CORREO ELECTRÓNICO»).' },
      { nombre: 'coordinadorCorreo', tipo: 'texto', descripcion: 'Correo institucional de la coordinadora (@unab.edu.co): la casilla «CORREO ELECTRÓNICO» de su bloque (no la de «TELÉFONO INSTITUCIONAL»).' },
      { nombre: 'fechaActual', tipo: 'fecha', descripcion: 'Fecha de generación del documento (hoy) en ISO; con "fechaLarga" queda «15 de diciembre de 2026». Es el dato de las casillas «Fecha:» sueltas de los encabezados de datos (junto a la empresa o al estudiante, FO-22) — no confundirlas con la fecha de inicio de la práctica.' },
      { nombre: 'fechaDia', tipo: 'texto', descripcion: 'Día del mes de la fecha actual (1 a 31).' },
      { nombre: 'fechaMes', tipo: 'texto', descripcion: 'Mes de la fecha actual en palabras y minúscula (ej.: «diciembre»).' },
      { nombre: 'fechaAnio', tipo: 'texto', descripcion: 'Año de la fecha actual (4 dígitos).' },
      { nombre: 'maximoSenaMeses', tipo: 'texto', descripcion: 'Máximo de meses continuos del contrato de aprendizaje SENA: (semestres del programa − 1) × 6.' },
      { nombre: 'maximoSenaAnios', tipo: 'texto', descripcion: 'El máximo del contrato SENA expresado en años.' },
      { nombre: 'maximoSenaMesesContinuos', tipo: 'texto', descripcion: 'El máximo SENA tal como lo imprime la carta: «24 meses continuos (2 años)» — reemplaza el placeholder «XX meses continuos (X años)» completo.' },
      { nombre: 'maximoSenaAniosContinuos', tipo: 'texto', descripcion: 'La segunda variante impresa del máximo SENA: «2 años (24 meses continuos)» — reemplaza el placeholder «X años (XX meses continuos)» completo.' },
    ],
  },
  estudiante: {
    descripcion: 'Datos personales del estudiante que realiza la práctica.',
    campos: [
      { nombre: 'nombre', tipo: 'texto', descripcion: 'Nombre completo del estudiante.' },
      { nombre: 'tipoDocumento', tipo: 'codigo', descripcion: 'Tipo de documento: CC, CE, TI, PPT, RC, PA u OT.' },
      { nombre: 'numeroDocumento', tipo: 'texto', descripcion: 'Número de documento, solo dígitos. En el acta (FO-23) reemplaza el placeholder compuesto «___(C.C o T.I). _______» COMPLETO: la aclaración del tipo de documento va impresa entre las dos rayas.' },
      { nombre: 'lugarExpedicion', tipo: 'texto', descripcion: 'Ciudad de expedición del documento.' },
      { nombre: 'fechaNacimiento', tipo: 'fecha', descripcion: 'Fecha de nacimiento en formato ISO (YYYY-MM-DD).' },
      { nombre: 'edad', tipo: 'numero', descripcion: 'Edad en años; la calcula la aplicación al armar los datos.' },
      { nombre: 'idEstudiantil', tipo: 'texto', descripcion: 'ID estudiantil institucional (ej.: U01234567).' },
      { nombre: 'cohorte', tipo: 'texto', descripcion: 'Identificador de 6 dígitos del semestre de ingreso del estudiante: año + periodo (1 = primero, 6 = segundo) + tipo de programa (3 = Dual); ej.: 202413.' },
      { nombre: 'direccion', tipo: 'texto', descripcion: 'Dirección de residencia del estudiante.' },
      { nombre: 'telefono', tipo: 'texto', descripcion: 'Número de teléfono del estudiante.' },
      { nombre: 'correo', tipo: 'texto', descripcion: 'Correo institucional (@unab.edu.co).' },
      { nombre: 'eps', tipo: 'texto', descripcion: 'Entidad promotora de salud (EPS) del estudiante.' },
      { nombre: 'contactoEmergenciaNombre', tipo: 'texto', descripcion: 'Nombre del contacto de emergencia.' },
      { nombre: 'contactoEmergenciaTelefono', tipo: 'texto', descripcion: 'Teléfono del contacto de emergencia.' },
      { nombre: 'representanteLegalNombre', tipo: 'texto', descripcion: 'Nombre del representante legal o acudiente del estudiante (firma junto al estudiante en el acta). Solo aplica a MENORES de edad: la aplicación lo omite cuando el estudiante es mayor y la ranura del acta queda tal cual.' },
    ],
  },
  empresa: {
    descripcion: 'Datos de la empresa u organización donde se realiza la práctica.',
    campos: [
      { nombre: 'nombre', tipo: 'texto', descripcion: 'Nombre o razón social del escenario de práctica o formación. Es también la respuesta de la línea «Empresa que realiza la afiliación a la ARL:» del FO-22. En el intro del acta (FO-23) la raya tras «Jefe de Gestión Humana y Persona de Contacto de la Empresa ___» es la razón social de la empresa; la primera raya «por un lado ___» NO es la empresa sino el nombre del jefe de gestión humana (empresa.jefeGestionHumanaNombre).' },
      { nombre: 'nit', tipo: 'texto', descripcion: 'NIT de la empresa (ej.: 890200499-9).' },
      { nombre: 'direccion', tipo: 'texto', descripcion: 'Dirección de la empresa (dirección del escenario de práctica).' },
      { nombre: 'ciudad', tipo: 'texto', descripcion: 'Ciudad donde opera la empresa.' },
      { nombre: 'jornada', tipo: 'texto', descripcion: 'Jornada ordinaria de la empresa formadora.' },
      { nombre: 'jefeGestionHumanaNombre', tipo: 'texto', descripcion: 'Nombre del jefe de gestión humana de la empresa (en los formatos figura también como «Persona de Contacto de la Empresa»). En el intro del acta (FO-23) la primera raya («por un lado ___, identificado(a) con cédula número…») es suya: es la persona que comparece por la empresa, no la empresa misma. En formatos con bloques de persona en columnas (FO-29), es únicamente el bloque titulado «PERSONA DE CONTACTO»; NO es el bloque del tutor empresarial (columna con «CARGO») ni el del docente (con «TELÉFONO INSTITUCIONAL»). En las firmas de FO-22, el «responsable de la entidad» (bloque «Firma de un responsable de la entidad» → Nombre y apellidos) es empresa.jefeGestionHumanaNombre.' },
      { nombre: 'jefeGestionHumanaDocumento', tipo: 'texto', descripcion: 'Número de cédula del jefe de gestión humana, solo dígitos.' },
    ],
  },
  practica: {
    descripcion: 'Datos de la práctica académica; «estudiante» y «empresa» son los nombres en texto de los registros asociados.',
    campos: [
      { nombre: 'estudiante', tipo: 'texto', descripcion: 'Nombre completo del estudiante asociado a la práctica.' },
      { nombre: 'empresa', tipo: 'texto', descripcion: 'Nombre del escenario de práctica asociado.' },
      { nombre: 'semestre', tipo: 'texto', descripcion: 'Semestre del programa en que ocurre la práctica: «Segundo», «Tercero», «Cuarto» o «Quinto» (la casilla «Semestre o periodo» de FO-22, la celda «Semestre» de FO-24 y la prosa «estudiando Semestre ___» de FO-37). En la lista desplegable de FO-24 la opción puede estar en numeral romano equivalente (Segundo ↔ II, Tercero ↔ III): usa la transformación "desplegable".' },
      { nombre: 'periodoAcademico', tipo: 'texto', descripcion: 'Identificador de 6 dígitos del periodo académico en que se cursa la práctica: año + periodo (1 = primero, 6 = segundo) + tipo de programa (3 = Dual), derivado de la fecha de inicio; ej.: 202663. Es el dato de las casillas «Periodo de Práctica» (FO-29) y «Período de práctica» (FO-24) y de sus listas desplegables (transformación "desplegable") — NO la cantidad de periodos (esa es periodoPractica/numeroPracticas).' },
      { nombre: 'periodoPractica', tipo: 'numero', descripcion: 'Cantidad de periodos de práctica que comprende la vinculación (1 a 4). Es el número de periodos declarados, NO el identificador de 6 dígitos de las casillas «Periodo de Práctica» (FO-29) / «Período de práctica» (FO-24), que es practica.periodoAcademico.' },
      { nombre: 'cursoPractica', tipo: 'texto', descripcion: 'Curso de la práctica; en este programa cada curso es también el área de rotación (literales exactos «Práctica empresarial I: …» a «IV: …»). Es el dato de las casillas de encabezado «Área de la empresa donde realizará la práctica», «Área de Rotación» y «Curso de práctica» — la del periodo EN CURSO, no la del primer periodo de la tabla.' },
      { nombre: 'tipoVinculacion', tipo: 'texto', descripcion: 'Tipo de vinculación con el escenario de práctica (Convenio, No. Rad. GUIDO, Contrato laboral, Contrato de prestación de servicios, Contrato SENA, Otro (Acta de Inicio)). Ojo: «No. Rad. GUIDO» es una OPCIÓN de esta lista — el número de radicado como CAMPO libre sí está excluido, pero la casilla impresa «No. Rad. GUIDO» de la rejilla de vinculación es una opción legítima del campo.' },
      { nombre: 'fechaInicio', tipo: 'fecha', descripcion: 'Fecha de inicio de la práctica en formato ISO (YYYY-MM-DD). En la rejilla SÍ/NO de FO-22, la celda «FECHAS / RIESGO ARL» de la fila de afiliación a la ARL lleva las fechas y el nivel de riesgo en ese orden: inicio (primera), fin (segunda) y nivel (tercera).' },
      { nombre: 'fechaFin', tipo: 'fecha', descripcion: 'Fecha de finalización de la práctica en formato ISO (YYYY-MM-DD). En la celda «FECHAS / RIESGO ARL» de la fila de afiliación de la rejilla de FO-22 es la SEGUNDA ranura, tras la fecha de inicio.' },
      { nombre: 'diasTrabajo', tipo: 'lista', descripcion: 'Días de la semana en que se labora (ej.: ["Lunes","Miércoles","Viernes"]). No lo uses para el texto fijo «Lunes a Viernes.» ni para celdas vacías bajo «Hora:» de la casilla de horario: el horario de FO-29 va en horarioMananaInicio/horarioTardeFin/horarioSabado.' },
      { nombre: 'jornadaManana', tipo: 'jornada', descripcion: 'Jornada de la mañana { inicio, fin } en formato HH:MM, o null si no aplica.' },
      { nombre: 'jornadaTarde', tipo: 'jornada', descripcion: 'Jornada de la tarde { inicio, fin } en formato HH:MM, o null si no aplica.' },
      { nombre: 'horarioMananaInicio', tipo: 'texto', descripcion: 'Hora de inicio de la jornada de la mañana (HH:MM); para la casilla «AM» del horario de práctica (en FO-29, la celda de la etiqueta «AM:»; no otras celdas vacías vecinas).' },
      { nombre: 'horarioTardeFin', tipo: 'texto', descripcion: 'Hora de finalización de la jornada de la tarde (HH:MM); para la casilla «PM» del horario de práctica (en FO-29, la celda de la etiqueta «PM:»; no otras celdas vacías vecinas).' },
      { nombre: 'horarioSabado', tipo: 'texto', descripcion: 'Jornada del sábado «inicio a fin» cuando se labora ese día — igual a la registrada para el resto de la semana; null si no aplica. En FO-29 es la caja junto a «Sábados:».' },
      { nombre: 'duracionSemanas', tipo: 'numero', descripcion: 'Duración de la práctica en semanas (calculada de las fechas).' },
      { nombre: 'duracionDias', tipo: 'numero', descripcion: 'Duración total de la práctica en DÍAS: la suma de los días de todas las rotaciones del plan de formación (practica.rotaciones[].dias); null si no hay rotaciones (la celda queda en blanco). Es el dato de la casilla «Días de práctica» de FO-29 — no confundir con duracionSemanas (semanas, FO-37).' },
      { nombre: 'numeroPracticas', tipo: 'numero', descripcion: 'Cantidad de periodos de práctica declarados en la vinculación con la empresa.' },
      { nombre: 'proyectoTitulo', tipo: 'texto', descripcion: 'Título del proyecto empresarial de la práctica.' },
      { nombre: 'proyectoNecesidad', tipo: 'texto', descripcion: 'Necesidad que atiende el proyecto empresarial.' },
      { nombre: 'proyectoDescripcion', tipo: 'texto', descripcion: 'Descripción del proyecto empresarial.' },
      { nombre: 'proyectoEntregables', tipo: 'texto', descripcion: 'Entregables del proyecto empresarial.' },
      { nombre: 'presentacionPersonal', tipo: 'texto', descripcion: 'Presentación personal del estudiante: uno de los literales del formato (Presentación Institucional, Formal o Casual).' },
      { nombre: 'arl', tipo: 'texto', descripcion: 'Administradora de riesgos laborales (ARL).' },
      { nombre: 'pagadorArl', tipo: 'texto', descripcion: 'Quién asume el pago de la ARL, con el literal EXACTO de la alternativa del formato (FO-22): «UNAB (Certificado durante los tres meses en cada fase práctica)», «Empresa (Durante el tiempo de vigencia del Contrato de Aprendizaje)» o «UNAB (Posterior al vencimiento del Contrato de Aprendizaje, durante los tres meses en cada fase práctica)». Con la transformación «alternativa» el documento conserva únicamente la opción elegida y vacía las demás.' },
      { nombre: 'afiliadoArl', tipo: 'texto', descripcion: 'Constante «Sí» que arma la aplicación (no se captura en el formulario): la afiliación a la ARL se verifica en la tabla «ASPECTOS A VERIFICAR POR PARTE DE LA UNIVERSIDAD» de FO-22 y la casilla «SÍ» de esa fila se marca siempre; las fechas de la práctica y el nivel de riesgo van en ranuras propias (fechaInicio, fechaFin, nivelRiesgo). La rejilla tiene columnas SÍ/NO: la celda de ESA fila (la de la pregunta de la afiliación) se marca con «x_arriba» comparando el rótulo de su columna — las demás filas de la rejilla (inducción, EPP, protocolo de accidentes) NO llevan este dato.' },
      { nombre: 'capacitacionSgsst', tipo: 'texto', descripcion: 'Constante «Sí» que arma la aplicación (no se captura en el formulario): la capacitación sobre el SG-SST la imparte la propia UNAB y la casilla «SÍ» de esa fila se marca siempre; la fecha de expedición de la certificación va aparte (fechaCertificacionSgsst, la casilla junto a «Fecha:» de esa misma fila). Misma rejilla SÍ/NO de FO-22, pero SOLO la fila de la pregunta de la capacitación: las demás filas (inducción, EPP, protocolo de accidentes) NO llevan este dato.' },
      { nombre: 'fechaCertificacionSgsst', tipo: 'fecha', descripcion: 'Fecha en que la UNAB expidió la certificación de la capacitación sobre el SG-SST, en formato ISO (YYYY-MM-DD); con la transformación «fecha» queda Día/Mes/Año. Es la casilla adyacente al rótulo «Fecha:» de la fila de la capacitación en la rejilla de FO-22 — la primera caja vacía tras el rótulo, no las de las demás filas.' },
      { nombre: 'nivelRiesgo', tipo: 'codigo', descripcion: 'Nivel de riesgo del escenario: I, II, III, IV o V. En la celda «FECHAS / RIESGO ARL» de la fila de afiliación de la rejilla de FO-22 es la TERCERA ranura, tras las dos fechas.' },
      { nombre: 'tutorEmpresarialNombre', tipo: 'texto', descripcion: 'Nombre del tutor o instructor empresarial; en los formatos figura como «Encargado de la práctica del estudiante». En formatos con bloques de persona en columnas (FO-29), es el bloque cuya columna contiene «CARGO» (tutor empresarial), no el de «PERSONA DE CONTACTO» (jefe de gestión humana). En FO-22 no es el firmante «responsable de la entidad» de la sección de firmas.' },
      { nombre: 'tutorEmpresarialCargo', tipo: 'texto', descripcion: 'Cargo del tutor empresarial.' },
      { nombre: 'tutorEmpresarialNumeroDocumento', tipo: 'texto', descripcion: 'Número de documento del tutor empresarial, solo dígitos.' },
      { nombre: 'tutorEmpresarialTelefono', tipo: 'texto', descripcion: 'Teléfono o número de contacto del tutor empresarial.' },
      { nombre: 'tutorEmpresarialCorreo', tipo: 'texto', descripcion: 'Correo del tutor empresarial.' },
      { nombre: 'periodos', tipo: 'lista', descripcion: 'Periodos de práctica de la vinculación, en orden; cada uno: semestre (ordinal del semestre de ESE periodo: «Segundo», «Tercero», «Cuarto» o «Quinto» — el mismo dominio de practica.semestre, NO el identificador de 6 dígitos: el periodo en curso lleva el semestre capturado de la práctica y los demás se ordenan por su propio inicio de clases), inicioClases y finClases (fechas ISO de la fase aula), inicioFasePractica y finFasePractica (fechas ISO), areaRotacion (curso literal de ESE periodo — solo para las FILAS de la tabla «Datos de la práctica», jamás para casillas de encabezado). En las tablas «Datos de la práctica» mapea la fila 1 como practica.periodos.0.*, la fila 2 como practica.periodos.1.*, y así sucesivamente.' },
      { nombre: 'rotaciones', tipo: 'lista', descripcion: 'Rotación por áreas del plan de formación, en orden; cada una: area (curso literal), actividades (actividades y tareas de apoyo), dias (cantidad de días que dura la rotación, número entero), tutor (tutor/instructor: el nombre del tutor empresarial de la práctica, igual en todas las filas — no se captura por fila), objetivo (objetivo de aprendizaje). En la tabla de rotación mapea la fila 1 como practica.rotaciones.0.*, la fila 2 como practica.rotaciones.1.*, y así sucesivamente.' },
    ],
  },
};
