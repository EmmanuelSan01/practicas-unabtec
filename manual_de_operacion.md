# Manual de Operación — Sistema de Gestión de Prácticas Académicas UNAB Tec

Este manual describe los requisitos técnicos y los procedimientos operativos para la instalación, el despliegue y el respaldo del **Sistema de Gestión de Prácticas Académicas y Automatización Documental** de la *Facultad de Estudios Técnicos y Tecnológicos*. Para la descripción de la arquitectura, el alcance funcional y el modelo de datos, consulta [informe_tecnico.md](informe_tecnico.md).

---

## 1. Requisitos del equipo

Los requisitos siguientes aplican a las dos partes del sistema: la aplicación web estática (**Frontend SPA**) y el motor de documentación (**Backend**) en Node.js.

### 1.1 Requisitos de Software
* **Node.js `24.16+`**: requerido para ejecutar el servidor local (`server.local.js`) y las funciones del backend. Debe soportar `--watch` (usado por `pnpm dev`) y las APIs nativas de `fetch`, `Request`/`Response` y `fs/promises`.
* **Gestor de paquetes `pnpm` `12.23+`**: la versión queda fijada en `package.json` con `"packageManager": "pnpm@12.23.0"` y bloqueada mediante `pnpm-lock.yaml`.
* **Navegador Web Moderno**: últimas **2 versiones estables** de Google Chrome, Microsoft Edge o Firefox (escritorio), compatibles con HTML5, CSS3 (Grid, Flexbox, variables CSS), `localStorage`, `fetch`, `DOMParser` y `DecompressionStream('deflate-raw')`. El diseño está optimizado para resoluciones de **1280×720 a 1920×1080**.
* **Dependencias de ejecución** (instaladas automáticamente con `pnpm install`):
  * `dedent` (`^1.7.2`) — Formateo de cadenas de texto y *prompts*.
  * `dotenv` (`^18.0.10`) — Carga de variables de entorno en ejecución local.
  * `fflate` (`^0.8.2`) — Compresión y descompresión de archivos OOXML (`.docx` y `.xlsx`).

### 1.2 Requisitos de Hardware y Sistema Operativo
* **Sistema operativo:** Windows 10/11 de 64 bits, macOS 12+ o Linux x86_64 con glibc moderno.
* **Procesador y memoria:** CPU de 2 núcleos a 2 GHz o superior; **4 GB de RAM mínimo** (8 GB recomendados para procesar lotes grandes de `.xlsx` o mapeos con IA).
* **Disco:** **500 MB libres como mínimo** para dependencias, caché de plantillas y archivos temporales (más espacio para los documentos descargados).
* **Pantalla:** resolución mínima **1280×720**; recomendada **1920×1080**.
* **Puerto local:** el puerto `3000` debe estar libre para `pnpm dev`.
* **Conectividad:** salida a internet para SuiteVE y la API de LLM (ver 1.3).

### 1.3 Requisitos de Red y Servicios Externos
* **Acceso a SuiteVE**: Conectividad hacia los *endpoints* institucionales configurados para la obtención de sesiones (`JSESSIONID`), búsqueda de códigos y descarga de plantillas oficiales.
* **Acceso a API de LLM compatible con OpenAI (Gemini)**: Necesario si se requiere generar mapas semánticos en tiempo de ejecución para nuevas versiones de plantillas que no existan en `lib/mapas-base.js`. Por defecto apunta a `https://generativelanguage.googleapis.com/v1beta/openai/`.

---

## 2. Procedimiento de instalación (Entorno Local)

El entorno local utiliza `server.local.js` en el puerto `3000`, el cual adapta las peticiones HTTP nativas al formato *Web-API* (`Request`/`Response`) para emular el comportamiento *serverless* de Vercel sin duplicar lógica.

### Paso 1: Obtener el código fuente e instalar dependencias
Clone el repositorio en el equipo local y ejecute la instalación de dependencias usando `pnpm`:

```bash
git clone https://github.com/EmmanuelSan01/practicas-unabtec.git
cd practicas-unabtec
pnpm install
```

### Paso 2: Configurar las variables de entorno
Copie el archivo de plantilla `.env.example` para crear su archivo local `.env`:

```bash
cp .env.example .env
```

Edite el archivo `.env` y complete los cuatro grupos de variables requeridas:

1. **Integración con SuiteVE**:
   * `URLACCESOTOKEN`: *Endpoint* de autenticación para obtener el token/cookie de sesión en SuiteVE.
   * `URLSEARCH`: *Endpoint* de búsqueda para consultar registros y documentos institucionales.
2. **API de Gemini (compatible con OpenAI)**:
   * `GEMINI_API_KEY`: Llave de acceso a la API del modelo.
   * `GEMINI_MODEL`: Identificador del modelo (por defecto `gemini-3-flash-preview`).
   * `GEMINI_BASE_URL`: URL base de la pasarela compatible con OpenAI.
3. **Banderas de mapeo y auditoría IA**:
   * `MAPEO_THINKING`: `0` desactiva el razonamiento (thinking) para cualquier plantilla; por defecto usa la configuración del endpoint.
   * `MAPEO_RESPONSE_FORMAT`: acepta `json_object` (por defecto), `json_schema` o `ninguno`.
   * `MAPEO_AUDITORIA`: `0` desactiva la auditoría secundaria campo por campo; por defecto está habilitada.
4. **Metadatos del Coordinador (inyectados en el servidor)**:
   * `COORDINADOR_NOMBRE`: Nombre completo de la coordinadora.
   * `COORDINADOR_DOCUMENTO`: Número de identificación del coordinador.
   * `COORDINADOR_MOVIL`: Número de teléfono móvil del coordinador.
   * `COORDINADOR_TELEFONO_INSTITUCIONAL`: Teléfono o extensión institucional.
   * `COORDINADOR_CORREO`: Correo electrónico institucional oficial.

### Paso 3: Iniciar el servidor de desarrollo
Ejecute el script de desarrollo definido en `package.json`:

```bash
pnpm dev
```

Este comando inicia `server.local.js` escuchando en `http://localhost:3000`, cargando automáticamente el archivo `.env` mediante `dotenv` y habilitando la recarga automática ante cambios (`node --watch`). La aplicación también puede abrirse directamente por `file://` para gestión local de datos, aunque las descargas de documentos requieren el servidor.

---

## 3. Procedimiento de despliegue (Vercel Serverless)

El sistema está diseñado para desplegarse en **Vercel** como una SPA estática acompañada de funciones *serverless* (`api/download.js`).

### Paso 1: Verificar la configuración de despliegue (`vercel.json`)
Asegúrese de que el archivo `vercel.json` en la raíz del proyecto contenga la configuración que:
* Establece el framework como `null` (arquitectura sin proceso de *build*).
* Configura la función principal `api/download.js` con duración máxima extendida (`maxDuration: "max"`). Esto es crítico para completar sin *timeouts* la descarga de plantillas desde SuiteVE, la extracción OOXML, el mapeo con IA y la generación de documentos.

### Paso 2: Configurar variables de entorno en Vercel
En el panel del proyecto en Vercel (*Settings → Environment Variables*), registre exactamente las mismas variables definidas en `.env.example` (las cuatro categorías: SuiteVE, Gemini, Banderas de Mapeo y Metadatos del Coordinador), al menos para los entornos Production y Preview.

> [!CAUTION]
> Las variables de entorno contienen credenciales de SuiteVE, la llave de la API de IA y datos personales del coordinador (`COORDINADOR_*`). Mantenlas únicamente en el panel de Vercel y nunca las incluyas en el repositorio ni en archivos del frontend.

### Paso 3: Desplegar el proyecto
Vincule el repositorio de GitHub a Vercel (o utilice la CLI de Vercel) para publicar la rama principal. Al no requerir compilación (*zero-build*), Vercel servirá `index.html`, `css/` y `js/` como activos estáticos y compilará los archivos dentro de `api/` como funciones *serverless*.

### Paso 4: Comportamiento de caché y mapas base en producción
* Los archivos generados en tiempo de ejecución en Vercel se almacenan en el sistema de archivos efímero `/tmp` (`/tmp/cache-attids.json` y `/tmp/cache-plantillas/<attId>/`), que se reinicia en cada arranque en frío (*cold start*).
* Los mapas semilla de `lib/mapas-base.js` cubren los siete formatos oficiales y evitan depender de la latencia de la IA en arranques en frío (ver `informe_tecnico.md`, RNF-01 y RF-07).
* Si SuiteVE publica una nueva versión de una plantilla cuyo `attId` no esté en los mapas semilla, el backend ejecutará automáticamente el mapeo con IA y lo almacenará temporalmente en `/tmp`.

### Paso 5: Lista de verificación posterior al despliegue

Ejecute esta lista después de cada despliegue a Vercel; si algún punto falla, revise los logs de la función y considere volver al despliegue anterior:

- [ ] Las variables de entorno (`URLACCESOTOKEN`, `URLSEARCH`, `GEMINI_*`, `MAPEO_*`, `COORDINADOR_*`) están cargadas en Production/Preview y no existen credenciales en el repositorio.
- [ ] `GET /` responde `200` y muestra la SPA con las pestañas **Estudiante**, **Empresa** y **Práctica**; la consola del navegador no tiene errores.
- [ ] `GET /api/download?codigo=GDO02-02-FO-20` responde `200` con `Content-Type` de Word, `Content-Disposition` con nombre de archivo y bytes que inician con `PK` (OOXML).
- [ ] `GET /api/download` sin `codigo` responde `400` JSON; un código inexistente responde `502` JSON (nunca una página HTML).
- [ ] Un `POST /api/download` con `{codigo, datos}` de prueba responde un `.docx`/`.xlsx` válido; los logs muestran `[tiempos]` con las fases `plantilla`, `estructura`, `mapa`, `motor` y `total`.
- [ ] Un código cuyo `attId` esté en `lib/mapas-base.js` se genera sin llamadas al LLM; una versión nueva dispara el mapeo con IA y, si la auditoría falla, responde `502` sin guardar mapa parcial.
- [ ] Se probó al menos un formato Word y uno Excel (idealmente los 7) abriendo el archivo descargado sin errores de formato.
- [ ] El tamaño de la función y los logs no muestran timeout ni errores no capturados; el `maxDuration: "max"` de `api/download.js` sigue activo.
- [ ] Si cambió el dominio/origen del despliegue, se exportó el respaldo de `localStorage` del origen anterior antes de migrar (los datos del navegador no viajan entre orígenes).

---

## 4. Procedimiento de respaldo

El sistema no utiliza una base de datos centralizada: los registros operativos viven en el `localStorage` del navegador (ver `informe_tecnico.md` §3.1) y los demás recursos se respaldan desde el repositorio y la caché local. El respaldo se divide en dos frentes:

### 4.1 Respaldo de datos operativos (Navegador / `localStorage`)
Todos los registros creados por el usuario (**estudiantes**, **empresas** y **prácticas**, incluyendo sus `periodos[]` y `rotaciones[]`) se almacenan exclusivamente en el navegador bajo la clave de `localStorage`:

* **Clave maestra:** `gestionPracticasFETT`

**Frecuencia y retención recomendadas:**
* Respaldar **después de cada carga masiva, cierre de cohorte o grupo de cambios importante** y, como mínimo, **una vez por semana** si se usa de forma continua.
* Conservar **al menos las 3 últimas copias** fechadas (por ejemplo, `respaldo-practicas-2026-12-30.json`) en un lugar externo al perfil del navegador (OneDrive institucional, memoria cifrada o gestor de contraseñas).
* Hacer un respaldo extra **antes** de borrar datos de navegación, cambiar de computador o cambiar el dominio del despliegue.
* Probar periódicamente la restauración de una copia en un navegador limpio para confirmar que el JSON es válido.

**Procedimiento manual de respaldo desde el navegador:**
1. Abra la aplicación en el navegador y presione `F12` (o clic derecho → *Inspeccionar*) para abrir las Herramientas de Desarrollador.
2. Vaya a la pestaña **Consola** (*Console*).
3. Ejecute el siguiente comando para copiar el contenido JSON completo al portapapeles (en Chrome/Edge/Firefox; en otros navegadores use `console.log(localStorage.getItem('gestionPracticasFETT'))` y copie la salida):
   ```javascript
   copy(localStorage.getItem('gestionPracticasFETT'));
   ```
4. Pegue el resultado en un archivo de texto con formato JSON (por ejemplo, `respaldo-practicas-YYYY-MM-DD.json`) y guárdelo en una ubicación segura.

**Procedimiento de restauración:**

*Opción recomendada — sin escribir código (evita problemas de comillas y saltos de línea):*
1. Abra las Herramientas de Desarrollador (`F12`) → pestaña **Application** (*Aplicación*) → **Local Storage**.
2. Seleccione la URL de la aplicación y la clave `gestionPracticasFETT`.
3. Reemplace el valor por el JSON completo del archivo respaldado (puede pegarlo directamente en el editor de la entrada).
4. Recargue la página (`F5` o `Ctrl/Cmd + R`).

*Alternativa desde la consola:* pegue el JSON crudo como objeto JavaScript, **sin envolverlo en comillas simples ni dobles**:
```javascript
localStorage.setItem(
  'gestionPracticasFETT',
  JSON.stringify( <PEGAR_AQUI_EL_JSON_CRUDO> )
);
location.reload();
```
Reemplace `<PEGAR_AQUI_EL_JSON_CRUDO>` por el contenido del archivo tal cual (por ejemplo, `{"estudiantes": [...], "empresas": [...], "practicas": [...]}`). No use `localStorage.setItem('gestionPracticasFETT', '<JSON>')`: los saltos de línea o comillas del JSON rompen la cadena. Después de restaurar, verifique que la tabla muestre los registros esperados y que el JSON no haya quedado corrupto (si hay error de sintaxis, repita la restauración desde DevTools → Application).

### 4.2 Respaldo de plantillas, mapas base y configuración
Para garantizar la continuidad operativa del motor de generación documental, se recomienda mantener respaldo versionado (vía Git) de los siguientes elementos, **en cada cambio de plantilla/mapa/código y como mínimo mensualmente**:

* **Plantillas institucionales de referencia**: los siete formatos oficiales (`.docx` y `.xlsx`); su catálogo está en `manual_de_usuario.md` §3 y el resultado de su automatización en `informe_tecnico.md` §4.2. En el entorno local las plantillas limpias descargadas se guardan en `cache-plantillas/<attId>/plantilla.*`; el repositorio ya no incluye una carpeta `docs/` con copias de referencia.
* **Mapas de producción congelados (`lib/mapas-base.js`)**: Respaldo crítico de los mapeos semánticos validados para arranques en frío.
* **Caché local (opcional en entorno local)**: Si desea conservar la caché de plantillas y los mapas generados localmente antes de integrarlos a `lib/mapas-base.js`, respalde la carpeta `cache-plantillas/` y el archivo `cache-attids.json`.
* **Variables de entorno (`.env`)**: Mantenga una copia segura fuera del repositorio (por ejemplo, en un gestor de contraseñas o bóveda institucional) con las credenciales de SuiteVE, `GEMINI_API_KEY` y los datos `COORDINADOR_*`. Rote las credenciales si sospecha exposición y actualice también las variables en Vercel.
