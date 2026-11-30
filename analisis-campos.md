# Análisis de campos — `labels.md`

Documento de soporte del prototipo **Gestión de Prácticas Académicas** (Facultad de Estudios Técnicos y Tecnológicos). Resume el análisis de la información requerida por los formatos institucionales y su distribución en los tres formularios de la aplicación: **Estudiante**, **Empresa** y **Práctica**.

## 1. Fuente de información

Campos identificados en los cinco documentos institucionales registrados en `labels.md`:

| Código | Documento | Extensión |
| --- | --- | --- |
| GDO02-02-FO-37 | Carta de presentación de practicantes de la modalidad Dual | .docx |
| GRI03-01-FO-02 | Acta de Inicio de Práctica Profesional | .docx |
| GRI03-01-FO-22 | Supervisión de condiciones iniciales de seguridad y salud en la práctica — Dual | .docx |
| GDO02-02-FO-29 | Plan de Formación en la Organización | .xlsx |
| GDO02-02-FO-24 | Informe de Seguimiento fase práctica | .xlsx |

La clasificación por documento no es relevante para el prototipo; los campos se consolidaron y redistribuyeron entre las tres entidades gestionadas.

## 2. Información excluida

La plataforma será usada por el coordinador de cada programa, por lo que **no se solicita** información que pertenecerá a la sesión activa. Se excluyó en todos los casos, incluso cuando aparecía bajo "Datos del estudiante" o "Datos de la práctica":

| Dato excluido | Aparecía en | Justificación |
| --- | --- | --- |
| Datos del coordinador (nombre, cargo, teléfono, correo) | GDO02-02-FO-37 | Datos personales del coordinador; provendrán de su sesión. |
| Nombre del programa | GDO02-02-FO-37, GRI03-01-FO-02, GRI03-01-FO-22, GDO02-02-FO-24 | Dato del programa académico (sesión del coordinador). |
| Nombre de la facultad, Número de registro SNIES | GDO02-02-FO-37 | Dato institucional / del programa. |
| Modalidad | GRI03-01-FO-02 ("Datos de la práctica") | Dato del programa (dual, presencial, virtual); proviene de la sesión. |
| Programa académico | GRI03-01-FO-02, GRI03-01-FO-22, GDO02-02-FO-24 (aparecía bajo "Datos del estudiante") | Identifica el programa: cada coordinador gestiona un único programa, así que se recupera de la sesión y no se solicita por estudiante. |
| Cantidad de prácticas | GDO02-02-FO-37 ("Datos de la práctica") | La cantidad de periodos de práctica depende de la modalidad y de la duración del programa; es un dato derivado del programa (sesión), no de la práctica individual. |

## 3. Decisiones de consolidación

| Campos en los formatos | Decisión | Razón |
| --- | --- | --- |
| "Nombre" del estudiante (presente en los 5 documentos) | Un solo campo: **Nombre completo** | Mismo dato repetido en todos los formatos. |
| "Escenario de práctica" (FO-37, FO-02, FO-22) + "Nombre" de la empresa (FO-24) | Un solo campo: **Nombre (escenario de práctica)** | Ambos designan la organización donde se realiza la práctica. |
| "Periodo académico" (FO-02) + "Periodo" (FO-24) | Un solo campo: **Periodo académico** | En el informe de seguimiento, "Periodo" refiere al periodo académico en que se cursa la práctica. |
| "Periodo de práctica" (FO-29) | Campo propio, independiente del periodo académico | Identifica el periodo/ciclo de práctica dentro del plan de estudios (p. ej. "Práctica I"), dato distinto del periodo académico. |
| "Jornada" | Se mantiene en **ambos** formularios (Empresa y Práctica) | Aparece como dato de empresa en FO-29 (jornada de la organización) y como dato de práctica en FO-02 (jornada de la práctica del estudiante); al no poder verificarse que sean el mismo dato, no se unifican. |
| "Duración en semanas" (FO-37) y "Duración en meses" (FO-02) | Dos campos independientes | Unidades y documentos distintos; no son el mismo dato. |
| Contacto del estudiante (teléfono, correo) en FO-02 y FO-29 | Campos únicos | Mismo dato repetido entre documentos. |
| Datos del tutor empresarial y del profesor monitor (FO-02, FO-22, FO-29) | Campos únicos en la práctica | Mismo dato repetido entre documentos. |

## 4. Inventario final de campos

### 4.1 Estudiante (14 campos)

| Campo en el formulario | Control | Obligatorio | Documentos de origen |
| --- | --- | --- | --- |
| Nombre completo | text | Sí | FO-37, FO-02, FO-22, FO-29, FO-24 |
| Tipo de documento | select | Sí | FO-37, FO-02 |
| Número de documento | text | Sí | FO-37, FO-02, FO-22 |
| Lugar de expedición del documento | text | No | FO-37 |
| Fecha de nacimiento | date | Sí | FO-02 |
| Edad | number (autocompleta con la fecha de nacimiento) | No | FO-02 |
| ID estudiantil | text | Sí | FO-37, FO-02, FO-22 |
| Semestre | number (1–12) | Sí | FO-37, FO-22, FO-24 |
| Cohorte | text | No | FO-29, FO-24 |
| Número de teléfono | tel | Sí | FO-02, FO-29 |
| Correo electrónico | email | Sí | FO-02, FO-29 |
| EPS | text | No | FO-02 |
| Nombre del contacto de emergencia | text | No | FO-02 |
| Teléfono del contacto de emergencia | tel | No | FO-02 |

### 4.2 Empresa (8 campos)

| Campo en el formulario | Control | Obligatorio | Documentos de origen |
| --- | --- | --- | --- |
| Nombre (escenario de práctica) | text | Sí | FO-37, FO-02, FO-22, FO-24 |
| NIT | text | Sí | FO-02, FO-22 |
| Sector Económico | select | Sí | FO-02, FO-22 |
| Dirección | text | Sí | FO-02, FO-22, FO-29 |
| Jornada | select | No | FO-29 |
| Nombre del representante legal | text | Condicional* | FO-02, FO-22 |
| Tipo de documento del representante legal | select | Condicional* | FO-02, FO-22 |
| Número de documento del representante legal | text | Condicional* | FO-02, FO-22 |

\* Si se diligencia cualquier dato del representante legal, los tres pasan a ser obligatorios (validación en el formulario).

### 4.3 Práctica (29 campos + 2 relaciones)

| Campo en el formulario | Control | Obligatorio | Documentos de origen |
| --- | --- | --- | --- |
| Estudiante | select (relación con estudiantes) | Sí | — (relación entre entidades) |
| Empresa | select (relación con empresas) | Sí | — (relación entre entidades) |
| Periodo académico | text | Sí | FO-02, FO-24 |
| Periodo de práctica | text | No | FO-29 |
| Curso de práctica | text | No | FO-29 |
| Fecha de inicio | date | Sí | FO-02, FO-22, FO-29 |
| Fecha de finalización | date | Sí (≥ fecha de inicio) | FO-02, FO-22, FO-29 |
| Duración (semanas) | number | No | FO-37 |
| Duración (meses) | number | No | FO-02 |
| Tipo de práctica | select | Sí | FO-02 |
| Área de desarrollo | text | Sí | FO-02, FO-22, FO-24 |
| Tipo de vinculación | select | Sí | FO-02, FO-22 |
| Jornada | select | No | FO-02 |
| Horario | text | No | FO-02 |
| Dedicación (horas semanales) | number | No | FO-02 |
| Remuneración | checkbox | No | FO-02 |
| ARL (aseguradora) | text | Sí | FO-02 |
| Pagador de la ARL | select | Sí | FO-02, FO-22 |
| Nivel de riesgo | select (I–V) | Sí | FO-02 |
| Nombre del tutor empresarial | text | Sí | FO-02, FO-22, FO-29 |
| Cargo del tutor empresarial | text | No | FO-02, FO-29 |
| Tipo de documento del tutor empresarial | select | No | FO-02 |
| Número de documento del tutor empresarial | text | No | FO-02 |
| Teléfono del tutor empresarial | tel | No | FO-02, FO-29 |
| Correo electrónico del tutor empresarial | email | No | FO-02, FO-29 |
| Nombre del profesor monitor | text | Sí | FO-02, FO-22, FO-29 |
| Teléfono del profesor monitor | tel | No | FO-29 |
| Teléfono institucional del profesor monitor | tel | No | FO-29 |
| Correo electrónico del profesor monitor | email | No | FO-02, FO-29 |

Notas:

- No se agregaron campos que no estuvieran en `labels.md`; los únicos campos técnicos añadidos son `id` (autoincremental) y las relaciones `estudianteId` / `empresaId`.
- "Modalidad", "cantidad de prácticas", "programa académico" y datos del coordinador, la universidad y el programa se recuperarán de la sesión del coordinador en la implementación definitiva (ver sección 2).

## 5. Esquema de almacenamiento

Una única clave en `localStorage` (`gestionPracticasFETT`) con la estructura:

```json
{
  "estudiantes": [{ "id": 1, "nombre": "…", "tipoDocumento": "CC", "…": "…" }],
  "empresas": [{ "id": 1, "nombre": "…", "nit": "…", "…": "…" }],
  "practicas": [{ "id": 1, "estudianteId": 1, "empresaId": 1, "…": "…" }]
}
```

- Identificadores autoincrementales por entidad.
- Las prácticas referencian a estudiantes y empresas por `estudianteId` / `empresaId` (claves foráneas); no se duplican los datos personales o corporativos en el registro de práctica.
- No es posible eliminar un estudiante o una empresa con prácticas asociadas: la aplicación informa la situación y bloquea la eliminación hasta resolver las relaciones.
