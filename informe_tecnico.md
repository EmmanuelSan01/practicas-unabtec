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
3. **Cálculos académicos propensos a error:** La asignación del semestre ordinal, el curso literal (`CURSOS_PRACTICA`), el identificador de periodo académico (`YYYY + periodo [1|6] + 3`) y la validación de la duración máxima de contratos de aprendizaje SENA ($(semestres - 1) \times 6 = 24$ meses continuos) se realizan de forma manual.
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
| **RF-02** | **Gestión de Grupos Repetibles:** Permitir agregar y editar múltiples `periodos[]` (máx. $semestres - 1 = 4$) y `rotaciones[]` (máx. 8 para el formato FO-29). | Alta | Implementado (`js/script.js`) |
| **RF-03** | **Validación y Cálculos Derivados:** Validar campos mediante el motor `REGLAS`, incluyendo duración máxima SENA (24 meses), mapeo automático de curso (`cursoDeSemestre`) y periodo académico (`identificadorSemestre`). | Alta | Implementado (`js/script.js`) |
| **RF-04** | **Importación Masiva (Bulk Import):** Cargar registros de estudiantes, empresas y prácticas desde archivos CSV o XLSX directamente en el navegador sin librerías externas. | Media | Implementado (`js/script.js`) |
| **RF-05** | **Adquisición de Plantillas desde SuiteVE:** Autenticarse en SuiteVE, buscar por código de formato, resolver `attId`, validar *magic bytes* OOXML y almacenar en caché diaria (`cache-attids.json`). | Alta | Implementado (`lib/suiteve.js`) |
| **RF-06** | **Extracción Estructural OOXML:** Descomprimir archivos `.docx` y `.xlsx` con `fflate` para extraer párrafos, SDTs, ranuras en línea, celdas combinadas, bordes y validaciones, filtrando mobiliario institucional. | Alta | Implementado (`lib/extractor.js`) |
| **RF-07** | **Mapeo Semántico con IA y Auditoría:** Mapear candidatos estructurales al esquema `ESQUEMA_DATOS` mediante LLM con cascada de configuración (`NIVELES_BASE`), reparación determinista (`repararMapa`), control de sanidad (`sanidadMapa`) y auditoría (`auditarMapa`). | Alta | Implementado (`lib/mapeo.js`) |
| **RF-08** | **Generación Determinista de Documentos:** Diligenciar y descargar los 7 formatos oficiales (`FO-20`, `FO-22`, `FO-23`, `FO-24`, `FO-29`, `FO-30`, `FO-37`) respetando formatos, fórmulas, casillas condicionales y listas desplegables. | Alta | Implementado (`lib/motor*.js`) |
| **RF-09** | **Inyección de Metadatos de Coordinación:** Inyectar los datos de la sesión de coordinación desde variables de entorno del servidor (`COORDINADOR_*`) al generar documentos. | Media | Implementado (`api/download.js`) |

### 1.4 Requisitos No Funcionales (RNF)

| ID | Requisito No Funcional | Prioridad | Especificación |
| --- | --- | :-: | --- |
| **RNF-01** | **Rendimiento en Cold Start (Serverless):** Disponibilidad inmediata de mapas semánticos en Vercel sin latencia de LLM mediante mapas semilla congelados (`MAPAS_BASE`). | Alta | Implementado (`lib/mapas-base.js`) |
| **RNF-02** | **Portabilidad y Cero Dependencias Frontend:** El frontend debe ejecutarse en cualquier navegador moderno sin *bundlers* ni *frameworks*. | Alta | Implementado (Vanilla JS/CSS/HTML) |
| **RNF-03** | **Atomicidad e Integridad de Caché:** Las escrituras en disco (`cache-plantillas/<attId>/`) deben ser atómicas (`escribirAtomico`) para evitar corrupción en ejecuciones concurrentes. | Alta | Implementado (`lib/plantillas.js`) |
| **RNF-04** | **Compatibilidad de Entorno:** Paridad entre ejecución local (`server.local.js`) y Vercel *serverless* (`vercel.json` con `maxDuration: "max"`). | Alta | Implementado |
| **RNF-05** | **Diseño Responsivo y Accesibilidad:** Uso de HTML5 semántico, atributos ARIA (`role="tablist"`, `role="tab"`, `role="tabpanel"`) y grilla fluida hasta `1920px`. | Media | Implementado (`index.html`, `css/styles.css`) |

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

### 2.2 Diagrama de Clases (Subsistemas del Backend)

```mermaid
classDiagram
    class ClienteSuiteVE {
        -string urlToken
        -string urlSearch
        +autenticar() Promise~string~
        +buscarDocumento(codigo) Promise~Object~
        +descargarBuffer(attId) Promise~Buffer~
    }

    class CacheDiaria {
        -string rutaArchivo
        +obtener(clave) Object
        +guardar(clave, valor) void
    }

    class Diligenciador {
        <<abstract>>
        +diligenciar(bufferPlantilla, mapa, datos) Buffer
        #prepararEscrituras(mapa, datos) Array
        #escribir(bufferPlantilla, escrituras)* Buffer
    }

    class DiligenciadorDocx {
        +escribir(bufferPlantilla, escrituras) Buffer
    }

    class DiligenciadorXlsx {
        +escribir(bufferPlantilla, escrituras) Buffer
    }

    class MotorTexto {
        +resolverRuta(datos, ruta) any
        +normalizarComparacion(texto) string
        +coincideCasilla(valor, etiqueta) boolean
        +opcionQueCoincide(valor, opciones) string
        +aplicarTransformacion(crudo, trans, ruta) string
    }

    ClienteSuiteVE --> CacheDiaria : utiliza
    Diligenciador <|-- DiligenciadorDocx
    Diligenciador <|-- DiligenciadorXlsx
    Diligenciador ..> MotorTexto : delega transformaciones
```

### 2.3 Diagrama de Clases del Motor de Diligenciamiento
El patrón *Template Method* se materializa en la jerarquía `Diligenciador` → `DiligenciadorDocx`/`DiligenciadorXlsx`: la clase base resuelve las rutas y prepara las escrituras en `#prepararEscrituras()`, y cada subclase concreta implementa `escribir()` según el formato del documento.

```mermaid
classDiagram
    class Diligenciador {
        <<abstract>>
        -prepararEscrituras(mapa, datos)
        +diligenciar(bufferPlantilla, mapa, datos)
        +escribir(bufferPlantilla, escrituras)*
    }
    class DiligenciadorDocx {
        +escribir(buffer, escrituras)
    }
    class DiligenciadorXlsx {
        +escribir(buffer, escrituras)
    }
    Diligenciador <|-- DiligenciadorDocx
    Diligenciador <|-- DiligenciadorXlsx
```

---

## 3. Modelo de Datos

### 3.1 Modelo Relacional Normalizado (Representación Lógica)
Aunque en el prototipo actual la persistencia se realiza en formato JSON dentro de `localStorage` (`gestionPracticasFETT`), la estructura conceptual está normalizada en Tercera Forma Normal (3FN) con entidades independientes y tablas hijas para los grupos repetibles (`periodos` y `rotaciones`).

```mermaid
erDiagram
    ESTUDIANTES ||--o{ PRACTICAS : realiza
    EMPRESAS ||--o{ PRACTICAS : vincula
    PRACTICAS ||--o{ PERIODOS : contiene
    PRACTICAS ||--o{ ROTACIONES : define

    ESTUDIANTES {
        string id PK
        string nombre
        string tipoDoc
        string numDoc UK
        string cohorte
    }

    EMPRESAS {
        string id PK
        string nombre
        string nit UK
        string direccion
        string jefeGestion
    }

    PRACTICAS {
        string id PK
        string estudianteId FK
        string empresaId FK
        string semestre
        date fechaInicio
        date fechaFin
        string nivelRiesgo
        string pagadorArl
    }

    PERIODOS {
        string id PK
        string practicaId FK
        int numeroPeriodo
        string identificadorSemestre
        string cursoLiteral
    }

    ROTACIONES {
        string id PK
        string practicaId FK
        string area
        string actividades
        int dias
        string tutor
        string meta
    }
```

### 3.2 Relaciones del Contrato de Datos (`datos`)

El objeto `datos` que recibe el motor (contrato en `lib/esquema-datos.js`) se organiza en cuatro grupos: `sesion` (datos estáticos de coordinación y programa), `estudiante`, `empresa` y `practica`. `practica` referencia al estudiante y a la empresa por nombre de texto y contiene las listas anidadas `periodos` y `rotaciones`. En el almacenamiento del navegador las prácticas referencian por `estudianteId`/`empresaId`; al armar el envío esas referencias se convierten en los nombres de texto que muestra el diagrama.

```mermaid
erDiagram
    "ESTUDIANTE" ||--o{ "PRACTICA" : "realiza"
    "EMPRESA" ||--o{ "PRACTICA" : "recibe"
    "PRACTICA" ||--o{ "PERIODO" : "contiene"
    "PRACTICA" ||--o{ "ROTACION" : "contiene"
    "SESION" ||--o{ "PRACTICA" : "contextualiza (coordinador/programa)"

    "ESTUDIANTE" {
        string nombre
        string tipoDocumento
        string numeroDocumento
        string idEstudiantil
        string cohorte
        string correo
    }
    "EMPRESA" {
        string nombre
        string nit
        string direccion
        string jefeGestionHumanaNombre
    }
    "PRACTICA" {
        string estudiante "nombre de texto"
        string empresa "nombre de texto"
        string semestre
        string tipoVinculacion
        date fechaInicio
        date fechaFin
        string nivelRiesgo
        string tutorEmpresarialNombre
    }
    "PERIODO" {
        string semestre
        date inicioClases
        date finClases
        string areaRotacion
    }
    "ROTACION" {
        string area
        string actividades
        int dias
        string tutor
        string objetivo
    }
    "SESION" {
        string facultad
        string programa
        string coordinadorNombre
        date fechaActual
    }
```

### 3.3 Diccionario de Datos

#### Entidad: `estudiantes`
| Atributo | Tipo | Restricción | Descripción |
| --- | --- | --- | --- |
| `id` | `String` | **PK**, Not Null | Identificador único del estudiante en el almacenamiento local. |
| `nombre` | `String` | Not Null | Nombre completo del estudiante. |
| `tipoDoc` | `String` | Catálogo | Tipo de documento (`TIPOS_DOCUMENTO`: CC, TI, CE, etc.). |
| `numDoc` | `String` | **UK**, Not Null | Número de documento de identidad. |
| `cohorte` | `String` | Not Null | Cohorte académica a la que pertenece el estudiante. |

#### Entidad: `empresas`
| Atributo | Tipo | Restricción | Descripción |
| --- | --- | --- | --- |
| `id` | `String` | **PK**, Not Null | Identificador único de la empresa / escenario de formación. |
| `nombre` | `String` | Not Null | Razón social consolidada (mapea a *Escenario de formación/práctica*). |
| `nit` | `String` | **UK**, Not Null | Número de Identificación Tributaria. |
| `direccion` | `String` | Opcional | Dirección física de la empresa. |
| `jefeGestion` | `String` | Opcional | Nombre del jefe de gestión humana o contacto principal. |

#### Entidad: `practicas`
| Atributo | Tipo | Restricción | Descripción |
| --- | --- | --- | --- |
| `id` | `String` | **PK**, Not Null | Identificador único de la vinculación de práctica. |
| `estudianteId` | `String` | **FK** $\rightarrow$ `estudiantes.id` | Referencia al estudiante asignado. |
| `empresaId` | `String` | **FK** $\rightarrow$ `empresas.id` | Referencia a la empresa vinculada. |
| `semestre` | `String` | Not Null | Semestre ordinal actual (`Segundo`, `Tercero`, etc.). |
| `fechaInicio` | `Date (ISO)` | Not Null | Fecha de inicio de la fase práctica. |
| `fechaFin` | `Date (ISO)` | Not Null | Fecha de finalización (sujeta a regla SENA $\le 24$ meses). |
| `nivelRiesgo` | `String` | Catálogo | Nivel de riesgo ARL (`NIVELES_RIESGO`). |
| `pagadorArl` | `String` | Not Null | Entidad responsable del pago de la ARL. |
| `periodos` | `Array<Object>` | Máx. 4 | Arreglo de periodos académicos de la vinculación. |
| `rotaciones` | `Array<Object>` | Máx. 8 | Arreglo de rotaciones en la organización (formato FO-29). |

#### Bloque Inyectado en Servidor: `sesion` (`lib/esquema-datos.js` / `.env`)
| Atributo | Origen | Valor / Descripción |
| --- | --- | --- |
| `facultad` | Constante | `"Estudios Técnicos y Tecnológicos"` |
| `programa` | Constante | `"Tecnología en Desarrollo de Software"` |
| `snies` | Constante | `"117232"` |
| `modalidad` | Constante | `"Dual"` |
| `coordinadorNombre` | Constante | `"Juliana Ramírez Arenas"` |
| `coordinadorDocumento` | `.env` | Variable `COORDINADOR_DOCUMENTO` |
| `coordinadorMovil` | `.env` | Variable `COORDINADOR_MOVIL` |
| `coordinadorTelefonoInstitucional` | `.env` | Variable `COORDINADOR_TELEFONO_INSTITUCIONAL` |
| `coordinadorCorreo` | `.env` | Variable `COORDINADOR_CORREO` |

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
* **Reducción de errores humanos:** La validación automática de reglas de negocio (como el límite de 24 meses SENA) y la normalización textual en `lib/motor-texto.js` aseguran consistencia total en los documentos emitidos.