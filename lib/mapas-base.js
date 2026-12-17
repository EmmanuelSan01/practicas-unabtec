/**
 * Semillas de los mapas de diligenciamiento en producción (solo Vercel).
 *
 * El servidor local sirve los mapas de cache-plantillas/<attId>/mapa.json y
 * regenera con IA al borrar la carpeta; la función de Vercel es efímera (su
 * /tmp arranca vacío en cada instancia fría), así que los mapas de producción
 * viajan congelados en este módulo: un import estático viaja en el bundle, sin
 * includeFiles ni rutas en runtime. La consume obtenerMapa solo con
 * process.env.VERCEL definido, para no interferir con el flujo local de
 * «borrar la carpeta y regenerar». Un attId nuevo (versión nueva de un
 * formato) no tiene semilla: se genera con IA en runtime y persiste en /tmp.
 *
 * Sincronización: tras regenerar o curar un mapa en local, actualiza aquí su
 * entrada (la clave es el attId de la versión; el contenido, el mapa.json).
 * Nota del 15-dic: FO-22 (27061) y FO-29 (30602) conservan sus semillas del
 * esquema anterior — la regeneración con el esquema nuevo aún no pasa la
 * sanidad (sobre-mapeo) y una semilla vieja es mejor arranque que ninguna;
 * regenera y sincroniza en cuanto pasen.
 */

export const MAPAS_BASE = {
  "27008": {
    "attId": "27008",
    "codigo": "GDO02-02-FO-20",
    "version": "GDO02-02-FO-20CompromisoTutorPracticaV6.docx",
    "generado": "2026-12-16T13:33:13.907Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "document:21#1",
        "ruta": "sesion.fechaDia",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:21#2",
        "ruta": "sesion.fechaMes",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:25",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:26",
        "ruta": "practica.tutorEmpresarialNumeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:27",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:28",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:29",
        "ruta": "practica.tutorEmpresarialTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:30",
        "ruta": "practica.tutorEmpresarialCorreo",
        "transformacion": "ninguna"
      }
    ]
  },
  "27061": {
    "attId": "27061",
    "codigo": "GRI03-01-FO-22",
    "version": "GRI03-01-FO-22 SupervisiónSSPracticaDualv3.docx",
    "generado": "2026-12-16T15:58:08.252Z",
    "modelo": "DeepSeek-V4-Flash",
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
        "objetivo": "document:9",
        "ruta": "empresa.ciudad",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:13",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:14",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:16",
        "ruta": "sesion.fechaActual",
        "transformacion": "fechaLarga"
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
        "objetivo": "document:30",
        "ruta": "sesion.programa",
        "transformacion": "desplegable"
      },
      {
        "objetivo": "document:32",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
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
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:42",
        "ruta": "sesion.coordinadorNombre",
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
        "objetivo": "document:60",
        "ruta": "practica.pagadorArl",
        "transformacion": "alternativa"
      },
      {
        "objetivo": "document:61#1",
        "ruta": "practica.pagadorArl",
        "transformacion": "alternativa"
      },
      {
        "objetivo": "document:62",
        "ruta": "practica.pagadorArl",
        "transformacion": "alternativa"
      },
      {
        "objetivo": "document:75",
        "ruta": "practica.afiliadoArl",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:76",
        "ruta": "practica.afiliadoArl",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:77",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:80#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:81#1",
        "ruta": "practica.arl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:85",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:86",
        "ruta": "practica.nivelRiesgo",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:125",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:126",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:128",
        "ruta": "practica.fechaCertificacionSgsst",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:206",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "reemplazar"
      },
      {
        "objetivo": "document:209",
        "ruta": "empresa.jefeGestionHumanaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:210#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:212#1",
        "ruta": "empresa.jefeGestionHumanaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:218#1",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      }
    ]
  },
  "27279": {
    "attId": "27279",
    "codigo": "GRI03-01-FO-23",
    "version": "GRI03-01-FO-23 Acta de InicioFPV8.docx",
    "generado": "2026-12-16T15:54:08.972Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "document:2#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#1",
        "ruta": "empresa.jefeGestionHumanaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#2",
        "ruta": "empresa.jefeGestionHumanaDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#3",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#4",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#5",
        "ruta": "sesion.coordinadorDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#6",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#7",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#8",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#9",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:3#10",
        "ruta": "estudiante.lugarExpedicion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:10",
        "ruta": "practica.periodos.0.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:11",
        "ruta": "practica.periodos.0.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:12",
        "ruta": "practica.periodos.0.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:13",
        "ruta": "practica.periodos.0.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:14",
        "ruta": "practica.periodos.1.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:15",
        "ruta": "practica.periodos.1.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:16",
        "ruta": "practica.periodos.1.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:17",
        "ruta": "practica.periodos.1.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:18",
        "ruta": "practica.periodos.2.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:19",
        "ruta": "practica.periodos.2.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:20",
        "ruta": "practica.periodos.2.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:21",
        "ruta": "practica.periodos.2.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:22",
        "ruta": "practica.periodos.3.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:23",
        "ruta": "practica.periodos.3.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:24",
        "ruta": "practica.periodos.3.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:25",
        "ruta": "practica.periodos.3.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:61",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:63",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65",
        "ruta": "estudiante.fechaNacimiento",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:67",
        "ruta": "estudiante.edad",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:69",
        "ruta": "estudiante.idEstudiantil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:71",
        "ruta": "estudiante.direccion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:73",
        "ruta": "estudiante.telefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:75",
        "ruta": "estudiante.eps",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:77",
        "ruta": "practica.arl",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:79",
        "ruta": "estudiante.contactoEmergenciaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:81",
        "ruta": "estudiante.contactoEmergenciaTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:119#1",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:129#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:129#2",
        "ruta": "sesion.fechaDia",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:129#3",
        "ruta": "sesion.fechaMes",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:129#4",
        "ruta": "sesion.fechaAnio",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:141",
        "ruta": "empresa.jefeGestionHumanaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:148#1",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:148#2",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:150#1",
        "ruta": "sesion.coordinadorMovil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:151#1",
        "ruta": "sesion.coordinadorCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:157#1",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:159#1",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:163#1",
        "ruta": "estudiante.representanteLegalNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:165#1",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      }
    ]
  },
  "30547": {
    "attId": "30547",
    "codigo": "GDO02-02-FO-37",
    "version": "GDO02-02-FO-37CartaPresentacPracticantesDualV3.docx",
    "generado": "2026-12-16T13:34:03.056Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "document:0#1",
        "ruta": "sesion.fechaActual",
        "transformacion": "fechaLarga"
      },
      {
        "objetivo": "document:3",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:4#1",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#1",
        "ruta": "sesion.facultad",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#2",
        "ruta": "practica.estudiante",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#3",
        "ruta": "estudiante.tipoDocumento",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:8#4",
        "ruta": "estudiante.numeroDocumento",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#5",
        "ruta": "estudiante.lugarExpedicion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#6",
        "ruta": "estudiante.idEstudiantil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#7",
        "ruta": "sesion.snies",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:10#1",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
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
        "ruta": "practica.numeroPracticas",
        "transformacion": "numero"
      },
      {
        "objetivo": "document:26",
        "ruta": "practica.periodos.0.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:27",
        "ruta": "practica.periodos.0.inicioClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:28",
        "ruta": "practica.periodos.0.finClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:29",
        "ruta": "practica.periodos.0.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:30",
        "ruta": "practica.periodos.0.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:31",
        "ruta": "practica.periodos.0.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:32",
        "ruta": "practica.periodos.1.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:33",
        "ruta": "practica.periodos.1.inicioClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:34",
        "ruta": "practica.periodos.1.finClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:35",
        "ruta": "practica.periodos.1.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:36",
        "ruta": "practica.periodos.1.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:37",
        "ruta": "practica.periodos.1.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:38",
        "ruta": "practica.periodos.2.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:39",
        "ruta": "practica.periodos.2.inicioClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:40",
        "ruta": "practica.periodos.2.finClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:41",
        "ruta": "practica.periodos.2.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:42",
        "ruta": "practica.periodos.2.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:43",
        "ruta": "practica.periodos.2.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:44",
        "ruta": "practica.periodos.3.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:45",
        "ruta": "practica.periodos.3.inicioClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:46",
        "ruta": "practica.periodos.3.finClases",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:47",
        "ruta": "practica.periodos.3.inicioFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:48",
        "ruta": "practica.periodos.3.finFasePractica",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:49",
        "ruta": "practica.periodos.3.areaRotacion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#1",
        "ruta": "sesion.maximoSenaMesesContinuos",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#2",
        "ruta": "sesion.maximoSenaAniosContinuos",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:72#1",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:73",
        "ruta": "sesion.coordinadorCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:74#1",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:75#1",
        "ruta": "sesion.coordinadorMovil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:76#1",
        "ruta": "sesion.coordinadorCorreo",
        "transformacion": "ninguna"
      }
    ]
  },
  "30602": {
    "attId": "30602",
    "codigo": "GDO02-02-FO-29",
    "version": "GDO02-02-FO-29Plan deFormaciónV4.xlsx",
    "generado": "2026-12-07T18:24:16.985687+00:00",
    "modelo": "curado (restaurado del diff del 15-dic, rutas traducidas al esquema nuevo)",
    "entradas": [
      {
        "objetivo": "hoja0!B13:C13",
        "ruta": "practica.periodoPractica",
        "transformacion": "numero"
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
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H15:I15",
        "ruta": "sesion.coordinadorMovil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H17:I17",
        "ruta": "sesion.coordinadorCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H19:I19",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K13:N13",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K15:N15",
        "ruta": "estudiante.telefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K17:N17",
        "ruta": "sesion.coordinadorTelefonoInstitucional",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K19:N19",
        "ruta": "estudiante.correo",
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
      },
      {
        "objetivo": "hoja0!C9:E9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "Administración de Empresas Dual",
          "Tecnología en Gestión Humana Dual",
          "Tecnología en Gestión Gastronómica Dual",
          "Tecnología en Desarrollo de Software Dual"
        ]
      }
    ]
  },
  "30878": {
    "attId": "30878",
    "codigo": "GDO02-02-FO-24",
    "version": "GDO02-02-FO-24InformeSeguimientoV9.xlsx",
    "generado": "2026-12-15T21:41:42.114Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "hoja2!H9",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!B10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!B11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!B12",
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "Administración de Empresas Dual",
          "Tecnología en Desarrollo de Software Dual",
          "Tecnología en Gestión Gastronómica Dual",
          "Tecnología en Gestión Humana Dual"
        ]
      },
      {
        "objetivo": "hoja3!H9",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!B10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!B11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!B12",
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "Administración de Empresas Dual",
          "Tecnología en Desarrollo de Software Dual",
          "Tecnología en Gestión Gastronómica Dual",
          "Tecnología en Gestión Humana Dual"
        ]
      },
      {
        "objetivo": "hoja4!H9",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!B10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!H10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!B11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!H11",
        "ruta": "practica.periodoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!B12",
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "Administración de Empresas Dual",
          "Tecnología en Desarrollo de Software Dual",
          "Tecnología en Gestión Gastronómica Dual",
          "Tecnología en Gestión Humana Dual"
        ]
      }
    ]
  }
};
