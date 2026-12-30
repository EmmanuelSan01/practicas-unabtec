# Informe Técnico: Sistema de Gestión de Prácticas Académicas y Automatización Documental (UNAB Tec)

**Institución:** Universidad Autónoma de Bucaramanga (UNAB)
**Facultad:** Facultad de Estudios Técnicos y Tecnológicos
**Programa:** Tecnología en Desarrollo de Software (SNIES: 117232) — Modalidad Dual
**Proyecto:** `practicas-unabtec`

---

## 1. Problema, Requisitos y Alcance

### 1.1 Definición del Problema y Causas
La gestión de las prácticas académicas en la modalidad Dual de la Facultad de Estudios Técnicos y Tecnológicos requiere el diligenciamiento manual, repetitivo y propenso a errores de **siete (7) formatos institucionales oficiales** en formatos Word (`.docx`) y Excel (`.xlsx`), almacenados en la plataforma SuiteVE.

#### Causas principales:
1. **Redundancia de datos:** Información como el nombre de la empresa (`Escenario de formación`, `Escenario de práctica`, `Empresa`), datos del estudiante y metadatos de la coordinación se ingresan repetidamente en múltiples documentos.
2. **Complejidad estructural de plantillas:** Los formatos oficiales contienen mobiliario institucional (encabezados, pies de página, logos), casillas condicionales, listas desplegables, celdas combinadas y tablas dinámicas (como rotaciones y periodos) que se desalinean fácilmente al editarse manualmente.
3. **Cálculos académicos propensos a error:** La asignación del semestre ordinal, el curso literal (`CURSOS_PRACTICA`), el identificador de periodo académico (`YYYY + periodo [1|6] + 3`) y la duración máxima del contrato de aprendizaje SENA se calculan manualmente. El programa tiene **5 semestres** (`SESION.semestresPrograma = 5`), por lo que el máximo de meses continuos del contrato es $(5 - 1) \times 6 = 24$ meses (2 años); por su parte, el formulario valida que la práctica no supere **24 semanas** de duración.
4. **Falta de centralización y validación:** No existía una herramienta unificada que permitiera validar reglas de negocio (tipos de documento, niveles de riesgo ARL, límites de rotaciones) ni realizar cargas masivas desde archivos CSV/XLSX.

### 1.2 Alcance del Sistema
El sistema es un prototipo académico con una **arquitectura desacoplada en dos partes**:
* **Frontend SPA (Single Page Application):** Aplicación estática sin proceso de compilación (*zero-build*) desarrollada en HTML5, CSS3 y Vanilla JavaScript (`index.html`, `css/styles.css`, `js/script.js`), con persistencia local en el navegador (`localStorage` bajo la clave `gestionPracticasFETT`).
* **Backend Motor de Automatización Documental:** Función *serverless* en Node.js (`api/download.js`) compatible con Vercel y servidor local (`server.local.js`), encargada de obtener plantillas desde SuiteVE, extraer su estructura OOXML, mapear campos semánticamente con IA (API Gemini compatible con OpenAI) y diligenciar de forma determinista los archivos `.docx` y `.xlsx`.

*Fuera de alcance en la versión actual:* El módulo de autenticación multiusuario (`login.html`, `registro.html`, `api/auth.js`, `lib/jwt.js`, `lib/usuarios.js`) permanece **inactivo/latente**, utilizando en su lugar la inyección estática de los metadatos de la coordinadora mediante variables de entorno (`COORDINADOR_*`).

### 1.3 Requisitos Funcionales (RF)

| ID | Requisito Funcional | Prioridad | Alcance / Estado |
| --- | --- | :-: | --- |
| **RF-01** | **Gestión CRUD de Estudiantes, Empresas y Prácticas:** Registrar, consultar, actualizar y eliminar registros de las tres entidades principales con persistencia en `localStorage`. | Alta | Implementado (`js/script.js`) |
| **RF-02** | **Gestión de Grupos Repetibles:** Permitir agregar y editar múltiples `periodos[]` (1 a 4 = semestres del programa − 1) y `rotaciones[]` (1 a 8 para el formato FO-29). | Alta | Implementado (`js/script.js`) |
| **RF-03** | **Validación y Cálculos Derivados:** Validar campos mediante el motor `REGLAS`, incluyendo duración máxima SENA: 5 semestres → $(5 - 1) \times 6 = 24$ meses continuos; mapeo automático de curso (`cursoDeSemestre`) y periodo académico (`identificadorSemestre`). | Alta | Implementado (`js/script.js`) |
| **RF-04** | **Importación Masiva (Bulk Import):** Cargar registros de estudiantes (formulario «Datos del Estudiante») y empresas (plantilla «info TDS») desde archivos CSV o XLSX directamente en el navegador sin librerías externas. Las prácticas no tienen importación masiva. | Media | Implementado (`js/script.js`) |
| **RF-05** | **Adquisición de Plantillas desde SuiteVE:** Autenticarse en SuiteVE, buscar por código de formato, resolver `attId`, validar *magic bytes* OOXML y almacenar en caché diaria (`cache-attids.json`). | Alta | Implementado (`lib/suiteve.js`) |
| **RF-06** | **Extracción Estructural OOXML:** Descomprimir archivos `.docx` y `.xlsx` con `fflate` para extraer párrafos, SDTs, ranuras en línea, celdas combinadas, bordes y validaciones, filtrando mobiliario institucional. | Alta | Implementado (`lib/extractor.js`) |
| **RF-07** | **Mapeo Semántico con IA y Auditoría:** Mapear candidatos estructurales al esquema `ESQUEMA_DATOS` mediante LLM con cascada de configuración (`NIVELES_BASE`), reparación determinista (`repararMapa`), control de sanidad (`sanidadMapa`) y auditoría (`auditarMapa`). | Alta | Implementado (`lib/mapeo.js`) |
| **RF-08** | **Generación Determinista de Documentos:** Diligenciar y descargar los 7 formatos oficiales (`FO-20`, `FO-22`, `FO-23`, `FO-24`, `FO-29`, `FO-30`, `FO-37`) respetando formatos, fórmulas, casillas condicionales y listas desplegables. | Alta | Implementado (`lib/motor*.js`) |
| **RF-09** | **Inyección de Metadatos de Coordinación:** Inyectar los datos de coordinación desde variables de entorno del servidor (`COORDINADOR_*`) en cada solicitud `POST` de generación de documento. | Media | Implementado (`api/download.js`) |
| **RF-10** | **Descarga de Plantilla en Blanco (GET):** Exponer `GET /api/download?codigo=…` para devolver la plantilla original sin diligenciar, con `Content-Disposition` y códigos `400` (sin código), `415` (formato no soportado) y `502` (fallo de SuiteVE). | Media | Implementado (`api/download.js`) |

### 1.4 Requisitos No Funcionales (RNF)

Los valores de la columna «Métrica y umbral verificable» son **metas de aceptación**, no mediciones. Esta versión no reporta cifras medidas de tiempo ni disponibilidad; estas deben obtenerse ejecutando los procedimientos de la columna «Verificación» (ver también §4.3).

| ID | Requisito No Funcional | Prioridad | Métrica y umbral verificable | Verificación |
| --- | --- | :-: | --- | --- |
| **RNF-01** | **Rendimiento en Cold Start (Serverless):** Disponibilidad inmediata de mapas semánticos en Vercel sin latencia de LLM mediante mapas semilla congelados (`MAPAS_BASE`). | Alta | Con `attId` presente en `MAPAS_BASE`: **0 llamadas al LLM** y `POST /api/download` ≤ **60 s (p95)** con plantilla en caché; en arranque en frío ≤ **300 s** (límite `maxDuration: "max"`). | Logs `[tiempos]` de cada `POST`, contador de llamadas al LLM y prueba de 10 solicitudes secuenciales; registrar p95 en Vercel. |
| **RNF-02** | **Portabilidad y Cero Dependencias Frontend:** El frontend debe ejecutarse en cualquier navegador moderno sin *bundlers* ni *frameworks*. | Alta | **0** frameworks/bundlers y **0** pasos de build; carga sin errores de consola en las **2 últimas versiones estables** de Chrome, Edge y Firefox (escritorio), tanto por `file://` como en `http://localhost:3000`. | Inspección de `package.json`/`index.html` y lista de verificación manual en los 3 navegadores. |
| **RNF-03** | **Atomicidad e Integridad de Caché:** Las escrituras en disco (`cache-plantillas/<attId>/`) deben ser atómicas (`escribirAtomico`) para evitar corrupción en ejecuciones concurrentes. | Alta | **100 %** de escrituras de `plantilla.*`/`mapa.json` usan archivo `.tmp` + `rename`; prueba de **10 escrituras concurrentes** sobre el mismo `attId` produce **0 JSON corruptos** y **0 archivos `.tmp` residuales**. | Inspección de `lib/plantillas.js` y `lib/suiteve.js` + prueba de concurrencia. |
| **RNF-04** | **Compatibilidad de Entorno:** Paridad entre ejecución local (`server.local.js`) y Vercel *serverless* (`vercel.json` con `maxDuration: "max"`). | Alta | Paridad **100 %** en los 7 códigos (mismos estados `200/400/415/502` y firma OOXML `PK`); disponibilidad mensual objetivo **≥ 99,5 %** de solicitudes `2xx` sobre el total (excluyendo `4xx` de cliente), medida con logs/métricas de Vercel; `maxDuration: "max"` en `api/download.js`. | *Smoke test* de los 7 códigos en local y Vercel + revisión de métricas de función. |
| **RNF-05** | **Diseño Responsivo y Accesibilidad:** Uso de HTML5 semántico, atributos ARIA (`role="tablist"`, `role="tab"`, `role="tabpanel"`) y grilla fluida hasta `1920px`. | Media | Sin scroll horizontal ni solapamientos en **1280×720, 1366×768 y 1920×1080**; roles ARIA presentes; operación por teclado de pestañas y modales (Tab, Shift+Tab, Escape); contraste texto/fondo **≥ 4,5:1**. | Revisión manual en los 3 tamaños + auditoría automatizada de accesibilidad (Lighthouse/axe, objetivo ≥ 90). |

### 1.5 Criterios de Aceptación y Casos de Prueba (RF)

El proyecto no incluye una suite de pruebas automatizada (`pnpm test` falla intencionalmente). La verificación se define con criterios observables y casos de prueba; la evidencia disponible combina inspección de código, arneses de integración sobre el motor con las plantillas de `cache-plantillas/` y `datos-prueba.json`, y pruebas manuales en navegador local.

| RF | Criterio de aceptación | Caso de prueba / verificación | Evidencia |
| --- | --- | --- | --- |
| **RF-01** | Las tres entidades se crean, editan y eliminan; los cambios persisten tras recargar; la eliminación de estudiante/empresa con prácticas asociadas se bloquea. | **CP-01:** crear estudiante, empresa y práctica; recargar la página y comprobar persistencia; editar cada registro; intentar eliminar estudiante y empresa con práctica asociada (se espera modal de bloqueo); eliminar la práctica y luego las entidades (se espera éxito). | Inspección de `agregarRegistro`/`actualizarRegistro`/`eliminarRegistro` y `practicasAsociadas` (`js/script.js`). |
| **RF-02** | Se permiten 1–4 periodos y 1–8 rotaciones; filas vacías se ignoran; los excesos se rechazan con mensaje. | **CP-02:** registrar práctica con 1 periodo y 1 rotación; agregar hasta 4 periodos y 8 rotaciones; intentar 5 periodos y 9 rotaciones; completar solo una fila vacía y guardar. | Inspección de `leerPeriodos`/`leerRotaciones` y `MAXIMO_PERIODOS`/`MAXIMO_ROTACIONES` (`js/script.js`). |
| **RF-03** | Todo campo fuera de `REGLAS` muestra error y no se guarda; `Semestre` deriva curso; `fechaInicio` deriva `periodoAcademico`; duración de práctica > 24 semanas se rechaza; máximo SENA = 24 meses con 5 semestres. | **CP-03:** enviar nombre corto, documento con letras, cohorte ≠ 6 dígitos y práctica > 24 semanas (todos deben fallar); verificar `Segundo→Práctica I`, `2026-10-26→202663`, `(5−1)×6=24` y duración de 24 semanas aceptada. | Inspección de `REGLAS`, `validacionesAdicionales`, `cursoDeSemestre`, `identificadorSemestre`, `semestreDePeriodo` y `MAXIMO_SENA_MESES` (`js/script.js`). |
| **RF-04** | Importa estudiantes y empresas desde CSV/XLSX; empareja por encabezado normalizado y no por orden; ignora columnas extra; rechaza archivo si falta una columna requerida; reporta filas inválidas; omite duplicados por ID estudiantil/NIT. | **CP-04:** importar plantilla de estudiantes y plantilla «info TDS» con columnas reordenadas y una columna extra; luego archivo al que le falte «NIT» (debe rechazarse), fila con NIT inválido (debe omitirse con aviso) y fila repetida (debe omitirse por duplicado). | Inspección de `IMPORTACIONES`, `emparejarEncabezados`, `transformarValorImportado`, `validarValoresImportados` e `importarDesdeArchivo` (`js/script.js`). |
| **RF-05** | Obtiene la plantilla por código, resuelve `attId`, valida bytes OOXML, cachea por día y renueva sesión si caduca; formato no soportado → 415; fallo → 502. | **CP-05:** solicitar un código conocido dos veces el mismo día (segunda debe usar `cache-attids.json`); simular cookie vencida (debe reintentar el ciclo completo); recibir HTML/bytes vacíos (debe rechazarse); solicitar extensión no `.docx/.xlsx` (415). | Inspección de `lib/suiteve.js` (`respuestaEsDocumento`, `CacheDiaria`, `ClienteSuiteVE.obtenerPlantilla`) y `GET`/`POST` de `api/download.js`. |
| **RF-06** | Extrae candidatos de `.docx`/`.xlsx` con ids deterministas; filtra mobiliario y hojas ocultas; el atajo FO-24 reduce candidatos sin perder campos; plantilla sin espacios devuelve mapa vacío sin LLM. | **CP-06:** extraer estructura de una plantilla `.docx` y una `.xlsx`; comprobar que los ids `document:*`/`hoja*!*` son estables entre ejecuciones; extraer FO-24 y verificar que solo quedan hojas de plantilla y filas ≤ 12. | Inspección de `lib/extractor.js` y `lib/atajo-fo24.js`; arnés de extracción sobre `cache-plantillas/`. |
| **RF-07** | El LLM solo recibe nombres/descripciones del esquema; los mapas nuevos pasan reparación, sanidad y auditoría; fallo de auditoría no guarda mapa (502); los 7 `attId` conocidos usan `MAPAS_BASE`. | **CP-07:** verificar que el payload al LLM no contiene valores de `datos-prueba.json`; forzar respuesta inválida y confirmar 502 sin escribir `mapa.json`; regenerar plantilla conocida en Vercel y confirmar 0 llamadas al LLM. | Inspección de `lib/mapeo.js` y `lib/mapas-base.js`; revisión de logs de auditoría. |
| **RF-08** | Los 7 formatos se generan sin excepción y conservan estilos/fórmulas/celdas combinadas; casillas, alternativas y listas se resuelven según el dato; FO-23 omite el panel del representante para mayores de edad. | **CP-08:** generar los 7 formatos con `datos-prueba.json`, incluyendo un caso de estudiante menor y otro mayor; abrir cada archivo y revisar campos, casillas, fórmulas y firma del representante. | Arnés de integración con plantillas de `cache-plantillas/`: 7 formatos generados y revisados (FO-20, FO-22, FO-23, FO-24, FO-29, FO-30, FO-37). |
| **RF-09** | El servidor inyecta `coordinadorNombre`, `coordinadorDocumento`, `coordinadorMovil`, `coordinadorTelefonoInstitucional` y `coordinadorCorreo` desde variables de entorno; el frontend no los envía; variable ausente solo genera aviso. | **CP-09:** inspeccionar el cuerpo `datos` armado en el navegador (no debe incluir los 5 campos personales: nombre, documento, móvil, teléfono institucional y correo); enviar `POST` con `COORDINADOR_*` definidas y comprobar que llegan al bloque `sesion`; quitar una variable y verificar el log de advertencia sin caída. | `ENV_SESION` y bloque `POST` de `api/download.js`; `armarSesionDatos` en `js/script.js`. |
| **RF-10** | `GET /api/download?codigo=…` devuelve la plantilla original con nombre y cabecera de descarga; sin código 400; extensión no soportada 415; fallo de SuiteVE 502 con JSON de error. | **CP-10:** ejecutar `GET` con `codigo=GDO02-02-FO-20` (esperar binario `.docx` con `Content-Disposition`), sin código (400), con código inexistente (502 JSON) y con respuesta simulada `.pdf` (415). | `GET` y `responderArchivo` en `api/download.js`; `lib/suiteve.js`. |

---

## 2. Casos de Uso y Diagrama de Clases

### 2.1 Diagrama de Casos de Uso

```mermaid
flowchart LR
    Coord((Coordinador / Operador))
    SuiteVE[(Plataforma SuiteVE)]
    LLM[(API Gemini / LLM)]

    subgraph Sistema["Sistema de Gestión de Prácticas UNAB Tec"]
        CU1(["CU-01: Gestionar Estudiantes, Empresas y Prácticas (CRUD)"])
        CU2(["CU-02: Importar Datos Masivos (CSV/XLSX)"])
        CU3(["CU-03: Validar Reglas y Calcular Periodos"])
        CU4(["CU-04: Descargar Plantilla en Blanco (GET)"])
        CU5(["CU-05: Generar y Descargar Documento Diligenciado (POST)"])
        CU6(["CU-06: Adquirir y Cachear Plantillas"])
        CU7(["CU-07: Mapear y Auditar Campos con IA"])
    end

    Coord --> CU1
    Coord --> CU2
    Coord --> CU4
    Coord --> CU5
    CU1 -.->|include| CU3
    CU2 -.->|include| CU3
    CU5 -.->|include| CU6
    CU5 -.->|include| CU7
    CU6 --> SuiteVE
    CU7 --> LLM
```

### 2.2 Fichas de Casos de Uso

| Caso de uso | Actores | Precondición | Flujo principal | Postcondición / excepciones | RF |
| --- | --- | --- | --- | --- | --- |
| **CU-01** Gestionar Estudiantes, Empresas y Prácticas (CRUD) | Coordinador / Operador | Aplicación cargada; `localStorage` disponible | Selecciona pestaña; registra o edita un registro; el sistema valida y guarda; elimina registros solicitando confirmación. | Registro persistido en `gestionPracticasFETT`. Errores de validación impiden guardar; eliminar entidad con prácticas asociadas se bloquea con modal de error. | RF-01, RF-02, RF-03 |
| **CU-02** Importar Datos Masivos (CSV/XLSX) | Coordinador / Operador | Archivo `.csv` o `.xlsx` con la plantilla de estudiantes o empresas | Abre el modal «Cargar datos» de la entidad; selecciona archivo; sistema empareja encabezados normalizados, transforma, valida y deduplica filas; confirma importación. | Filas válidas agregadas a la tabla. Archivo con columna faltante se rechaza completo; filas inválidas se informan y no se importan; duplicados por ID estudiantil/NIT se omiten. | RF-03, RF-04 |
| **CU-03** Validar Reglas y Calcular Periodos | Coordinador / Operador (disparado por el sistema) | Formulario con datos capturados | Sistema aplica `REGLAS` y validaciones de contexto; deriva curso, periodo académico, semestre de cada periodo, duración y horarios; muestra errores o valores calculados. | Datos listos para guardar o generar documento; si hay errores, no se guarda y se enfoca el primer campo inválido. | RF-03 |
| **CU-04** Descargar Plantilla en Blanco (GET) | Coordinador / Operador o cliente HTTP | Código de formato válido | Llama `GET /api/download?codigo=…`; backend adquiere/lee la plantilla y responde los bytes originales con `Content-Disposition`. | Plantilla sin diligenciar descargada. Sin `codigo` → 400; extensión no soportada → 415; fallo de SuiteVE → 502 JSON. | RF-05, RF-10 |
| **CU-05** Generar y Descargar Documento Diligenciado (POST) | Coordinador / Operador | Práctica registrada; variables de entorno del backend configuradas | Desde el catálogo de documentos selecciona uno o varios códigos; frontend arma `{codigo, datos}` y envía `POST`; el servidor inyecta metadatos `COORDINADOR_*`, adquiere plantilla, extrae estructura, obtiene mapa, diligencia y responde el archivo. | Documento `.docx`/`.xlsx` descargado. Errores de solicitud → 400; extensión no soportada → 415; fallo de SuiteVE/mapeo → 502 JSON. | RF-05, RF-06, RF-07, RF-08, RF-09 |
| **CU-06** Adquirir y Cachear Plantillas | Backend / Plataforma SuiteVE | `URLACCESOTOKEN` y `URLSEARCH` configurados | Backend inicia sesión, busca el código, obtiene `attId`, descarga el archivo, valida que los bytes sean OOXML y actualiza la caché diaria; si la sesión caduca, repite el ciclo. | `cache-attids.json` y `cache-plantillas/<attId>/plantilla.*` actualizados. Respuesta HTML/vacía se rechaza; código no encontrado produce 502. | RF-05 |
| **CU-07** Mapear y Auditar Campos con IA | Backend / API Gemini | Estructura OOXML extraída y `ESQUEMA_DATOS` disponible | Si el `attId` tiene mapa en caché o en `MAPAS_BASE`, se usa; si no, se envía al LLM solo el esquema y candidatos, se repara, sanean y auditan las entradas; si la auditoría falla, no se guarda el mapa. | `mapa.json` validado y disponible para el motor; error de mapeo/auditoría produce 502 y no deja mapa parcial. | RF-07 |

### 2.3 Matriz de Trazabilidad RF ↔ CU

| RF | CU-01 | CU-02 | CU-03 | CU-04 | CU-05 | CU-06 | CU-07 |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **RF-01** | ● | | | | | | |
| **RF-02** | ● | | | | | | |
| **RF-03** | ● | ● | ● | | | | |
| **RF-04** | | ● | | | | | |
| **RF-05** | | | | ● | ● | ● | |
| **RF-06** | | | | | ● | | |
| **RF-07** | | | | | ● | | ● |
| **RF-08** | | | | | ● | | |
| **RF-09** | | | | | ● | | |
| **RF-10** | | | | ● | | | |

*Leyenda:* ● = el requisito participa en el caso de uso. `CU-03` es un caso incluido por `CU-01`/`CU-02`; `CU-06` y `CU-07` son incluidos por `CU-05`.

### 2.4 Diagrama de Clases (Subsistemas del Backend)

```mermaid
classDiagram
    class CacheDiaria {
        -string #ruta
        -Promise #cola
        -#cargar() Promise~Object~
        -#guardar(cache) Promise~void~
        -#actualizar(mutador) Promise~void~
        +entradaVigente(codigo, fecha) Promise~Object~
        +registrar(codigo, fecha, datos) Promise~void~
    }

    class ClienteSuiteVE {
        -string #urlAccesoToken
        -string #urlSearch
        -CacheDiaria #cache
        +desdeEntorno() ClienteSuiteVE
        -#iniciarSesion() Promise~string~
        -#decodificarHtml(resp) Promise~string~
        -#buscarDocumento(codigoBuscar, jsessionId) Promise~Object~
        -#descargarArchivo(attId, jsessionId) Promise~Object~
        +obtenerPlantilla(codigo, opciones) Promise~Object~
    }

    class Diligenciador {
        +diligenciar(bufferPlantilla, mapa, datos) Object
        -#prepararEscrituras(mapa, datos) Array
        +escribir(bufferPlantilla, escrituras) Object
    }

    class DiligenciadorDocx {
        +escribir(buffer, escrituras) Object
    }

    class DiligenciadorXlsx {
        +escribir(buffer, escrituras) Object
    }

    class MotorTexto {
        <<module>>
        +escaparXml(texto) string
        +resolverRuta(datos, ruta) any
        +normalizarComparacion(texto) string
        +coincideCasilla(valor, etiqueta) boolean
        +numeroDeOrdinal(texto) Number
        +opcionQueCoincide(valor, opciones) string
        +aplicarTransformacion(crudo, transformacion, ruta) string
    }

    ClienteSuiteVE --> CacheDiaria : utiliza
    Diligenciador <|-- DiligenciadorDocx
    Diligenciador <|-- DiligenciadorXlsx
    Diligenciador ..> MotorTexto : delega transformaciones
```

Notas de alineación con el código:
* `ClienteSuiteVE` se instancia mediante el método estático `desdeEntorno()`; el módulo exporta además la función `obtenerPlantilla()` que envuelve `ClienteSuiteVE.desdeEntorno().obtenerPlantilla()` y una única instancia `CACHE_DIARIA` por proceso.
* `Diligenciador` aplica el patrón *Template Method*: `diligenciar()` llama al método privado `#prepararEscrituras()` y delega la escritura en `escribir()`; la implementación base de `escribir()` lanza error y las subclases `DiligenciadorDocx`/`DiligenciadorXlsx` la implementan. La fábrica `diligenciadorPara(extension)` elige la subclase y la función exportada `diligenciar(bufferPlantilla, extension, mapa, datos)` es el punto de entrada del módulo.
* `MotorTexto` es un módulo de funciones puras (no una clase), por lo que se representa con el estereotipo `<<module>>`.

### 2.5 Mockups de Interfaz de Usuario (Wireframes)

#### Vista Principal: Aplicación SPA con Navegación por Pestañas
```text
+---------------------------------------------------------------------------------+
|  UNAB Tec - Gestión de Prácticas Académicas              [Sesión: Coordinadora] |
+---------------------------------------------------------------------------------+
|  [  Estudiante  ]   [  Empresa  ]   [ * Práctica * ]                            |
+---------------------------------------------------------------------------------+
|  +- Formulario de Práctica --------------------------------------------------+  |
|  |  Banner: Modo Creación / Edición                    [ Cancelar Edición ]  |  |
|  |                                                                           |  |
|  |  -- Vinculación --                                                        |  |
|  |  Estudiante * : [ Seleccione... v ]   Empresa * : [ Seleccione... v ]     |  |
|  |  Fecha Inicio * : [ 2026-02-01 ]      Fecha Fin * : [ 2026-07-31 ]        |  |
|  |  Nivel Riesgo ARL : [ Nivel 1 v ]     Pagador ARL : [ Empresa v ]         |  |
|  |                                                                           |  |
|  |  -- Periodos (Máx. 4) --                                                  |  |
|  |  [ Periodo 1: 202613 | Segundo Semestre | Curso Práctica II ]  [ + Añadir]|  |
|  |                                                                           |  |
|  |  -- Rotaciones FO-29 (Máx. 8) --                                          |  |
|  |  [ Área: Desarrollo Backend | Días: 60 | Tutor: Ing. Juan ]    [ + Añadir]|  |
|  |                                                                           |  |
|  |  [ Guardar Práctica ]   [ Importar CSV/XLSX ]   [ Generar Documentos v ]  |  |
|  +---------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------+
```

---

## 3. Modelo de Datos

El sistema trabaja con dos representaciones complementarias que se documentan por separado para evitar ambigüedades:

1. **Registro persistido en `localStorage`:** objetos `estudiantes`, `empresas` y `practicas` bajo la clave `gestionPracticasFETT`; las prácticas referencian estudiante y empresa por `estudianteId`/`empresaId` y contienen los arreglos embebidos `periodos[]` y `rotaciones[]`.
2. **Contrato `datos` del motor (`lib/esquema-datos.js`):** objeto `{ sesion, estudiante, empresa, practica }` que viaja en `POST /api/download`; usa los nombres en texto de estudiante/empresa, agrega campos derivados y el bloque estático `sesion`.

### 3.1 Registro Persistido en `localStorage` (Modelo Conceptual 3FN)

Aunque la persistencia física es un único JSON en `localStorage`, el modelo conceptual está normalizado en Tercera Forma Normal (3FN): las entidades independientes se guardan por separado y las prácticas solo referencian `estudianteId`/`empresaId`; `periodos` y `rotaciones` se representan como tablas hijas embebidas en el arreglo de la práctica, identificadas por su posición (`orden`), sin duplicar los datos del estudiante ni de la empresa.

```mermaid
erDiagram
    ESTUDIANTES ||--o{ PRACTICAS : "realiza (estudianteId)"
    EMPRESAS ||--o{ PRACTICAS : "vincula (empresaId)"
    PRACTICAS ||--o{ PERIODOS : "contiene (arreglo periodos)"
    PRACTICAS ||--o{ ROTACIONES : "contiene (arreglo rotaciones)"

    ESTUDIANTES {
        int id PK
        string nombre
        string tipoDocumento
        string numeroDocumento
        string lugarExpedicion
        date fechaNacimiento
        string idEstudiantil
        string cohorte
        string direccion
        string telefono
        string correo
        string eps
        string contactoEmergenciaNombre
        string contactoEmergenciaTelefono
        string representanteLegalNombre
    }

    EMPRESAS {
        int id PK
        string nombre
        string nit
        string direccion
        string ciudad
        string jornada
        string jefeGestionHumanaNombre
        string jefeGestionHumanaDocumento
    }

    PRACTICAS {
        int id PK
        int estudianteId FK
        int empresaId FK
        string semestre
        int periodoPractica
        string tipoVinculacion
        date fechaInicio
        date fechaFin
        int duracionSemanas
        json diasTrabajo
        json jornadaManana
        json jornadaTarde
        string proyectoTitulo
        string proyectoNecesidad
        string proyectoDescripcion
        string proyectoEntregables
        string presentacionPersonal
        string arl
        string pagadorArl
        date fechaCertificacionSgsst
        string nivelRiesgo
        string tutorEmpresarialNombre
        string tutorEmpresarialCargo
        string tutorEmpresarialNumeroDocumento
        string tutorEmpresarialTelefono
        string tutorEmpresarialCorreo
        string cursoPractica
    }

    PERIODOS {
        int orden PK
        int practicaId FK
        string semestre
        date inicioClases
        date finClases
        date inicioFasePractica
        date finFasePractica
        string areaRotacion
    }

    ROTACIONES {
        int orden PK
        int practicaId FK
        string area
        string tutor
        int dias
        string actividades
        string objetivo
    }
```

### 3.2 Contrato `datos` del Motor (`POST /api/download`)

```mermaid
erDiagram
    SESION ||--o{ PRACTICA : "contextualiza"
    ESTUDIANTE ||--o{ PRACTICA : "realiza (nombre en texto)"
    EMPRESA ||--o{ PRACTICA : "recibe (nombre en texto)"
    PRACTICA ||--o{ PERIODO : "contiene (arreglo periodos)"
    PRACTICA ||--o{ ROTACION : "contiene (arreglo rotaciones)"

    ESTUDIANTE {
        string nombre
        string tipoDocumento
        string numeroDocumento
        string lugarExpedicion
        date fechaNacimiento
        int edad
        string idEstudiantil
        string cohorte
        string direccion
        string telefono
        string correo
        string eps
        string contactoEmergenciaNombre
        string contactoEmergenciaTelefono
        string representanteLegalNombre
    }

    EMPRESA {
        string nombre
        string nit
        string direccion
        string ciudad
        string jornada
        string jefeGestionHumanaNombre
        string jefeGestionHumanaDocumento
    }

    PRACTICA {
        string estudiante
        string empresa
        string semestre
        string periodoAcademico
        int periodoPractica
        string cursoPractica
        string tipoVinculacion
        date fechaInicio
        date fechaFin
        json diasTrabajo
        json jornadaManana
        json jornadaTarde
        string horarioMananaInicio
        string horarioTardeFin
        string horarioSabado
        string proyectoTitulo
        string proyectoNecesidad
        string proyectoDescripcion
        string proyectoEntregables
        string presentacionPersonal
        int duracionSemanas
        int duracionDias
        int numeroPracticas
        string afiliadoArl
        string capacitacionSgsst
        string arl
        string pagadorArl
        date fechaCertificacionSgsst
        string nivelRiesgo
        string tutorEmpresarialNombre
        string tutorEmpresarialCargo
        string tutorEmpresarialNumeroDocumento
        string tutorEmpresarialTelefono
        string tutorEmpresarialCorreo
    }

    PERIODO {
        string semestre
        date inicioClases
        date finClases
        date inicioFasePractica
        date finFasePractica
        string areaRotacion
    }

    ROTACION {
        string area
        string tutor
        int dias
        string actividades
        string objetivo
    }

    SESION {
        string facultad
        string programa
        string snies
        string modalidad
        int semestresPrograma
        string coordinadorNombre
        string coordinadorCargo
        string coordinadorDocumento
        string coordinadorMovil
        string coordinadorTelefonoInstitucional
        string coordinadorCorreo
        date fechaActual
        string fechaDia
        string fechaMes
        string fechaAnio
        string maximoSenaMeses
        string maximoSenaAnios
        string maximoSenaMesesContinuos
        string maximoSenaAniosContinuos
    }
```

### 3.3 Correspondencia entre el Registro Persistido y el Contrato `datos`

| Registro persistido (`localStorage`) | Contrato `datos` (`POST`) | Transformación / regla |
| --- | --- | --- |
| `estudiantes.{nombre, tipoDocumento, numeroDocumento, lugarExpedicion, fechaNacimiento, idEstudiantil, cohorte, direccion, telefono, correo, eps, contactoEmergenciaNombre, contactoEmergenciaTelefono, representanteLegalNombre}` | `estudiante.*` (mismos nombres) | Copia directa de los campos de `CAMPOS_DATOS.estudiante`. `id` no viaja. |
| `estudiantes.fechaNacimiento` | `estudiante.fechaNacimiento` + `estudiante.edad` | `edad = calcularEdad(fechaNacimiento)` con la fecha actual; se calcula al armar el envío y no se persiste. |
| `estudiantes.representanteLegalNombre` | `estudiante.representanteLegalNombre` | Solo viaja si la edad es menor de 18 años; para mayores de edad se omite del POST (FO-23 retira el panel de firma). |
| `empresas.{nombre, nit, direccion, ciudad, jornada, jefeGestionHumanaNombre, jefeGestionHumanaDocumento}` | `empresa.*` (mismos nombres) | Copia directa; `id` no viaja. |
| `practicas.estudianteId`, `practicas.empresaId` | `practica.estudiante`, `practica.empresa` | Se resuelven a los nombres en texto de los registros asociados; no se envían los IDs. |
| `practicas.{semestre, periodoPractica, tipoVinculacion, fechaInicio, fechaFin, diasTrabajo, jornadaManana, jornadaTarde, proyectoTitulo, proyectoNecesidad, proyectoDescripcion, proyectoEntregables, presentacionPersonal, arl, pagadorArl, fechaCertificacionSgsst, nivelRiesgo, tutorEmpresarialNombre, tutorEmpresarialCargo, tutorEmpresarialNumeroDocumento, tutorEmpresarialTelefono, tutorEmpresarialCorreo}` | `practica.*` (mismos nombres) | Copia directa de `CAMPOS_DATOS.practica`. |
| `practicas.periodos[]` | `practica.periodos[]` | Misma lista; se re-deriva y sobrescribe `periodos[].semestre` con `semestreDePeriodo()`. |
| `practicas.rotaciones[]` | `practica.rotaciones[]` | Misma lista; `area` y `tutor` ya se guardan derivados (`cursoPractica` y `tutorEmpresarialNombre`). |
| `practicas.cursoPractica` | `practica.cursoPractica` | Derivado de `semestre` con `cursoDeSemestre()`; se persiste y se envía tal cual. |
| `practicas.duracionSemanas` | `practica.duracionSemanas` | Se usa la persistida; si falta, se recalcula desde `fechaInicio`/`fechaFin`. |
| `practicas.periodoPractica` | `practica.numeroPracticas` | `numeroPracticas = periodoPractica ?? periodos.length` (cantidad de periodos de la vinculación, no identificador de semestre). |
| `practicas.fechaInicio` | `practica.periodoAcademico` | `identificadorSemestre(fechaInicio)` = año + `1` (enero–junio) o `6` (julio–diciembre) + `3` (Dual); ej. `2026-10-26` → `202663`. |
| `practicas.rotaciones[].dias` | `practica.duracionDias` | Suma de `dias` de todas las rotaciones; `null` si no hay rotaciones. |
| `practicas.jornadaManana` / `jornadaTarde` / `diasTrabajo` | `practica.horarioMananaInicio`, `horarioTardeFin`, `horarioSabado` | `horarioMananaInicio = jornadaManana?.inicio`; `horarioTardeFin = jornadaTarde?.fin`; `horarioSabado = "inicio a fin"` solo si `Sábado` está en `diasTrabajo`. |
| (constantes de la aplicación) | `practica.afiliadoArl`, `practica.capacitacionSgsst` | Ambos se envían siempre con el literal `"Sí"`. |
| (sin equivalente persistido) | `practica.estudiante`, `practica.empresa` | Nombres de texto resueltos desde los IDs. |
| (sin equivalente persistido) | `sesion.*` | Constantes de `SESION` + fecha actual + máximo SENA calculado; los campos personales `coordinadorNombre`, `coordinadorDocumento`, `coordinadorMovil`, `coordinadorTelefonoInstitucional` y `coordinadorCorreo` los inyecta `api/download.js` desde `COORDINADOR_*` en el servidor. |

### 3.4 Diccionario de Datos

Los nombres, tipos y validaciones de esta sección provienen de `REGLAS` (`js/script.js`) y de `lib/esquema-datos.js`. Las longitudes indican mínimo/máximo cuando la regla existe.

#### 3.4.1 Entidad `estudiantes` (persistida; mismos nombres en `datos.estudiante`)

| Atributo | Tipo | Restricción / validación | Descripción |
| --- | --- | --- | --- |
| `id` | `Integer` | **PK**, autoincremental | Identificador interno en `localStorage`; no viaja al contrato. |
| `nombre` | `String` | Requerido, 6–96 caracteres | Nombre completo del estudiante. |
| `tipoDocumento` | `String` | Requerido; catálogo (7 códigos) | Tipo de documento (`TIPOS_DOCUMENTO`). |
| `numeroDocumento` | `String` | Requerido, solo dígitos, `^[0-9]{5,20}$` | Número de documento de identidad. |
| `lugarExpedicion` | `String` | Requerido, máx. 32 caracteres | Ciudad de expedición del documento. |
| `fechaNacimiento` | `Date (ISO)` | Requerido, `YYYY-MM-DD`, no posterior a hoy | Fecha de nacimiento. |
| `idEstudiantil` | `String` | Requerido, 9–11 caracteres, `^[A-Za-z0-9-]+$` | ID estudiantil institucional (ej.: `U01234567`); clave natural de deduplicación en importación. |
| `cohorte` | `String` | Requerido, exactamente 6 dígitos, `^[0-9]{6}$` | Semestre de ingreso: año + periodo (`1` o `6`) + `3` (Dual); ej.: `202413`. |
| `direccion` | `String` | Requerido, 8–128 caracteres | Dirección de residencia. |
| `telefono` | `String` | Requerido, tipo teléfono (`^\+?[0-9\s().-]{7,20}$`, mínimo 7 dígitos) | Número de teléfono del estudiante (input HTML 10–20). |
| `correo` | `String` | Requerido, formato email y `@unab\.edu\.co$` | Correo institucional del estudiante. |
| `eps` | `String` | Requerido, máx. 60 caracteres; datalist abierto | Entidad Promotora de Salud. |
| `contactoEmergenciaNombre` | `String` | Requerido, 6–96 caracteres | Nombre del contacto de emergencia. |
| `contactoEmergenciaTelefono` | `String` | Requerido, tipo teléfono | Teléfono del contacto de emergencia. |
| `representanteLegalNombre` | `String` | Opcional, 6–96 caracteres; **obligatorio si edad < 18** | Representante legal o acudiente; se omite del POST para mayores de edad. |

#### 3.4.2 Entidad `empresas` (persistida; mismos nombres en `datos.empresa`)

| Atributo | Tipo | Restricción / validación | Descripción |
| --- | --- | --- | --- |
| `id` | `Integer` | **PK**, autoincremental | Identificador interno en `localStorage`; no viaja al contrato. |
| `nombre` | `String` | Requerido, 2–48 caracteres | Razón social / escenario de formación o práctica. |
| `nit` | `String` | Requerido, máx. 14, `^[0-9]{6,12}(\.[0-9]{3})*(-[0-9])?$` | NIT de la empresa; clave natural de deduplicación en importación. |
| `direccion` | `String` | Requerido, 8–128 caracteres | Dirección física de la empresa. |
| `ciudad` | `String` | Requerido, 3–48 caracteres | Ciudad donde opera la empresa. |
| `jornada` | `String` | Requerido; catálogo `{Diurna, Nocturna, Mixta, Turnos}` | Jornada ordinaria de la empresa formadora. |
| `jefeGestionHumanaNombre` | `String` | Requerido, 6–96 caracteres | Nombre del jefe de gestión humana / persona de contacto. |
| `jefeGestionHumanaDocumento` | `String` | Requerido, solo dígitos, `^[0-9]{5,20}$` | Número de documento del jefe de gestión humana. |

#### 3.4.3 Entidad `practicas` (persistida; mismos nombres en `datos.practica`)

| Atributo | Tipo | Restricción / validación | Descripción |
| --- | --- | --- | --- |
| `id` | `Integer` | **PK**, autoincremental | Identificador interno de la vinculación; no viaja al contrato. |
| `estudianteId` | `Integer` | **FK** → `estudiantes.id`, requerido | Estudiante asociado; en el contrato se convierte en `practica.estudiante` (nombre). |
| `empresaId` | `Integer` | **FK** → `empresas.id`, requerido | Empresa asociada; en el contrato se convierte en `practica.empresa` (nombre). |
| `semestre` | `String` | Requerido; catálogo `{Segundo, Tercero, Cuarto, Quinto}` | Semestre de la práctica; captura única de la que derivan curso y semestres de periodo. |
| `periodoPractica` | `Integer` | Requerido, 1–4 | Cantidad de periodos de la vinculación. |
| `tipoVinculacion` | `String` | Requerido; catálogo de 6 opciones | Tipo de vinculación con la empresa. |
| `fechaInicio` | `Date (ISO)` | Requerido, `YYYY-MM-DD` | Fecha de inicio de la práctica. |
| `fechaFin` | `Date (ISO)` | Requerido, `>= fechaInicio`; duración ≤ 24 semanas | Fecha de finalización de la práctica. |
| `duracionSemanas` | `Integer` | Derivado, solo lectura en el formulario; ≤ 24 | Semanas entre `fechaInicio` y `fechaFin`, redondeadas hacia arriba; se persiste. |
| `diasTrabajo` | `Array<String>` | Requerido, al menos 1; subconjunto de `Lunes`…`Sábado` | Días de la semana en que se labora. |
| `jornadaManana` | `Object \| null` | `{inicio, fin}` en `HH:MM`, intervalos de 30 min; si existe, ambos extremos deben estar completos y `fin > inicio` | Jornada de la mañana; se arma desde los inputs transitorios `mananaInicio`/`mananaFin`. |
| `jornadaTarde` | `Object \| null` | `{inicio, fin}` en `HH:MM`, intervalos de 30 min; si existe, ambos extremos completos y `fin > inicio` | Jornada de la tarde; se arma desde `tardeInicio`/`tardeFin`. Al menos una jornada (mañana o tarde) es obligatoria. |
| `proyectoTitulo` | `String` | Requerido, 3–96 caracteres | Título del proyecto empresarial. |
| `proyectoNecesidad` | `String` | Requerido, 8–240 caracteres | Necesidad que atiende el proyecto. |
| `proyectoDescripcion` | `String` | Requerido, 8–512 caracteres | Descripción del proyecto. |
| `proyectoEntregables` | `String` | Requerido, 3–240 caracteres | Entregables del proyecto. |
| `presentacionPersonal` | `String` | Requerido; catálogo de 3 literales | Presentación personal del estudiante. |
| `arl` | `String` | Requerido, 3–60 caracteres; datalist abierto | Administradora de Riesgos Laborales. |
| `pagadorArl` | `String` | Requerido; catálogo de 3 alternativas | Quién asume el pago de la ARL. |
| `fechaCertificacionSgsst` | `Date (ISO)` | Requerido, `YYYY-MM-DD` | Fecha de expedición de la certificación SG-SST. |
| `nivelRiesgo` | `String` | Requerido; catálogo `I`–`V` | Nivel de riesgo ARL. |
| `tutorEmpresarialNombre` | `String` | Requerido, 6–96 caracteres | Nombre del tutor/instructor empresarial. |
| `tutorEmpresarialCargo` | `String` | Requerido, 3–64 caracteres | Cargo del tutor empresarial. |
| `tutorEmpresarialNumeroDocumento` | `String` | Requerido, solo dígitos, `^[0-9]{5,20}$` | Documento del tutor. |
| `tutorEmpresarialTelefono` | `String` | Requerido, tipo teléfono | Teléfono del tutor. |
| `tutorEmpresarialCorreo` | `String` | Requerido, formato email (input 8–48 caracteres) | Correo del tutor. |
| `cursoPractica` | `String` | Derivado de `semestre` (catálogo de 4 literales) | Curso de la práctica/área del periodo en curso; se persiste y se sobrescribe al guardar. |
| `periodos` | `Array<Object>` | 1–4 elementos | Tabla hija embebida `periodos[]` (ver 3.4.4). |
| `rotaciones` | `Array<Object>` | 1–8 elementos | Tabla hija embebida `rotaciones[]` (ver 3.4.5). |

#### 3.4.4 Tabla Hija `PERIODOS` (`practicas[].periodos[]` embebido)

Los periodos no tienen `id` propio en el JSON: se identifican por `practicaId` (práctica que los contiene) y su posición `orden` (1–4). En el formulario el semestre no se captura; se deriva al leer/armar.

| Atributo | Tipo | Restricción / validación | Descripción |
| --- | --- | --- | --- |
| `practicaId` | `Integer` | **FK** implícita → `practicas.id` | Práctica dueña del arreglo. |
| `orden` | `Integer` | 1–4, implícito en el índice del arreglo | Número de periodo dentro de la vinculación. |
| `semestre` | `String \| null` | Derivado (`Segundo`–`Quinto`); no se captura | Semestre ordinal del periodo según `semestreDePeriodo(semestrePractica, inicioClases, fechaInicioPractica)`. |
| `inicioClases` | `Date (ISO)` | Requerido, `YYYY-MM-DD` | Inicio de la fase aula. |
| `finClases` | `Date (ISO)` | Requerido, `>= inicioClases` | Fin de la fase aula. |
| `inicioFasePractica` | `Date (ISO)` | Requerido, `YYYY-MM-DD` | Inicio de la fase práctica. |
| `finFasePractica` | `Date (ISO)` | Requerido, `>= inicioFasePractica` | Fin de la fase práctica. |
| `areaRotacion` | `String` | Requerido; uno de los 4 literales de `CURSOS_PRACTICA` | Curso/área de rotación de ese periodo (capturado en la fila). |

#### 3.4.5 Tabla Hija `ROTACIONES` (`practicas[].rotaciones[]` embebido)

Las rotaciones no tienen `id` propio en el JSON: se identifican por `practicaId` y su posición `orden` (1–8). `area` y `tutor` se derivan de la práctica, no se capturan por fila.

| Atributo | Tipo | Restricción / validación | Descripción |
| --- | --- | --- | --- |
| `practicaId` | `Integer` | **FK** implícita → `practicas.id` | Práctica dueña del arreglo. |
| `orden` | `Integer` | 1–8, implícito en el índice del arreglo | Número de rotación en la tabla FO-29. |
| `area` | `String` | Derivado = `practicas.cursoPractica`; no se captura | Área/curso del periodo en curso. |
| `tutor` | `String` | Derivado = `practicas.tutorEmpresarialNombre`; no se captura | Tutor empresarial, igual en todas las filas. |
| `dias` | `Integer` | Requerido, entero `>= 1` | Cantidad de días de duración de la rotación. |
| `actividades` | `String` | Requerido (textarea, máx. 240 caracteres) | Actividades y tareas de apoyo. |
| `objetivo` | `String` | Requerido (textarea, máx. 240 caracteres) | Objetivo de aprendizaje. |

#### 3.4.6 Bloque `sesion` (solo contrato `datos`, no persistido)

| Atributo | Tipo | Origen / valor | Descripción |
| --- | --- | --- | --- |
| `facultad` | `String` | Constante `"Estudios Técnicos y Tecnológicos"` | Nombre de la facultad sin el prefijo «Facultad de». |
| `programa` | `String` | Constante `"Tecnología en Desarrollo de Software"` | Programa académico. |
| `snies` | `String` | Constante `"117232"` | Registro SNIES. |
| `modalidad` | `String` | Constante `"Dual"` | Modalidad del programa. |
| `semestresPrograma` | `Integer` | Constante `5` (`SESION.semestresPrograma`) | Duración del programa en semestres; base del máximo SENA y del máximo de periodos. |
| `coordinadorNombre` | `String` | Variable de entorno `COORDINADOR_NOMBRE` inyectada en `api/download.js` | Nombre de la coordinadora que firma/documenta. |
| `coordinadorCargo` | `String` | Constante `"Coordinadora Tecnología de Desarrollo de Software"` | Cargo de la coordinadora. |
| `coordinadorDocumento` | `String` | Variable de entorno `COORDINADOR_DOCUMENTO` inyectada en `api/download.js` | Documento de la coordinadora. |
| `coordinadorMovil` | `String` | Variable de entorno `COORDINADOR_MOVIL` inyectada en `api/download.js` | Móvil/contacto. |
| `coordinadorTelefonoInstitucional` | `String` | Variable de entorno `COORDINADOR_TELEFONO_INSTITUCIONAL` inyectada en `api/download.js` | Teléfono institucional/extensión. |
| `coordinadorCorreo` | `String` | Variable de entorno `COORDINADOR_CORREO` inyectada en `api/download.js` | Correo institucional. |
| `fechaActual` | `Date (ISO)` | Fecha del día en el navegador (`hoyISO()`) | Fecha de generación del documento. |
| `fechaDia` | `String` | Derivado de `fechaActual` (día sin cero inicial) | Día de la fecha actual. |
| `fechaMes` | `String` | Derivado de `fechaActual` (mes en minúscula) | Mes de la fecha actual. |
| `fechaAnio` | `String` | Derivado de `fechaActual` (4 dígitos) | Año de la fecha actual. |
| `maximoSenaMeses` | `String` | Derivado: `(5 - 1) × 6 = "24"` | Máximo de meses continuos del contrato SENA. |
| `maximoSenaAnios` | `String` | Derivado: `"2"` | Máximo SENA en años. |
| `maximoSenaMesesContinuos` | `String` | Derivado: `"24 meses continuos (2 años)"` | Variante impresa en FO-37. |
| `maximoSenaAniosContinuos` | `String` | Derivado: `"2 años (24 meses continuos)"` | Segunda variante impresa en FO-37. |

### 3.5 Catálogos y Reglas de Longitud

Los catálogos cerrados se validan en el formulario y/o en `lib/esquema-datos.js`; los campos con `datalist` son texto libre con sugerencias, no catálogos cerrados.

| Catálogo / campo | Valores permitidos | Dónde se usa |
| --- | --- | --- |
| `tipoDocumento` (`TIPOS_DOCUMENTO` / `CATALOGOS.tipoDocumento`) | `CC` = Cédula de Ciudadanía; `CE` = Cédula de Extranjería; `TI` = Tarjeta de Identidad; `PPT` = Permiso por Protección Temporal; `RC` = Registro Civil; `PA` = Pasaporte; `OT` = Otro | Contrato/importación admiten los 7 códigos; el `<select>` del formulario expone CC, CE, TI y PPT. |
| `nivelRiesgo` (`NIVELES_RIESGO` / `CATALOGOS.nivelRiesgo`) | `I` = I · Riesgo mínimo; `II` = II · Riesgo bajo; `III` = III · Riesgo medio; `IV` = IV · Riesgo alto; `V` = V · Riesgo máximo | Validación de práctica y catálogo de documentos. |
| `semestre` (`SEMESTRES_PRACTICA`) | `Segundo`, `Tercero`, `Cuarto`, `Quinto` | Formulario de práctica y derivación de curso/semestre de periodos. |
| `cursoPractica` / `CURSOS_PRACTICA` | `Práctica empresarial I: Programación Básica Orientada a Objetos`; `Práctica empresarial II: Programación Web`; `Práctica empresarial III: Desarrollo de Software Aplicando IA`; `Práctica empresarial IV: Desarrollo de Software para la Transformación Digital` | Curso derivado del semestre y selector `areaRotacion` de cada periodo. |
| `tipoVinculacion` | `Convenio`; `No. Rad. GUIDO`; `Contrato laboral`; `Contrato de prestación de servicios`; `Contrato SENA`; `Otro (Acta de Inicio)` | Selector de práctica; opción impresa en rejilla FO-22. |
| `pagadorArl` | `UNAB (Certificado durante los tres meses en cada fase práctica)`; `Empresa (Durante el tiempo de vigencia del Contrato de Aprendizaje)`; `UNAB (Posterior al vencimiento del Contrato de Aprendizaje, durante los tres meses en cada fase práctica)` | Selector de práctica; alternativas impresas FO-22 (transformación `alternativa`). |
| `presentacionPersonal` (`PRESENTACIONES_PERSONALES`) | `Presentación Institucional (Dotación Total / Parcial de la Empresa).`; `Presentación Formal (Pantalón de tela o dril / Camisa manga larga-corta o Blusa estructurada).`; `Presentación Casual (Jean formal, Blusa, Polo o Camisa).` | Selector de práctica / FO-29. |
| `jornada` (empresa) | `Diurna`, `Nocturna`, `Mixta`, `Turnos` | Selector de empresa. |
| `diasTrabajo` | `Lunes`, `Martes`, `Miércoles`, `Jueves`, `Viernes`, `Sábado` (al menos uno) | Checklist de práctica; habilita horario de sábado. |
| `eps`, `arl` | Texto libre máx. 60 caracteres con `datalist` de sugerencias | Campos de estudiante/práctica; no son catálogos cerrados. |

Longitudes y formatos transversales: nombres/contactos de persona 6–96; documentos numéricos 5–20 dígitos; direcciones 8–128; teléfonos con 7–20 caracteres (`+`, dígitos, espacios, paréntesis, puntos, guiones) y mínimo 7 dígitos; correos con formato `nombre@dominio` y correo del estudiante obligatoriamente `@unab.edu.co`; fechas siempre `YYYY-MM-DD`; horas `HH:MM` en intervalos de 30 minutos y dentro de los rangos del formulario (`mañana` 06:00–12:00, `tarde` 12:00–19:00).

### 3.6 Justificación 3FN y Campos Derivados

**Normalización:** `estudiantes` y `empresas` tienen atributos que dependen únicamente de su clave `id`; `practicas` referencia a ambas por `estudianteId`/`empresaId` y no duplica nombres ni datos personales, evitando dependencias transitivas y anomalías de actualización. `periodos` y `rotaciones` dependen de `(practicaId, orden)` y se guardan como arreglos embebidos por ser un documento JSON, pero conceptualmente son tablas hijas 1:N en 3FN.

**Campos derivados/calculados:** no se capturan de forma independiente porque son funciones deterministas de otros campos; se recalculan al guardar o al armar `datos` para evitar inconsistencias:

| Campo derivado | Regla | Momento / persistencia |
| --- | --- | --- |
| `estudiante.edad` | Años cumplidos entre `fechaNacimiento` y la fecha actual (`calcularEdad`) | Solo en el contrato `datos`; no se persiste. |
| `practica.periodoAcademico` | `identificadorSemestre(fechaInicio)` = año + `1` si mes 1–6 o `6` si mes 7–12 + `3` (Dual) | Solo en el contrato `datos`. |
| `practica.numeroPracticas` | `periodoPractica` o, si falta, `periodos.length` | Solo en el contrato `datos`. |
| `practica.duracionSemanas` | Días transcurridos entre `fechaInicio` y `fechaFin` divididos entre 7, redondeado hacia arriba (`calcularDuracionSemanas`) | Se persiste (readonly) y se recalcula si falta. |
| `practica.duracionDias` | Suma de `rotaciones[].dias`; `null` si no hay rotaciones | Solo en el contrato `datos`. |
| `practica.cursoPractica` | `cursoDeSemestre(semestre)`: Segundo→Práctica I, Tercero→II, Cuarto→III, Quinto→IV | Se persiste derivado y se sobrescribe al guardar. |
| `practica.periodos[].semestre` | `semestreDePeriodo(semestre, inicioClases, fechaInicio)` según posición del semestre en la línea de tiempo académica | Se persiste calculado y se re-deriva al armar `datos`. |
| `practica.rotaciones[].area` | Igual a `practica.cursoPractica` | Se persiste derivado. |
| `practica.rotaciones[].tutor` | Igual a `practica.tutorEmpresarialNombre` | Se persiste derivado. |
| `practica.horarioMananaInicio`, `horarioTardeFin`, `horarioSabado` | De `jornadaManana`/`jornadaTarde` y `diasTrabajo` (sábado = `inicio a fin`) | Solo en el contrato `datos`. |
| `practica.afiliadoArl`, `practica.capacitacionSgsst` | Constante `"Sí"` en cada armado | Solo en el contrato `datos`. |
| `sesion.fechaActual`, `fechaDia`, `fechaMes`, `fechaAnio` | Fecha local del navegador al generar | Solo en el contrato `datos`. |
| `sesion.maximoSenaMeses`, `maximoSenaAnios`, `maximoSenaMesesContinuos`, `maximoSenaAniosContinuos` | `(semestresPrograma − 1) × 6 = (5 − 1) × 6 = 24` meses = 2 años y sus literales impresos | Solo en el contrato `datos`. |
| `sesion.coordinadorNombre`, `coordinadorDocumento`, `coordinadorMovil`, `coordinadorTelefonoInstitucional`, `coordinadorCorreo` | Variables `COORDINADOR_*` del servidor (`COORDINADOR_NOMBRE`, `COORDINADOR_DOCUMENTO`, `COORDINADOR_MOVIL`, `COORDINADOR_TELEFONO_INSTITUCIONAL`, `COORDINADOR_CORREO`) | Inyección en `api/download.js` al atender el `POST`. |

Los campos derivados que sí se persisten (`cursoPractica`, `duracionSemanas`, `periodos[].semestre`, `rotaciones[].area`, `rotaciones[].tutor`) se conservan por compatibilidad con la edición/detalle del registro y se recalculan siempre; no introducen dependencias transitivas porque no sustituyen los atributos base de los que dependen.

---

## 4. Planificación, Resultados y Redacción

### 4.1 Plan y Seguimiento del Proyecto (Enfoque Iterativo por Fases)

| Fase | Entregables Clave | Estado |
| --- | --- | :-: |
| **Fase 1: Análisis de Formatos y Datos** | Inventario de 7 plantillas oficiales (descargadas desde SuiteVE y cacheadas en `cache-plantillas/`), consolidación de campos en `analisis-campos.md` y definición de `ESQUEMA_DATOS`. | Completado |
| **Fase 2: Desarrollo Frontend SPA** | Maquetación semántica (`index.html`), sistema de diseño CSS (`css/styles.css`), motor de validación `REGLAS` e importador CSV/XLSX (`js/script.js`). | Completado |
| **Fase 3: Integración SuiteVE y Extractor OOXML** | Cliente `ClienteSuiteVE`, caché diaria y por versión (`lib/plantillas.js`), y extractor `fflate` (`lib/extractor.js`) con filtro FO-24 (`lib/atajo-fo24.js`). | Completado |
| **Fase 4: Mapeo Semántico con IA y Motor de Escritura** | Integración LLM con cascada `NIVELES_BASE`, auditoría, semillas `MAPAS_BASE` y motores deterministas `.docx`/`.xlsx`. | Completado |
| **Fase 5: Despliegue y Paridad Local** | Configuración *serverless* (`vercel.json`) y adaptador HTTP local (`server.local.js`). | Completado |

### 4.2 Resultados del Proyecto
* **Automatización de 7 formatos oficiales:** Generación exacta y determinista de:
  * **Word (`.docx`):** `GDO02-02-FO-20`, `GDO02-02-FO-37`, `GRI03-01-FO-22`, `GRI03-01-FO-23`.
  * **Excel (`.xlsx`):** `GDO02-02-FO-24`, `GDO02-02-FO-29`, `GDO02-02-FO-30`.
  * El catálogo con los nombres de cada documento está en `manual_de_usuario.md` §3.
* **Optimización de plantillas complejas:** El atajo `lib/atajo-fo24.js` reduce drásticamente el ruido en `FO-24` al omitir la hoja de instrucciones y limitar el análisis a las filas $\le 12$.
* **Resiliencia en producción:** Los mapas congelados (`MAPAS_BASE`) garantizan la disponibilidad del sistema en arranques en frío (*cold starts*) de Vercel sin depender de latencia externa de la API de IA.
* **Reducción de errores humanos:** La validación automática de reglas de negocio, incluido el máximo SENA de 24 meses derivado de los 5 semestres del programa, y la normalización textual en `lib/motor-texto.js` aseguran consistencia en los documentos emitidos.

### 4.3 Estado de Verificación

* **Funcional:** los criterios y casos de prueba de los RF están definidos en §1.5; la generación de los 7 formatos cuenta con verificación de integración sobre las plantillas y `datos-prueba.json` (CP-08). No existe suite automatizada en el repositorio (`pnpm test` falla intencionalmente); los casos manuales CP-01 a CP-07, CP-09 y CP-10 deben registrarse con evidencia de ejecución en la siguiente iteración.
* **No funcional:** los umbrales de RNF-01 a RNF-05 son metas verificables y **no se reportan como mediciones de esta entrega**. La medición de tiempos y disponibilidad requiere ejecutar las pruebas en Vercel (ver RNF-01/RNF-04 y la lista de verificación posterior al despliegue de `manual_de_operacion.md`). El único resultado objetivo ya comprobable por código es la ausencia de build/frameworks en el frontend y la presencia de los roles ARIA.
