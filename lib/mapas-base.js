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
 * Estado del 18-dic: las siete semillas (FO-20/22/23/24/29/30/37) están
 * sincronizadas con los mapas vigentes; la de FO-22 incluye la curación
 * puntual de la rejilla (document:77/85/86/125).
 */

export const MAPAS_BASE = {
  "27008": {
    "attId": "27008",
    "codigo": "GDO02-02-FO-20",
    "version": "GDO02-02-FO-20CompromisoTutorPracticaV6.docx",
    "generado": "2026-12-18T18:29:16.112Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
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
      },
      {
        "objetivo": "document:21#1",
        "ruta": "sesion.fechaDia",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:21#2",
        "ruta": "sesion.fechaMes",
        "transformacion": "ninguna"
      }
    ]
  },
  "27061": {
    "attId": "27061",
    "codigo": "GRI03-01-FO-22",
    "version": "GRI03-01-FO-22 SupervisiónSSPracticaDualv3.docx",
    "generado": "2026-12-18T18:29:42.104Z",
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
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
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
        "transformacion": "ninguna"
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
        "ruta": "practica.proyectoTitulo",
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
        "objetivo": "document:61#1",
        "ruta": "practica.pagadorArl",
        "transformacion": "alternativa"
      },
      {
        "objetivo": "document:60",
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
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:86",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "document:87",
        "ruta": "practica.nivelRiesgo",
        "transformacion": "catalogo"
      },
      {
        "objetivo": "document:140",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:142",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha+4"
      },
      {
        "objetivo": "document:182",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:184",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha+4"
      },
      {
        "objetivo": "document:187",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:189",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha+4"
      },
      {
        "objetivo": "document:125",
        "ruta": "practica.capacitacionSgsst",
        "transformacion": "x_arriba"
      },
      {
        "objetivo": "document:128",
        "ruta": "practica.fechaCertificacionSgsst",
        "transformacion": "fecha"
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
      },
      {
        "objetivo": "document:206",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "reemplazar"
      }
    ]
  },
  "27279": {
    "attId": "27279",
    "codigo": "GRI03-01-FO-23",
    "version": "GRI03-01-FO-23 Acta de InicioFPV8.docx",
    "generado": "2026-12-18T18:44:15.717Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "document:3#2",
        "ruta": "empresa.jefeGestionHumanaDocumento",
        "transformacion": "ninguna"
      },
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.fechaInicio",
        "transformacion": "fechaDia"
      },
      {
        "objetivo": "document:129#3",
        "ruta": "practica.fechaInicio",
        "transformacion": "fechaMes"
      },
      {
        "objetivo": "document:129#4",
        "ruta": "practica.fechaInicio",
        "transformacion": "fechaAnio"
      },
      {
        "objetivo": "document:141#1",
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
      },
      {
        "objetivo": "document:161",
        "ruta": "estudiante.representanteLegalNombre",
        "transformacion": "eliminarFinal"
      }
    ]
  },
  "28822": {
    "attId": "28822",
    "codigo": "GDO02-02-FO-30",
    "version": "GDO02-02-FO-30 EvaproyectoEmpresarialV11.xlsx",
    "generado": "2026-12-18T18:31:25.280Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "hoja0!B10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G10",
        "ruta": "practica.semestre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B11",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B12",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G12",
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B13",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G13",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B14",
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D30",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D31",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H31",
        "ruta": "sesion.fechaActual",
        "transformacion": "fecha"
      }
    ]
  },
  "30547": {
    "attId": "30547",
    "codigo": "GDO02-02-FO-37",
    "version": "GDO02-02-FO-37CartaPresentacPracticantesDualV3.docx",
    "generado": "2026-12-18T18:29:31.273Z",
    "modelo": "DeepSeek-V4-Flash",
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
        "ruta": "sesion.facultad",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#2",
        "ruta": "estudiante.nombre",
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
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:8#8",
        "ruta": "sesion.snies",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:10#1",
        "ruta": "practica.semestre",
        "transformacion": "semestre"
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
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
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#1",
        "ruta": "sesion.maximoSenaMesesContinuos",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#2",
        "ruta": "sesion.programa",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "document:65#3",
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
    "generado": "2026-12-18T18:31:20.098Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "hoja0!G9:H9",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K9:N9",
        "ruta": "empresa.jefeGestionHumanaNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B13:C13",
        "ruta": "practica.periodoAcademico",
        "transformacion": "desplegable"
      },
      {
        "objetivo": "hoja0!E13:F13",
        "ruta": "practica.tutorEmpresarialNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H13:I13",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K13:N13",
        "ruta": "sesion.coordinadorNombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B15:C15",
        "ruta": "practica.cursoPractica",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!E15:F15",
        "ruta": "practica.tutorEmpresarialCargo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H15:I15",
        "ruta": "estudiante.telefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K15:N15",
        "ruta": "sesion.coordinadorMovil",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B17:C17",
        "ruta": "practica.fechaInicio",
        "transformacion": "fecha"
      },
      {
        "objetivo": "hoja0!E17:F17",
        "ruta": "practica.tutorEmpresarialTelefono",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H17:I17",
        "ruta": "estudiante.correo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K17:N17",
        "ruta": "sesion.coordinadorTelefonoInstitucional",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B19:C19",
        "ruta": "practica.fechaFin",
        "transformacion": "fecha"
      },
      {
        "objetivo": "hoja0!E19:F19",
        "ruta": "practica.tutorEmpresarialCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!H19:I19",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!K19:N19",
        "ruta": "sesion.coordinadorCorreo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B31:N32",
        "ruta": "practica.proyectoNecesidad",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B34:N34",
        "ruta": "practica.proyectoDescripcion",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B36:N36",
        "ruta": "practica.proyectoEntregables",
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
        "objetivo": "hoja0!J40:N40",
        "ruta": "practica.horarioSabado",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D42:F42",
        "ruta": "practica.presentacionPersonal",
        "transformacion": "desplegable",
        "opciones": [
          "Presentación Institucional (Dotación Total / Parcial de la Empresa).",
          "Presentación Formal (Pantalón de tela o dril / Camisa manga larga-corta o Blusa estructurada).",
          "Presentación Casual (Jean formal, Blusa, Polo o Camisa)."
        ]
      },
      {
        "objetivo": "hoja0!D62",
        "ruta": "practica.duracionDias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!K38",
        "ruta": "practica.horarioMananaInicio",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!M38",
        "ruta": "practica.horarioTardeFin",
        "transformacion": "ninguna"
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
      },
      {
        "objetivo": "hoja0!B51:C51",
        "ruta": "practica.rotaciones.0.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D51",
        "ruta": "practica.rotaciones.0.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E51:F51",
        "ruta": "practica.rotaciones.0.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G51:N51",
        "ruta": "practica.rotaciones.0.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B52:C52",
        "ruta": "practica.rotaciones.1.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D52",
        "ruta": "practica.rotaciones.1.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E52:F52",
        "ruta": "practica.rotaciones.1.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G52:N52",
        "ruta": "practica.rotaciones.1.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B53:C53",
        "ruta": "practica.rotaciones.2.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D53",
        "ruta": "practica.rotaciones.2.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E53:F53",
        "ruta": "practica.rotaciones.2.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G53:N53",
        "ruta": "practica.rotaciones.2.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B54:C54",
        "ruta": "practica.rotaciones.3.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D54",
        "ruta": "practica.rotaciones.3.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E54:F54",
        "ruta": "practica.rotaciones.3.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G54:N54",
        "ruta": "practica.rotaciones.3.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B55:C55",
        "ruta": "practica.rotaciones.4.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D55",
        "ruta": "practica.rotaciones.4.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E55:F55",
        "ruta": "practica.rotaciones.4.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G55:N55",
        "ruta": "practica.rotaciones.4.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B56:C56",
        "ruta": "practica.rotaciones.5.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D56",
        "ruta": "practica.rotaciones.5.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E56:F56",
        "ruta": "practica.rotaciones.5.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G56:N56",
        "ruta": "practica.rotaciones.5.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B57:C57",
        "ruta": "practica.rotaciones.6.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D57",
        "ruta": "practica.rotaciones.6.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E57:F57",
        "ruta": "practica.rotaciones.6.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G57:N57",
        "ruta": "practica.rotaciones.6.objetivo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!B58:C58",
        "ruta": "practica.rotaciones.7.actividades",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!D58",
        "ruta": "practica.rotaciones.7.dias",
        "transformacion": "numero"
      },
      {
        "objetivo": "hoja0!E58:F58",
        "ruta": "practica.rotaciones.7.tutor",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja0!G58:N58",
        "ruta": "practica.rotaciones.7.objetivo",
        "transformacion": "ninguna"
      }
    ]
  },
  "30878": {
    "attId": "30878",
    "codigo": "GDO02-02-FO-24",
    "version": "GDO02-02-FO-24InformeSeguimientoV9.xlsx",
    "generado": "2026-12-18T18:30:41.114Z",
    "modelo": "DeepSeek-V4-Flash",
    "entradas": [
      {
        "objetivo": "hoja2!M9:P9",
        "ruta": "practica.semestre",
        "transformacion": "desplegable",
        "opciones": [
          "I",
          "II",
          "III",
          "IV",
          "V",
          "VI",
          "VII"
        ]
      },
      {
        "objetivo": "hoja2!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!M10:P10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!M11:P11",
        "ruta": "practica.periodoAcademico",
        "transformacion": "desplegable",
        "opciones": [
          "202613",
          "202663",
          "202713",
          "202763",
          "202813",
          "202863",
          "202913"
        ]
      },
      {
        "objetivo": "hoja2!C12:G12",
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja2!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "TECNOLOGIA GESTION HUMANA",
          "ADMINISTRACIÓN DE EMPRESAS DUAL",
          "TECNOLOGIA EN GESTION GASTRONOMICA",
          "TECNOLOGIA EN DESARROLLO DE SOFTWARE"
        ]
      },
      {
        "objetivo": "hoja3!M9:P9",
        "ruta": "practica.semestre",
        "transformacion": "desplegable",
        "opciones": [
          "I",
          "II",
          "III",
          "IV",
          "V",
          "VI",
          "VII"
        ]
      },
      {
        "objetivo": "hoja3!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!M10:P10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!M11:P11",
        "ruta": "practica.periodoAcademico",
        "transformacion": "desplegable",
        "opciones": [
          "202613",
          "202663",
          "202713",
          "202763",
          "202813",
          "202863",
          "202913"
        ]
      },
      {
        "objetivo": "hoja3!C12:G12",
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja3!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "TECNOLOGIA GESTION HUMANA",
          "ADMINISTRACIÓN DE EMPRESAS DUAL",
          "TECNOLOGIA EN GESTION GASTRONOMICA",
          "TECNOLOGIA EN DESARROLLO DE SOFTWARE"
        ]
      },
      {
        "objetivo": "hoja4!M9:P9",
        "ruta": "practica.semestre",
        "transformacion": "desplegable",
        "opciones": [
          "I",
          "II",
          "III",
          "IV",
          "V",
          "VI",
          "VII"
        ]
      },
      {
        "objetivo": "hoja4!C10:G10",
        "ruta": "estudiante.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!M10:P10",
        "ruta": "estudiante.cohorte",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C11:G11",
        "ruta": "empresa.nombre",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!M11:P11",
        "ruta": "practica.periodoAcademico",
        "transformacion": "desplegable",
        "opciones": [
          "202613",
          "202663",
          "202713",
          "202763",
          "202813",
          "202863",
          "202913"
        ]
      },
      {
        "objetivo": "hoja4!C12:G12",
        "ruta": "practica.proyectoTitulo",
        "transformacion": "ninguna"
      },
      {
        "objetivo": "hoja4!C9:G9",
        "ruta": "sesion.programa",
        "transformacion": "desplegable",
        "opciones": [
          "TECNOLOGIA GESTION HUMANA",
          "ADMINISTRACIÓN DE EMPRESAS DUAL",
          "TECNOLOGIA EN GESTION GASTRONOMICA",
          "TECNOLOGIA EN DESARROLLO DE SOFTWARE"
        ]
      }
    ]
  }
};
