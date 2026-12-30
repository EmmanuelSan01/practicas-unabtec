# Análisis de campos — `labels.md`

Documento de soporte del prototipo **Gestión de Prácticas Académicas** (Facultad de Estudios Técnicos y Tecnológicos). Resume el análisis de la información requerida por los formatos institucionales y su distribución en los tres formularios de la aplicación: **Estudiante**, **Empresa** y **Práctica**. Es la fuente de verdad de la gestión de campos: si `labels.md` cambia, este documento se actualiza y el frontend se alinea con él.

## 1. Fuente de información

Campos identificados en los siete documentos institucionales registrados en `labels.md` (las plantillas de referencia vivían en `docs/`, ya eliminado del repo; en local, en `cache-plantillas/`):

| Código | Documento | Extensión |
| --- | --- | --- |
| GDO02-02-FO-20 | Compromiso del tutor/instructor durante la práctica Dual | .docx |
| GDO02-02-FO-37 | Carta de presentación de practicantes de la modalidad Dual | .docx |
| GRI03-01-FO-22 | Supervisión de condiciones iniciales de seguridad y salud en la práctica — Dual | .docx |
| GRI03-01-FO-23 | Acta de inicio para fase práctica — programa Dual | .docx |
| GDO02-02-FO-24 | Informe de Seguimiento fase práctica | .xlsx |
| GDO02-02-FO-29 | Plan de Formación en la Organización | .xlsx |
| GDO02-02-FO-30 | Evaluación del Proyecto Empresarial | .xlsx |

**Todos los campos descritos en los documentos son obligatorios.**

## 2. Datos de la sesión estática

Etapa de entrega (15-dic): la aplicación trabaja con una única sesión previamente iniciada del coordinador, con datos estáticos que no se solicitan en los formularios (bloque `sesion` de `lib/esquema-datos.js`; los datos del programa y el cargo de la coordinadora en `SESION` de `js/script.js`; el nombre y los datos personales de la coordinadora desde variables de entorno del servidor, ver filas siguientes):

| Dato | Valor |
| --- | --- |
| Nombre de la facultad | Estudios Técnicos y Tecnológicos (las plantillas ya imprimen «la Facultad de…») |
| Programa académico | Tecnología en Desarrollo de Software |
| Número SNIES | 117232 |
| Modalidad | Dual |
| Semestres del programa | 5 |
| Nombre de la coordinadora | Variable de entorno del servidor (`COORDINADOR_NOMBRE` en `.env`, ignorado por git; `api/download.js` la inyecta en el bloque `sesion` de cada POST) |
| Cargo de la coordinadora | Coordinadora Tecnología de Desarrollo de Software |
| Cédula, móvil, teléfono institucional y correo de la coordinadora | Variables de entorno del servidor (`COORDINADOR_*` en `.env`, ignorado por git; `api/download.js` los inyecta en el bloque `sesion` de cada POST, 16-dic) |
| Cursos de práctica del programa | Práctica empresarial I: Programación Básica Orientada a Objetos · II: Programación Web · III: Desarrollo de Software Aplicando IA · IV: Desarrollo de Software para la Transformación Digital |

Derivados que se calculan al armar los datos del documento:

- **Fecha actual**: día, mes en palabras, año y fecha completa (para cartas, compromisos y actas).
- **Máximo del contrato de aprendizaje SENA**: (semestres − 1) × 6 = **24 meses continuos (2 años)**.
- **Docente de práctica de la UNAB**: la coordinadora firma como docente de práctica (FO-22 «responsable UNAB», FO-29 «datos docente de práctica», FO-30 «Docente de Práctica»).
- **Programa académico en listas desplegables**: los desplegables de FO-24 y FO-29 usan el literal exacto «Tecnología en Desarrollo de Software Dual» — la transformación «desplegable» escoge de la lista la opción que corresponde al programa.

## 3. Decisiones de consolidación

| Campos en los formatos | Decisión | Razón |
| --- | --- | --- |
| «Escenario de formación» (destinatario de la carta) y «Escenario de práctica (organización formadora)» (FO-37), «Empresa»/«Nombre de la Empresa» (FO-23), «Empresa» (FO-24/FO-29/FO-30) | Un solo campo: **empresa.nombre** | Todos designan la organización donde se realiza la práctica. |
| «Nombre del Jefe de Gestión Humana» + «Cédula» (FO-23) | Campos de la **empresa**: jefeGestionHumanaNombre / jefeGestionHumanaDocumento | Cargo interno de la organización; firma el acta de inicio. |
| «Nombres y apellidos del responsable UNAB / docente de práctica» (FO-22, FO-29, FO-30) | **Sesión estática** (la coordinadora) | El docente de práctica del programa Dual es la coordinadora. |
| «Nombre del curso de práctica» (FO-29) | Campo de la práctica: **cursoPractica** (derivado del semestre de la práctica — malla Dual 1:1: I ↔ Segundo, II ↔ Tercero, III ↔ Cuarto, IV ↔ Quinto; sin captura propia) | Es el curso de la práctica y sigue en el plan de formación; el desplegable de FO-29 usa los mismos literales. |
| «Área de Rotación» (FO-24, tres hojas) + «Área de la empresa donde realizará la práctica» (FO-22) + «Área de práctica» (FO-30) + columnas «Áreas de Rotación» (FO-37/FO-23, por periodo) | **proyectoTitulo** (título del proyecto de la práctica) | Criterio 29-dic: las áreas de rotación/práctica se diligencian con el título del proyecto (solo en las semillas de Vercel + motor; ver AGENTS.md «Ajustes de entrega»). El campo `periodos[].areaRotacion` se sigue capturando/derivando en el formulario, pero los mapas ya no lo consumen en esas columnas. |
| «Nombre del representante legal del estudiante» (FO-23, firmas) | Campo del **estudiante**: representanteLegalNombre | Es el acudiente/representante del estudiante que firma el acta, no el representante legal de la empresa (dato que ningún documento actual solicita). Obligatorio solo si el estudiante es MENOR de edad: para mayores no viaja en el POST y el acta retira el panel completo de firma del representante legal (29-dic; antes solo dejaba su ranura). |
| «Semestre», «Semestre o periodo» (FO-22/FO-24/FO-30) | Campo de la práctica: **semestre** (select Segundo–Quinto) | El ORDINAL del semestre en que ocurre la práctica (16-dic) — la CAPTURA ÚNICA del semestre: de él deriva también el semestre ORDINAL de cada fila de periodos (regla 5.1), que ya no se digita. |
| Horario de la jornada de práctica (FO-29) | De las jornadas de la práctica: **AM** = hora de inicio de la mañana, **PM** = hora de fin de la tarde, **Sábados** = la misma jornada del resto de la semana, solo si se trabaja ese día | El horario registrado se considera igual para todos los días (sin jornada especial de sábado, 16-dic). |
| «¿Quién asume el pago de la ARL?» (FO-22) | **pagadorArl** (select con las tres alternativas literales del formato) | La transformación «alternativa» conserva en el documento únicamente la opción elegida y vacía las demás (16-dic). |
| «¿El estudiante se encuentra afiliado a la ARL…?» / «¿El estudiante recibió la capacitación… sobre el SG-SST?» (FO-22) | Constantes derivadas de la práctica: **afiliadoArl** / **capacitacionSgsst** = «Sí», sin captura en el formulario (17-dic) | La rejilla SÍ/NO del formato se diligencia con «x_arriba» comparando el rótulo de la columna: la casilla «SÍ» de esas dos filas se marca SIEMPRE; la fila de afiliación lleva además las fechas de la práctica y el nivel de riesgo en ranuras propias, y la de capacitación, la fecha de expedición de su certificación (**fechaCertificacionSgsst**, la casilla junto a «Fecha:»). |
| Tablas «Datos de la práctica» (FO-37, FO-23) | Grupo repetible **periodos[]** de la práctica | Una fila por periodo de práctica de la vinculación (regla 5.2). |
| Tabla de rotación (FO-29) | Grupo repetible **rotaciones[]** de la práctica | Una fila por área con actividades/días/tutor/objetivo (máximo 8 filas del formato). |
| «Número de semanas» (FO-37) | **duracionSemanas** (derivada de las fechas) | Igual que antes. |
| «Días de práctica» (FO-29) | **duracionDias** (derivado = suma de `rotaciones[].dias`; `null` sin rotaciones) | El formato pide días, no semanas (nota impresa del plan de formación). |
| «Número de prácticas» (FO-37) | Derivado: **numeroPracticas** = la cantidad declarada en «Periodos de práctica» | La carta nombra los periodos que comprende la vinculación. |
| «Periodo de práctica» (FO-24, FO-29) | Derivado: **periodoAcademico** = identificador de 6 dígitos del periodo académico en que se cursa la práctica (derivado de `fechaInicio`) | Es el periodo académico de la práctica (p. ej. 202663), no la cantidad de periodos de la vinculación (`periodoPractica`/`numeroPracticas`). |

## 4. Inventario final de campos

### 4.1 Estudiante (14 campos + edad derivada)

| Campo en el formulario | Control | Documentos de origen |
| --- | --- | --- |
| Nombre completo | text | FO-37, FO-22, FO-23, FO-29, FO-24, FO-30 |
| Tipo de documento | select | FO-37 |
| Número de documento | text (solo dígitos) | FO-37, FO-22, FO-23 |
| Lugar de expedición del documento | text | FO-37, FO-23 |
| Fecha de nacimiento | date | FO-23 |
| Edad | derivada de la fecha de nacimiento | FO-23 |
| ID estudiantil | text | FO-37, FO-22, FO-23 |
| Cohorte (semestre de ingreso) | text, identificador de 6 dígitos | FO-29, FO-24 |
| Dirección de residencia | text | FO-23 |
| Número de teléfono | tel | FO-29, FO-23 |
| Correo electrónico | email (@unab.edu.co) | FO-29 |
| EPS | text | FO-23 |
| Nombre del contacto de emergencia | text | FO-23 |
| Teléfono del contacto de emergencia | tel | FO-23 |
| Representante legal o acudiente | text | FO-23 (firmas) |

### 4.2 Empresa (7 campos)

| Campo en el formulario | Control | Documentos de origen |
| --- | --- | --- |
| Nombre (escenario de práctica) | text | FO-37, FO-20, FO-22, FO-23, FO-24, FO-29, FO-30 |
| NIT | text | FO-22 |
| Dirección | text | FO-22, FO-29 |
| Ciudad | text | FO-22 |
| Jornada ordinaria | select | FO-29 |
| Nombre del jefe de gestión humana | text | FO-23 |
| Número de documento del jefe de gestión humana | text | FO-23 |

### 4.3 Práctica (22 campos + 2 relaciones + 2 grupos repetibles)

| Campo en el formulario | Control | Documentos de origen |
| --- | --- | --- |
| Estudiante | select (relación) | — |
| Empresa | select (relación) | — |
| Semestre de la práctica | select (Segundo–Quinto) | FO-22, FO-24, FO-37, FO-30 |
| Periodos de práctica | number (1–4): cantidad de periodos; determina las filas del grupo «Periodos de la vinculación» | FO-24, FO-29 |
| Curso / área de rotación | derivado del semestre (malla Dual 1:1: I ↔ Segundo … IV ↔ Quinto); sin captura propia | FO-29 (curso); las demás áreas usan el título del proyecto (ver §2 y regla 6) |
| Tipo de vinculación | select (lista de FO-22) | FO-22 |
| Fecha de inicio | date | FO-22, FO-29 |
| Fecha de finalización | date (≥ inicio) | FO-22, FO-29 |
| Días de trabajo | checklist | Sustenta el horario de la práctica |
| Jornada de la mañana / tarde | time ×2 | FO-29 (AM/PM; el horario se considera igual para todos los días) |
| Título del proyecto | text | FO-30 |
| Necesidad del proyecto | textarea autoajustable | FO-29 |
| Descripción del proyecto | textarea autoajustable | FO-29 |
| Entregables del proyecto | textarea autoajustable | FO-29 |
| Presentación personal | select (3 literales de FO-29) | FO-29 |
| ARL (aseguradora) | text | FO-22 |
| Pagador de la ARL | select (las tres alternativas literales de FO-22) | FO-22 |
| Fecha de expedición de la certificación SG-SST | date | FO-22 (casilla junto a «Fecha:» de la fila de capacitación) |
| Nivel de riesgo | select (I–V) | FO-22 |
| Nombre del tutor empresarial | text | FO-20, FO-22, FO-29, FO-30 |
| Cargo del tutor empresarial | text | FO-20, FO-22, FO-29, FO-30 |
| Número de documento del tutor | text | FO-20 |
| Teléfono del tutor | tel | FO-20, FO-29 |
| Correo del tutor | email | FO-20, FO-29 |
| **Periodos de la vinculación** | grupo repetible (1–4) | FO-37, FO-23 (tablas) |
| **Rotaciones del plan de formación** | grupo repetible (1–8) | FO-29 (tabla de rotación) |

Grupo **periodos[]** (uno por periodo de práctica de la vinculación): semestre (ORDINAL Segundo–Quinto, derivado — ver regla 5.1), inicio y fin de clases (fase aula), inicio y fin de fase práctica, área de rotación (curso de ese periodo — la captura única del curso; desde el 29-dic los mapas de FO-37/FO-23 escriben el título del proyecto en esas columnas, ver regla 6).

Grupo **rotaciones[]** (una por área del plan de formación): actividades y tareas de apoyo (textarea autoajustable), días (cantidad numérica entera ≥ 1), objetivo de aprendizaje (textarea autoajustable); el área es el curso del periodo en curso (deriva del semestre; ningún mapa la consume) y el tutor, el tutor empresarial de la práctica (captura única en su fieldset) — ambos derivados, sin captura propia por fila.

Derivados de la práctica (no se capturan): **duracionSemanas**, **duracionDias** (= suma de los días de las rotaciones; `null` si no hay rotaciones), **periodoAcademico** (= identificador de 6 dígitos del periodo en que se cursa la práctica, derivado de `fechaInicio`; casillas «Periodo de Práctica» de FO-29 y «Período de práctica» de FO-24), **numeroPracticas** (= la cantidad declarada en «Periodos de práctica»), **horarioMananaInicio** (casilla AM), **horarioTardeFin** (casilla PM), **horarioSabado** (= la jornada general, cuando se trabaja ese día), las constantes de verificación **afiliadoArl**/**capacitacionSgsst** = «Sí» (la casilla «SÍ» de sus filas de FO-22 se marca siempre, 17-dic), **edad** del estudiante, y el bloque **sesion** completo.

## 5. Reglas de los datos

1. **Identificadores de semestre** — seis dígitos: año (2026) + periodo académico (1 = primero, 6 = segundo) + tipo de programa (0 = profesional/tecnológico, 3 = Dual, 6 = extensión). Ej.: 202663 = segundo semestre de 2026, Dual. La cohorte del estudiante usa el identificador de su semestre de ingreso y el periodo académico de la práctica de los encabezados (FO-24/FO-29) se deriva de la fecha de inicio (`identificadorSemestre`, sin digitación). El «Semestre de la práctica» del formulario es el ORDINAL del semestre que cursa el estudiante (Segundo–Quinto, 16-dic) y es la captura única del semestre y del curso; de él deriva el semestre ordinal de cada fila de periodos (ver regla 5.2).
2. **Periodos de práctica** — la vinculación declara de 1 a N periodos (N ≤ semestres del programa − 1 = 4) en «Periodos de práctica»; esa cantidad determina las filas del grupo repetible. No es obligatorio diligenciarlas todas, pero sí al menos una con información válida. Cada periodo lleva semestre (ORDINAL Segundo–Quinto: el periodo en curso — el de la fecha de inicio de la práctica — lleva el semestre capturado del encabezado y los demás se ordenan por la distancia en semestres académicos desde su propio inicio de clases, `semestreDePeriodo`; así se diligencia la columna «Semestre de la práctica» de las tablas de FO-37/FO-23), fechas de fase aula y de fase práctica, y área de rotación. Aplica a las tablas de FO-37 y FO-23.
3. **Listas seleccionables** — cuando el campo tiene lista predefinida y el dato no coincide con ninguna opción, se deja sin selección o con su valor predeterminado; nunca se escoge una opción arbitraria (transformación «desplegable»).
4. **Contrato de aprendizaje SENA** — duración máxima: (semestres del programa − 1) × 6 = 24 meses continuos (2 años).
5. **Horarios de FO-29** — la casilla **AM** lleva la hora de inicio de la jornada de la mañana; la casilla **PM**, la hora de finalización de la tarde; si se trabaja los sábados, la casilla «Sábados» lleva la MISMA jornada registrada para el resto de la semana («inicio a fin»): no hay jornada especial por día (16-dic).
6. **Áreas de rotación/práctica (29-dic)** — las áreas de FO-22/FO-24/FO-30 y las columnas «Áreas de Rotación» de FO-37/FO-23 se diligencian con el **título del proyecto** (`practica.proyectoTitulo`); solo «Nombre del curso de práctica» de FO-29 mantiene `cursoPractica` (derivado del semestre). Ajuste aplicado solo en las semillas de Vercel (`lib/mapas-base.js`) y el motor/extractor, sin tocar `mapeo.js`: una regeneración local con IA no reproduce este criterio.
7. **Fechas por práctica (29-dic)** — la fecha de la primera línea de FO-37, la casilla «Fecha:» de FO-22, la fecha de la rejilla de afiliación ARL y la fecha pre-firmas de FO-23 usan la **fecha de inicio de la práctica** (`practica.fechaInicio`), no la fecha actual; las tres filas de «ASPECTOS A VERIFICAR EN LOS ESCENARIOS DE PRÁCTICA» de FO-22 llevan fecha de inicio **+ 4 días** (`fecha+4`) y marcan «SÍ» (`x_arriba`).

## 6. Esquema de almacenamiento

Una única clave en `localStorage` (`gestionPracticasFETT`) con la estructura:

```json
{
  "estudiantes": [{ "id": 1, "nombre": "…", "cohorte": "202413", "…": "…" }],
  "empresas": [{ "id": 1, "nombre": "…", "ciudad": "…", "…": "…" }],
  "practicas": [{
    "id": 1, "estudianteId": 1, "empresaId": 1,
    "periodos": [{ "semestre": "Segundo", "inicioClases": "…", "finClases": "…", "inicioFasePractica": "…", "finFasePractica": "…", "areaRotacion": "Práctica empresarial I: …" }],
    "rotaciones": [{ "area": "…", "actividades": "…", "dias": "…", "tutor": "…", "objetivo": "…" }]
  }]
}
```

- Identificadores autoincrementales por entidad; las prácticas referencian por `estudianteId`/`empresaId` sin duplicar datos.
- No se puede eliminar un estudiante o una empresa con prácticas asociadas.
- Los registros antiguos pueden no tener los campos nuevos: el render los tolera («—»); al editar se completan.

## 7. Importaciones

`IMPORTACIONES` Exige: para estudiantes, las columnas del formulario «Datos del Estudiante - Prácticas Académicas» — Nombre completo, Tipo de documento, Número de documento, Lugar de expedición del documento, Fecha de nacimiento, ID estudiantil, Cohorte, Número de teléfono, Correo electrónico institucional, EPS y las dos del contacto de emergencia (autorización, correo duplicado, «Columna 14», «Semestre» y «Marca temporal» son columnas extra que se ignoran). Los números del export de Google llegan en notación científica («1.098812746E9»): la transformación «digitos» los normaliza (también separadores tipo «1.098.812.746»). Para empresas, la plantilla «info TDS»: EMPRESA, NIT, CIUDAD, DIRECCIÓN, JORNADA, NOMBRE JEFE DE GESTIÓN HUMANA y NÚMERO DE DOCUMENTO JEFE DE GESTIÓN HUMANA. Un campo requerido SIN columna en la plantilla ya no se exige (`validarValoresImportados` recibe las columnas presentes): la dirección del estudiante queda vacía hasta editarla a mano.
