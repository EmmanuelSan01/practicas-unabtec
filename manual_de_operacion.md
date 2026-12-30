# Manual de Operación — Sistema de Gestión de Prácticas Académicas UNAB Tec

Este manual describe los requisitos técnicos y los procedimientos operativos para la instalación, el despliegue y el respaldo del **Sistema de Gestión de Prácticas Académicas y Automatización Documental** de la *Facultad de Estudios Técnicos y Tecnológicos*. Para la descripción de la arquitectura, el alcance funcional y el modelo de datos, consulta `informe_tecnico.md`.

---

## 1. Requisitos del equipo

Los requisitos siguientes aplican a las dos partes del sistema: la aplicación web estática (**Frontend SPA**) y el motor de documentación (**Backend**) en Node.js.

### 1.1 Requisitos de Software
* **Node.js**: Requerido para ejecutar el servidor local (`server.local.js`) y las funciones del backend. Debe soportar banderas nativas como `--watch` y `--env-file`.
* **Gestor de paquetes `pnpm`**: Versión `12.23.0` (especificada en `package.json` y bloqueada mediante `pnpm-lock.yaml`).
* **Navegador Web Moderno**: Compatible con HTML5, CSS3 (Grid, Flexbox, variables CSS), `localStorage` y API `Fetch`. El diseño está optimizado para resoluciones de escritorio de hasta `1920px`.
* **Dependencias de ejecución** (instaladas automáticamente con `pnpm`):
  * `dedent` (`^1.7.2`) — Formateo de cadenas de texto y *prompts*.
  * `dotenv` (`^18.0.10`) — Carga de variables de entorno en ejecución local.
  * `fflate` (`^0.8.2`) — Compresión y descompresión de archivos OOXML (`.docx` y `.xlsx`).

### 1.2 Requisitos de Red y Servicios Externos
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
   * `MAPEO_THINKING`: Controla el presupuesto de tokens de razonamiento.
   * `MAPEO_RESPONSE_FORMAT`: Controla el modo JSON estricto o validación de esquema.
   * `MAPEO_AUDITORIA`: Habilita o deshabilita la auditoría secundaria campo por campo (`true` por defecto).
4. **Metadatos del Coordinador (inyectados en el servidor)**:
   * `COORDINADOR_DOCUMENTO`: Número de identificación del coordinador.
   * `COORDINADOR_MOVIL`: Número de teléfono móvil del coordinador.
   * `COORDINADOR_TELEFONO_INSTITUCIONAL`: Teléfono o extensión institucional.
   * `COORDINADOR_CORREO`: Correo electrónico institucional oficial.

### Paso 3: Iniciar el servidor de desarrollo
Ejecute el script de desarrollo definido en `package.json`:

```bash
pnpm dev
```

Este comando inicia `server.local.js` escuchando en `http://localhost:3000`, cargando automáticamente el archivo `.env` y habilitando la recarga automática ante cambios.

---

## 3. Procedimiento de despliegue (Vercel Serverless)

El sistema está diseñado para desplegarse en **Vercel** como una SPA estática acompañada de funciones *serverless* (`api/download.js`).

### Paso 1: Verificar la configuración de despliegue (`vercel.json`)
Asegúrese de que el archivo `vercel.json` en la raíz del proyecto contenga la configuración que:
* Establece el framework como `null` (arquitectura sin proceso de *build*).
* Configura la función principal `api/download.js` con duración máxima extendida (`maxDuration: "max"`). Esto es crítico para completar sin *timeouts* la descarga de plantillas desde SuiteVE, la extracción OOXML, el mapeo con IA y la generación de documentos.

### Paso 2: Configurar variables de entorno en Vercel
En el panel del proyecto en Vercel (*Settings → Environment Variables*), registre exactamente las mismas variables definidas en `.env.example` (las cuatro categorías: SuiteVE, Gemini, Banderas de Mapeo y Metadatos del Coordinador).

> **Nota de seguridad:** Las variables de entorno contienen credenciales de SuiteVE, la llave de la API de IA y datos personales del coordinador (`COORDINADOR_*`). Mantenlas únicamente en el panel de Vercel y nunca las incluyas en el repositorio ni en archivos del frontend.

### Paso 3: Desplegar el proyecto
Vincule el repositorio de GitHub a Vercel (o utilice la CLI de Vercel) para publicar la rama principal. Al no requerir compilación (*zero-build*), Vercel servirá `index.html`, `css/` y `js/` como activos estáticos y compilará los archivos dentro de `api/` como funciones *serverless*.

### Paso 4: Comportamiento de caché y mapas base en producción
* Los archivos generados en tiempo de ejecución en Vercel se almacenan en el sistema de archivos efímero `/tmp` (`/tmp/cache-attids.json` y `/tmp/cache-plantillas/<attId>/`), que se reinicia en cada arranque en frío (*cold start*).
* Los mapas semilla de `lib/mapas-base.js` cubren los siete formatos oficiales y evitan depender de la latencia de la IA en arranques en frío (ver `informe_tecnico.md`, RNF-01 y RF-07).
* Si SuiteVE publica una nueva versión de una plantilla cuyo `attId` no esté en los mapas semilla, el backend ejecutará automáticamente el mapeo con IA y lo almacenará temporalmente en `/tmp`.

---

## 4. Procedimiento de respaldo

El sistema no utiliza una base de datos centralizada: los registros operativos viven en el `localStorage` del navegador (ver `informe_tecnico.md` §3.1) y los demás recursos se respaldan desde el repositorio y la caché local. El respaldo se divide en dos frentes:

### 4.1 Respaldo de datos operativos (Navegador / `localStorage`)
Todos los registros creados por el usuario (**estudiantes**, **empresas** y **prácticas**, incluyendo sus `periodos[]` y `rotaciones[]`) se almacenan exclusivamente en el navegador bajo la clave de `localStorage`:

* **Clave maestra:** `gestionPracticasFETT`

**Procedimiento manual de respaldo desde el navegador:**
1. Abra la aplicación en el navegador y presione `F12` (o clic derecho → *Inspeccionar*) para abrir las Herramientas de Desarrollador.
2. Vaya a la pestaña **Consola** (*Console*).
3. Ejecute el siguiente comando para copiar el contenido JSON completo al portapapeles (o imprimirlo para guardarlo):
   ```javascript
   copy(localStorage.getItem('gestionPracticasFETT'));
   ```
4. Pegue el resultado en un archivo de texto con formato JSON (por ejemplo, `respaldo-practicas-YYYY-MM-DD.json`) y guárdelo en una ubicación segura.

**Procedimiento de restauración:**
En la consola del navegador, reemplace el contenido por el JSON respaldado y recargue la página:
```javascript
localStorage.setItem('gestionPracticasFETT', '<PEGAR_CONTENIDO_JSON_AQUI>');
location.reload();
```

### 4.2 Respaldo de plantillas, mapas base y configuración
Para garantizar la continuidad operativa del motor de generación documental, se recomienda mantener respaldo versionado (vía Git) de los siguientes elementos:

* **Plantillas institucionales de referencia**: los siete formatos oficiales (`.docx` y `.xlsx`); su catálogo está en `manual_de_usuario.md` §3 y el resultado de su automatización en `informe_tecnico.md` §4.2. En el entorno local las plantillas limpias descargadas se guardan en `cache-plantillas/<attId>/plantilla.*`; el repositorio ya no incluye una carpeta `docs/` con copias de referencia.
* **Mapas de producción congelados (`lib/mapas-base.js`)**: Respaldo crítico de los mapeos semánticos validados para arranques en frío.
* **Caché local (opcional en entorno local)**: Si desea conservar la caché de plantillas y los mapas generados localmente antes de integrarlos a `lib/mapas-base.js`, respalde la carpeta `cache-plantillas/` y el archivo `cache-attids.json`.
* **Variables de entorno (`.env`)**: Mantenga una copia segura fuera del repositorio (por ejemplo, en un gestor de contraseñas o bóveda institucional) con las credenciales de SuiteVE, `GEMINI_API_KEY` y los datos `COORDINADOR_*`.