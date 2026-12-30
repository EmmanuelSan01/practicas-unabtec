# Manual de Usuario: Sistema de Gestión de Prácticas Académicas (UNAB Tec)

Bienvenido al **Sistema de Gestión de Prácticas Académicas y Automatización de Documentos** de la Facultad de Estudios Técnicos y Tecnológicos.

Esta herramienta te permite registrar la información de los **estudiantes**, las **empresas** y sus **prácticas**, para generar automáticamente los documentos oficiales en Word y Excel que exige la universidad, ahorrando tiempo y evitando errores de digitación.

---

## 1. Primeros pasos: ¿Cómo entrar y cómo funciona?

1. **Abre la aplicación:** Ingresa a la URL de la aplicación desde tu navegador web (se recomienda usar Google Chrome, Microsoft Edge o Firefox actualizados en un computador). En el entorno local de desarrollo puedes usar `http://localhost:3000` (ejemplo local); en producción usa la URL pública asignada al proyecto en Vercel.
2. **No necesitas iniciar sesión:** El sistema ya trae cargada la información institucional del programa (*Tecnología en Desarrollo de Software - Modalidad Dual*) y los datos de la coordinación de prácticas.
3. **¿Dónde se guarda mi información?** Los datos que ingreses se guardan **automáticamente en tu propio navegador** (no en una base de datos compartida en internet). Si cierras la página y vuelves a abrirla en el mismo computador y navegador, tus registros seguirán ahí.

> **Importante:** Como la información se guarda en tu navegador, si cambias de computador o borras el historial/datos de navegación, los registros guardados localmente desaparecerán.

### Respaldo y restauración rápida de tus datos

Como los datos viven únicamente en tu navegador, conviene guardar una copia fuera de él:

**Para respaldar:**
1. Abre la aplicación en el mismo navegador donde están tus datos.
2. Presiona `F12` (o clic derecho → *Inspeccionar*) y abre la pestaña **Consola** (*Console*).
3. Escribe el siguiente comando y presiona Enter; el contenido se copia al portapapeles:
   ```javascript
   copy(localStorage.getItem('gestionPracticasFETT'));
   ```
4. Pega el resultado en un archivo de texto con extensión `.json` (por ejemplo, `respaldo-practicas-2026-12-30.json`) y guárdalo en un lugar seguro (OneDrive institucional, memoria USB o gestor de contraseñas). Repite esta práctica después de cambios importantes o cargas masivas.

**Para restaurar:**
* **Opción recomendada (sin escribir código):** abre `F12` → pestaña **Application** (*Aplicación*) → **Local Storage** → selecciona la URL de la aplicación → selecciona la clave `gestionPracticasFETT` → pega el JSON del archivo en el valor y recarga la página.
* **Alternativa desde la consola:** pega el JSON guardado como objeto literal, sin comillas alrededor:
  ```javascript
  localStorage.setItem('gestionPracticasFETT', JSON.stringify( <PEGAR_AQUI_EL_JSON_DEL_ARCHIVO> ));
  location.reload();
  ```
  El procedimiento detallado y recomendaciones de seguridad están en `manual_de_operacion.md` §4.1.

---

## 2. Guía paso a paso para usar el sistema

En la parte superior verás tres pestañas principales: **Estudiante**, **Empresa** y **Práctica**. Para poder generar los documentos, debes completar la información en ese orden.

### Paso 1: Registrar un Estudiante
1. Haz clic en la pestaña **Estudiante**.
2. Completa los campos del formulario (los campos marcados con un asterisco rojo `*` son obligatorios):
   - **Datos personales:** Nombre completo, tipo y número de documento, lugar de expedición, fecha de nacimiento y dirección.
   - **Datos académicos:** ID estudiantil y cohorte (6 dígitos; ej.: `202413`).
   - **Contacto y contacto de emergencia:** teléfono, correo institucional `@unab.edu.co`, EPS y datos del contacto de emergencia.
   - **Representante legal:** solo es obligatorio si el estudiante es menor de edad.
3. Si cometes un error al escribir, el sistema te mostrará un mensaje en rojo debajo del campo indicando qué debes corregir.
4. Haz clic en el botón para **Guardar**. El estudiante aparecerá en la lista de registros.

> **¿Necesitas editar o borrar un estudiante?** Busca al estudiante en la lista y selecciona la opción de editar (se abrirá un aviso de edición en el formulario) o eliminar. Si te arrepientes de editar, haz clic en **Cancelar**.

### Paso 2: Registrar una Empresa (Escenario de formación)
1. Haz clic en la pestaña **Empresa**.
2. Llena los datos de la organización donde se realizará la práctica:
   - Nombre de la empresa (este nombre se usará automáticamente donde los formatos digan *Escenario de formación* o *Escenario de práctica*).
   - NIT, dirección, ciudad y jornada.
   - Nombre y número de documento del jefe de gestión humana.
3. Haz clic en **Guardar**.

### Paso 3: Registrar la Práctica
1. Haz clic en la pestaña **Práctica**.
2. Selecciona el **Estudiante** y la **Empresa** que registraste en los pasos anteriores.
3. Ingresa los detalles de la práctica:
   - Semestre, fechas de inicio y fin, nivel de riesgo (ARL), pagador de la ARL y datos de seguridad y salud en el trabajo (SG-SST).
   - **Periodos:** puedes agregar de 1 a 4 periodos de práctica. Por cada fila ingresa las fechas de la fase aula, las fechas de la fase práctica y el área de rotación. El sistema calcula automáticamente el semestre de cada periodo y el curso del periodo en curso.
   - **Rotaciones:** agrega de 1 a 8 filas para el Plan de Formación. El área y el tutor se toman automáticamente del curso del periodo en curso y del tutor empresarial; completa **días**, **actividades** y **objetivo de aprendizaje**.
   - **Proyecto y tutor empresarial:** título, necesidad, descripción, entregables y datos del tutor.
4. Haz clic en **Guardar**.

### Paso 4: Carga masiva de estudiantes y empresas (Opcional)

La carga masiva está disponible únicamente para las tablas de **Estudiantes** y **Empresas** (las prácticas se registran manualmente). Acepta archivos **CSV** o **Excel `.xlsx`**.

1. En la cabecera de la tabla correspondiente, haz clic en **Cargar datos**.
2. Selecciona el archivo exportado con la plantilla del coordinador.
3. El sistema lee la **primera fila con contenido** como encabezados y empareja cada columna por **encabezado normalizado** (sin distinguir mayúsculas/minúsculas, tildes ni espacios repetidos), **no por posición ni orden**. Las columnas extra se ignoran; si falta alguna columna requerida de la plantilla, el archivo se rechaza completo.
4. Haz clic en **Cargar**. El sistema valida cada fila con las mismas reglas del formulario: las filas válidas se agregan, las inválidas no se importan y se informa el motivo, y los duplicados se omiten por **ID estudiantil** (estudiantes) o **NIT** (empresas).

No hay una vista previa intermedia: la validación y el resumen del resultado se muestran al confirmar la carga.

#### Columnas esperadas para Estudiantes

Plantilla «Datos del Estudiante - Prácticas Académicas»:

| Encabezado esperado | Observaciones |
| --- | --- |
| `Nombre completo` | Texto, 6–96 caracteres. |
| `Tipo de documento` | Etiqueta del catálogo (`Cédula de Ciudadanía`, `Cédula de Extranjería`, `Tarjeta de Identidad`, `Permiso por Protección Temporal`, etc.). |
| `Número de documento` | Solo dígitos (5–20); se aceptan notación científica o separadores de exportaciones de Google. |
| `Lugar de expedición del documento` | Texto, máx. 32 caracteres. |
| `Fecha de nacimiento` | Fecha (`D/M/AAAA`, `AAAA-MM-DD` o número de serie de Excel). |
| `ID estudiantil` | Ej.: `U01234567` (9–11 caracteres alfanuméricos o guion). |
| `Cohorte` | Identificador de 6 dígitos (`202413`) o año+periodo que se convierte a 6 dígitos (`2024-1`/`20241` → `202413`). |
| `Número de teléfono` | Teléfono; se conservan los dígitos. |
| `Correo electrónico institucional` | Debe terminar en `@unab.edu.co`. |
| `EPS` | Texto, máx. 60 caracteres. |
| `Nombre completo del contacto` | Contacto de emergencia, 6–96 caracteres. |
| `Número de teléfono del contacto` | Teléfono del contacto de emergencia. |

Las columnas adicionales que traiga el archivo (por ejemplo, `Marca temporal`, `Semestre`, `Dirección de residencia`, `Autorización de datos personales...`, `Dirección de correo electrónico`, `Columna 14`) se ignoran. Los campos que no tengan columna en la plantilla quedan vacíos en el registro y pueden completarse luego editando el estudiante.

#### Columnas esperadas para Empresas

Plantilla «info TDS»:

| Encabezado esperado | Observaciones |
| --- | --- |
| `EMPRESA` | Razón social, 2–48 caracteres. |
| `NIT` | Formato válido (ej.: `890200499-9` o `890.200.499-9`). |
| `DIRECCIÓN` | 8–128 caracteres. |
| `CIUDAD` | 3–48 caracteres. |
| `JORNADA` | `Diurna`, `Nocturna`, `Mixta` o `Turnos`. |
| `NOMBRE JEFE DE GESTIÓN HUMANA` | 6–96 caracteres. |
| `NÚMERO DE DOCUMENTO JEFE DE GESTIÓN HUMANA` | Solo dígitos (5–20). |

El orden de las columnas puede variar y las columnas extra se ignoran.

---

## 3. Generar y descargar documentos oficiales

Una vez que hayas guardado la información del estudiante, la empresa y la práctica, puedes descargar cualquiera de los **7 formatos institucionales** ya diligenciados:

| Código | Nombre del documento | Formato |
| --- | --- | --- |
| **GDO02-02-FO-20** | Compromiso del tutor/instructor durante la práctica Dual | Word (`.docx`) |
| **GDO02-02-FO-37** | Carta de presentación de practicantes de la modalidad Dual | Word (`.docx`) |
| **GRI03-01-FO-22** | Supervisión de condiciones iniciales de seguridad y salud en la práctica | Word (`.docx`) |
| **GRI03-01-FO-23** | Acta de inicio para fase práctica — programa Dual | Word (`.docx`) |
| **GDO02-02-FO-24** | Informe de Seguimiento fase práctica | Excel (`.xlsx`) |
| **GDO02-02-FO-29** | Plan de Formación en la Organización | Excel (`.xlsx`) |
| **GDO02-02-FO-30** | Evaluación del Proyecto Empresarial | Excel (`.xlsx`) |

**¿Cómo descargarlos?**
1. Ubica la práctica registrada y haz clic en la opción para generar el documento que necesitas. Puedes seleccionar varios códigos para descargarlos en lote.
2. Espera unos segundos mientras el sistema completa el formato oficial y prepara el archivo.
3. El archivo se descargará automáticamente en tu carpeta de **Descargas** en formato Word o Excel, listo para revisar, imprimir o enviar.

> **Nota:** El sistema cuida las fórmulas originales de los archivos Excel y marca automáticamente las casillas con una **X** según la información que ingresaste.

---

## 4. Errores frecuentes y cómo solucionarlos

Si algo no sale como esperabas, revisa esta tabla antes de pedir ayuda:

### "No me deja guardar el formulario"
* **Causa:** Falta algún campo obligatorio (`*`) o el dato no tiene el formato esperado (por ejemplo, letras donde van números o un correo mal escrito).
* **Solución:** Revisa todo el formulario buscando mensajes de error en texto rojo debajo de los campos. Corrígelos e intenta guardar de nuevo.

### "Desaparecieron los estudiantes o empresas que había guardado"
* **Causa:** Abriste la página en otro computador, en otro navegador (ej. antes usabas Chrome y ahora Edge), en modo incógnito, o alguien borró los datos de navegación.
* **Solución:** Vuelve al mismo computador y navegador donde ingresaste los datos originalmente. Evita usar ventanas de incógnito y haz respaldos periódicos siguiendo la guía de la sección 1.

### "No me deja agregar más periodos o más rotaciones"
* **Causa:** El sistema tiene límites definidos por la estructura de los formatos oficiales: el Plan de Formación `FO-29` admite un máximo de **8 rotaciones**, y los periodos no pueden superar **4** (semestres del programa − 1).
* **Solución:** Agrupa actividades si necesitas más de 8 rotaciones, o elimina una rotación o periodo antes de agregar otro.

### "El sistema me avisa sobre la duración de la práctica o del contrato SENA"
* **Causa:** El programa tiene 5 semestres, por lo que el máximo de meses continuos del contrato de aprendizaje SENA es $(5 - 1) \times 6 = 24$ meses (2 años). Además, el formulario rechaza prácticas cuya duración supere **24 semanas** o cuyas fechas sean inconsistentes.
* **Solución:** Verifica que la fecha de finalización sea igual o posterior a la de inicio, que la práctica no supere 24 semanas y que las fechas de cada periodo sean coherentes.

### "Al importar un archivo de Excel o CSV no carga los datos"
* **Causa:** El archivo no es `.csv`/`.xlsx`, falta alguna columna requerida de la plantilla (por ejemplo, `NIT` o `Nombre completo`) o alguna fila tiene un valor con formato inválido (por ejemplo, una cohorte que no son 6 dígitos o un correo institucional mal escrito). El orden de las columnas no importa.
* **Solución:** Usa las plantillas y encabezados de la sección 2 (Paso 4), conserva todas las columnas requeridas y revisa el mensaje de error que indica la fila y el campo rechazado.

### "La descarga del documento tarda mucho o muestra un error"
* **Causa:** El sistema debe obtener la plantilla oficial y, si es la primera vez que se usa esa versión, prepararla puede tardar más. Si internet falla o el servicio de generación está temporalmente ocupado, la descarga puede detenerse.
* **Solución:** Espera un momento, verifica tu conexión a internet e intenta descargar el documento nuevamente. Si el problema persiste después de varios intentos, contacta al soporte técnico o al coordinador de prácticas.

### "Al abrir el documento descargado, algún campo específico salió en blanco o no se marcó"
* **Causa:** Puede que ese dato no se haya diligenciado en el formulario de Estudiante, Empresa o Práctica, o que la plantilla oficial en SuiteVE haya sido modificada recientemente.
* **Solución:**
  1. Revisa el registro en la aplicación y confirma que el campo no esté vacío.
  2. Si el dato sí está lleno y el formato sigue saliendo incompleto, puedes editarlo manualmente en Word o Excel y reportar la novedad al equipo encargado para actualizar la plantilla.

---

## 5. Glosario rápido

* **ARL:** Administradora de Riesgos Laborales.
* **Cohorte:** Grupo de estudiantes que cursan sus prácticas en un mismo ciclo; en la aplicación se registra como identificador de 6 dígitos del semestre de ingreso.
* **Modalidad Dual:** Programa donde el estudiante combina clases en la universidad con formación práctica en una empresa.
* **SG-SST:** Sistema de Gestión de la Seguridad y Salud en el Trabajo.
* **SuiteVE:** Plataforma institucional donde la universidad guarda las versiones oficiales de los formatos.
