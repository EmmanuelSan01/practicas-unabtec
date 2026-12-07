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
  'empresa.representanteLegalTipoDocumento': CATALOGOS.tipoDocumento,
  'practica.tutorEmpresarialTipoDocumento': CATALOGOS.tipoDocumento,
  'practica.nivelRiesgo': CATALOGOS.nivelRiesgo,
};

// Inventario de campos por entidad, con tipo y descripción de una línea.
export const ESQUEMA_DATOS = {
  estudiante: {
    descripcion: 'Datos personales del estudiante que realiza la práctica.',
    campos: [
      { nombre: 'nombre', tipo: 'texto', descripcion: 'Nombre completo del estudiante.' },
      { nombre: 'tipoDocumento', tipo: 'codigo', descripcion: 'Tipo de documento: CC, CE, TI, PPT, RC, PA u OT.' },
      { nombre: 'numeroDocumento', tipo: 'texto', descripcion: 'Número de documento, solo dígitos.' },
      { nombre: 'lugarExpedicion', tipo: 'texto', descripcion: 'Ciudad de expedición del documento.' },
      { nombre: 'fechaNacimiento', tipo: 'fecha', descripcion: 'Fecha de nacimiento en formato ISO (YYYY-MM-DD).' },
      { nombre: 'edad', tipo: 'numero', descripcion: 'Edad en años; la calcula la aplicación al armar los datos.' },
      { nombre: 'idEstudiantil', tipo: 'texto', descripcion: 'ID estudiantil institucional (ej.: U01234567).' },
      { nombre: 'cohorte', tipo: 'texto', descripcion: 'Cohorte a la que pertenece el estudiante.' },
      { nombre: 'semestre', tipo: 'numero', descripcion: 'Semestre que cursa (1 a 10).' },
      { nombre: 'telefono', tipo: 'texto', descripcion: 'Número de teléfono del estudiante.' },
      { nombre: 'correo', tipo: 'texto', descripcion: 'Correo institucional (@unab.edu.co).' },
      { nombre: 'eps', tipo: 'texto', descripcion: 'Entidad promotora de salud (EPS) del estudiante.' },
      { nombre: 'contactoEmergenciaNombre', tipo: 'texto', descripcion: 'Nombre del contacto de emergencia.' },
      { nombre: 'contactoEmergenciaTelefono', tipo: 'texto', descripcion: 'Teléfono del contacto de emergencia.' },
    ],
  },
  empresa: {
    descripcion: 'Datos de la empresa u organización donde se realiza la práctica.',
    campos: [
      { nombre: 'nombre', tipo: 'texto', descripcion: 'Nombre o razón social del escenario de práctica.' },
      { nombre: 'nit', tipo: 'texto', descripcion: 'NIT de la empresa (ej.: 890200499-9).' },
      { nombre: 'sectorEconomico', tipo: 'texto', descripcion: 'Sector económico al que pertenece.' },
      { nombre: 'direccion', tipo: 'texto', descripcion: 'Dirección de la empresa.' },
      { nombre: 'jornada', tipo: 'texto', descripcion: 'Jornada laboral de la organización.' },
      { nombre: 'representanteLegalNombre', tipo: 'texto', descripcion: 'Nombre del representante legal.' },
      { nombre: 'representanteLegalTipoDocumento', tipo: 'codigo', descripcion: 'Tipo de documento del representante legal: CC, CE, TI, PPT, RC, PA u OT.' },
      { nombre: 'representanteLegalNumeroDocumento', tipo: 'texto', descripcion: 'Número de documento del representante legal, solo dígitos.' },
    ],
  },
  practica: {
    descripcion: 'Datos de la práctica académica; «estudiante» y «empresa» son los nombres en texto de los registros asociados.',
    campos: [
      { nombre: 'estudiante', tipo: 'texto', descripcion: 'Nombre completo del estudiante asociado a la práctica.' },
      { nombre: 'empresa', tipo: 'texto', descripcion: 'Nombre del escenario de práctica asociado.' },
      { nombre: 'periodoAcademico', tipo: 'texto', descripcion: 'Periodo académico en que se cursa la práctica (ej.: 2026-1).' },
      { nombre: 'periodoPractica', tipo: 'numero', descripcion: 'Número del periodo o ciclo de práctica dentro del plan de estudios (1 a 4).' },
      { nombre: 'cursoPractica', tipo: 'texto', descripcion: 'Curso o asignatura de la práctica.' },
      { nombre: 'tipoPractica', tipo: 'texto', descripcion: 'Tipo de práctica.' },
      { nombre: 'areaDesarrollo', tipo: 'texto', descripcion: 'Área de desarrollo de la práctica.' },
      { nombre: 'tipoVinculacion', tipo: 'texto', descripcion: 'Tipo de vinculación con el escenario de práctica.' },
      { nombre: 'fechaInicio', tipo: 'fecha', descripcion: 'Fecha de inicio de la práctica en formato ISO (YYYY-MM-DD).' },
      { nombre: 'fechaFin', tipo: 'fecha', descripcion: 'Fecha de finalización de la práctica en formato ISO (YYYY-MM-DD).' },
      { nombre: 'diasTrabajo', tipo: 'lista', descripcion: 'Días de la semana en que se labora (ej.: ["Lunes","Miércoles","Viernes"]).' },
      { nombre: 'jornadaManana', tipo: 'jornada', descripcion: 'Jornada de la mañana { inicio, fin } en formato HH:MM, o null si no aplica.' },
      { nombre: 'jornadaTarde', tipo: 'jornada', descripcion: 'Jornada de la tarde { inicio, fin } en formato HH:MM, o null si no aplica.' },
      { nombre: 'horario', tipo: 'texto', descripcion: 'Horario de la práctica formateado: los días se agrupan («martes a jueves») cuando son consecutivos o se enumeran con «y» («lunes, martes y jueves») cuando no, seguidos de los rangos de la jornada (ej.: «martes a jueves de 08:00 a 12:00 y de 14:00 a 18:00», o «lunes a viernes de 08:00 a 12:00» con un solo bloque); lo arma la aplicación al armar los datos.' },
      { nombre: 'dedicacionHoras', tipo: 'numero', descripcion: 'Horas semanales de dedicación.' },
      { nombre: 'auxilioEconomico', tipo: 'numero', descripcion: 'Auxilio económico mensual en pesos colombianos (COP).' },
      { nombre: 'duracionSemanas', tipo: 'numero', descripcion: 'Duración de la práctica en semanas (calculada de las fechas).' },
      { nombre: 'duracionMeses', tipo: 'numero', descripcion: 'Duración en meses; la calcula la aplicación al armar los datos.' },
      { nombre: 'arl', tipo: 'texto', descripcion: 'Administradora de riesgos laborales (ARL).' },
      { nombre: 'pagadorArl', tipo: 'texto', descripcion: 'Entidad que asume el pago de la ARL.' },
      { nombre: 'nivelRiesgo', tipo: 'codigo', descripcion: 'Nivel de riesgo del escenario: I, II, III, IV o V.' },
      { nombre: 'tutorEmpresarialNombre', tipo: 'texto', descripcion: 'Nombre del tutor empresarial.' },
      { nombre: 'tutorEmpresarialCargo', tipo: 'texto', descripcion: 'Cargo del tutor empresarial.' },
      { nombre: 'tutorEmpresarialTipoDocumento', tipo: 'codigo', descripcion: 'Tipo de documento del tutor empresarial: CC, CE, TI, PPT, RC, PA u OT.' },
      { nombre: 'tutorEmpresarialNumeroDocumento', tipo: 'texto', descripcion: 'Número de documento del tutor empresarial, solo dígitos.' },
      { nombre: 'tutorEmpresarialTelefono', tipo: 'texto', descripcion: 'Teléfono del tutor empresarial.' },
      { nombre: 'tutorEmpresarialCorreo', tipo: 'texto', descripcion: 'Correo del tutor empresarial.' },
      { nombre: 'profesorMonitorNombre', tipo: 'texto', descripcion: 'Nombre del profesor monitor.' },
      { nombre: 'profesorMonitorTelefono', tipo: 'texto', descripcion: 'Teléfono del profesor monitor.' },
      { nombre: 'profesorMonitorExtensionInstitucional', tipo: 'texto', descripcion: 'Extensión institucional del profesor monitor.' },
      { nombre: 'profesorMonitorCorreo', tipo: 'texto', descripcion: 'Correo institucional del profesor monitor (@unab.edu.co).' },
    ],
  },
};
