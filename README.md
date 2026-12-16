
# Gestión de Prácticas Académicas (FETT)

Prototipo de la **Facultad de Estudios Técnicos y Tecnológicos** para registrar y consultar **estudiantes, empresas y prácticas académicas**, y generar a partir de esos registros los **formatos institucionales diligenciados** (Word y Excel) que exige el proceso de prácticas.

> **Estado:** prototipo en desarrollo (WIP).

## Qué hace

- **SPA estática** en HTML/CSS/JS vanilla — sin frameworks ni proceso de build. Tres módulos (estudiantes, empresas y prácticas) con formularios, tablas, importación masiva desde `.xlsx`/`.csv` y generación de documentos. Las prácticas se relacionan con un estudiante y una empresa ya registrados, declaran sus **periodos de práctica** (hasta 4) y su **rotación por áreas**.
- **Persistencia exclusivamente local**: los datos viven en el `localStorage` del navegador (clave `gestionPracticasFETT`); no hay base de datos.
- **Sesión estática del coordinador** (etapa de entrega): los datos del programa (facultad, SNIES, modalidad, semestres, coordinadora) viajan con cada generación sin formularios ni login. El flujo de cuentas existe en el código (scrypt + JWT HS256) pero está **dormido**, listo para activarse después de la entrega.
- **Generación de documentos oficiales**: desde una práctica, la aplicación pide al servidor el formato diligenciado. El servidor descarga la plantilla oficial de **SuiteVE**, extrae sus espacios diligenciables, los mapea contra el esquema de datos **con IA —una vez por versión del formato—**, **audita el mapa campo a campo** y escribe los valores de forma 100 % determinista. El servidor registra los tiempos por fase y el navegador, el ciclo completo.
- **Privacidad por diseño**: los valores de los estudiantes nunca salen de la máquina; la IA solo ve nombres y descripciones de campos, jamás datos personales.

### Formatos institucionales soportados

| Código | Documento | Extensión |
| --- | --- | --- |
| `GDO02-02-FO-20` | Compromiso del tutor/instructor durante la práctica Dual | `.docx` |
| `GDO02-02-FO-37` | Carta de presentación de practicantes de la modalidad Dual | `.docx` |
| `GRI03-01-FO-22` | Supervisión de condiciones iniciales de seguridad y salud en la práctica — Dual | `.docx` |
| `GRI03-01-FO-23` | Acta de inicio para fase práctica — programa Dual | `.docx` |
| `GDO02-02-FO-24` | Informe de Seguimiento fase práctica | `.xlsx` |
| `GDO02-02-FO-29` | Plan de Formación en la Organización | `.xlsx` |
| `GDO02-02-FO-30` | Evaluación del Proyecto Empresarial | `.xlsx` |

## Arquitectura

Dos piezas independientes que se integran en un punto: `POST /api/download` con `{ codigo, datos }`, donde `datos = { sesion, estudiante, empresa, practica }`.

```text
constantes de sesión estática (js/script.js) ── bloque `sesion` de datos
        │
registros en localStorage (navegador)
        │
        │  POST /api/download  { codigo, datos }
        ▼
api/download.js
   ├─ lib/suiteve.js     sesión + búsqueda + descarga en SuiteVE (caché diaria)
   ├─ lib/plantillas.js  plantilla y mapa por versión (cache-plantillas/)
   ├─ lib/extractor.js   espacios diligenciables del documento (OOXML)
   ├─ lib/mapeo.js       mapa con IA + auditoría por campo (validado y reparable)
   └─ lib/motor.js       escritura determinista de los valores
        │
        ▼
  documento diligenciado (.docx / .xlsx)
```

- En **local**, `server.local.js` sirve los estáticos y el endpoint en `http://localhost:3000`.
- En **Vercel**, `api/download.js` es la función desplegada (`api/auth.js` existe pero está dormido); los módulos compartidos viven en `lib/`.
- `GET /api/download?codigo=…` entrega la plantilla en blanco (API del servidor, sin uso en el frontend).
- El flujo de cuentas (login/registro con scrypt + JWT, `api/auth.js`, `lib/jwt.js`, `lib/usuarios.js`) está **dormido** en esta etapa: sesión estática del coordinador.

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
| `MAPEO_THINKING` | `0` desactiva el thinking en cualquier plantilla (default: el del endpoint; veredicto del experimento en `AGENTS.md`) | No |
| `MAPEO_RESPONSE_FORMAT` | `json_object` (default), `json_schema` o `ninguno` | No |
| `MAPEO_AUDITORIA` | `0` desactiva la auditoría por campo post-mapa (default: activa) | No |
| `COORDINADOR_DOCUMENTO`, `COORDINADOR_MOVIL`, `COORDINADOR_TELEFONO_INSTITUCIONAL`, `COORDINADOR_CORREO` | Datos personales de la coordinadora: el servidor los inyecta en el bloque `sesion` de cada descarga — el frontend estático ya no los lleva, así el repo no expone datos sensibles (16-dic) | Sí |
| `AUTH_SECRET` | Secreto de firma de JWT — solo para el auth (dormido en esta etapa) | No |
| `USUARIO_SEMILLA` | `email:contraseña` — primera cuenta en arranque frío de Vercel (auth dormido) | No |

### 3. Iniciar el servidor local

```bash
pnpm dev
```

Abre en el navegador:

```text
http://localhost:3000
```

> **Nota:** Si solo necesitas usar la interfaz web sin generar ni descargar documentos, puedes abrir `index.html` directamente en el navegador (`file://`). La generación de documentos requiere el servidor (`pnpm dev`).

**Artefactos locales** (ignorados por git): `cache-attids.json` — caché diaria de la sesión de SuiteVE; `cache-plantillas/` — plantillas originales y su mapa de diligenciamiento por versión; `data/usuarios.json` — cuentas locales del auth dormido (contraseñas con scrypt).

## Estructura del repositorio

```text
index.html          SPA: formularios, tablas, modales y grupos repetibles
login.html          página de inicio de sesión (auth dormido)
registro.html       página de creación de cuenta (auth dormido)
css/styles.css      sistema de diseño
js/script.js        lógica de la aplicación (validación, importación, descargas,
                    sesión estática del coordinador, grupos repetibles)
js/login.js         lógica de inicio de sesión (auth dormido)
js/registro.js      lógica de creación de cuenta (auth dormido)
api/download.js     endpoint GET/POST /api/download (función de Vercel)
api/auth.js         endpoint GET/POST /api/auth — cuentas (dormido)
server.local.js     servidor de desarrollo (estáticos + endpoints en :3000)
lib/                módulos del backend: suiteve, plantillas, extractor,
                    mapeo (IA + auditoría por campo), motor (escritura),
                    esquema-datos (contrato con bloque sesion),
                    mapas-base (semillas), jwt/usuarios (auth dormido)
                    y atajo-fo24
docs/               plantillas de referencia de los 7 formatos
data/               cuentas locales del auth dormido (ignorado por git)
cache-attids.json   caché diaria de SuiteVE (ignorada por git)
cache-plantillas/   plantillas + mapas por versión (ignorada por git)
vercel.json         configuración del despliegue
```
