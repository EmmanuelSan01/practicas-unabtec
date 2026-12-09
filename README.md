
# Gestión de Prácticas Académicas (FETT)

Prototipo de la **Facultad de Estudios Técnicos y Tecnológicos** para registrar y consultar **estudiantes, empresas y prácticas académicas**, y generar a partir de esos registros los **formatos institucionales diligenciados** (Word y Excel) que exige el proceso de prácticas.

> **Estado:** prototipo en desarrollo (WIP).

## Qué hace

- **SPA estática** en HTML/CSS/JS vanilla — sin frameworks ni proceso de build. Tres módulos (estudiantes, empresas y prácticas) con formularios, tablas, importación masiva desde `.xlsx`/`.csv` y generación de documentos. Las prácticas se relacionan con un estudiante y una empresa ya registrados.
- **Persistencia exclusivamente local**: todo vive en el `localStorage` del navegador (clave `gestionPracticasFETT`); no hay base de datos ni cuentas.
- **Generación de documentos oficiales**: desde una práctica, la aplicación pide al servidor el formato diligenciado. El servidor descarga la plantilla oficial de **SuiteVE**, extrae sus espacios diligenciables, los mapea contra el esquema de datos **con IA —una sola vez por versión del formato—** y escribe los valores de forma 100 % determinista.
- **Privacidad por diseño**: los valores de los estudiantes nunca salen de la máquina; la IA solo ve nombres y descripciones de campos, jamás datos personales.

### Formatos institucionales soportados

| Código | Documento | Extensión |
| --- | --- | --- |
| `GDO02-02-FO-37` | Carta de presentación de practicantes de la modalidad Dual | `.docx` |
| `GRI03-01-FO-02` | Acta de Inicio de Práctica Profesional | `.docx` |
| `GRI03-01-FO-22` | Supervisión de condiciones iniciales de seguridad y salud en la práctica — Dual | `.docx` |
| `GDO02-02-FO-29` | Plan de Formación en la Organización | `.xlsx` |
| `GDO02-02-FO-24` | Informe de Seguimiento fase práctica | `.xlsx` |

## Arquitectura

Dos piezas independientes que se integran en un único punto: `POST /api/download`.

```text
registros en localStorage (navegador)
        │
        │  POST /api/download  { codigo, datos }
        ▼
api/download.js
   ├─ lib/suiteve.js      sesión + búsqueda + descarga en SuiteVE (caché diaria)
   ├─ lib/plantillas.js   plantilla y mapa por versión (cache-plantillas/)
   ├─ lib/extractor.js    espacios diligenciables del documento (OOXML)
   ├─ lib/mapeo.js        mapa con IA, una vez por versión (validado y reparable)
   └─ lib/motor.js        escritura determinista de los valores
        │
        ▼
  documento diligenciado (.docx / .xlsx)
```

- En **local**, `server.local.js` sirve los estáticos y el endpoint en `http://localhost:3000`.
- En **Vercel**, `api/download.js` es la única función desplegada; los módulos compartidos viven en `lib/`.
- `GET /api/download?codigo=…` entrega la plantilla en blanco (API del servidor, sin uso en el frontend).

## Ejecución en local

### Requisitos

- [Node.js](https://nodejs.org/) 20.6 o superior (el script de desarrollo usa `--watch` y `--env-file`)
- [pnpm](https://pnpm.io/) (`pnpm@12.23.0`)

### 1. Instalar dependencias

```bash
pnpm install
```

### 2. Configurar variables de entorno

Crea un archivo `.env` en la raíz del proyecto (queda ignorado por git):

| Variable | Para qué | Obligatoria |
| --- | --- | --- |
| `URLACCESOTOKEN` | Enlace de acceso con token para iniciar sesión en SuiteVE | Sí |
| `URLSEARCH` | URL del buscador de documentos de SuiteVE | Sí |
| `GEMINI_API_KEY` | Llave del endpoint de IA (compatible con la API de OpenAI) | Sí |
| `GEMINI_MODEL` | Modelo a usar (default `gemini-3-flash-preview`) | No |
| `GEMINI_BASE_URL` | Endpoint alternativo (default: Gemini de Google) | No |
| `MAPEO_THINKING` | `0` desactiva el thinking solo en plantillas `.xlsx` | No |
| `MAPEO_RESPONSE_FORMAT` | `json_object` (default), `json_schema` o `ninguno` | No |

### 3. Iniciar el servidor local

```bash
pnpm dev
```

Abre en el navegador:

```text
http://localhost:3000
```

> **Nota:** Si solo necesitas usar la interfaz web sin generar ni descargar documentos, puedes abrir `index.html` directamente en el navegador (`file://`).

**Artefactos locales** (ignorados por git): `cache-attids.json` — caché diaria de la sesión de SuiteVE; `cache-plantillas/` — plantillas originales y su mapa de diligenciamiento por versión.

## Estructura del repositorio

```text
index.html          SPA: formularios, tablas y modales
css/styles.css      sistema de diseño
js/script.js        lógica de la aplicación (validación, importación, descargas)
api/download.js     endpoint GET/POST /api/download (única función de Vercel)
server.local.js     servidor de desarrollo (estáticos + endpoint en :3000)
lib/                módulos del backend: suiteve, plantillas, extractor,
                    mapeo (IA + validaciones), motor (escritura),
                    esquema-datos, mapas-base (semillas) y atajo-fo24
cache-attids.json   caché diaria de SuiteVE (ignorada por git)
cache-plantillas/   plantillas + mapas por versión (ignorada por git)
vercel.json         configuración del despliegue
```
