# AGENTS.md

Prototipo de la aplicación de gestión de prácticas académicas (Facultad de Estudios Técnicos y Tecnológicos). Dos piezas independientes:

- **Frontend SPA estático**: `index.html` + `css/styles.css` + `js/script.js`. HTML/CSS/JS vanilla, sin frameworks ni build; la persistencia de datos es exclusivamente en `localStorage` (clave `gestionPracticasFETT`). La única llamada al servidor es la descarga de documentos (`GET /api/download` en blanco; `POST /api/download` diligenciado, cableado del frontend pendiente).
- **Servidor local Node** (WIP, para descargar y diligenciar formatos institucionales desde SuiteVE): `server.local.js` + `api/` con módulos desacoplados: `download.js` (handlers `GET`/`POST`), `suiteve.js` (cliente SuiteVE + caché diaria), `plantillas.js` (caché por versión en `cache-plantillas/`), `extractor.js` (walker OOXML compartido), `mapeo.js` (mapas con IA) y `motor.js` (escritura en el documento).

## Comandos

- Frontend: abrir `index.html` directamente en el navegador (funciona por `file://`; el script usa `defer` y NO módulos ES precisamente por eso).
- Servidor: `pnpm install` (usa `dotenv` y `fflate`) y `pnpm dev` → http://localhost:3000 (estáticos + endpoint `/api/download`). `pnpm start` sigue siendo un no-op: `api/download.js` solo define los manejadores `GET`/`POST`, sin efectos al importarlo.
- No existe lint, test ni build.
- **En este entorno WSL no hay `node` ni `pnpm`** (aunque el repo los use): el servidor solo se puede ejecutar desde Windows, y el JS no se puede verificar con `node --check`. Revisa el código manualmente y prueba en el navegador.
- `"type": "module"` en `package.json` aplica solo a los archivos de Node; el `<script>` del navegador NO debe convertirse a módulo (rompería `file://`).

## Entorno

- El repo vive en un montaje de Windows (`/mnt/c/...`); los archivos están en CRLF y git no tiene configurado `autocrlf`, así que `git diff` suele mostrar archivos completos por puros finales de línea. Antes de asumir cambios semánticos, compruébalo; prefiere ediciones puntuales sobre reescrituras completas.
- `.env` (ignorado por git) define `URLACCESOTOKEN` y `URLSEARCH` para SuiteVE, y `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`) y `GEMINI_BASE_URL` (default `https://generativelanguage.googleapis.com/v1beta/openai/`) para generar mapas con Google AI Studio vía API compatible con OpenAI. Nunca imprimas sus valores ni los confirmes en git.
- `cache-attids.json` (raíz, ignorado por git) es la caché diaria del servidor: guarda `attId`, nombre del archivo y la cookie `jsession` de la sesión que hizo la búsqueda, para descargar el resto del día sin repetir sesión ni búsqueda. Si la sesión caduca o SuiteVE responde HTML, `respuestaEsDocumento` (valida los bytes, no el Content-Type: SuiteVE etiqueta descargas reales como text/html) desencadena el proceso completo automáticamente; nunca entrega una página HTML como si fuera el documento.
- `cache-plantillas/` (ignorada por git) es la caché persistente por versión: `cache-plantillas/<attId>/` guarda la plantilla original limpia y su `mapa.json` con las entradas `{ objetivo, ruta, transformacion }`. Como SuiteVE asigna un `attId` único por versión, la IA solo se consulta una vez por `attId` nuevo; mientras el `attId` no cambie, todo se sirve desde disco, sin red ni tokens. Un mapa incorrecto se corrige editando `mapa.json` a mano o borrando la carpeta para regenerarlo.
- `api/esquema-datos.js` es el contrato del `POST`: `datos = { estudiante, empresa, practica }` con los campos descritos una por una. La IA **solo** ve ese esquema (nombres y descripciones de campos): los valores reales de los estudiantes jamás salen de la máquina, el diligenciamiento es 100 % local y determinista vía `mapa.json`.
- Los ids de objetivo del mapa son los del extractor: `document:42`/`header1:7` (índice de párrafo en Word), `document:8#2` (el patrón #2 dentro de ese párrafo, cuando hay varios) y `hoja0!B4` (celda en Excel). Extractor y motor comparten `enumerarParrafos`/`listarHojas`, así el índice que ve la IA es exactamente donde escribe el motor.
- Los `.docx` de la UNAB usan tres clases de ranura: celdas vacías junto a la etiqueta, líneas de relleno (`____`) y **marcadores de relleno** — controles de contenido de Word («Haga clic o pulse aquí para escribir texto.», «Elija un elemento.»), cadenas de `XXXX`, tokens «DD de MMMM de AAAA» y frases guía («Nombre del estudiante», «número de semanas semanas»). `PATRONES_MARCADOR` en `extractor.js` es la lista curada de esos patrones (salida de diagnosticar las plantillas reales): si un formato nuevo trae un marcador que no se llena, añádelo ahí — el motor sustituye el `patron` exacto y conserva el resto de la frase. Los párrafos vacíos del cuerpo solo son candidatos tras una etiqueta corta (no tras frases con puntuación ni en series de vacíos: eso es espaciado), y las celdas vacías de una fila que ya tiene marcador tampoco se ofrecen.
- La URL canónica de descarga de SuiteVE es `<base>/base/attachment?soa=1&attId=<attId>`, deducida de `URLSEARCH` (misma carpeta de servicios `/base/`). Está definida en la función `xComment_ViewFile` de `/suiteve/client/Comment.js` — un JS estático y público del propio SuiteVE, consúltalo ante cualquier duda sobre cómo el cliente invoca sus servicios. El patrón original `URLSEARCH + attId` era incorrecto (apuntaba al buscador con un identificador de contexto `hxr`).
- `debug/` (ignorada por git) conserva los volcados de la fase de diagnóstico de SuiteVE (`<código>-descarga-fallida.txt`, `<código>-resultados-busqueda.html`, `suiteve-login.html`); el servidor ya no genera volcados: si la descarga falla, revisa primero los viejos y luego `Comment.js` antes de teorizar.

## Reglas de colaboración

- El usuario es el único autorizado para hacer commits. Nunca ejecutes `git commit` ni `git push`; deja los cambios en el árbol de trabajo.
- Antes de modificar código, revisa `git log --oneline` y `git status`: el usuario edita el código entre sesiones y sus cambios mandan sobre lo que recuerdes de sesiones anteriores.

## Arquitectura del frontend (js/script.js)

- `data = { estudiantes, empresas, practicas }` es el espejo en memoria de localStorage; toda lectura/escritura pasa por la capa de almacenamiento (`cargarDatos`, `guardarDatos`, `agregarRegistro`, `actualizarRegistro`, `eliminarRegistro`).
- **`REGLAS` es el esquema por entidad y controla tres cosas a la vez**: validación, llenado del formulario al editar (`poblarFormulario` itera sus claves) y forma del registro guardado. Un control sin entrada en `REGLAS` no se lee, ni valida, ni guarda. Para agregar un campo: control con `name` en el HTML + entrada en `REGLAS` +, si debe verse, columna en la `fila*` de la tabla o campo en `DETALLES`.
- El orden de las claves de `REGLAS` es el orden de foco del primer error.
- Los campos no triviales requieren cableado en varios puntos: `diasTrabajo` (checklist) se trata en `validarFormulario`, `validacionesAdicionales`, `marcarError`, `limpiarErrores`/`configurarLimpiezaDeErrores`, `poblarFormulario` y `DETALLES`/`formatearCampo`; las horas sueltas (`mananaInicio`…`tardeFin`) se consolidan en `jornadaManana`/`jornadaTarde`; `duracionSemanas` es readonly y se calcula desde las fechas; las relaciones se escriben como texto (`estudiante`, `empresa`) y se resuelven a `estudianteId`/`empresaId` en `validacionesAdicionales`.
- Nomenclatura de ids: `SINGULAR` por entidad para `form-${singular}`, `titulo-form-`, `submit-`, `cancelar-`, `limpiar-`; plural para `tbody-${entidad}` y `badge-${entidad}`; inputs con prefijo `est-`, `emp-`, `pra-`.
- Las prácticas solo guardan FKs (`estudianteId`, `empresaId`): nunca dupliques datos del estudiante o de la empresa en el registro. Eliminar un estudiante/empresa con prácticas asociadas está bloqueado (`practicasAsociadas` + modal de error).
- Convención de marcado del usuario para los datalists: el input va DENTRO del `<label>` y sin `for` (EPS, ARL, estudiante, empresa). Consérvala en campos similares nuevos.
- Los registros antiguos de localStorage pueden no tener campos nuevos: el render debe tolerar claves ausentes (`formatearCampo` devuelve «—»).
- Mantén sincronizados los asteriscos de obligatorio del HTML (`.obligatorio`) con `requerido: true` en `REGLAS` (ya llegaron a desincronizarse).
- «Generar documentos» (solo filas de práctica): botón de icono → modal con el catálogo `DOCUMENTOS` (espejo de la sección 1 de `analisis-campos.md`, incluidas las extensiones) → `GET /api/download?codigo=…` → guardado vía blob. El servidor ya expone además `POST /api/download` con `{ codigo, datos }` (datos anidados por entidad según `api/esquema-datos.js`) que devuelve el formato diligenciado; el cableado del modal a ese POST es el siguiente hito pendiente. Al añadir o cambiar un documento, actualiza la tabla en `analisis-campos.md` y el catálogo `DOCUMENTOS` (y su ícono en `iconoExtension` si la extensión es nueva).

## Fuente de verdad de los campos

- `labels.md` define los campos de los formatos institucionales; `analisis-campos.md` documenta la consolidación y las exclusiones. No inventes campos.
- Excluidos por diseño (llegarán de una futura sesión del coordinador): datos del coordinador, de la universidad y del programa académico — incluidos «Programa académico» bajo datos del estudiante, «Modalidad» y «Cantidad de prácticas». No los agregues a los formularios ni al localStorage.
