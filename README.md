# Academic Practices Management & Document Automation (UNAB Tec)

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-24.16-green" alt="Node.js">
  <img src="https://img.shields.io/badge/pnpm-12.23-orange" alt="pnpm">
</p>

Prototype for the **Facultad de Estudios Técnicos y Tecnológicos** at Universidad Autónoma de Bucaramanga (UNAB). It records and manages **students, companies, and academic practices**, and generates the **official institutional documents** (`.docx` and `.xlsx`) required by the academic practices process.

> [!IMPORTANT]
> This is a work in progress (WIP) prototype.

## Overview

The system is split into two independent parts that meet at a single endpoint, `POST /api/download` with `{ codigo, datos }`:

1. **Static frontend SPA** — vanilla HTML, CSS, and JavaScript with no frameworks and no build step. It manages students, companies, and practices, persists everything in the browser's `localStorage`, and requests generated documents from the backend.
2. **Node.js backend** — downloads official templates from **SuiteVE**, extracts their fillable OOXML slots, maps those slots to the data schema using an OpenAI-compatible LLM (once per template version), audits the map field by field, and writes the values deterministically.

### Highlights

- **Zero-build SPA** with CRUD modules for students, companies, and practices, repeatable practice periods (up to 4) and rotation areas (up to 8), bulk import from `.xlsx`/`.csv`, and a document-generation modal.
- **Local-only persistence**: records live in the browser's `localStorage` under `gestionPracticasFETT`; there is no database.
- **Static coordinator session** (delivery stage): program and coordinator data travel with every document request without login forms. The full account flow (scrypt + JWT HS256) remains in the codebase but is **dormant**.
- **Official document generation**: templates come from SuiteVE; AI produces the field map; the writing engine fills the document deterministically. The AI never sees student data — only field names and descriptions.
- **Caching**: SuiteVE lookup/session data and template/map versions are cached locally (or in `/tmp` on Vercel), so AI mapping runs only once per template version.
- **Observability**: the server logs per-phase timing (`plantilla`, `estructura`, `mapa`, `motor`, `total`) and the browser logs end-to-end timing per document and per batch.

## Supported Institutional Forms

| Code | Document | Extension |
| --- | --- | --- |
| `GDO02-02-FO-20` | Commitment of the tutor/instructor during Dual practice | `.docx` |
| `GDO02-02-FO-37` | Presentation letter for Dual-mode practitioners | `.docx` |
| `GRI03-01-FO-22` | Supervision of initial safety and health conditions in Dual practice | `.docx` |
| `GRI03-01-FO-23` | Start act for the practical phase — Dual program | `.docx` |
| `GDO02-02-FO-24` | Practical phase monitoring report | `.xlsx` |
| `GDO02-02-FO-29` | Training plan in the organization | `.xlsx` |
| `GDO02-02-FO-30` | Business project evaluation | `.xlsx` |

## Architecture

```text
static session constants (js/script.js) ── `sesion` block of `datos`
        │
records in localStorage (browser)
        │
        │  POST /api/download  { codigo, datos }
        ▼
api/download.js
   ├─ lib/suiteve.js     SuiteVE session + search + download (daily cache)
   ├─ lib/plantillas.js  template and map per version (cache-plantillas/)
   ├─ lib/extractor.js   fillable slots in the document (OOXML)
   ├─ lib/mapeo.js       AI map + field-by-field audit (validated, repairable)
   └─ lib/motor.js       deterministic writing of values
        │
        ▼
  populated document (.docx / .xlsx)
```

- Locally, `server.local.js` serves the static files and mounts the API endpoints at `http://localhost:3000`.
- On Vercel, `api/download.js` is the deployed serverless function (`api/auth.js` exists but is dormant); shared modules live in `lib/`.
- `GET /api/download?codigo=…` returns the blank template (a server API, not used by the frontend).
- The account flow (login/register with scrypt + JWT, `api/auth.js`, `lib/jwt.js`, `lib/usuarios.js`) is **dormant** in this stage.

### Frontend SPA

The UI is defined in `index.html` and styled with CSS custom properties in `css/styles.css`. It has three main tabs — **Estudiante**, **Empresa**, and **Práctica** — plus sub-forms for repeatable periods and rotations and modal dialogs for import previews, confirmation, and document generation.

`js/script.js` contains the client-side logic:

- **State and persistence** — in-memory `data = { estudiantes, empresas, practicas }`, synchronized with `localStorage`.
- **Validation** — the `REGLAS` schema drives form validation, edit-form population, stored record shape, and imported rows.
- **Derived academic data** — `cursoDeSemestre()` maps the practice semester to its course (Dual 1:1 mapping), and `semestreDePeriodo()` orders period rows from the practice dates. Duration in weeks and total rotation days are derived automatically.
- **Bulk import** — zero-dependency CSV and XLSX parsers (using `DecompressionStream` and `DOMParser`) match coordinator spreadsheet templates by normalized headers.
- **Document requests** — `armarDatosDocumento()` builds the `{ sesion, estudiante, empresa, practica }` payload matching `lib/esquema-datos.js`, `POST`s it to `/api/download`, and saves the returned file.

### Backend Document Pipeline

#### 1. API layer and template acquisition

`api/download.js` exposes `GET` (blank template) and `POST` (populated document) using Web `Request`/`Response` handlers. On `POST`, it validates `{ codigo, datos }`, injects the coordinator's personal data from `COORDINADOR_*` environment variables into `datos.sesion`, and runs the pipeline:

1. `lib/suiteve.js` authenticates against SuiteVE, locates the document by code, and downloads the template attachment. Lookup results and the session cookie are cached daily in `cache-attids.json`; downloaded bytes are validated before being treated as a document.
2. `lib/plantillas.js` stores each template version under `cache-plantillas/<attId>/` together with its `mapa.json`. Since SuiteVE assigns a unique `attId` per version, an existing folder avoids both network access and AI calls.
3. `lib/atajo-fo24.js` is a removable FO-24-specific shortcut that trims the AI input to the template sheets and relevant rows before mapping.

#### 2. OOXML structural extraction

`lib/extractor.js` unzips the OOXML package with `fflate` and extracts candidate fillable slots with deterministic IDs shared by the writer:

- In `.docx`: empty table cells, fill lines, content controls, placeholder markers, guide phrases, whitespace gaps, and inline prose underscores. It also extracts surrounding context (`anterior`/`siguiente`, cell neighbors, own-cell text) used to identify each field.
- In `.xlsx`: merged-range anchors, bordered cells, dropdown/data validations (including `x14:dataValidations` and named ranges), cell metadata, and column context.
- Institutional header/footer furniture, hidden sheets, and decorative margins are filtered out.

#### 3. AI semantic mapping and auditing

`lib/mapeo.js` generates the mapping between extracted slots and schema paths:

- The LLM sees only the schema (`lib/esquema-datos.js`: field names and descriptions) and candidate slots — never student values.
- The static prompt and schema travel in the `system` message for prefix caching; the response is validated against exact IDs, routes, and transformation names.
- `repararMapa` deterministically fixes recurring structural defects before sanity checks. Sanity checks reject over-mapping, and a field-by-field audit pass verifies entries against their real labels; auditing is fail-closed (an unverifiable map is never stored).
- Rate limits (HTTP 429) are retried once using the endpoint's declared wait time; HTTP 400 triggers configuration fallback across model response/thinking modes.
- `lib/mapas-base.js` contains frozen production maps (`MAPAS_BASE`, keyed by `attId`) for Vercel cold starts. New template versions are mapped at runtime and cached in `/tmp`.

#### 4. Document rendering and writing engine

`lib/motor.js` exposes `diligenciar(buffer, extension, mapa, datos)`:

- `DiligenciadorDocx` and `DiligenciadorXlsx` extend the `Diligenciador` facade and use `motor-docx.js`, `motor-xlsx.js`, and `motor-texto.js`.
- Writing is deterministic and preserves the original styles, borders, merged cells, and formulas.
- Supported behaviors include path resolution, date/currency/catalog transformations, conditional checkboxes (`casillaCondicional`), printed-option alternatives, dropdown selection, conditional `X` marking by column heading, and right-to-left inline prose slot replacement.

### API Contract

`POST /api/download` expects:

```json
{
  "codigo": "GDO02-02-FO-20",
  "datos": {
    "sesion": {},
    "estudiante": {},
    "empresa": {},
    "practica": {}
  }
}
```

- `codigo` is one of the seven supported form codes.
- `datos` follows the schema in [`lib/esquema-datos.js`](lib/esquema-datos.js). The backend fills `sesion.coordinadorDocumento`, `coordinadorMovil`, `coordinadorTelefonoInstitucional`, and `coordinadorCorreo` from environment variables before rendering.
- Success returns the generated binary file with `Content-Disposition`.
- Errors return JSON `{ "error": "…" }` with an appropriate status (`400` for invalid requests, `415` for unsupported template formats, `502` for upstream or mapping failures).
- `GET /api/download?codigo=…` returns the blank template.

## Object-Oriented Programming

OOP is applied selectively where it provides clear boundaries and extensibility: encapsulated state with serialized side effects in the SuiteVE integration, and a template-method class hierarchy with polymorphism for document formats. Stateless helpers remain plain functions.

### Encapsulation in `lib/suiteve.js`

The module defines two classes that hide their internal state and expose only controlled behavior through methods:

- **`CacheDiaria`** (daily cache): its file path and write queue are private class fields (`#ruta`, `#cola`), and its load/save/update logic lives in private methods (`#cargar`, `#guardar`, `#actualizar`). The only public surface is `entradaVigente()` and `registrar()`, so external code cannot bypass the serialized read-merge-write flow and corrupt the cache file. A single `CACHE_DIARIA` instance is shared per process so concurrent requests serialize their updates.
- **`ClienteSuiteVE`** (SuiteVE client): the token access URL, search URL, and cache reference are private fields (`#urlAccesoToken`, `#urlSearch`, `#cache`), and the login, search, HTML decoding, and download steps are private methods (`#iniciarSesion`, `#buscarDocumento`, `#decodificarHtml`, `#descargarArchivo`). Everything is exposed through the public `obtenerPlantilla()` method (plus the static `desdeEntorno()` factory that validates environment variables at request time).
- The module-level exported `obtenerPlantilla()` wraps object construction (`ClienteSuiteVE.desdeEntorno()`), so callers never need to know the class exists or instantiate it themselves.

### Abstraction, Inheritance, and Polymorphism in `lib/motor.js`

- **Abstraction**: the base class `Diligenciador` defines the common algorithm — `diligenciar()` resolves map entries against the data in the private `#prepararEscrituras()` method and then delegates the format-specific part to `escribir()`. The base implementation of `escribir()` is intentionally incomplete and throws if called directly (JavaScript has no abstract methods, so this acts as the template-method pattern). Callers only need to know `diligenciar()`, not how each format is written.
- **Inheritance**: `DiligenciadorDocx` and `DiligenciadorXlsx` both extend `Diligenciador`, inheriting `diligenciar()` and the shared path-resolution/transformation logic while providing their own concrete `escribir()` implementation for `.docx` and `.xlsx`.
- **Polymorphism**: the factory function `diligenciadorPara(extension)` returns an instance of either subclass based on the file extension (or throws a `415` error). The exported `diligenciar()` entry point always invokes `.diligenciar()` on the returned object without knowing which concrete class it received — each object responds to the same message with behavior specific to its format.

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

### Data Model Relationships

The `datos` object processed by the engine (contract defined in `lib/esquema-datos.js`) is organized into four groups: `sesion` (static coordinator/program data), `estudiante`, `empresa`, and `practica`. `practica` references the student and company by name and contains the nested `periodos` and `rotaciones` lists.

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

In browser storage, practices reference students and companies by `estudianteId`/`empresaId`; when the document payload is assembled, `practica.estudiante` and `practica.empresa` are plain text names (denormalized text references, not row IDs). This `datos` shape flows into the engine through the single public entry point `diligenciar(bufferPlantilla, extension, mapa, datos)`, which ties the `Diligenciador` hierarchy to the concrete data model above.

## Getting Started

### Requirements

- [Node.js](https://nodejs.org/) (24.16+)
-  [pnpm](https://pnpm.io/) (12.23+)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Create a `.env` file in the repository root (ignored by git; `.env.example` is the template). `pnpm dev` requires the file to exist — even an empty file lets Node start, but document generation needs the SuiteVE and coordinator values.

| Variable | Purpose | Required |
| --- | --- | --- |
| `URLACCESOTOKEN` | SuiteVE token access URL for session login | Yes |
| `URLSEARCH` | SuiteVE document search URL | Yes |
| `GEMINI_API_KEY` | API key for the OpenAI-compatible AI endpoint | Yes |
| `GEMINI_MODEL` | Model name (default: `gemini-3-flash-preview`) | No |
| `GEMINI_BASE_URL` | OpenAI-compatible endpoint URL (default: Gemini API) | No |
| `MAPEO_THINKING` | `0` disables thinking for any template; default uses the endpoint's setting (diagnostic escape hatch) | No |
| `MAPEO_RESPONSE_FORMAT` | `json_object` (default), `json_schema`, or `ninguno` | No |
| `MAPEO_AUDITORIA` | `0` disables post-map field-by-field auditing (default: enabled) | No |
| `COORDINADOR_DOCUMENTO`, `COORDINADOR_MOVIL`, `COORDINADOR_TELEFONO_INSTITUCIONAL`, `COORDINADOR_CORREO` | Coordinator personal data injected server-side into the `sesion` block; not exposed in the static frontend | Yes |
| `AUTH_SECRET` | JWT signing secret — only for the dormant auth flow | No |
| `USUARIO_SEMILLA` | `email:password` seed for the first account on a cold Vercel start (dormant auth) | No |

Do not commit `.env` or its values.

### 3. Start the local server

```bash
pnpm dev
```

Open <http://localhost:3000>.

> [!NOTE]
> You can open `index.html` directly in a browser (`file://`) to use the interface without a server. Document generation and downloads require the server (`pnpm dev`).

**Local artifacts** (all ignored by git):

- `cache-attids.json` — daily SuiteVE session/lookup cache
- `cache-plantillas/` — original templates and their `mapa.json` maps per version
- `data/usuarios.json` — dormant auth account store (scrypt hashes)
- `datos-prueba.json` — optional local dump shaped like `localStorage` for seeding the browser.

### Commands

| Command | Description |
| --- | --- |
| `pnpm install` | Install dependencies (`dedent`, `dotenv`, `fflate`) |
| `pnpm dev` | Start the local static + API server on port 3000 with watch mode |
| `pnpm start` | Imports `api/download.js` only; it is not a long-running local server |

## Deployment (Vercel)

- Each file in `api/` compiles as a separate Vercel function: `api/download.js` is active and `api/auth.js` is dormant. Shared modules live in `lib/` and are imported with `../lib/…`.
- Configure the same environment variables in the Vercel dashboard. `.env` and the SuiteVE session cookie are never deployed.
- `vercel.json` sets `framework: null` (static files served from the repository root) and `maxDuration: "max"` for `api/download.js`.
- The function filesystem is read-only except `/tmp`: `suiteve.js`, `plantillas.js`, and `usuarios.js` write their caches/state to `/tmp`, which is ephemeral per instance. Cold instances repeat SuiteVE session/download; warm instances reuse `/tmp`.
- `MAPAS_BASE` in `lib/mapas-base.js` supplies the production maps for known `attId`s so cold starts do not regenerate them with AI. **Seeds do not sync automatically**: after regenerating or manually curating a local map, update its entry in `lib/mapas-base.js` before deploying.
- Repository documentation and backend modules served as public static files contain no secrets; this is intentional.

## Repository Structure

```text
index.html          SPA: forms, tables, modals, repeatable groups
login.html          login page (dormant auth)
registro.html       registration page (dormant auth)
css/styles.css      design system and layout
js/script.js        state, validation, import, document payloads, UI logic
js/login.js         login page logic (dormant auth)
js/registro.js      registration page logic (dormant auth)
api/download.js     GET/POST /api/download (Vercel function)
api/auth.js         GET/POST /api/auth — accounts (dormant)
server.local.js     local development server (static + API on :3000)
lib/
  suiteve.js        SuiteVE client and daily cache
  plantillas.js     template/map cache per attId
  extractor.js      OOXML candidate extraction (docx/xlsx)
  mapeo.js          AI mapping, deterministic repairs, sanity checks, audit
  mapas-base.js     frozen production maps for Vercel
  motor.js          Diligenciador facade
  motor-docx.js     Word OOXML writing helpers
  motor-xlsx.js     Excel OOXML writing helpers
  motor-texto.js    paths, transformations, matching helpers
  esquema-datos.js  POST data contract, field descriptions, catalogs
  atajo-fo24.js     removable FO-24 candidate shortcut
  jwt.js            JWT helpers (dormant auth)
  usuarios.js       local user store (dormant auth)
labels.md           field definitions from the institutional forms
analisis-campos.md  field consolidation analysis and source of truth
AGENTS.md           detailed architecture invariants and maintenance guidance
vercel.json         Vercel deployment configuration
```

## Glossary

- **MAPAS_BASE:** frozen production field maps in `lib/mapas-base.js`, keyed by SuiteVE `attId`, for Vercel cold starts.
- **REGLAS:** client-side validation schema in `js/script.js` governing form validation, persistence, edit population, and imported rows.
- **SuiteVE:** institutional platform from which official template files are downloaded.
- **`attId`:** SuiteVE identifier for a specific template version; used as the `cache-plantillas/` folder key and `MAPAS_BASE` key.
- **`casillaCondicional`:** writing mechanism that marks a checkbox with `X` only when the printed option matches the data value (supports right, left, and column-heading labels).
- **`mapa.json` / field map:** list of `{ objetivo, ruta, transformacion }` entries linking an extracted document slot (`document:42`, `document:8#2`, `hoja0!B13:C13`) to a data path and transformation.
- **`mobiliario`:** institutional header/footer furniture and metadata filtered out during OOXML extraction.
- **`ranurasInline`:** inline prose slots (such as `___` fill lines) enumerated from paragraphs with positional identifiers (`#1`, `#2`, …).
- **`repararMapa`:** deterministic repair routine in `lib/mapeo.js` that fixes recurring structural mapping defects before sanity checks and auditing.

## Further Documentation

- [`AGENTS.md`](AGENTS.md) — detailed architecture, invariants, mapping rules, extractor/writer gotchas, and maintenance guidance (Spanish).
- [`analisis-campos.md`](analisis-campos.md) — source of truth for field consolidation and data rules (Spanish).
- [`labels.md`](labels.md) — field definitions and expected formats for the seven institutional forms (Spanish).
- [`lib/esquema-datos.js`](lib/esquema-datos.js) — machine-readable `datos` contract and catalog definitions.
