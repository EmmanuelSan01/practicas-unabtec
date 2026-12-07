/**
 * Semillas de los mapas de diligenciamiento en producción (solo Vercel).
 *
 * El servidor local sirve los mapas de cache-plantillas/<attId>/mapa.json y
 * regenera con IA al borrar la carpeta; la función de Vercel es efímera (su
 * /tmp arranca vacío en cada instancia fría), así que los cinco formatos ya
 * mapeados viajan congelados en este módulo: un import estático viaja en el
 * bundle, sin includeFiles ni rutas en runtime. La consume obtenerMapa solo
 * con process.env.VERCEL definido, para no interferir con el flujo local de
 * «borrar la carpeta y regenerar». Un attId nuevo (versión nueva de un
 * formato) no tiene semilla: se genera con IA en runtime y persiste en /tmp.
 *
 * Sincronización: tras regenerar o curar un mapa en local, actualiza aquí su
 * entrada (la clave es el attId de la versión; el contenido, el mapa.json).
 */

export const MAPAS_BASE = {
  '27061': {
    "attId": "27061",
    "codigo": "GRI03-01-FO-22",
    "version": "GRI03-01-FO-22 SupervisiónSSPracticaDualv3.docx",
    "generado": "2026-12-07T18:26:25.194977+00:00",
    "modelo": "curado (verificado contra plantilla)",
    "entradas": [
      {
        "objetivo": "document:4",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:6",
        "ruta": "empresa.nit",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8",
        "ruta": "empresa.direccion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:13",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:19",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:24",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:26",
        "ruta": "estudiante.idEstudiantil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:28",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:32",
        "ruta": "estudiante.semestre",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:34",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:36",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:38",
        "ruta": "practica.areaDesarrollo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:42",
        "ruta": "practica.profesorMonitorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:44",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:46",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:48",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:51",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:53",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:56",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "x"
      },
      {
        "objetivo": "document:61#1",
        "ruta": "practica.pagadorArl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:80#1",
        "ruta": "practica.pagadorArl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:81#1",
        "ruta": "practica.arl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:210#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:218#1",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      }
    ]
  },
  '30547': {
    "attId": "30547",
    "codigo": "GDO02-02-FO-37",
    "version": "GDO02-02-FO-37CartaPresentacPracticantesDualV3.docx",
    "generado": "2026-12-07T18:24:16.909830+00:00",
    "modelo": "curado (verificado contra plantilla)",
    "entradas": [
      {
        "objetivo": "document:0#1",
        "ruta": "practica.fechaInicio",
        "transformacion": "fechaLarga"
      },
      {
        "objetivo": "document:4#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#1",
        "ruta": "estudiante.idEstudiantil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#2",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#4",
        "ruta": "estudiante.lugarExpedicion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#5",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#6",
        "ruta": "estudiante.tipoDocumento",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:10#1",
        "ruta": "estudiante.semestre",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:10#2",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:12#1",
        "ruta": "practica.duracionSemanas",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:12#2",
        "ruta": "practica.periodoPractica",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:27",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:28",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:29",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:30",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:65#1",
        "ruta": "practica.duracionMeses",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:74#1",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:75#1",
        "ruta": "practica.tutorEmpresarialTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:76#1",
        "ruta": "practica.tutorEmpresarialCorreo",
        "transformacion": "ninguna"
      }
    ]
  },
  '30602': {
    "attId": "30602",
    "codigo": "GDO02-02-FO-29",
    "version": "GDO02-02-FO-29Plan deFormaciónV4.xlsx",
    "generado": "2026-12-07T18:24:16.985687+00:00",
    "modelo": "curado (verificado contra plantilla)",
    "entradas": [
      {
        "objetivo": "hoja0!F9",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B13:C13",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B15:C15",
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B17:C17",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "hoja0!B19:C19",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "hoja0!E13:F13",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!E15:F15",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!E17:F17",
        "ruta": "practica.tutorEmpresarialTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!E19:F19",
        "ruta": "practica.tutorEmpresarialCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H13:I13",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H15:I15",
        "ruta": "estudiante.telefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H17:I17",
        "ruta": "estudiante.correo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H19:I19",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K13:N13",
        "ruta": "practica.profesorMonitorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K15:N15",
        "ruta": "practica.profesorMonitorTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K17:N17",
        "ruta": "practica.profesorMonitorExtensionInstitucional",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K19:N19",
        "ruta": "practica.profesorMonitorCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D38:F38",
        "ruta": "empresa.jornada",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D40:F40",
        "ruta": "empresa.direccion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K38",
        "ruta": "practica.jornadaManana",
        "transformacion": "jornada"
      },
      {
        "objetivo": "hoja0!M38",
        "ruta": "practica.jornadaTarde",
        "transformacion": "jornada"
      }
    ]
  },
  '30878': {
    "attId": "30878",
    "codigo": "GDO02-02-FO-24",
    "version": "GDO02-02-FO-24InformeSeguimientoV9.xlsx",
    "generado": "2026-12-07T18:26:25.204732+00:00",
    "modelo": "curado (verificado contra plantilla)",
    "entradas": [
      {
        "objetivo": "hoja2!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!C12:G12",
        "ruta": "practica.areaDesarrollo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!H9",
        "ruta": "estudiante.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C12:G12",
        "ruta": "practica.areaDesarrollo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!H9",
        "ruta": "estudiante.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C12:G12",
        "ruta": "practica.areaDesarrollo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!H9",
        "ruta": "estudiante.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      }
    ]
  },
  '32026': {
    "attId": "32026",
    "codigo": "GRI03-01-FO-02",
    "version": "GRI03-01-FO-02 ActIniciPrActiV12.docx",
    "generado": "2026-12-07T18:24:16.920678+00:00",
    "modelo": "curado (verificado contra plantilla)",
    "entradas": [
      {
        "objetivo": "document:0#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:9#1",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:15#1",
        "ruta": "estudiante.idEstudiantil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:18#1",
        "ruta": "estudiante.tipoDocumento",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:21#1",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:24#1",
        "ruta": "estudiante.fechaNacimiento",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:27#1",
        "ruta": "estudiante.edad",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:30#1",
        "ruta": "estudiante.eps",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:33#1",
        "ruta": "estudiante.telefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:36#1",
        "ruta": "estudiante.correo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:39#1",
        "ruta": "estudiante.contactoEmergenciaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:42#1",
        "ruta": "estudiante.contactoEmergenciaTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:50#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:53#1",
        "ruta": "empresa.nit",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:56#1",
        "ruta": "empresa.sectorEconomico",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:59#1",
        "ruta": "empresa.direccion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:62#1",
        "ruta": "empresa.representanteLegalNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#1",
        "ruta": "empresa.representanteLegalTipoDocumento",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:68#1",
        "ruta": "empresa.representanteLegalNumeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:79#1",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:83#1",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:87#1",
        "ruta": "practica.duracionMeses",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:91#1",
        "ruta": "practica.tipoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:95#1",
        "ruta": "practica.areaDesarrollo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:103#1",
        "ruta": "practica.periodoAcademico",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:107#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:112#1",
        "ruta": "practica.tipoVinculacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:123#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:129#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:147#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:157#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:166#1",
        "ruta": "practica.auxilioEconomico",
        "transformacion": "pesos"
      },
      {
        "objetivo": "document:173#1",
        "ruta": "empresa.jornada",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:175#1",
        "ruta": "practica.horario",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:177#1",
        "ruta": "practica.dedicacionHoras",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:179#1",
        "ruta": "practica.arl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:181#1",
        "ruta": "practica.pagadorArl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:183#1",
        "ruta": "practica.nivelRiesgo",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:185#1",
        "ruta": "empresa.direccion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:189#1",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:191#1",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:193#1",
        "ruta": "practica.tutorEmpresarialTipoDocumento",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:195#1",
        "ruta": "practica.tutorEmpresarialNumeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:197#1",
        "ruta": "practica.tutorEmpresarialTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:199#1",
        "ruta": "practica.tutorEmpresarialCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:201#1",
        "ruta": "practica.profesorMonitorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:203#1",
        "ruta": "practica.profesorMonitorTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:205#1",
        "ruta": "practica.profesorMonitorCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:308#1",
        "ruta": "practica.estudiante",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:317#1",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "footer1:0#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "footer2:0#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      }
    ]
  },
};
