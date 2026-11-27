# AGENTS.md

Prototipo de la aplicación de gestión de prácticas académicas (Facultad de Estudios Técnicos y Tecnológicos). Dos piezas independientes:

- **Frontend SPA estático**: `index.html` + `css/styles.css` + `js/script.js`. HTML/CSS/JS vanilla, sin frameworks ni build; persistencia exclusivamente en `localStorage` (clave `gestionPracticasFETT`). El frontend no consume el servidor ni servicios externos (restricción del proyecto).
- **Servidor local Node** (WIP, para descargar formatos institucionales desde SuiteVE): `server.local.js` + `api/download.js`.

## Comandos

- Frontend: abrir `index.html` directamente en el navegador (funciona por `file://`; el script usa `defer` y NO módulos ES precisamente por eso).
- Servidor: `pnpm dev` → http://localhost:3000 (estáticos + endpoint `/api/download`). `pnpm start` hoy es un no-op: `api/download.js` solo exporta `descargarDocumentoSuiteVE(...)`, no la invoca.
- No existe lint, test ni build.
- **En este entorno WSL no hay `node` ni `pnpm`** (aunque el repo los use): el servidor solo se puede ejecutar desde Windows, y el JS no se puede verificar con `node --check`. Revisa el código manualmente y prueba en el navegador.
- `"type": "module"` en `package.json` aplica solo a los archivos de Node; el `<script>` del navegador NO debe convertirse a módulo (rompería `file://`).

## Entorno

- El repo vive en un montaje de Windows (`/mnt/c/...`); los archivos están en CRLF y git no tiene configurado `autocrlf`, así que `git diff` suele mostrar archivos completos por puros finales de línea. Antes de asumir cambios semánticos, compruébalo; prefiere ediciones puntuales sobre reescrituras completas.
- `.env` (ignorado por git) define `URLACCESOTOKEN` y `URLSEARCH` para SuiteVE. Nunca imprimas sus valores ni los confirmes en git.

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

## Fuente de verdad de los campos

- `labels.md` define los campos de los formatos institucionales; `analisis-campos.md` documenta la consolidación y las exclusiones. No inventes campos.
- Excluidos por diseño (llegarán de una futura sesión del coordinador): datos del coordinador, de la universidad y del programa académico — incluidos «Programa académico» bajo datos del estudiante, «Modalidad» y «Cantidad de prácticas». No los agregues a los formularios ni al localStorage.
