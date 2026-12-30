# Manual de Usuario: Sistema de Gestión de Prácticas Académicas (UNAB Tec)

Bienvenido al **Sistema de Gestión de Prácticas Académicas y Automatización de Documentos** de la Facultad de Estudios Técnicos y Tecnológicos.

Esta herramienta te permite registrar la información de los **estudiantes**, las **empresas** y sus **prácticas**, para generar automáticamente los documentos oficiales en Word y Excel que exige la universidad, ahorrando tiempo y evitando errores de digitación.

---

## 1. Primeros pasos: ¿Cómo entrar y cómo funciona?

1. **Abre la aplicación:** Ingresa al enlace de la aplicación desde tu navegador web (se recomienda usar Google Chrome, Microsoft Edge o Firefox en un computador).
2. **No necesitas iniciar sesión:** El sistema ya trae cargada la información institucional del programa (*Tecnología en Desarrollo de Software - Modalidad Dual*) y los datos de la coordinación de prácticas.
3. **¿Dónde se guarda mi información?** Los datos que ingreses se guardan **automáticamente en tu propio navegador** (no en una base de datos compartida en internet). Si cierras la página y vuelves a abrirla en el mismo computador y navegador, tus registros seguirán ahí.

> **Importante:** Como la información se guarda en tu navegador, si cambias de computador o borras el historial/datos de navegación, los registros guardados localmente desaparecerán.

---

## 2. Guía paso a paso para usar el sistema

En la parte superior verás tres pestañas principales: **Estudiante**, **Empresa** y **Práctica**. Para poder generar los documentos, debes completar la información en ese orden.

### Paso 1: Registrar un Estudiante
1. Haz clic en la pestaña **Estudiante**.
2. Completa los campos del formulario (los campos marcados con un asterisco rojo `*` son obligatorios):
   - **Datos personales:** Nombre completo, tipo y número de documento.
   - **Datos académicos:** Cohorte y demás información de contacto solicitada.
3. Si cometes un error al escribir, el sistema te mostrará un mensaje en rojo debajo del campo indicando qué debes corregir.
4. Haz clic en el botón para **Guardar**. El estudiante aparecerá en la lista de registros.

> **¿Necesitas editar o borrar un estudiante?** Busca al estudiante en la lista y selecciona la opción de editar (se abrirá un aviso de edición en el formulario) o eliminar. Si te arrepientes de editar, haz clic en **Cancelar**.

### Paso 2: Registrar una Empresa (Escenario de formación)
1. Haz clic en la pestaña **Empresa**.
2. Llena los datos de la organización donde se realizará la práctica:
   - Nombre de la empresa (este nombre se usará automáticamente donde los formatos digan *Escenario de formación* o *Escenario de práctica*).
   - NIT, dirección y datos del jefe o tutor de gestión en la empresa.
3. Haz clic en **Guardar**.

### Paso 3: Registrar la Práctica
1. Haz clic en la pestaña **Práctica**.
2. Selecciona el **Estudiante** y la **Empresa** que registraste en los pasos anteriores.
3. Ingresa los detalles de la práctica:
   - Semestre, fechas de inicio y fin, nivel de riesgo (ARL) y datos de seguridad y salud en el trabajo (SG-SST).
   - **Periodos:** Puedes agregar uno o varios periodos de práctica para el estudiante. El sistema calculará automáticamente el curso y el identificador del semestre.
   - **Rotaciones:** Si aplica, agrega las áreas, actividades, días y metas de rotación del estudiante en la empresa (máximo 8 filas para el Plan de Formación).
4. Haz clic en **Guardar**.

### Paso 4: Carga masiva de datos (Opcional)
Si tienes muchos estudiantes, empresas o prácticas en una hoja de cálculo, no tienes que digitarlos uno por uno:
1. Busca la opción de **Importar archivo** (acepta archivos en formato **CSV** o **Excel `.xlsx`**).
2. Selecciona tu archivo desde el computador.
3. El sistema leerá las filas y columnas automáticamente y te mostrará una vista previa antes de cargar los datos.
4. Confirma la importación para que queden guardados en el sistema.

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
1. Ubica la práctica registrada y haz clic en la opción para generar el documento que necesitas.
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
* **Solución:** Vuelve al mismo computador y navegador donde ingresaste los datos originalmente. Evita usar ventanas de incógnito para trabajar en el sistema.

### "No me deja agregar más periodos o más rotaciones"
* **Causa:** El sistema tiene límites definidos por la estructura de los formatos oficiales (por ejemplo, el Plan de Formación `FO-29` solo admite un máximo de **8 rotaciones** y el número de periodos depende de los semestres del programa).
* **Solución:** Agrupa actividades si necesitas más de 8 rotaciones, o elimina una rotación antigua antes de agregar una nueva.

### "El sistema me avisa sobre la duración del contrato SENA"
* **Causa:** La normativa para contratos de aprendizaje SENA tiene un límite máximo de duración continua (24 meses / 2 años).
* **Solución:** Verifica que las fechas de inicio y fin de los periodos de la práctica no excedan el tiempo máximo permitido.

### "Al importar un archivo de Excel o CSV no carga los datos"
* **Causa:** El archivo no tiene el número exacto de columnas esperado o los datos están desordenados.
* **Solución:** Verifica que el archivo sea `.csv` o `.xlsx` y que las columnas coincidan con el orden y la cantidad que pide el sistema.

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
* **Cohorte:** Grupo de estudiantes que cursan sus prácticas en un mismo ciclo.
* **Modalidad Dual:** Programa donde el estudiante combina clases en la universidad con formación práctica en una empresa.
* **SG-SST:** Sistema de Gestión de la Seguridad y Salud en el Trabajo.
* **SuiteVE:** Plataforma institucional donde la universidad guarda las versiones oficiales de los formatos.