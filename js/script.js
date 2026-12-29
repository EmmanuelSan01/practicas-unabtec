'use strict';

/* ------------------------------------------------------------
   1. Configuración y estado global
   ------------------------------------------------------------ */

const CLAVE_ALMACENAMIENTO = 'gestionPracticasFETT';

const SINGULAR = {
  estudiantes: 'estudiante',
  empresas: 'empresa',
  practicas: 'practica',
};

const MENSAJES = {
  estudiantes: {
    articulo: 'el estudiante',
    corto: 'Estudiante',
    creado: 'Estudiante registrado correctamente.',
    actualizado: 'Estudiante actualizado correctamente.',
    eliminado: 'Estudiante eliminado correctamente.',
    vacio: 'Todavía no hay estudiantes registrados. Utilice el formulario superior para registrar el primero.',
  },
  empresas: {
    articulo: 'la empresa',
    corto: 'Empresa',
    creado: 'Empresa registrada correctamente.',
    actualizado: 'Empresa actualizada correctamente.',
    eliminado: 'Empresa eliminada correctamente.',
    vacio: 'Todavía no hay empresas registradas. Utilice el formulario superior para registrar la primera.',
  },
  practicas: {
    articulo: 'la práctica',
    corto: 'Práctica',
    creado: 'Práctica registrada correctamente.',
    actualizado: 'Práctica actualizada correctamente.',
    eliminado: 'Práctica eliminada correctamente.',
    vacio: 'Todavía no hay prácticas registradas. Utilice el formulario superior para registrar la primera.',
  },
};

const COLUMNAS = {
  estudiantes: 8,
  empresas: 7,
  practicas: 8,
};

const TIPOS_DOCUMENTO = {
  CC: 'Cédula de Ciudadanía',
  CE: 'Cédula de Extranjería',
  TI: 'Tarjeta de Identidad',
  PPT: 'Permiso por Protección Temporal',
  RC: 'Registro Civil',
  PA: 'Pasaporte',
  OT: 'Otro',
};

const NIVELES_RIESGO = {
  I: 'I · Riesgo mínimo',
  II: 'II · Riesgo bajo',
  III: 'III · Riesgo medio',
  IV: 'IV · Riesgo alto',
  V: 'V · Riesgo máximo',
};

/**
 * Sesión estática del coordinador (etapa de entrega, 15-dic): datos del
 * programa y de la coordinadora disponibles sin login. Es el espejo de valores
 * del bloque `sesion` de lib/esquema-datos.js — cambia aquí y en el esquema.
 * Los datos personales de la coordinadora (cédula, móvil, teléfono
 * institucional y correo) NO viven aquí: viajan por variables de entorno del
 * servidor (COORDINADOR_* en .env, ignorado por git) y `api/download.js` los
 * inyecta en el bloque `sesion` de cada solicitud — el repo no los expone.
 */
const SESION = {
  // El nombre SIN el prefijo «Facultad de»: las plantillas ya lo traen impreso
  // en la prosa («la Facultad de ___ se complace…», FO-37) — con el prefijo
  // el documento duplicaba («la Facultad de Facultad de…»).
  facultad: 'Estudios Técnicos y Tecnológicos',
  programa: 'Tecnología en Desarrollo de Software',
  snies: '117232',
  modalidad: 'Dual',
  semestresPrograma: 5,
  coordinador: {
    nombre: 'Juliana Ramírez Arenas',
    cargo: 'Coordinadora Tecnología de Desarrollo de Software',
  },
};

/** Cursos de práctica del programa: literales EXACTOS de los desplegables de
 *  FO-24/FO-29; cada curso es también el área de rotación de su periodo. */
const CURSOS_PRACTICA = [
  'Práctica empresarial I: Programación Básica Orientada a Objetos',
  'Práctica empresarial II: Programación Web',
  'Práctica empresarial III: Desarrollo de Software Aplicando IA',
  'Práctica empresarial IV: Desarrollo de Software para la Transformación Digital',
];

/** Semestres del programa en que ocurren las prácticas, en orden: la captura
 *  única del semestre es el select «Semestre de la práctica» del encabezado. */
const SEMESTRES_PRACTICA = ['Segundo', 'Tercero', 'Cuarto', 'Quinto'];

/** Curso del periodo en curso a partir del semestre ordinal: la correspondencia
 *  1:1 de la malla Dual — cada curso es el área de su semestre (I ↔ Segundo,
 *  II ↔ Tercero, III ↔ Cuarto, IV ↔ Quinto). El curso del encabezado no se
 *  captura: deriva de aquí. */
function cursoDeSemestre(semestre) {
  const indice = SEMESTRES_PRACTICA.indexOf(semestre);
  return indice >= 0 ? CURSOS_PRACTICA[indice] : null;
}

/** Presentación personal del estudiante: literales EXACTOS del desplegable de FO-29. */
const PRESENTACIONES_PERSONALES = [
  'Presentación Institucional (Dotación Total / Parcial de la Empresa).',
  'Presentación Formal (Pantalón de tela o dril / Camisa manga larga-corta o Blusa estructurada).',
  'Presentación Casual (Jean formal, Blusa, Polo o Camisa).',
];

/** Máximo de meses continuos del contrato de aprendizaje SENA: (semestres − 1) × 6. */
const MAXIMO_SENA_MESES = (SESION.semestresPrograma - 1) * 6;

/** Máximo de periodos de práctica de una vinculación: semestres del programa − 1. */
const MAXIMO_PERIODOS = SESION.semestresPrograma - 1;

/** Filas de la tabla de rotación del formato (FO-29): tope de rotaciones por práctica. */
const MAXIMO_ROTACIONES = 8;

/** Identificador de semestre de 6 dígitos que contiene una fecha:
 *  año + periodo (1 = primero, 6 = segundo) + tipo de programa (3 = Dual). */
function identificadorSemestre(fechaISO) {
  if (!fechaISO) return null;
  const fecha = new Date(`${fechaISO}T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return null;
  const periodo = fecha.getMonth() + 1 <= 6 ? '1' : '6';
  return `${fecha.getFullYear()}${periodo}3`;
}

/** Semestre ORDINAL de una fila de periodos («Segundo»–«Quinto», el valor de
 *  la columna «Semestre de la práctica» de las tablas de FO-37/FO-23 — no el
 *  identificador de 6 dígitos). La captura única es el select «Semestre de la
 *  práctica» del encabezado y describe el periodo EN CURSO: el periodo cuya
 *  ventana de fechas contiene la fecha de inicio de la práctica lleva ese
 *  semestre y los demás se ordenan por la distancia en semestres académicos
 *  entre su inicio de clases y esa fecha (malla Dual: un periodo por
 *  semestre). Null si no se puede ubicar o se sale del programa: la celda
 *  del documento queda en blanco con aviso. */
function semestreDePeriodo(semestrePractica, inicioClases, fechaInicioPractica) {
  const base = SEMESTRES_PRACTICA.indexOf(semestrePractica);
  const ancla = identificadorSemestre(fechaInicioPractica);
  const propio = identificadorSemestre(inicioClases);
  if (base < 0 || !ancla || !propio) return null;
  // Posición del semestre académico en la línea de tiempo (año × 2 + periodo).
  const indiceSemestre = (identificador) =>
    Number(identificador.slice(0, 4)) * 2 + (identificador[4] === '1' ? 0 : 1);
  const ordinal = base + indiceSemestre(propio) - indiceSemestre(ancla);
  return ordinal >= 0 && ordinal < SEMESTRES_PRACTICA.length ? SEMESTRES_PRACTICA[ordinal] : null;
}

/** Estado global de la aplicación (en memoria, espejo de localStorage). */
const data = {
  estudiantes: [],
  empresas: [],
  practicas: [],
};

/** Registro en edición por entidad (null = modo creación). */
const edicion = {
  estudiantes: null,
  empresas: null,
  practicas: null,
};

/* ------------------------------------------------------------
   2. Capa de almacenamiento (localStorage)
   ------------------------------------------------------------ */

/**
 * Carga la información desde localStorage. Si la estructura no existe,
 * está vacía o presenta errores de lectura, se inicializa limpiamente.
 */
function cargarDatos() {
  try {
    const crudo = localStorage.getItem(CLAVE_ALMACENAMIENTO);
    if (!crudo) return;
    const obj = JSON.parse(crudo);
    data.estudiantes = Array.isArray(obj.estudiantes) ? obj.estudiantes : [];
    data.empresas = Array.isArray(obj.empresas) ? obj.empresas : [];
    data.practicas = Array.isArray(obj.practicas) ? obj.practicas : [];
  } catch (error) {
    console.error('Error al leer la información almacenada:', error);
    mostrarToast('La información almacenada no se pudo leer. Se inició con una estructura vacía.', 'error');
  }
}

/** Guarda el estado completo en localStorage (maneja errores de escritura). */
function guardarDatos() {
  try {
    localStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(data));
  } catch (error) {
    console.error('Error al guardar la información:', error);
    mostrarToast('No fue posible guardar la información en el almacenamiento local del navegador.', 'error');
  }
}

/** Calcula el siguiente identificador autoincremental de una colección. */
function siguienteId(coleccion) {
  return coleccion.reduce((maximo, registro) => Math.max(maximo, Number(registro.id) || 0), 0) + 1;
}

/** Busca un registro por su identificador dentro de una entidad. */
function buscarPorId(entidad, id) {
  if (id === null || id === undefined || id === '') return undefined;
  return data[entidad].find((registro) => Number(registro.id) === Number(id));
}

/** Agrega un registro nuevo con identificador autoincremental. */
function agregarRegistro(entidad, valores) {
  const registro = { id: siguienteId(data[entidad]), ...valores };
  data[entidad].push(registro);
  guardarDatos();
  return registro;
}

/** Actualiza un registro existente sin sobrescribir su identificador. */
function actualizarRegistro(entidad, id, valores) {
  const registro = buscarPorId(entidad, id);
  if (!registro) return undefined;
  Object.assign(registro, valores);
  guardarDatos();
  return registro;
}

/** Elimina un registro por su identificador. */
function eliminarRegistro(entidad, id) {
  data[entidad] = data[entidad].filter((registro) => Number(registro.id) !== Number(id));
  guardarDatos();
}

/** Prácticas asociadas a un estudiante o a una empresa. */
function practicasAsociadas(entidad, id) {
  const campoRelacion = entidad === 'estudiantes' ? 'estudianteId' : 'empresaId';
  return data.practicas.filter((practica) => Number(practica[campoRelacion]) === Number(id));
}

/* ------------------------------------------------------------
   3. Utilidades generales
   ------------------------------------------------------------ */

const $ = (selector) => document.querySelector(selector);

/** Escapa texto para inserción segura en el DOM mediante plantillas. */
function esc(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Fecha actual en formato ISO corto (YYYY-MM-DD) según el equipo. */
function hoyISO() {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}

/** Convierte una fecha ISO (YYYY-MM-DD) a formato dd/mm/aaaa. */
function formatearFecha(iso) {
  if (!iso) return '—';
  const [anio, mes, dia] = String(iso).split('-');
  return `${dia}/${mes}/${anio}`;
}

/** Da formato de pesos colombianos a un monto numérico (ej.: $1.200.000). */
function formatearPesos(monto) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(monto);
}

/** Convierte un texto a MAYÚSCULAS SIN TILDES (conserva la Ñ) y compacta
 *  los espacios internos. Se usa para los valores del datalist de estudiantes. */
function normalizarTexto(texto) {
  return String(texto)
    .replace(/[\u2018\u2019\u201A\u201B\u02BC\u2032]/g, "'")
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, "-")
    .normalize("NFD")
    .replace(/[\u0300-\u0302\u0304-\u036f]/g, "")
    .normalize("NFC")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Calcula la duración en semanas entre dos fechas ISO (YYYY-MM-DD),
 * contando el día de inicio y redondeando hacia arriba.
 * @returns {number|null} Semanas totales o null si las fechas no son válidas.
 */
function calcularDuracionSemanas(fechaInicioISO, fechaFinISO) {
  if (!fechaInicioISO || !fechaFinISO) return null;
  const MS_POR_DIA = 24 * 60 * 60 * 1000;
  const inicio = new Date(`${fechaInicioISO}T00:00:00`);
  const fin = new Date(`${fechaFinISO}T00:00:00`);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) return null;
  const dias = Math.floor((fin - inicio) / MS_POR_DIA);
  return Math.ceil(dias / 7);
}

/**
 * Calcula la edad en años cumplidos a partir de la fecha de nacimiento.
 * Toma como referencia la fecha actual en el momento de la invocación,
 * salvo que se suministre una fecha de referencia explícita (para usos
 * futuros, p. ej. generar un documento con fecha distinta a la de hoy).
 * La edad no se almacena localmente.
 * @param {string} fechaNacimientoISO Fecha de nacimiento (YYYY-MM-DD).
 * @param {Date|string} [fechaReferencia] Fecha de referencia; por defecto, ahora.
 * @returns {number|null} Edad en años o null si la fecha no es válida.
 */
function calcularEdad(fechaNacimientoISO, fechaReferencia = new Date()) {
  if (!fechaNacimientoISO) return null;
  const nacimiento = new Date(`${fechaNacimientoISO}T00:00:00`);
  if (Number.isNaN(nacimiento.getTime())) return null;
  const referencia = fechaReferencia instanceof Date ? fechaReferencia : new Date(`${fechaReferencia}T00:00:00`);
  if (Number.isNaN(referencia.getTime())) return null;
  let edad = referencia.getFullYear() - nacimiento.getFullYear();
  const meses = referencia.getMonth() - nacimiento.getMonth();
  if (meses < 0 || (meses === 0 && referencia.getDate() < nacimiento.getDate())) edad -= 1;
  return edad >= 0 && edad <= 130 ? edad : null;
}

/** Formulario de una entidad. */
function obtenerForm(entidad) {
  return document.getElementById(`form-${SINGULAR[entidad]}`);
}

/** Texto descriptivo de un registro, usado en modales y banners. */
function descripcionRegistro(entidad, registro) {
  if (entidad === 'estudiantes') return `"${registro.nombre}" (ID ${registro.id})`;
  if (entidad === 'empresas') return `"${registro.nombre}" (NIT ${registro.nit || '—'})`;
  const estudiante = buscarPorId('estudiantes', registro.estudianteId);
  const empresa = buscarPorId('empresas', registro.empresaId);
  const nombreEstudiante = estudiante ? estudiante.nombre : 'registro no encontrado';
  const nombreEmpresa = empresa ? empresa.nombre : 'registro no encontrado';
  return `de "${nombreEstudiante}" en "${nombreEmpresa}" (ID ${registro.id})`;
}

/* ------------------------------------------------------------
   4. Navegación por pestañas
   ------------------------------------------------------------ */

function activarPestana(seccionId) {
  document.querySelectorAll('.tab').forEach((tab) => {
    const activa = tab.dataset.seccion === seccionId;
    tab.classList.toggle('activo', activa);
    tab.setAttribute('aria-selected', String(activa));
  });
  document.querySelectorAll('.modulo').forEach((seccion) => {
    seccion.hidden = seccion.id !== seccionId;
  });
}

function configurarPestanas() {
  const tabs = Array.from(document.querySelectorAll('.tab'));
  tabs.forEach((tab, indice) => {
    tab.addEventListener('click', () => activarPestana(tab.dataset.seccion));
    tab.addEventListener('keydown', (evento) => {
      if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
      evento.preventDefault();
      const delta = evento.key === 'ArrowRight' ? 1 : -1;
      const siguiente = tabs[(indice + delta + tabs.length) % tabs.length];
      siguiente.focus();
      siguiente.click();
    });
  });
}

/* ------------------------------------------------------------
   5. Notificaciones (toasts) y modal de confirmación
   ------------------------------------------------------------ */

function mostrarToast(mensaje, tipo = 'exito') {
  const contenedor = document.getElementById('toast-contenedor');
  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.setAttribute('role', 'status');
  toast.textContent = mensaje;
  contenedor.appendChild(toast);
  setTimeout(() => toast.classList.add('toast-salida'), 3600);
  setTimeout(() => toast.remove(), 3950);
}

let accionModalConfirmar = null;

function abrirModal({
  titulo,
  mensaje,
  textoConfirmar = 'Eliminar',
  conCancelar = true,
  esError = false,
  alConfirmar = null,
}) {
  const fondo = document.getElementById('modal-fondo');
  const modal = document.getElementById('modal');
  document.getElementById('modal-titulo').textContent = titulo;
  document.getElementById('modal-mensaje').textContent = mensaje;
  const botonConfirmar = document.getElementById('modal-confirmar');
  botonConfirmar.textContent = textoConfirmar;
  botonConfirmar.className = esError ? 'btn-secundario' : 'btn-peligro';
  document.getElementById('modal-cancelar').classList.toggle('oculto', !conCancelar);
  modal.classList.toggle('modal-error', esError);
  accionModalConfirmar = alConfirmar;
  fondo.classList.remove('oculto');
  botonConfirmar.focus();
}

function cerrarModal() {
  document.getElementById('modal-fondo').classList.add('oculto');
  accionModalConfirmar = null;
}

function configurarModal() {
  document.getElementById('modal-cancelar').addEventListener('click', cerrarModal);
  document.getElementById('modal-confirmar').addEventListener('click', () => {
    const accion = accionModalConfirmar;
    cerrarModal();
    if (typeof accion === 'function') accion();
  });
  document.getElementById('modal-fondo').addEventListener('click', (evento) => {
    if (evento.target === document.getElementById('modal-fondo')) cerrarModal();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !document.getElementById('modal-fondo').classList.contains('oculto')) {
      cerrarModal();
    }
  });
}

/* ------------------------------------------------------------
   6. Validación de formularios
   ------------------------------------------------------------ */

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REGEX_TELEFONO = /^\+?[0-9\s().-]{7,20}$/;

/**
 * Reglas de validación por campo. Las claves corresponden al
 * atributo "name" de cada control del formulario de la entidad.
 */
const REGLAS = {
  estudiantes: {
    nombre: { requerido: true, tipo: 'texto', minLen: 6, maxLen: 96 },
    tipoDocumento: { requerido: true },
    numeroDocumento: { requerido: true, tipo: 'texto', patron: /^[0-9]{5,20}$/, mensaje: 'El número de documento debe contener solo números (5 a 20 dígitos).' },
    lugarExpedicion: { requerido: true, tipo: 'texto', maxLen: 32 },
    fechaNacimiento: { requerido: true, tipo: 'fecha' },
    idEstudiantil: { requerido: true, tipo: 'texto', minLen: 9, maxLen: 11, patron: /^[A-Za-z0-9-]+$/, mensaje: 'Ingrese un ID estudiantil válido (ej.: U01234567).' },
    cohorte: { requerido: true, tipo: 'texto', patron: /^[0-9]{6}$/, mensaje: 'La cohorte es el identificador de 6 dígitos del semestre de ingreso: año + periodo (1 o 6) + 3 (ej.: 202413).' },
    direccion: { requerido: true, tipo: 'texto', minLen: 8, maxLen: 128 },
    telefono: { requerido: true, tipo: 'telefono' },
    correo: { requerido: true, tipo: 'email', patron: /@unab\.edu\.co$/i, mensaje: 'El correo electrónico debe ser institucional (@unab.edu.co).' },
    eps: { requerido: true, tipo: 'texto', maxLen: 60 },
    contactoEmergenciaNombre: { requerido: true, tipo: 'texto', minLen: 6, maxLen: 96 },
    contactoEmergenciaTelefono: { requerido: true, tipo: 'telefono' },
    representanteLegalNombre: { tipo: 'texto', minLen: 6, maxLen: 96 },
  },
  empresas: {
    nombre: { requerido: true, tipo: 'texto', minLen: 2, maxLen: 48 },
    nit: { requerido: true, tipo: 'texto', maxLen: 14, patron: /^[0-9]{6,12}(\.[0-9]{3})*(-[0-9])?$/, mensaje: 'Ingrese un NIT válido (ej.: 890200499-9 o 890.200.499-9).' },
    direccion: { requerido: true, tipo: 'texto', minLen: 8, maxLen: 128 },
    ciudad: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 48 },
    jornada: { requerido: true },
    jefeGestionHumanaNombre: { requerido: true, tipo: 'texto', minLen: 6, maxLen: 96 },
    jefeGestionHumanaDocumento: { requerido: true, tipo: 'texto', patron: /^[0-9]{5,20}$/, mensaje: 'El número de documento debe contener solo números (5 a 20 dígitos).' },
  },
  practicas: {
    estudiante: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 96 },
    empresa: { requerido: true, tipo: 'texto', minLen: 2, maxLen: 48 },
    semestre: { requerido: true },
    periodoPractica: { requerido: true, tipo: 'numero', min: 1, max: 4 },
    tipoVinculacion: { requerido: true },
    fechaInicio: { requerido: true, tipo: 'fecha' },
    fechaFin: { requerido: true, tipo: 'fecha' },
    diasTrabajo: { tipo: 'dias' },
    mananaInicio: { tipo: 'hora', min: '06:00', max: '08:00' },
    mananaFin: { tipo: 'hora', min: '10:00', max: '12:00' },
    tardeInicio: { tipo: 'hora', min: '12:00', max: '14:00' },
    tardeFin: { tipo: 'hora', min: '17:00', max: '19:00' },
    proyectoTitulo: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 96 },
    proyectoNecesidad: { requerido: true, tipo: 'texto', minLen: 8, maxLen: 240 },
    proyectoDescripcion: { requerido: true, tipo: 'texto', minLen: 8, maxLen: 512 },
    proyectoEntregables: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 240 },
    presentacionPersonal: { requerido: true },
    arl: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 60 },
    pagadorArl: { requerido: true },
    fechaCertificacionSgsst: { requerido: true, tipo: 'fecha' },
    nivelRiesgo: { requerido: true },
    tutorEmpresarialNombre: { requerido: true, tipo: 'texto', minLen: 6, maxLen: 96 },
    tutorEmpresarialCargo: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 64 },
    tutorEmpresarialNumeroDocumento: { requerido: true, tipo: 'texto', patron: /^[0-9]{5,20}$/, mensaje: 'El número de documento debe contener solo números (5 a 20 dígitos).' },
    tutorEmpresarialTelefono: { requerido: true, tipo: 'telefono' },
    tutorEmpresarialCorreo: { requerido: true, tipo: 'email' },
  },
};

/** Lee el valor crudo de un control del formulario. */
function leerValorInput(input) {
  if (input.type === 'checkbox') return input.checked;
  const valor = input.value.trim();
  return valor === '' ? null : valor;
}

/** Recoge los días marcados en el checklist de días de trabajo. */
function leerDiasSeleccionados(form) {
  const casillas = form.elements.diasTrabajo;
  if (!casillas) return [];
  return Array.from(casillas).filter((casilla) => casilla.checked).map((casilla) => casilla.value);
}

/** Valida el formulario de una entidad y devuelve { ok, valores, errores }. */
function validarFormulario(entidad) {
  const form = obtenerForm(entidad);
  const valores = {};
  const errores = {};

  for (const [campo, reglas] of Object.entries(REGLAS[entidad])) {
    // Los grupos de casillas (checklist de días) se recogen de forma especial.
    if (reglas.tipo === 'dias') {
      valores[campo] = leerDiasSeleccionados(form);
      continue;
    }

    const input = form.elements[campo];
    if (!input) continue;
    const valor = leerValorInput(input);

    if (reglas.requerido && (valor === null || valor === '')) {
      errores[campo] = 'Este campo es obligatorio.';
      continue;
    }
    if (valor === null || valor === '') continue;

    switch (reglas.tipo) {
      case 'texto': {
        const texto = String(valor);
        if (reglas.minLen && texto.length < reglas.minLen) {
          errores[campo] = `Debe tener al menos ${reglas.minLen} caracteres.`;
        } else if (reglas.maxLen && texto.length > reglas.maxLen) {
          errores[campo] = `No puede superar ${reglas.maxLen} caracteres.`;
        } else {
          valores[campo] = texto;
        }
        break;
      }
      case 'email': {
        if (!REGEX_EMAIL.test(valor)) {
          errores[campo] = 'Ingrese un correo electrónico válido (ej.: nombre@dominio.com).';
        } else {
          valores[campo] = String(valor);
        }
        break;
      }
      case 'telefono': {
        const digitos = String(valor).replace(/\D/g, '');
        if (!REGEX_TELEFONO.test(valor) || digitos.length < 7) {
          errores[campo] = 'Ingrese un teléfono válido (mínimo 7 dígitos).';
        } else {
          valores[campo] = String(valor);
        }
        break;
      }
      case 'numero': {
        const numero = Number(valor);
        if (!Number.isFinite(numero)) {
          errores[campo] = 'Ingrese un valor numérico válido.';
        } else if (reglas.min !== undefined && numero < reglas.min) {
          errores[campo] = `El valor mínimo permitido es ${reglas.min}.`;
        } else if (reglas.max !== undefined && numero > reglas.max) {
          errores[campo] = `El valor máximo permitido es ${reglas.max}.`;
        } else {
          valores[campo] = numero;
        }
        break;
      }
      case 'fecha': {
        const fecha = String(valor);
        const fechaObjeto = new Date(`${fecha}T00:00:00`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(fechaObjeto.getTime())) {
          errores[campo] = 'Ingrese una fecha válida.';
        } else {
          valores[campo] = fecha;
        }
        break;
      }
      case 'hora': {
        const hora = String(valor);
        if (!/^\d{2}:\d{2}$/.test(hora)) {
          errores[campo] = 'Ingrese una hora válida.';
        } else if (Number(hora.slice(3)) % 30 !== 0) {
          errores[campo] = 'Seleccione la hora en intervalos de 30 minutos (ej.: 07:00, 07:30).';
        } else if (reglas.min && hora < reglas.min) {
          errores[campo] = `La hora mínima permitida es ${reglas.min}.`;
        } else if (reglas.max && hora > reglas.max) {
          errores[campo] = `La hora máxima permitida es ${reglas.max}.`;
        } else {
          valores[campo] = hora;
        }
        break;
      }
      case 'booleano': {
        valores[campo] = !!valor;
        break;
      }
      default: {
        valores[campo] = String(valor);
      }
    }

    if (!errores[campo] && reglas.patron && valores[campo] !== undefined) {
      if (!reglas.patron.test(String(valores[campo]))) {
        errores[campo] = reglas.mensaje || 'El formato del dato no es válido.';
      }
    }
  }

  // Todo campo sin valor válido queda como null para mantener la forma del registro.
  Object.keys(REGLAS[entidad]).forEach((campo) => {
    if (valores[campo] === undefined) valores[campo] = null;
  });

  validacionesAdicionales(entidad, valores, errores);

  Object.entries(errores).forEach(([campo, mensaje]) => marcarError(entidad, campo, mensaje));
  if (Object.keys(errores).length > 0) {
    const primerCampo = Object.keys(errores)[0];
    const input = form.elements[primerCampo];
    if (input instanceof Element) input.focus();
  }

  return { ok: Object.keys(errores).length === 0, valores, errores };
}

/** Validaciones de contexto que dependen de varios campos. */
function validacionesAdicionales(entidad, valores, errores) {
  if (entidad === 'estudiantes') {
    if (valores.fechaNacimiento && valores.fechaNacimiento > hoyISO()) {
      errores.fechaNacimiento = 'La fecha de nacimiento no puede ser posterior al día de hoy.';
    }
    // El representante legal firma el acta de inicio solo si el estudiante es
    // menor de edad (labels.md, FO-23): para mayores es opcional y no viaja
    // en el POST — el acta deja su sección tal cual.
    if (!valores.representanteLegalNombre) {
      const edad = calcularEdad(valores.fechaNacimiento);
      if (edad !== null && edad < 18) {
        errores.representanteLegalNombre = 'El estudiante es menor de edad: indique su representante legal o acudiente.';
      }
    }
  }

  if (entidad === 'empresas') {
    // Sin validaciones extra: los campos del jefe de gestión humana son
    // obligatorios por REGLAS (el acta de inicio los exige completos).
  }

  if (entidad === 'practicas') {
    // Relación con el estudiante: el nombre escrito se resuelve al identificador.
    valores.estudianteId = null;
    valores.empresaId = null;
    if (valores.estudiante) {
      const estudiante = buscarEstudiantePorNombre(valores.estudiante);
      if (!estudiante) {
        errores.estudiante = 'El nombre indicado no coincide con ningún estudiante registrado.';
      } else {
        valores.estudianteId = estudiante.id;
      }
    }
    if (valores.empresa) {
      const empresa = buscarEmpresaPorNombre(valores.empresa);
      if (!empresa) {
        errores.empresa = 'El nombre indicado no coincide con ninguna empresa registrada.';
      } else {
        valores.empresaId = empresa.id;
      }
    }
    // El registro guarda únicamente los identificadores de las relaciones.
    delete valores.estudiante;
    delete valores.empresa;

    // Orden de las fechas y duración en semanas calculada automáticamente.
    valores.duracionSemanas = null;
    if (valores.fechaInicio && valores.fechaFin && valores.fechaFin < valores.fechaInicio) {
      errores.fechaFin = 'La fecha de finalización debe ser igual o posterior a la fecha de inicio.';
    } else if (valores.fechaInicio && valores.fechaFin) {
      const semanas = calcularDuracionSemanas(valores.fechaInicio, valores.fechaFin);
      if (semanas !== null && semanas > 24) {
        errores.fechaFin = 'La duración de la práctica no puede superar las 24 semanas.';
      } else if (semanas !== null) {
        valores.duracionSemanas = semanas;
      }
    }

    // Al menos un día de trabajo.
    if (!valores.diasTrabajo || valores.diasTrabajo.length === 0) {
      errores.diasTrabajo = 'Seleccione al menos un día de trabajo.';
    }

    // Jornada de la mañana: requiere tanto el inicio como la finalización.
    const mananaCompleta = Boolean(valores.mananaInicio) && Boolean(valores.mananaFin);
    if ((valores.mananaInicio || valores.mananaFin) && !mananaCompleta) {
      if (!valores.mananaInicio) errores.mananaInicio = 'Defina tanto el inicio como la finalización de la jornada de la mañana.';
      if (!valores.mananaFin) errores.mananaFin = 'Defina tanto el inicio como la finalización de la jornada de la mañana.';
    } else if (mananaCompleta && valores.mananaFin <= valores.mananaInicio) {
      errores.mananaFin = 'La finalización de la mañana debe ser posterior a la hora de inicio.';
    }
    valores.jornadaManana = mananaCompleta ? { inicio: valores.mananaInicio, fin: valores.mananaFin } : null;

    // Jornada de la tarde: requiere tanto el inicio como la finalización.
    const tardeCompleta = Boolean(valores.tardeInicio) && Boolean(valores.tardeFin);
    if ((valores.tardeInicio || valores.tardeFin) && !tardeCompleta) {
      if (!valores.tardeInicio) errores.tardeInicio = 'Defina tanto el inicio como la finalización de la jornada de la tarde.';
      if (!valores.tardeFin) errores.tardeFin = 'Defina tanto el inicio como la finalización de la jornada de la tarde.';
    } else if (tardeCompleta && valores.tardeFin <= valores.tardeInicio) {
      errores.tardeFin = 'La finalización de la tarde debe ser posterior a la hora de inicio.';
    }
    valores.jornadaTarde = tardeCompleta ? { inicio: valores.tardeInicio, fin: valores.tardeFin } : null;

    // Debe configurarse al menos una jornada (mañana o tarde). El horario
    // registrado se considera igual para todos los días seleccionados,
    // sábados incluidos: no hay jornada especial por día.
    if (!valores.jornadaManana && !valores.jornadaTarde && !errores.mananaInicio && !errores.tardeInicio) {
      errores.mananaInicio = 'Configure al menos una jornada (mañana o tarde).';
    }

    // Las horas sueltas no se almacenan: se guarda la estructura de cada jornada.
    delete valores.mananaInicio;
    delete valores.mananaFin;
    delete valores.tardeInicio;
    delete valores.tardeFin;

    // El curso del periodo en curso no se captura: deriva del semestre ordinal
    // (malla Dual 1:1: I ↔ Segundo, II ↔ Tercero, III ↔ Cuarto, IV ↔ Quinto).
    valores.cursoPractica = cursoDeSemestre(valores.semestre);

    // Periodos de práctica de la vinculación (grupo repetible del formulario):
    // el semestre ordinal de cada fila deriva del semestre capturado y de la
    // fecha de inicio de la práctica (el periodo en curso).
    const leidosPeriodos = leerPeriodos(valores.semestre, valores.fechaInicio);
    if (leidosPeriodos.error) errores.periodos = leidosPeriodos.error;
    valores.periodos = leidosPeriodos.periodos;

    // Rotación por áreas del plan de formación (grupo repetible del
    // formulario): el área y el tutor derivan (curso del periodo en curso y
    // tutor empresarial de la práctica), sin captura propia por fila.
    const leidasRotaciones = leerRotaciones(valores.cursoPractica, valores.tutorEmpresarialNombre);
    if (leidasRotaciones.error) errores.rotaciones = leidasRotaciones.error;
    valores.rotaciones = leidasRotaciones.rotaciones;
  }
}

/* ---------- Grupos repetibles de la práctica (periodos y rotaciones) ---------- */

/** Opciones <option> de los cursos de práctica, con la seleccionada marcada. */
function opcionesCursos(seleccionada) {
  return CURSOS_PRACTICA.map((curso) =>
    `<option value="${esc(curso)}"${curso === seleccionada ? ' selected' : ''}>${esc(curso)}</option>`
  ).join('');
}

/** Fila de un periodo de la vinculación: semestre + fechas de fase aula y práctica + área. */
function filaPeriodoHTML(datos = {}) {
  const valor = (campo) => esc(datos[campo] || '');
  return `
    <div class="grupo-repetible">
      <div class="grupo-repetible-cabecera">
        <strong class="grupo-titulo">Periodo</strong>
      </div>
      <div class="campos">
        <div class="campo">
          <label>Semestre</label>
          <output class="valor-calculado" data-derivado="semestre"></output>
          <small class="nota-campo">Del semestre de la práctica y el inicio de clases de la fila.</small>
        </div>
        <div class="campo">
          <label>Inicio de clases (fase aula) <span class="obligatorio">*</span></label>
          <input type="date" data-campo="inicioClases" value="${valor('inicioClases')}">
          <small class="error-msg"></small>
        </div>
        <div class="campo">
          <label>Fin de clases (fase aula) <span class="obligatorio">*</span></label>
          <input type="date" data-campo="finClases" value="${valor('finClases')}">
          <small class="error-msg"></small>
        </div>
        <div class="campo">
          <label>Inicio de fase práctica <span class="obligatorio">*</span></label>
          <input type="date" data-campo="inicioFasePractica" value="${valor('inicioFasePractica')}">
          <small class="error-msg"></small>
        </div>
        <div class="campo">
          <label>Fin de fase práctica <span class="obligatorio">*</span></label>
          <input type="date" data-campo="finFasePractica" value="${valor('finFasePractica')}">
          <small class="error-msg"></small>
        </div>
        <div class="campo">
          <label>Área de rotación (curso) <span class="obligatorio">*</span></label>
          <select data-campo="areaRotacion">
            <option value="">Seleccione…</option>
            ${opcionesCursos(datos.areaRotacion)}
          </select>
          <small class="error-msg"></small>
        </div>
      </div>
    </div>`;
}

/** Fila de una rotación del plan de formación: área y tutor derivados (displays), actividades, días y objetivo capturados. */
function filaRotacionHTML(datos = {}) {
  const valor = (campo) => esc(datos[campo] || '');
  return `
    <div class="grupo-repetible">
      <div class="grupo-repetible-cabecera">
        <strong class="grupo-titulo">Rotación</strong>
        <button type="button" class="btn-quitar-grupo" title="Quitar rotación" aria-label="Quitar rotación">&times;</button>
      </div>
      <div class="campos">
        <div class="campo">
          <label>Días <span class="obligatorio">*</span></label>
          <input type="number" data-campo="dias" value="${valor('dias')}" min="1" step="1" inputmode="numeric" placeholder="Cantidad numérica">
          <small class="error-msg"></small>
        </div>
        <div class="campo">
          <label>Área de rotación (curso)</label>
          <output class="valor-calculado" data-derivado="area"></output>
        </div>
        <div class="campo">
          <label>Tutor empresarial</label>
          <output class="valor-calculado" data-derivado="tutor"></output>
        </div>
        <div class="campo campo-texto">
          <label>Actividades y tareas de apoyo <span class="obligatorio">*</span></label>
          <textarea data-campo="actividades" rows="2" maxlength="240" placeholder="Qué hará el estudiante en el área">${valor('actividades')}</textarea>
          <small class="error-msg"></small>
        </div>
        <div class="campo campo-texto">
          <label>Objetivo de aprendizaje <span class="obligatorio">*</span></label>
          <textarea data-campo="objetivo" rows="2" maxlength="240" placeholder="Qué debe aprender el estudiante">${valor('objetivo')}</textarea>
          <small class="error-msg"></small>
        </div>
      </div>
    </div>`;
}

/** Lee los inputs marcados con data-campo dentro de una fila del grupo. */
function leerCamposFila(fila) {
  const datos = {};
  for (const input of fila.querySelectorAll('[data-campo]')) {
    datos[input.dataset.campo] = input.value.trim();
  }
  return datos;
}

/** ¿Toda la fila está vacía? (las filas vacías se ignoran al guardar). */
function filaVacia(datos) {
  return !Object.values(datos).some(Boolean);
}

/** Reordena los títulos («Periodo N») tras agregar o quitar filas. */
function renumerarGrupos(contenedor, prefijo) {
  contenedor.querySelectorAll('.grupo-titulo').forEach((titulo, indice) => {
    titulo.textContent = `${prefijo} ${indice + 1}`;
  });
}

/** Limpia el error a nivel de grupo (se recalcula al volver a enviar). */
function limpiarErrorGrupo(idContenedor) {
  const contenedor = document.getElementById(idContenedor);
  if (!contenedor) return;
  contenedor.classList.remove('invalido');
  const mensaje = contenedor.querySelector('.error-msg');
  if (mensaje) mensaje.textContent = '';
}

/** Pinta los valores que ya no se capturan porque derivan de otros campos:
 *  el curso del periodo en curso (del semestre), el semestre ordinal de cada
 *  fila de periodos (del semestre de la práctica y del inicio de clases de la
 *  propia fila), el área de cada rotación (el curso del periodo en curso) y
 *  su tutor (el tutor empresarial de la práctica). Se invoca al agregar filas
 *  y en vivo desde los listeners. */
function actualizarDisplaysCalculados() {
  const semestre = document.getElementById('pra-semestre')?.value || '';
  const fechaInicio = document.getElementById('pra-fechaInicio')?.value || '';
  const curso = cursoDeSemestre(semestre);
  const cursoElemento = document.getElementById('pra-curso-derivado');
  if (cursoElemento) cursoElemento.textContent = curso ? `Curso de la práctica: ${curso}` : '';

  document.querySelectorAll('#lista-periodos .grupo-repetible').forEach((fila) => {
    const salida = fila.querySelector('[data-derivado="semestre"]');
    if (!salida) return;
    const inicio = fila.querySelector('[data-campo="inicioClases"]')?.value || '';
    salida.textContent = semestreDePeriodo(semestre, inicio, fechaInicio) || '—';
  });
  const tutor = document.getElementById('pra-tutorEmpresarialNombre')?.value.trim() || '';
  document.querySelectorAll('#lista-rotaciones .grupo-repetible').forEach((fila) => {
    const salida = fila.querySelector('[data-derivado="area"]');
    if (salida) salida.textContent = curso || '—';
    const salidaTutor = fila.querySelector('[data-derivado="tutor"]');
    if (salidaTutor) salidaTutor.textContent = tutor || '—';
  });
}

/** Agrega una fila al grupo de periodos y renumera los títulos. */
function agregarFilaPeriodo(datos = {}) {
  const contenedor = document.getElementById('lista-periodos');
  contenedor.insertAdjacentHTML('beforeend', filaPeriodoHTML(datos));
  renumerarGrupos(contenedor, 'Periodo');
  limpiarErrorGrupo('grupo-periodos');
  actualizarDisplaysCalculados();
}

/** Agrega una fila al grupo de rotaciones y renumera los títulos. */
function agregarFilaRotacion(datos = {}) {
  const contenedor = document.getElementById('lista-rotaciones');
  contenedor.insertAdjacentHTML('beforeend', filaRotacionHTML(datos));
  renumerarGrupos(contenedor, 'Rotación');
  limpiarErrorGrupo('grupo-rotaciones');
  actualizarDisplaysCalculados();
}

/** Lee y valida los periodos de la vinculación: { periodos } o { periodos, error }.
 *  Recibe el semestre capturado y la fecha de inicio de la práctica para
 *  derivar el semestre ordinal de cada fila (ver semestreDePeriodo). */
function leerPeriodos(semestrePractica, fechaInicioPractica) {
  const periodos = [];
  for (const fila of document.querySelectorAll('#lista-periodos .grupo-repetible')) {
    const datos = leerCamposFila(fila);
    if (filaVacia(datos)) continue;
    periodos.push(datos);
  }

  if (!periodos.length) return { periodos, error: 'Declare al menos un periodo de práctica de la vinculación.' };
  if (periodos.length > MAXIMO_PERIODOS) {
    return { periodos, error: `La vinculación no puede superar los ${MAXIMO_PERIODOS} periodos del programa (semestres − 1).` };
  }
  for (let i = 0; i < periodos.length; i += 1) {
    const periodo = periodos[i];
    const numero = i + 1;
    // El semestre de cada fila (ordinal «Segundo»–«Quinto» de las tablas
    // «Datos de la práctica» de FO-37/FO-23) no se captura: el periodo en
    // curso lleva el «Semestre de la práctica» del encabezado y los demás
    // se ordenan por su propio inicio de clases.
    periodo.semestre = semestreDePeriodo(semestrePractica, periodo.inicioClases, fechaInicioPractica);
    if (!periodo.inicioClases || !periodo.finClases) {
      return { periodos, error: `Periodo ${numero}: complete las fechas de la fase aula.` };
    }
    if (periodo.finClases < periodo.inicioClases) {
      return { periodos, error: `Periodo ${numero}: el fin de clases no puede ser anterior al inicio.` };
    }
    if (!periodo.inicioFasePractica || !periodo.finFasePractica) {
      return { periodos, error: `Periodo ${numero}: complete las fechas de la fase práctica.` };
    }
    if (periodo.finFasePractica < periodo.inicioFasePractica) {
      return { periodos, error: `Periodo ${numero}: el fin de la fase práctica no puede ser anterior al inicio.` };
    }
    if (!CURSOS_PRACTICA.includes(periodo.areaRotacion)) {
      return { periodos, error: `Periodo ${numero}: seleccione el área de rotación (curso del programa).` };
    }
  }
  return { periodos };
}

/** Lee y valida las rotaciones del plan de formación: { rotaciones } o
 *  { rotaciones, error }. El área de cada rotación no se captura: es el curso
 *  del periodo en curso (el plan de formación describe la práctica actual). */
/** Lee y valida las rotaciones del plan de formación: { rotaciones } o
 *  { rotaciones, error }. Ni el área ni el tutor se capturan por fila: el
 *  área es el curso del periodo en curso (el plan de formación describe la
 *  práctica actual) y el tutor es el tutor empresarial de la práctica. */
function leerRotaciones(areaEnCurso, tutorEmpresarial) {
  const rotaciones = [];
  for (const fila of document.querySelectorAll('#lista-rotaciones .grupo-repetible')) {
    const datos = leerCamposFila(fila);
    if (filaVacia(datos)) continue;
    rotaciones.push(datos);
  }

  if (!rotaciones.length) return { rotaciones, error: 'Declare al menos una rotación del plan de formación.' };
  if (rotaciones.length > MAXIMO_ROTACIONES) {
    return { rotaciones, error: `La tabla de rotación del formato admite hasta ${MAXIMO_ROTACIONES} filas.` };
  }
  if (!areaEnCurso) {
    return { rotaciones, error: 'El área de las rotaciones deriva del semestre de la práctica: selecciónelo primero.' };
  }
  if (!tutorEmpresarial) {
    return { rotaciones, error: 'El tutor de las rotaciones es el tutor empresarial de la práctica: defínalo primero.' };
  }
  for (let i = 0; i < rotaciones.length; i += 1) {
    const rotacion = rotaciones[i];
    const numero = i + 1;
    rotacion.area = areaEnCurso;
    rotacion.tutor = tutorEmpresarial;
    if (!rotacion.actividades || !rotacion.dias || !rotacion.objetivo) {
      return { rotaciones, error: `Rotación ${numero}: complete actividades, días y objetivo de aprendizaje.` };
    }
    // «Días» es la CANTIDAD de días que dura la rotación (la tabla de rotación
    // de FO-29 la recibe como número): entero mayor o igual a 1.
    if (!/^\d+$/.test(String(rotacion.dias)) || Number(rotacion.dias) < 1) {
      return { rotaciones, error: `Rotación ${numero}: los días son una cantidad numérica (cuántos días dura la rotación).` };
    }
    rotacion.dias = Number(rotacion.dias);
  }
  return { rotaciones };
}

/** Renderiza el grupo de periodos: tantas filas como «Periodos de práctica»
 *  declare (mínimo una), conservando los datos ya digitados. */
function renderizarPeriodos(lista) {
  const contenedor = document.getElementById('lista-periodos');
  contenedor.innerHTML = '';
  const periodos = Array.isArray(lista) ? lista.filter((item) => item && typeof item === 'object') : [];
  const entrada = document.getElementById('pra-periodoPractica');
  const declarados = Math.min(
    MAXIMO_PERIODOS,
    Math.max(Number(entrada?.value) || 1, periodos.length || 1)
  );
  for (let i = 0; i < declarados; i += 1) agregarFilaPeriodo(periodos[i] || {});
}

/** Sincroniza las filas del grupo con la cantidad declarada en
 *  «Periodos de práctica», conservando lo ya digitado en las filas vigentes. */
function sincronizarFilasPeriodos() {
  const filas = [...document.querySelectorAll('#lista-periodos .grupo-repetible')];
  renderizarPeriodos(filas.map((fila) => leerCamposFila(fila)));
}

/** Renderiza las rotaciones del registro en edición (o una fila vacía inicial). */
function renderizarRotaciones(lista) {
  const contenedor = document.getElementById('lista-rotaciones');
  contenedor.innerHTML = '';
  const rotaciones = Array.isArray(lista) ? lista.filter((item) => item && typeof item === 'object') : [];
  if (!rotaciones.length) {
    agregarFilaRotacion();
    return;
  }
  for (const rotacion of rotaciones) agregarFilaRotacion(rotacion);
}

/** Cableado de los grupos repetibles y de la cantidad declarada de periodos. */
function configurarGruposPractica() {
  document.getElementById('agregar-rotacion').addEventListener('click', () => agregarFilaRotacion());

  // «Periodos de práctica» determina cuántas filas muestra el grupo.
  document.getElementById('pra-periodoPractica').addEventListener('input', sincronizarFilasPeriodos);

  // Valores derivados en vivo: el curso del periodo en curso (del semestre),
  // el semestre ordinal de cada fila (del semestre de la práctica, de la
  // fecha de inicio y del inicio de clases de la propia fila), y el área y el
  // tutor de cada rotación (curso del periodo en curso y tutor empresarial).
  document.getElementById('pra-semestre').addEventListener('change', actualizarDisplaysCalculados);
  document.getElementById('pra-fechaInicio').addEventListener('change', actualizarDisplaysCalculados);
  document.getElementById('pra-tutorEmpresarialNombre').addEventListener('input', actualizarDisplaysCalculados);
  document.getElementById('lista-periodos').addEventListener('input', actualizarDisplaysCalculados);
  document.getElementById('lista-periodos').addEventListener('change', actualizarDisplaysCalculados);

  // Quitar filas por delegación, renumerando los títulos de cada grupo.
  for (const [id, prefijo] of [['lista-rotaciones', 'Rotación']]) {
    document.getElementById(id).addEventListener('click', (evento) => {
      const boton = evento.target.closest('.btn-quitar-grupo');
      if (!boton) return;
      boton.closest('.grupo-repetible').remove();
      renumerarGrupos(document.getElementById(id), prefijo);
    });
  }
}

/** Muestra el mensaje de error junto al campo correspondiente. */
function marcarError(entidad, campo, mensaje) {
  const form = obtenerForm(entidad);

  // Los grupos de casillas (checklist de días) marcan su propio contenedor.
  if (campo === 'diasTrabajo') {
    const contenedor = document.getElementById('grupo-dias-trabajo');
    if (contenedor) {
      contenedor.classList.add('invalido');
      const mensajeElemento = contenedor.querySelector('.error-msg');
      if (mensajeElemento) mensajeElemento.textContent = mensaje;
    }
    return;
  }

  // Los grupos repetibles (periodos y rotaciones) marcan su fieldset.
  if (campo === 'periodos' || campo === 'rotaciones') {
    const contenedor = document.getElementById(`grupo-${campo}`);
    if (contenedor) {
      contenedor.classList.add('invalido');
      const mensajeElemento = contenedor.querySelector('.error-msg');
      if (mensajeElemento) mensajeElemento.textContent = mensaje;
    }
    return;
  }

  const input = form.elements[campo];
  if (!input) return;
  const contenedor = input.closest('.campo') || input.closest('.campo-check');
  if (!contenedor) return;
  contenedor.classList.add('invalido');
  input.setAttribute('aria-invalid', 'true');
  const mensajeElemento = contenedor.querySelector('.error-msg');
  if (mensajeElemento) mensajeElemento.textContent = mensaje;
}

/** Limpia todos los mensajes de error de un formulario. */
function limpiarErrores(form) {
  form.querySelectorAll('.campo.invalido, .campo-check.invalido, .campo-grupo.invalido').forEach((contenedor) => {
    contenedor.classList.remove('invalido');
    const mensaje = contenedor.querySelector('.error-msg');
    if (mensaje) mensaje.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
}

/** Limpia el error de un campo concreto cuando el usuario vuelve a escribir. */
function configurarLimpiezaDeErrores(entidad) {
  const form = obtenerForm(entidad);
  form.addEventListener('input', (evento) => {
    const contenedor = evento.target.closest('.campo, .campo-check, .campo-grupo');
    if (!contenedor || !contenedor.classList.contains('invalido')) return;
    contenedor.classList.remove('invalido');
    const mensaje = contenedor.querySelector('.error-msg');
    if (mensaje) mensaje.textContent = '';
    evento.target.removeAttribute('aria-invalid');
  });
}

/* ------------------------------------------------------------
   7. Datalists de relación (prácticas)
   ------------------------------------------------------------ */

/** Busca un estudiante por su nombre, sin distinguir mayúsculas ni tildes. */
function buscarEstudiantePorNombre(nombre) {
  const objetivo = normalizarTexto(nombre);
  if (!objetivo) return undefined;
  return data.estudiantes.find((estudiante) => normalizarTexto(estudiante.nombre) === objetivo);
}

/** Busca una empresa por su nombre, sin distinguir mayúsculas ni tildes. */
function buscarEmpresaPorNombre(nombre) {
  const objetivo = normalizarTexto(nombre);
  if (!objetivo) return undefined;
  return data.empresas.find((empresa) => normalizarTexto(empresa.nombre) === objetivo);
}

/** Reconstruye las opciones de los datalists de estudiante y empresa.
 *  Estudiantes: nombre en MAYÚSCULAS y SIN TILDES.
 *  Empresas: únicamente el nombre de la empresa. */
function refrescarDatalistsRelacion() {
  poblarDatalist(
    document.getElementById('datalist-estudiantes'),
    data.estudiantes.map((est) => normalizarTexto(est.nombre))
  );
  poblarDatalist(
    document.getElementById('datalist-empresas'),
    data.empresas.map((emp) => emp.nombre)
  );
  actualizarAvisoPracticas();
}

/** Puebla un datalist con una lista de valores (sin duplicados). */
function poblarDatalist(datalist, valores) {
  if (!datalist) return;
  datalist.innerHTML = '';
  [...new Set(valores)].forEach((valor) => {
    const opcion = document.createElement('option');
    opcion.value = valor;
    datalist.appendChild(opcion);
  });
}

/** Ajusta el texto de un input de relación al valor canónico del datalist
 *  cuando el nombre escrito coincide con un registro existente. */
function canonicalizarInputRelacion(idInput) {
  const input = document.getElementById(idInput);
  if (!input || !input.value.trim()) return;
  if (idInput === 'pra-estudiante') {
    const estudiante = buscarEstudiantePorNombre(input.value);
    if (estudiante) input.value = normalizarTexto(estudiante.nombre);
  } else if (idInput === 'pra-empresa') {
    const empresa = buscarEmpresaPorNombre(input.value);
    if (empresa) input.value = empresa.nombre;
  }
}

/** Muestra el aviso del formulario de práctica cuando faltan registros previos. */
function actualizarAvisoPracticas() {
  const aviso = document.getElementById('aviso-practicas');
  const sinEstudiantes = data.estudiantes.length === 0;
  const sinEmpresas = data.empresas.length === 0;
  if (!sinEstudiantes && !sinEmpresas) {
    aviso.classList.add('oculto');
    return;
  }
  let mensaje;
  if (sinEstudiantes && sinEmpresas) {
    mensaje = 'Para registrar una práctica es necesario que exista al menos un estudiante y una empresa registrados.';
  } else if (sinEstudiantes) {
    mensaje = 'Para registrar una práctica registre primero al menos un estudiante.';
  } else {
    mensaje = 'Para registrar una práctica registre primero al menos una empresa.';
  }
  aviso.textContent = mensaje;
  aviso.classList.remove('oculto');
}

/* ------------------------------------------------------------
   8. Render de tablas y filas de detalle
   ------------------------------------------------------------ */

const ICONO_EDITAR = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
  </svg>`;

const ICONO_ELIMINAR = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polyline points="3 6 5 6 21 6"/>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    <line x1="10" y1="11" x2="10" y2="17"/>
    <line x1="14" y1="11" x2="14" y2="17"/>
  </svg>`;

const ICONO_DOCUMENTOS = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
    <polyline points="10 9 9 9 8 9"/>
  </svg>`;

/** Botones de acción de una fila. El botón de documentos solo existe en prácticas. */
function botonesAccion(id, entidad) {
  const botonDocumentos =
    entidad === 'practicas'
      ? `<button type="button" class="btn-mini btn-mini-documentos" data-accion="documentos" data-id="${id}" title="Generar documentos" aria-label="Generar documentos">${ICONO_DOCUMENTOS}</button>`
      : '';
  return `
    <div class="acciones-fila">
      <button type="button" class="btn-mini btn-mini-editar" data-accion="editar" data-id="${id}" title="Editar" aria-label="Editar">${ICONO_EDITAR}</button>
      ${botonDocumentos}
      <button type="button" class="btn-mini btn-mini-eliminar" data-accion="eliminar" data-id="${id}" title="Eliminar" aria-label="Eliminar">${ICONO_ELIMINAR}</button>
    </div>`;
}

/** Fila resumen de un estudiante. */
function filaEstudiante(r) {
  return `
    <tr class="fila-resumen" data-id="${r.id}" title="Ver" aria-expanded="false">
      <td>${r.id}</td>
      <td>${esc(r.nombre)}</td>
      <td>${esc(r.tipoDocumento)} ${esc(r.numeroDocumento)}</td>
      <td>${esc(r.idEstudiantil) || '—'}</td>
      <td>${esc(r.cohorte) || '—'}</td>
      <td>${esc(r.telefono) || '—'}</td>
      <td>${esc(r.correo) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id, 'estudiantes')}</td>
    </tr>`;
}

/** Fila resumen de una empresa. */
function filaEmpresa(r) {
  return `
    <tr class="fila-resumen" data-id="${r.id}" title="Ver" aria-expanded="false">
      <td>${r.id}</td>
      <td>${esc(r.nombre)}</td>
      <td>${esc(r.nit)}</td>
      <td>${esc(r.ciudad) || '—'}</td>
      <td>${esc(r.direccion)}</td>
      <td>${esc(r.jefeGestionHumanaNombre) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id, 'empresas')}</td>
    </tr>`;
}

/** Fila resumen de una práctica (resuelve las relaciones por ID). */
function filaPractica(r) {
  const estudiante = buscarPorId('estudiantes', r.estudianteId);
  const empresa = buscarPorId('empresas', r.empresaId);
  const fechas = r.fechaInicio || r.fechaFin
    ? `${formatearFecha(r.fechaInicio)} – ${formatearFecha(r.fechaFin)}`
    : '—';
  return `
    <tr class="fila-resumen" data-id="${r.id}" title="Ver" aria-expanded="false">
      <td>${r.id}</td>
      <td>${estudiante ? esc(estudiante.nombre) : '<em>No encontrado</em>'}</td>
      <td>${empresa ? esc(empresa.nombre) : '<em>No encontrado</em>'}</td>
      <td>${esc(r.semestre) || '—'}</td>
      <td>${esc(r.cursoPractica) || '—'}</td>
      <td>${fechas}</td>
      <td>${esc(r.tutorEmpresarialNombre) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id, 'practicas')}</td>
    </tr>`;
}

/** Renderiza la tabla completa de una entidad. */
function renderTabla(entidad) {
  const tbody = document.getElementById(`tbody-${entidad}`);
  document.getElementById(`badge-${entidad}`).textContent = String(data[entidad].length);
  document.getElementById(`eliminar-todos-${SINGULAR[entidad]}`).disabled = data[entidad].length === 0;

  if (!data[entidad].length) {
    tbody.innerHTML = `
      <tr class="fila-vacia">
        <td colspan="${COLUMNAS[entidad]}">${MENSAJES[entidad].vacio}</td>
      </tr>`;
    return;
  }

  const filas = data[entidad].map((registro) => {
    if (entidad === 'estudiantes') return filaEstudiante(registro);
    if (entidad === 'empresas') return filaEmpresa(registro);
    return filaPractica(registro);
  });
  tbody.innerHTML = filas.join('');
}

/* ---------- Definición de las vistas de detalle ---------- */

const DETALLES = {
  estudiantes: [
    {
      titulo: 'Datos personales',
      campos: [
        ['nombre', 'Nombre completo'],
        ['tipoDocumento', 'Tipo de documento'],
        ['numeroDocumento', 'Número de documento'],
        ['lugarExpedicion', 'Lugar de expedición'],
        ['fechaNacimiento', 'Fecha de nacimiento'],
        ['direccion', 'Dirección de residencia'],
      ],
    },
    {
      titulo: 'Datos académicos',
      campos: [
        ['idEstudiantil', 'ID estudiantil'],
        ['cohorte', 'Cohorte (semestre de ingreso)'],
        ['representanteLegalNombre', 'Representante legal o acudiente'],
      ],
    },
    {
      titulo: 'Contacto',
      campos: [
        ['telefono', 'Número de teléfono'],
        ['correo', 'Correo electrónico'],
        ['eps', 'EPS'],
      ],
    },
    {
      titulo: 'Contacto de emergencia',
      campos: [
        ['contactoEmergenciaNombre', 'Nombre completo'],
        ['contactoEmergenciaTelefono', 'Número de teléfono'],
      ],
    },
  ],
  empresas: [
    {
      titulo: 'Datos generales',
      campos: [
        ['nombre', 'Nombre'],
        ['nit', 'NIT'],
        ['direccion', 'Dirección'],
        ['ciudad', 'Ciudad'],
        ['jornada', 'Jornada'],
      ],
    },
    {
      titulo: 'Jefe de gestión humana',
      campos: [
        ['jefeGestionHumanaNombre', 'Nombre completo'],
        ['jefeGestionHumanaDocumento', 'Número de documento'],
      ],
    },
  ],
  practicas: [
    {
      titulo: 'Vinculación y contexto',
      campos: [
        ['estudianteId', 'Estudiante'],
        ['empresaId', 'Empresa'],
        ['semestre', 'Semestre de la práctica'],
        ['periodoPractica', 'Periodos de práctica'],
        ['cursoPractica', 'Curso / área de rotación'],
        ['tipoVinculacion', 'Tipo de vinculación'],
      ],
    },
    {
      titulo: 'Fechas',
      campos: [
        ['fechaInicio', 'Fecha de inicio'],
        ['fechaFin', 'Fecha de finalización'],
        ['duracionSemanas', 'Duración (semanas)'],
      ],
    },
    {
      titulo: 'Horario de práctica',
      campos: [
        ['diasTrabajo', 'Días de trabajo'],
        ['jornadaManana', 'Jornada de la mañana'],
        ['jornadaTarde', 'Jornada de la tarde'],
      ],
    },
    {
      titulo: 'Periodos de la vinculación',
      campos: [
        ['periodos', 'Periodos de práctica'],
        ['numeroPracticas', 'Número de prácticas'],
      ],
    },
    {
      titulo: 'Rotación por áreas',
      campos: [
        ['rotaciones', 'Rotaciones del plan de formación'],
      ],
    },
    {
      titulo: 'Proyecto empresarial',
      campos: [
        ['proyectoTitulo', 'Título'],
        ['proyectoNecesidad', 'Necesidad'],
        ['proyectoDescripcion', 'Descripción'],
        ['proyectoEntregables', 'Entregables'],
        ['presentacionPersonal', 'Presentación personal'],
      ],
    },
    {
      titulo: 'Seguridad social',
      campos: [
        ['arl', 'ARL'],
        ['pagadorArl', 'Pagador de la ARL'],
        ['fechaCertificacionSgsst', 'Fecha de expedición de la certificación SG-SST'],
        ['nivelRiesgo', 'Nivel de riesgo'],
      ],
    },
    {
      titulo: 'Tutor empresarial',
      campos: [
        ['tutorEmpresarialNombre', 'Nombre completo'],
        ['tutorEmpresarialCargo', 'Cargo'],
        ['tutorEmpresarialNumeroDocumento', 'Número de documento'],
        ['tutorEmpresarialTelefono', 'Teléfono'],
        ['tutorEmpresarialCorreo', 'Correo electrónico'],
      ],
    },
  ],
};

/** Formatea un campo para la vista de detalle. */
function formatearCampo(entidad, clave, registro) {
  const valor = registro[clave];

  if (clave === 'estudianteId') {
    const estudiante = buscarPorId('estudiantes', valor);
    return estudiante ? esc(`${estudiante.nombre} · ID ${estudiante.idEstudiantil || 'sin ID'}`) : 'Registro no encontrado';
  }
  if (clave === 'empresaId') {
    const empresa = buscarPorId('empresas', valor);
    return empresa ? esc(`${empresa.nombre} · NIT ${empresa.nit || 'sin NIT'}`) : 'Registro no encontrado';
  }
  if (clave === 'diasTrabajo') {
    return Array.isArray(valor) && valor.length ? esc(valor.join(', ')) : '—';
  }
  if (clave === 'jornadaManana' || clave === 'jornadaTarde') {
    return valor && valor.inicio && valor.fin ? esc(`${valor.inicio} a ${valor.fin}`) : '—';
  }
  if (clave === 'periodos') {
    if (!Array.isArray(valor) || !valor.length) return '—';
    return valor.map((periodo) => {
      const fechas = `${formatearFecha(periodo.inicioFasePractica)} – ${formatearFecha(periodo.finFasePractica)}`;
      return esc(`${periodo.semestre} · aula: ${formatearFecha(periodo.inicioClases)} – ${formatearFecha(periodo.finClases)} · práctica: ${fechas} · ${periodo.areaRotacion}`);
    }).join('<br>');
  }
  if (clave === 'rotaciones') {
    if (!Array.isArray(valor) || !valor.length) return '—';
    return valor.map((rotacion) => esc(`${rotacion.area} · ${rotacion.dias} · ${rotacion.tutor} · ${rotacion.objetivo}`)).join('<br>');
  }
  if (clave === 'numeroPracticas') {
    if (registro.periodoPractica != null) return String(registro.periodoPractica);
    return Array.isArray(registro.periodos) ? String(registro.periodos.length) : '—';
  }
  if (valor === null || valor === undefined || valor === '') return '—';
  if (clave.startsWith('fecha')) return formatearFecha(valor);
  if (clave === 'tipoDocumento') return esc(TIPOS_DOCUMENTO[valor] || valor);
  if (clave === 'nivelRiesgo') return esc(NIVELES_RIESGO[valor] || valor);
  return esc(String(valor));
}

/** Construye la fila de detalle (toda la información del registro). */
function construirFilaDetalle(entidad, registro) {
  const grupos = DETALLES[entidad]
    .map((grupo) => {
      const items = grupo.campos
        .map(([clave, etiqueta]) => {
          const texto = formatearCampo(entidad, clave, registro);
          return `
            <div class="detalle-item">
              <span class="detalle-etiqueta">${etiqueta}</span>
              <span class="detalle-valor">${texto}</span>
            </div>`;
        })
        .join('');
      return `
        <div class="detalle-grupo">
          <h4>${grupo.titulo}</h4>
          <div class="detalle-items">${items}</div>
        </div>`;
    })
    .join('');

  return `
    <tr class="fila-detalle oculto">
      <td colspan="${COLUMNAS[entidad]}">
        <div class="detalle-grid">${grupos}</div>
      </td>
    </tr>`;
}

/** Muestra u oculta la fila de detalle de un registro. */
function alternarDetalle(entidad, id) {
  const tbody = document.getElementById(`tbody-${entidad}`);
  const fila = tbody.querySelector(`tr.fila-resumen[data-id="${id}"]`);
  if (!fila) return;

  let detalle = fila.nextElementSibling;
  if (!detalle || !detalle.classList.contains('fila-detalle')) {
    const registro = buscarPorId(entidad, id);
    if (!registro) return;
    fila.insertAdjacentHTML('afterend', construirFilaDetalle(entidad, registro));
    detalle = fila.nextElementSibling;
  }

  const oculto = detalle.classList.toggle('oculto');
  fila.title = oculto ? 'Ver' : 'Ocultar';
  fila.setAttribute('aria-expanded', String(!oculto));
}

/* ------------------------------------------------------------
   8b. Generación y descarga de documentos (prácticas)
   ------------------------------------------------------------ */

/** Documentos disponibles, según la sección 1 de analisis-campos.md. */
const DOCUMENTOS = [
  { codigo: 'GDO02-02-FO-20', nombre: 'Compromiso del tutor/instructor durante la práctica Dual', extension: 'docx' },
  { codigo: 'GDO02-02-FO-37', nombre: 'Carta de presentación de practicantes de la modalidad Dual', extension: 'docx' },
  { codigo: 'GRI03-01-FO-22', nombre: 'Supervisión de condiciones iniciales de seguridad y salud en la práctica — Dual', extension: 'docx' },
  { codigo: 'GRI03-01-FO-23', nombre: 'Acta de inicio para fase práctica — programa Dual', extension: 'docx' },
  { codigo: 'GDO02-02-FO-24', nombre: 'Informe de Seguimiento fase práctica', extension: 'xlsx' },
  { codigo: 'GDO02-02-FO-29', nombre: 'Plan de Formación en la Organización', extension: 'xlsx' },
  { codigo: 'GDO02-02-FO-30', nombre: 'Evaluación del Proyecto Empresarial', extension: 'xlsx' },
];

/** Ícono representativo del documento según su extensión de archivo. */
function iconoExtension(extension) {
  const estilos = {
    docx: { color: '#2b579a', etiqueta: 'DOC' },
    xlsx: { color: '#217346', etiqueta: 'XLS' },
    pdf: { color: '#c62f2f', etiqueta: 'PDF' },
  };
  const estilo = estilos[String(extension).toLowerCase()] || { color: '#5b6b7d', etiqueta: 'DOC' };
  return `
    <svg width="26" height="32" viewBox="0 0 26 32" aria-hidden="true">
      <path d="M3 1h13l7 7v21a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="${estilo.color}"/>
      <path d="M16 1v6a1 1 0 0 0 1 1h6z" fill="rgba(255,255,255,0.45)"/>
      <text x="13" y="24" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="8" font-weight="700" fill="#ffffff">${estilo.etiqueta}</text>
    </svg>`;
}

/** Indica si hay un lote de descargas de documentos en curso. */
let descargaDocumentosEnCurso = false;

/** Práctica cuyos documentos genera el modal abierto en este momento. */
let practicaDocumentos = null;

/** Abre el modal de generación de documentos para una práctica registrada. */
function abrirModalDocumentos(entidad, id) {
  if (entidad !== 'practicas') return;
  const registro = buscarPorId('practicas', id);
  if (!registro) return;
  practicaDocumentos = registro;

  document.getElementById('modal-documentos-subtitulo').textContent =
    `Documentos de la práctica ${descripcionRegistro('practicas', registro)}`;

  ocultarProgresoDescarga();
  renderizarListaDocumentos();
  document.getElementById('modal-documentos-fondo').classList.remove('oculto');
  document.getElementById('check-todos-documentos').focus();
}

/** Cierra el modal de generación de documentos. */
function cerrarModalDocumentos() {
  document.getElementById('modal-documentos-fondo').classList.add('oculto');
}

/** Construye la lista de documentos disponibles con su selección individual. */
function renderizarListaDocumentos() {
  const contenedor = document.getElementById('lista-documentos');
  contenedor.innerHTML = DOCUMENTOS.map((documento) => `
    <label class="documento-item">
      <input type="checkbox" class="documento-check" data-codigo="${documento.codigo}">
      <span class="documento-icono">${iconoExtension(documento.extension)}</span>
      <span class="documento-info">
        <span class="documento-codigo">${documento.codigo}.${documento.extension}</span>
        <span class="documento-nombre">${esc(documento.nombre)}</span>
      </span>
    </label>`).join('');

  const checkTodos = document.getElementById('check-todos-documentos');
  checkTodos.checked = false;
  checkTodos.indeterminate = false;
  actualizarEstadoModalDocumentos();
}

/** Códigos de los documentos marcados en el modal. */
function codigosSeleccionados() {
  return Array.from(document.querySelectorAll('#lista-documentos .documento-check'))
    .filter((casilla) => casilla.checked)
    .map((casilla) => casilla.dataset.codigo);
}

/** Sincroniza «Seleccionar todos» y el botón de descarga con la selección actual. */
function actualizarEstadoModalDocumentos() {
  const casillas = Array.from(document.querySelectorAll('#lista-documentos .documento-check'));
  const seleccionadas = casillas.filter((casilla) => casilla.checked).length;

  const checkTodos = document.getElementById('check-todos-documentos');
  checkTodos.checked = casillas.length > 0 && seleccionadas === casillas.length;
  checkTodos.indeterminate = seleccionadas > 0 && seleccionadas < casillas.length;

  const boton = document.getElementById('modal-documentos-descargar');
  if (descargaDocumentosEnCurso) {
    boton.disabled = true;
    boton.textContent = 'Descargando…';
    return;
  }
  boton.disabled = seleccionadas === 0;
  boton.textContent = seleccionadas === 0 ? 'Descargar' : `Descargar (${seleccionadas})`;
}

/** Campos que viajan al servidor por entidad (espejo de lib/esquema-datos.js). */
const CAMPOS_DATOS = {
  estudiante: [
    'nombre', 'tipoDocumento', 'numeroDocumento', 'lugarExpedicion', 'fechaNacimiento',
    'idEstudiantil', 'cohorte', 'direccion', 'telefono', 'correo', 'eps',
    'contactoEmergenciaNombre', 'contactoEmergenciaTelefono', 'representanteLegalNombre',
  ],
  empresa: [
    'nombre', 'nit', 'direccion', 'ciudad', 'jornada',
    'jefeGestionHumanaNombre', 'jefeGestionHumanaDocumento',
  ],
  practica: [
    'semestre', 'periodoAcademico', 'periodoPractica', 'cursoPractica', 'tipoVinculacion', 'fechaInicio', 'fechaFin',
    'diasTrabajo', 'jornadaManana', 'jornadaTarde',
    'proyectoTitulo', 'proyectoNecesidad', 'proyectoDescripcion', 'proyectoEntregables',
    'presentacionPersonal', 'duracionSemanas', 'duracionDias', 'periodos', 'rotaciones', 'arl',
    'pagadorArl', 'fechaCertificacionSgsst', 'nivelRiesgo', 'tutorEmpresarialNombre', 'tutorEmpresarialCargo',
    'tutorEmpresarialNumeroDocumento', 'tutorEmpresarialTelefono', 'tutorEmpresarialCorreo',
  ],
};

/** Copia de un registro solo los campos que exige el contrato del servidor. */
function copiarCamposDatos(registro, campos) {
  const datos = {};
  for (const campo of campos) {
    if (registro && registro[campo] !== undefined) datos[campo] = registro[campo];
  }
  return datos;
}

/** Arma el objeto `datos` ({ sesion, estudiante, empresa, practica }) del POST. */
function armarDatosDocumento(practica) {
  const estudiante = buscarPorId('estudiantes', practica.estudianteId) || {};
  const empresa = buscarPorId('empresas', practica.empresaId) || {};

  const datos = {
    sesion: armarSesionDatos(),
    estudiante: copiarCamposDatos(estudiante, CAMPOS_DATOS.estudiante),
    empresa: copiarCamposDatos(empresa, CAMPOS_DATOS.empresa),
    practica: copiarCamposDatos(practica, CAMPOS_DATOS.practica),
  };

  // Campos del contrato que no viven en localStorage: se derivan al armar.
  datos.estudiante.edad = calcularEdad(estudiante.fechaNacimiento);
  // El representante legal firma el acta solo si el estudiante es menor de
  // edad: para mayores se omite del POST y el acta no toca su sección.
  if ((datos.estudiante.edad ?? 0) >= 18) delete datos.estudiante.representanteLegalNombre;
  datos.practica.estudiante = estudiante.nombre || null;
  datos.practica.empresa = empresa.nombre || null;
  const semanas = datos.practica.duracionSemanas ?? calcularDuracionSemanas(practica.fechaInicio, practica.fechaFin);
  datos.practica.duracionSemanas = semanas;

  // «Días de práctica» (FO-29): suma de los días de las rotaciones del plan
  // de formación; sin rotaciones queda null y la celda se deja en blanco.
  const rotaciones = Array.isArray(datos.practica.rotaciones) ? datos.practica.rotaciones : [];
  const diasRotacion = rotaciones.reduce((suma, rotacion) => {
    const dias = Number(rotacion?.dias);
    return Number.isInteger(dias) && dias > 0 ? suma + dias : suma;
  }, 0);
  datos.practica.duracionDias = diasRotacion > 0 ? diasRotacion : null;

  // «Periodo de Práctica» / «Período de práctica» (FO-29/FO-24): identificador
  // académico de 6 dígitos en que se cursa la práctica, derivado de la fecha
  // de inicio (no la cantidad de periodos, que es periodoPractica).
  datos.practica.periodoAcademico = identificadorSemestre(datos.practica.fechaInicio);

  // «Semestre de la práctica» de las filas de las tablas «Datos de la
  // práctica» (FO-37/FO-23): ordinal del semestre de cada periodo (el en
  // curso lleva el semestre capturado; los demás se ordenan por su inicio de
  // clases). Se re-deriva aquí para pisar los identificadores de 6 dígitos
  // que persisten los registros previos al cambio.
  const periodos = Array.isArray(datos.practica.periodos) ? datos.practica.periodos : [];
  periodos.forEach((periodo) => {
    if (periodo && typeof periodo === 'object') {
      periodo.semestre = semestreDePeriodo(
        datos.practica.semestre,
        periodo.inicioClases,
        datos.practica.fechaInicio
      );
    }
  });

  // «Número de prácticas» de la carta (FO-37): la cantidad de periodos que
  // comprende la vinculación («Periodos de práctica» del formulario); para
  // registros previos al campo, la de periodos registrados.
  datos.practica.numeroPracticas = datos.practica.periodoPractica
    ?? (Array.isArray(datos.practica.periodos) ? datos.practica.periodos.length : 0);

  // Verificaciones institucionales de FO-22 (tabla «ASPECTOS A VERIFICAR POR
  // PARTE DE LA UNIVERSIDAD»): la casilla «SÍ» de la fila de afiliación a la
  // ARL y de la fila de capacitación SG-SST se marca SIEMPRE — no se capturan
  // en el formulario. La fila de afiliación lleva además las fechas de la
  // práctica y el nivel de riesgo (ranuras propias del mapa); la de
  // capacitación, la fecha de expedición de su certificación (capturada).
  datos.practica.afiliadoArl = 'Sí';
  datos.practica.capacitacionSgsst = 'Sí';

  // FO-29: la casilla AM lleva la hora de inicio de la mañana, la PM la hora
  // de fin de la tarde y «Sábados» la jornada completa cuando se labora ese
  // día — el horario registrado se considera igual para todos los días.
  datos.practica.horarioMananaInicio = datos.practica.jornadaManana?.inicio || null;
  datos.practica.horarioTardeFin = datos.practica.jornadaTarde?.fin || null;
  const sabadoTrabajado = (datos.practica.diasTrabajo || []).includes('Sábado');
  const inicioJornada = datos.practica.jornadaManana?.inicio || datos.practica.jornadaTarde?.inicio || null;
  const finJornada = datos.practica.jornadaTarde?.fin || datos.practica.jornadaManana?.fin || null;
  datos.practica.horarioSabado = sabadoTrabajado && inicioJornada && finJornada
    ? `${inicioJornada} a ${finJornada}`
    : null;
  return datos;
}

/**
 * Arma el bloque `sesion` del POST: la sesión estática del coordinador
 * (etapa de entrega). Espejo de valores del bloque `sesion` de
 * lib/esquema-datos.js — la fecha siempre es la del momento de la descarga.
 * Los datos personales de la coordinadora no van aquí: el servidor los
 * inyecta desde las variables de entorno (COORDINADOR_* en .env).
 */
function armarSesionDatos() {
  const ahora = new Date();
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return {
    facultad: SESION.facultad,
    programa: SESION.programa,
    snies: SESION.snies,
    modalidad: SESION.modalidad,
    semestresPrograma: SESION.semestresPrograma,
    coordinadorNombre: SESION.coordinador.nombre,
    coordinadorCargo: SESION.coordinador.cargo,
    fechaActual: hoyISO(),
    fechaDia: String(ahora.getDate()),
    fechaMes: meses[ahora.getMonth()],
    fechaAnio: String(ahora.getFullYear()),
    maximoSenaMeses: String(MAXIMO_SENA_MESES),
    maximoSenaAnios: String(MAXIMO_SENA_MESES / 12),
    maximoSenaMesesContinuos: `${MAXIMO_SENA_MESES} meses continuos (${MAXIMO_SENA_MESES / 12} años)`,
    maximoSenaAniosContinuos: `${MAXIMO_SENA_MESES / 12} años (${MAXIMO_SENA_MESES} meses continuos)`,
  };
}

/** Descarga y guarda en el equipo el formato diligenciado, vía POST al servidor local. */
async function descargarDocumento(codigo, datos) {
  // El ciclo completo: solicitud -> diligenciamiento -> archivo guardado.
  const inicio = performance.now();
  let respuesta;
  try {
    respuesta = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, datos }),
    });
  } catch {
    const error = new Error('sin conexión con el servidor local');
    error.esConexion = true;
    throw error;
  }

  if (!respuesta.ok) {
    let detalle = `HTTP ${respuesta.status}`;
    try {
      const cuerpo = await respuesta.json();
      if (cuerpo && cuerpo.error) detalle = cuerpo.error;
    } catch {
      // La respuesta no trajo JSON: se conserva el detalle HTTP.
    }
    throw new Error(detalle);
  }

  const blob = await respuesta.blob();
  let nombre = codigo;
  const disposition = respuesta.headers.get('content-disposition') || '';
  const coincidencia = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  if (coincidencia) {
    try {
      nombre = decodeURIComponent(coincidencia[1]);
    } catch {
      nombre = coincidencia[1];
    }
  }

  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  console.log(`[tiempos] ${codigo}: ${((performance.now() - inicio) / 1000).toFixed(1)}s desde la solicitud hasta el archivo guardado.`);
}

/* ---------- Barras de progreso de la descarga ---------- */

/** Temporizador de la animación del documento en curso. */
let temporizadorProgreso = null;

/** Muestra la sección de progreso con la barra global en su estado inicial. */
function iniciarProgresoDescarga(total) {
  document.getElementById('progreso-global-texto').textContent = `Documentos: 0 de ${total}`;
  document.getElementById('progreso-global-relleno').style.width = '0%';
  document.getElementById('progreso-actual-texto').textContent = '';
  document.getElementById('descarga-progreso').classList.remove('oculto');
}

/** Lleva la barra global a los documentos ya descargados. */
function actualizarProgresoGlobal(descargados, total) {
  document.getElementById('progreso-global-texto').textContent = `Documentos: ${descargados} de ${total}`;
  document.getElementById('progreso-global-relleno').style.width = `${(descargados / total) * 100}%`;
}

/** Anima los puntos suspensivos de progreso del documento en curso. */
function iniciarProgresoDocumento(codigo) {
  detenerProgresoDocumento();
  let puntos = 1;
  const texto = document.getElementById('progreso-actual-texto');
  texto.textContent = `Diligenciando ${codigo}.`;

  temporizadorProgreso = setInterval(() => {
    puntos = (puntos % 3) + 1;
    texto.textContent = `Diligenciando ${codigo}${'.'.repeat(puntos)}`;
  }, 400);
}

/** Detiene la animación del documento en curso. */
function detenerProgresoDocumento() {
  if (temporizadorProgreso) {
    clearInterval(temporizadorProgreso);
    temporizadorProgreso = null;
  }
}

/** Indica que el documento en curso finalizó correctamente. */
function terminarProgresoDocumento() {
  detenerProgresoDocumento();
  document.getElementById('progreso-actual-texto').textContent = 'Documento listo.';
}

/** Indica que el documento en curso falló. */
function fallarProgresoDocumento() {
  detenerProgresoDocumento();
  document.getElementById('progreso-actual-texto').textContent = 'Documento con error.';
}

/** Oculta la sección de progreso y cancela cualquier animación pendiente. */
function ocultarProgresoDescarga() {
  detenerProgresoDocumento();
  document.getElementById('descarga-progreso').classList.add('oculto');
}

/** Descarga, uno por uno, los documentos seleccionados en el modal. */
async function descargarDocumentosSeleccionados() {
  if (descargaDocumentosEnCurso) return;
  const codigos = codigosSeleccionados();
  if (!codigos.length) return;

  if (!practicaDocumentos) return;
  const datos = armarDatosDocumento(practicaDocumentos);

  descargaDocumentosEnCurso = true;
  actualizarEstadoModalDocumentos();
  iniciarProgresoDescarga(codigos.length);
  const inicioLote = performance.now();

  let descargados = 0;
  const fallidos = [];
  let falloDeConexion = false;

  try {
    for (const codigo of codigos) {
      iniciarProgresoDocumento(codigo);
      try {
        await descargarDocumento(codigo, datos);
        descargados += 1;
        terminarProgresoDocumento();
        actualizarProgresoGlobal(descargados, codigos.length);
      } catch (error) {
        if (error.esConexion) falloDeConexion = true;
        fallidos.push(`${codigo}: ${error.message}`);
        fallarProgresoDocumento();
      }
    }
  } finally {
    detenerProgresoDocumento();
    descargaDocumentosEnCurso = false;
    actualizarEstadoModalDocumentos();
  }

  console.log(`[tiempos] lote: ${descargados} de ${codigos.length} documento(s) en ${((performance.now() - inicioLote) / 1000).toFixed(1)}s.`);

  if (descargados > 0) mostrarToast(`${descargados} documento(s) descargado(s) correctamente.`, 'exito');
  if (fallidos.length > 0) {
    mostrarToast(`No se pudieron descargar: ${fallidos.join(' · ')}`, 'error');
    if (falloDeConexion && descargados === 0) {
      mostrarToast('Ejecute el servidor local (pnpm dev) y abra la aplicación en http://localhost:3000.', 'info');
    }
  }
}

/** Cableado de eventos del modal de generación de documentos. */
function configurarModalDocumentos() {
  document.getElementById('modal-documentos-cancelar').addEventListener('click', cerrarModalDocumentos);
  document.getElementById('modal-documentos-descargar').addEventListener('click', descargarDocumentosSeleccionados);

  document.getElementById('modal-documentos-fondo').addEventListener('click', (evento) => {
    if (evento.target === document.getElementById('modal-documentos-fondo')) cerrarModalDocumentos();
  });

  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !document.getElementById('modal-documentos-fondo').classList.contains('oculto')) {
      cerrarModalDocumentos();
    }
  });

  // Selección individual: al hacer clic sobre un documento se marca o desmarca.
  document.getElementById('lista-documentos').addEventListener('change', (evento) => {
    if (evento.target.classList.contains('documento-check')) actualizarEstadoModalDocumentos();
  });

  // Selección de todos los documentos disponibles.
  document.getElementById('check-todos-documentos').addEventListener('change', (evento) => {
    const marcado = evento.target.checked;
    document.querySelectorAll('#lista-documentos .documento-check').forEach((casilla) => {
      casilla.checked = marcado;
    });
    actualizarEstadoModalDocumentos();
  });
}

/* ------------------------------------------------------------
   8c. Carga de datos desde archivos (estudiantes y empresas)
   ------------------------------------------------------------ */

/** Plantillas de importación por entidad: columnas de los archivos que se
 *  entregan a los coordinadores. El emparejamiento con el archivo es por
 *  encabezado normalizado — no por  posición —, así las columnas extra
 * («Marca temporal», «Columna 14») se ignoran y un reordenamiento no rompe la importación.
 * */
const IMPORTACIONES = {
  estudiantes: {
    titulo: 'Cargar estudiantes',
    descripcion: 'Respuestas del formulario «Datos del Estudiante - Prácticas Académicas» (exportación de Google Forms en .xlsx o .csv).',
    columnas: [
      { encabezado: 'Nombre completo', campo: 'nombre' },
      { encabezado: 'Tipo de documento', campo: 'tipoDocumento', transformacion: 'tipoDocumento' },
      { encabezado: 'Número de documento', campo: 'numeroDocumento', transformacion: 'digitos' },
      { encabezado: 'Lugar de expedición del documento', campo: 'lugarExpedicion' },
      { encabezado: 'Fecha de nacimiento', campo: 'fechaNacimiento', transformacion: 'fecha' },
      { encabezado: 'ID estudiantil', campo: 'idEstudiantil' },
      { encabezado: 'Cohorte', campo: 'cohorte', transformacion: 'cohorte' },
      { encabezado: 'Número de teléfono', campo: 'telefono', transformacion: 'digitos' },
      { encabezado: 'Correo electrónico institucional', campo: 'correo' },
      { encabezado: 'EPS', campo: 'eps' },
      { encabezado: 'Nombre completo del contacto', campo: 'contactoEmergenciaNombre' },
      { encabezado: 'Número de teléfono del contacto', campo: 'contactoEmergenciaTelefono', transformacion: 'digitos' },
    ],
  },
  empresas: {
    titulo: 'Cargar empresas',
    descripcion: 'Información de los escenarios de práctica (plantilla «info TDS» en .xlsx o .csv).',
    columnas: [
      { encabezado: 'EMPRESA', campo: 'nombre' },
      { encabezado: 'NIT', campo: 'nit' },
      { encabezado: 'DIRECCIÓN', campo: 'direccion' },
      { encabezado: 'CIUDAD', campo: 'ciudad' },
      { encabezado: 'JORNADA', campo: 'jornada' },
      { encabezado: 'NOMBRE JEFE DE GESTIÓN HUMANA', campo: 'jefeGestionHumanaNombre' },
      { encabezado: 'NÚMERO DE DOCUMENTO JEFE DE GESTIÓN HUMANA', campo: 'jefeGestionHumanaDocumento' },
    ],
  },
};

/** Código de tipo de documento a partir de su etiqueta («Cédula de Ciudadanía» → CC). */
const CODIGO_POR_TIPO = new Map(
  Object.entries(TIPOS_DOCUMENTO).map(([codigo, etiqueta]) => [normalizarTexto(etiqueta), codigo])
);

const NS_XLSX = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

/* ---------- Lectura de CSV ---------- */

/** Decodifica los bytes de un CSV respetando el BOM (UTF-8 y UTF-16) con
 *  respaldo a Windows-1252, como lo hacen los exports de Google y Excel. */
function decodificarCsv(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder().decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Parser CSV de un solo carácter de estado: soporta comillas, comas y
 *  saltos de línea dentro de valores (los exports de Google los usan). */
function parsearCsv(texto) {
  const filas = [];
  let fila = [];
  let valor = '';
  let entreComillas = false;

  for (let i = 0; i < texto.length; i += 1) {
    const caracter = texto.charAt(i);
    if (entreComillas) {
      if (caracter === '"') {
        if (texto.charAt(i + 1) === '"') {
          valor += '"';
          i += 1;
        } else {
          entreComillas = false;
        }
      } else {
        valor += caracter;
      }
      continue;
    }
    if (caracter === '"' && valor === '') {
      entreComillas = true;
      continue;
    }
    if (caracter === ',') {
      fila.push(valor);
      valor = '';
      continue;
    }
    if (caracter === '\n') {
      fila.push(valor);
      filas.push(fila);
      fila = [];
      valor = '';
      continue;
    }
    if (caracter === '\r') continue;
    valor += caracter;
  }
  if (valor !== '' || fila.length > 0) {
    fila.push(valor);
    filas.push(fila);
  }
  return filas;
}

/* ---------- Lectura de XLSX (OOXML, sin dependencias) ---------- */

/** Parsea el XML de una parte del .xlsx; lanza si está dañado. */
function parsearXmlXlsx(bytes) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('el XML interno del archivo está dañado.');
  }
  return doc;
}

/** Descomprime un ZIP en memoria: lee el directorio central desde el EOCD y
 *  extrae los datos de cada cabecera local (stored o deflate crudo). */
async function descomprimirZip(buffer) {
  const vista = new DataView(buffer);
  let eocd = -1;
  const minimo = Math.max(0, buffer.byteLength - 22 - 0xffff);
  for (let i = buffer.byteLength - 22; i >= minimo; i -= 1) {
    if (vista.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error('no es un archivo .xlsx válido (firma ZIP no encontrada).');

  const archivos = {};
  const total = vista.getUint16(eocd + 10, true);
  let cursor = vista.getUint32(eocd + 16, true);

  for (let n = 0; n < total; n += 1) {
    if (cursor + 46 > buffer.byteLength || vista.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('el ZIP del archivo está dañado (directorio central inválido).');
    }
    const metodo = vista.getUint16(cursor + 10, true);
    const tamComprimido = vista.getUint32(cursor + 20, true);
    const lenNombre = vista.getUint16(cursor + 28, true);
    const lenExtra = vista.getUint16(cursor + 30, true);
    const lenComentario = vista.getUint16(cursor + 32, true);
    const offsetLocal = vista.getUint32(cursor + 42, true);
    const nombre = new TextDecoder().decode(new Uint8Array(buffer, cursor + 46, lenNombre));

    if (offsetLocal + 30 > buffer.byteLength || vista.getUint32(offsetLocal, true) !== 0x04034b50) {
      throw new Error('el ZIP del archivo está dañado (cabecera local inválida).');
    }
    const lenNombreLocal = vista.getUint16(offsetLocal + 26, true);
    const lenExtraLocal = vista.getUint16(offsetLocal + 28, true);
    const inicio = offsetLocal + 30 + lenNombreLocal + lenExtraLocal;
    if (inicio + tamComprimido > buffer.byteLength) {
      throw new Error('el ZIP del archivo está dañado (datos truncados).');
    }
    const comprimidos = new Uint8Array(buffer, inicio, tamComprimido);
    archivos[nombre] = metodo === 0 ? comprimidos : await inflarDeflate(comprimidos);
    cursor += 46 + lenNombre + lenExtra + lenComentario;
  }
  return archivos;
}

/** Descomprime datos deflate crudos (método 8 del ZIP) con la API del navegador. */
async function inflarDeflate(bytes) {
  const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Índice 0-based de la columna a partir de la referencia de celda (B4 → 1). */
function indiceDeColumna(ref) {
  const letras = String(ref || '').match(/^[A-Z]+/);
  if (!letras) return -1;
  let numero = 0;
  for (const letra of letras[0]) numero = numero * 26 + (letra.charCodeAt(0) - 64);
  return numero - 1;
}

/** Texto visible de una celda: cadena compartida, inline string o valor directo. */
function textoDeCeldaXlsx(celda, compartidos) {
  const tipo = celda.getAttribute('t');
  if (tipo === 'inlineStr') {
    return [...celda.getElementsByTagNameNS(NS_XLSX, 't')].map((t) => t.textContent).join('');
  }
  const v = celda.getElementsByTagNameNS(NS_XLSX, 'v')[0];
  if (!v) return '';
  if (tipo === 's') return compartidos[Number(v.textContent)] ?? '';
  return v.textContent ?? '';
}

/** Lee la primera hoja de un .xlsx y la devuelve como filas de texto. */
async function leerXlsx(buffer) {
  const archivos = await descomprimirZip(buffer);
  if (!archivos['xl/workbook.xml']) throw new Error('no es un archivo .xlsx válido (falta el libro).');

  const compartidos = [];
  if (archivos['xl/sharedStrings.xml']) {
    for (const si of parsearXmlXlsx(archivos['xl/sharedStrings.xml']).getElementsByTagNameNS(NS_XLSX, 'si')) {
      compartidos.push([...si.getElementsByTagNameNS(NS_XLSX, 't')].map((t) => t.textContent).join(''));
    }
  }

  const relaciones = new Map();
  if (archivos['xl/_rels/workbook.xml.rels']) {
    for (const rel of parsearXmlXlsx(archivos['xl/_rels/workbook.xml.rels']).getElementsByTagNameNS('*', 'Relationship')) {
      relaciones.set(rel.getAttribute('Id'), rel.getAttribute('Target'));
    }
  }

  const hojas = [...parsearXmlXlsx(archivos['xl/workbook.xml']).getElementsByTagNameNS(NS_XLSX, 'sheet')];
  if (!hojas.length) throw new Error('el archivo .xlsx no tiene hojas.');

  let ruta = relaciones.get(hojas[0].getAttribute('r:id')) || '';
  if (!ruta) throw new Error('no se pudo ubicar la hoja del archivo .xlsx.');
  ruta = ruta.replace(/^\//, '');
  if (!ruta.startsWith('xl/')) ruta = `xl/${ruta}`;
  if (!archivos[ruta]) throw new Error('no se pudo leer la hoja del archivo .xlsx.');

  const filas = [];
  for (const fila of parsearXmlXlsx(archivos[ruta]).getElementsByTagNameNS(NS_XLSX, 'row')) {
    const celdas = [];
    let secuencial = 0;
    for (const celda of fila.getElementsByTagNameNS(NS_XLSX, 'c')) {
      const indice = indiceDeColumna(celda.getAttribute('r'));
      celdas[indice >= 0 ? indice : secuencial] = textoDeCeldaXlsx(celda, compartidos);
      secuencial += 1;
    }
    filas.push(celdas.map((celda) => celda ?? ''));
  }
  return filas;
}

/* ---------- Transformaciones de valores importados ---------- */

/** Convierte una fecha de importación a ISO (YYYY-MM-DD): acepta el número
 *  serie de Excel, «D/M/AAAA» (con o sin ceros) y una fecha ISO directa. */
function fechaImportada(texto) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  if (/^\d+(\.\d+)?$/.test(texto)) return fechaDesdeSerialExcel(Number(texto));
  const manual = texto.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (manual) {
    const dia = manual[1].padStart(2, '0');
    const mes = manual[2].padStart(2, '0');
    return `${manual[3]}-${mes}-${dia}`;
  }
  return null;
}

/** Fecha ISO a partir del número serie de Excel (época 1899-12-30). */
function fechaDesdeSerialExcel(serial) {
  const dias = Math.floor(serial);
  // Desde 61 evita el 29/2/1900 ficticio de Excel; el tope cubre hasta 9999.
  if (!Number.isFinite(dias) || dias < 61 || dias > 2958465) return null;
  const fecha = new Date(Date.UTC(1899, 11, 30) + dias * 86400000);
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}-${String(fecha.getUTCDate()).padStart(2, '0')}`;
}

/** Aplica la transformación de una columna de la plantilla al valor crudo.
 *  @returns {string|number|null} valor listo para REGLAS; null si está vacío
 *   o undefined si el valor no se pudo transformar (fila rechazada). */
function transformarValorImportado(transformacion, texto) {
  switch (transformacion) {
    case 'tipoDocumento': {
      const clave = normalizarTexto(texto);
      if (CODIGO_POR_TIPO.has(clave)) return CODIGO_POR_TIPO.get(clave);
      if (TIPOS_DOCUMENTO[clave]) return clave;
      return undefined;
    }
    case 'cohorte': {
      // Al identificador de 6 dígitos: 202413 tal cual; «2024-1»/20241 →
      // año + periodo (1 = primero, 6 = segundo) + 3 (Dual); cualquier otra
      // forma no se reconoce.
      const digitos = String(texto).replace(/\D/g, '');
      if (/^\d{6}$/.test(digitos)) return digitos;
      if (/^\d{4}[16]$/.test(digitos)) return `${digitos}3`;
      return undefined;
    }
    case 'digitos': {
      // Los exports numéricos de Google llegan en notación científica
      // («1.098812746E9»): se convierten a su entero; las formas con
      // separadores («1.098.812.746») quedan en sus dígitos solos.
      const crudo = String(texto).trim();
      if (/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(crudo)) {
        const entero = String(Math.round(Number(crudo)));
        return /^\d+$/.test(entero) ? entero : undefined;
      }
      const soloDigitos = crudo.replace(/\D/g, '');
      return soloDigitos || undefined;
    }
    case 'fecha': {
      const iso = fechaImportada(texto);
      return iso === null ? undefined : iso;
    }
    default:
      return texto;
  }
}

/* ---------- Emparejamiento y validación por fila ---------- */

/** Ubica cada columna de la plantilla en la fila de encabezados del archivo. */
function emparejarEncabezados(entidad, filaEncabezados) {
  const normalizados = filaEncabezados.map((texto) => normalizarTexto(texto));
  const indices = new Map();
  const faltantes = [];

  for (const columna of IMPORTACIONES[entidad].columnas) {
    const posicion = normalizados.indexOf(normalizarTexto(columna.encabezado));
    if (posicion === -1) faltantes.push(columna.encabezado);
    else indices.set(columna.campo, posicion);
  }
  return { indices, faltantes };
}

/** Construye los valores de una fila a partir del mapa campo → posición. */
function filaAValores(entidad, fila, indices) {
  const valores = {};
  const problemas = [];

  for (const columna of IMPORTACIONES[entidad].columnas) {
    const crudo = fila[indices.get(columna.campo)] ?? '';
    const texto = String(crudo).trim();
    if (!texto) {
      valores[columna.campo] = null;
      continue;
    }
    const valor = columna.transformacion
      ? transformarValorImportado(columna.transformacion, texto)
      : texto;
    if (valor === undefined) {
      valores[columna.campo] = null;
      problemas.push(`«${columna.encabezado}» con valor no reconocido: «${texto.slice(0, 30)}»`);
      continue;
    }
    valores[columna.campo] = valor;
  }
  return { valores, problemas };
}

/** Valida los valores de una fila con las mismas REGLAS del formulario.
 *  `columnasPresentes` (opcional) son los campos con columna en la plantilla:
 *  un campo requerido SIN columna no se exige — no es un dato vacío.
 *  Las reglas de contexto que sí aplican, con la misma lógica del formulario:
 *  la fecha de nacimiento no puede ser futura,
 *  el representante legal obliga solo a menores de edad. */
function validarValoresImportados(entidad, valores, columnasPresentes) {
  const errores = {};

  for (const [campo, reglas] of Object.entries(REGLAS[entidad])) {
    const valor = valores[campo] ?? null;

    if (reglas.requerido && (valor === null || valor === '')) {
      if (columnasPresentes && !columnasPresentes.has(campo)) continue;
      errores[campo] = 'Este campo es obligatorio.';
      continue;
    }
    if (valor === null || valor === '') continue;

    switch (reglas.tipo) {
      case 'texto': {
        const texto = String(valor);
        if (reglas.minLen && texto.length < reglas.minLen) {
          errores[campo] = `Debe tener al menos ${reglas.minLen} caracteres.`;
        } else if (reglas.maxLen && texto.length > reglas.maxLen) {
          errores[campo] = `No puede superar ${reglas.maxLen} caracteres.`;
        }
        break;
      }
      case 'email':
        if (!REGEX_EMAIL.test(valor)) errores[campo] = 'Ingrese un correo electrónico válido.';
        break;
      case 'telefono': {
        const digitos = String(valor).replace(/\D/g, '');
        if (!REGEX_TELEFONO.test(valor) || digitos.length < 7) {
          errores[campo] = 'Ingrese un teléfono válido (mínimo 7 dígitos).';
        }
        break;
      }
      case 'numero': {
        const numero = Number(valor);
        if (!Number.isFinite(numero)) {
          errores[campo] = 'Ingrese un valor numérico válido.';
        } else if (reglas.min !== undefined && numero < reglas.min) {
          errores[campo] = `El valor mínimo permitido es ${reglas.min}.`;
        } else if (reglas.max !== undefined && numero > reglas.max) {
          errores[campo] = `El valor máximo permitido es ${reglas.max}.`;
        } else {
          valores[campo] = numero;
        }
        break;
      }
      case 'fecha': {
        const fecha = String(valor);
        const fechaObjeto = new Date(`${fecha}T00:00:00`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(fechaObjeto.getTime())) {
          errores[campo] = 'Ingrese una fecha válida.';
        }
        break;
      }
      default:
        break;
    }

    if (!errores[campo] && reglas.patron && !reglas.patron.test(String(valor))) {
      errores[campo] = reglas.mensaje || 'El formato del dato no es válido.';
    }
  }

  // La misma regla de contexto del formulario: la fecha de nacimiento no puede ser futura.
  if (entidad === 'estudiantes' && valores.fechaNacimiento && valores.fechaNacimiento > hoyISO()) {
    errores.fechaNacimiento = 'La fecha de nacimiento no puede ser posterior al día de hoy.';
  }
  // Y el representante legal solo obliga para menores de edad.
  if (entidad === 'estudiantes' && !valores.representanteLegalNombre) {
    const edad = calcularEdad(valores.fechaNacimiento);
    if (edad !== null && edad < 18) {
      errores.representanteLegalNombre = 'Menor de edad: falta el representante legal o acudiente.';
    }
  }
  return errores;
}

/* ---------- Importación ---------- */

/** Extensión en minúsculas del nombre de un archivo ('' si no tiene). */
function extensionDe(nombre) {
  const coincide = String(nombre || '').match(/\.[a-z0-9]+$/i);
  return coincide ? coincide[0].toLowerCase() : '';
}

/** Importa los registros de un archivo .xlsx/.csv a la tabla de la entidad. */
async function importarDesdeArchivo(entidad, archivo) {
  let filas;
  try {
    const buffer = await archivo.arrayBuffer();
    filas = extensionDe(archivo.name) === '.csv'
      ? parsearCsv(decodificarCsv(new Uint8Array(buffer)))
      : await leerXlsx(buffer);
  } catch (error) {
    mostrarToast(`No se pudo leer el archivo: ${error.message}`, 'error');
    return;
  }

  // La primera fila con contenido es la de encabezados; el resto son datos.
  const primera = filas.findIndex((fila) => fila.some((celda) => String(celda).trim() !== ''));
  if (primera === -1) {
    mostrarToast('El archivo no contiene filas para importar.', 'error');
    return;
  }

  const { indices, faltantes } = emparejarEncabezados(entidad, filas[primera]);
  if (faltantes.length > 0) {
    const lista = faltantes.slice(0, 4).join(', ');
    mostrarToast(
      `El archivo no coincide con la plantilla de ${entidad}. Falta(n): ${lista}${faltantes.length > 4 ? '…' : ''}`,
      'error'
    );
    return;
  }

  // Clave natural para omitir duplicados: el ID estudiantil o el NIT.
  const claveDe = (registro) => {
    const crudo = entidad === 'estudiantes' ? registro.idEstudiantil : registro.nit;
    if (crudo === null || crudo === undefined || crudo === '') return null;
    return entidad === 'estudiantes'
      ? normalizarTexto(crudo)
      : String(crudo).replace(/[\s.]/g, '').toUpperCase();
  };
  const conocidos = new Set();
  data[entidad].forEach((registro) => {
    const clave = claveDe(registro);
    if (clave !== null) conocidos.add(clave);
  });

  let importados = 0;
  let duplicados = 0;
  const fallidas = [];

  for (let i = primera + 1; i < filas.length; i += 1) {
    const fila = filas[i];
    if (!fila.some((celda) => String(celda).trim() !== '')) continue;

    const { valores, problemas } = filaAValores(entidad, fila, indices);

    // Campos del registro sin columna en el archivo: quedan en null, como en el formulario.
    Object.keys(REGLAS[entidad]).forEach((campo) => {
      if (valores[campo] === undefined) valores[campo] = null;
    });

    const errores = validarValoresImportados(entidad, valores, indices);
    const detalle = [...problemas, ...Object.values(errores)];
    if (detalle.length > 0) {
      fallidas.push(`fila ${i + 1}: ${detalle[0]}`);
      continue;
    }

    const clave = claveDe(valores);
    if (clave !== null && conocidos.has(clave)) {
      duplicados += 1;
      continue;
    }
    if (clave !== null) conocidos.add(clave);

    agregarRegistro(entidad, valores);
    importados += 1;
  }

  if (importados > 0) {
    renderTabla(entidad);
    refrescarDatalistsRelacion();
    mostrarToast(`Se importaron ${importados} ${entidad === 'estudiantes' ? 'estudiante(s)' : 'empresa(s)'} del archivo.`, 'exito');
  }
  if (duplicados > 0) {
    mostrarToast(
      `${duplicados} fila(s) omitida(s) por ya estar registradas (mismo ${entidad === 'estudiantes' ? 'ID estudiantil' : 'NIT'}).`,
      'info'
    );
  }
  if (fallidas.length > 0) {
    mostrarToast(
      `${fallidas.length} fila(s) con errores no importada(s): ${fallidas.slice(0, 3).join(' · ')}${fallidas.length > 3 ? '…' : ''}`,
      'error'
    );
  }
  if (importados === 0 && duplicados === 0 && fallidas.length === 0) {
    mostrarToast('El archivo no contiene filas para importar.', 'error');
  }
}

/* ---------- Modal de carga de datos ---------- */

/** Entidad cuyo modal de importación está abierto. */
let entidadImportacion = null;

/** Indica si hay una importación en curso. */
let importacionEnCurso = false;

/** Abre el modal de importación de una entidad. */
function abrirModalImportar(entidad) {
  entidadImportacion = entidad;
  const plantilla = IMPORTACIONES[entidad];

  document.getElementById('modal-importar-titulo').textContent = plantilla.titulo;
  document.getElementById('modal-importar-subtitulo').textContent = plantilla.descripcion;
  document.getElementById('importar-archivo').value = '';
  document.getElementById('importar-zona-texto').textContent = 'Haga clic para seleccionar un archivo .xlsx o .csv';

  const aviso = document.getElementById('importar-aviso');
  aviso.classList.add('oculto');
  aviso.textContent = '';

  document.getElementById('modal-importar-confirmar').disabled = true;
  document.getElementById('modal-importar-fondo').classList.remove('oculto');
  document.getElementById('importar-zona').focus();
}

/** Cierra el modal de importación. */
function cerrarModalImportar() {
  document.getElementById('modal-importar-fondo').classList.add('oculto');
  entidadImportacion = null;
}

/** Valida el archivo elegido y deja el botón de carga listo (o bloqueado). */
function alElegirArchivo() {
  const input = document.getElementById('importar-archivo');
  const aviso = document.getElementById('importar-aviso');
  const zonaTexto = document.getElementById('importar-zona-texto');
  const boton = document.getElementById('modal-importar-confirmar');
  const archivo = input.files && input.files[0];

  aviso.classList.add('oculto');
  aviso.textContent = '';

  if (!archivo) {
    zonaTexto.textContent = 'Haga clic para seleccionar un archivo .xlsx o .csv';
    boton.disabled = true;
    return;
  }

  zonaTexto.textContent = `Archivo seleccionado: ${archivo.name}`;
  const extension = extensionDe(archivo.name);

  if (extension === '.xls') {
    aviso.textContent = 'El formato .xls (Excel 97-2003) no está soportado. Abra el archivo en Excel y guárdelo como .xlsx o .csv.';
    aviso.classList.remove('oculto');
    boton.disabled = true;
    return;
  }
  if (extension !== '.xlsx' && extension !== '.csv') {
    aviso.textContent = `La extensión «${extension || 'sin extensión'}» no está soportada. Use un archivo .xlsx o .csv.`;
    aviso.classList.remove('oculto');
    boton.disabled = true;
    return;
  }
  boton.disabled = importacionEnCurso;
}

/** Importa el archivo elegido y cierra el modal (los toasts resumen el resultado). */
async function confirmarImportacion() {
  if (importacionEnCurso || !entidadImportacion) return;
  const input = document.getElementById('importar-archivo');
  const archivo = input.files && input.files[0];
  if (!archivo) return;

  const boton = document.getElementById('modal-importar-confirmar');
  importacionEnCurso = true;
  boton.disabled = true;
  boton.textContent = 'Cargando…';
  try {
    await importarDesdeArchivo(entidadImportacion, archivo);
    cerrarModalImportar();
  } finally {
    importacionEnCurso = false;
    boton.textContent = 'Cargar';
    alElegirArchivo();
  }
}

/** Cableado de eventos de la carga de datos (botones de cabecera + modal). */
function configurarCargaDatos() {
  document.getElementById('cargar-estudiante').addEventListener('click', () => abrirModalImportar('estudiantes'));
  document.getElementById('cargar-empresa').addEventListener('click', () => abrirModalImportar('empresas'));

  // La zona recibe foco: Enter/Espacio abren el selector como un botón.
  const zona = document.getElementById('importar-zona');
  const input = document.getElementById('importar-archivo');
  zona.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', alElegirArchivo);

  document.getElementById('modal-importar-cancelar').addEventListener('click', cerrarModalImportar);
  document.getElementById('modal-importar-confirmar').addEventListener('click', confirmarImportacion);

  document.getElementById('modal-importar-fondo').addEventListener('click', (evento) => {
    if (evento.target === document.getElementById('modal-importar-fondo')) cerrarModalImportar();
  });

  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !document.getElementById('modal-importar-fondo').classList.contains('oculto')) {
      cerrarModalImportar();
    }
  });
}

/* ------------------------------------------------------------
   9. Operaciones CRUD y flujo de edición / eliminación
   ------------------------------------------------------------ */

/** Carga un registro en el formulario para editarlo. */
function iniciarEdicion(entidad, id) {
  const registro = buscarPorId(entidad, id);
  if (!registro) return;
  if (entidad === 'practicas') refrescarDatalistsRelacion();
  poblarFormulario(entidad, registro);
  edicion[entidad] = id;
  actualizarCabeceraFormulario(entidad, registro);
  obtenerForm(entidad).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Escribe los valores de un registro en el formulario correspondiente. */
function poblarFormulario(entidad, registro) {
  const form = obtenerForm(entidad);
  Object.keys(REGLAS[entidad]).forEach((campo) => {
    if (entidad === 'practicas') {
      // El checklist de días se reparte sobre sus casillas.
      if (campo === 'diasTrabajo') {
        const dias = Array.isArray(registro.diasTrabajo) ? registro.diasTrabajo : [];
        Array.from(form.elements.diasTrabajo).forEach((casilla) => {
          casilla.checked = dias.includes(casilla.value);
        });
        return;
      }
      // Las relaciones se muestran con el nombre canónico del datalist.
      if (campo === 'estudiante') {
        const estudiante = buscarPorId('estudiantes', registro.estudianteId);
        form.elements.estudiante.value = estudiante ? normalizarTexto(estudiante.nombre) : '';
        return;
      }
      if (campo === 'empresa') {
        const empresa = buscarPorId('empresas', registro.empresaId);
        form.elements.empresa.value = empresa ? empresa.nombre : '';
        return;
      }
    }
    const input = form.elements[campo];
    if (!input) return;
    const valor = registro[campo];
    if (input.type === 'checkbox') {
      input.checked = !!valor;
    } else {
      input.value = valor === null || valor === undefined ? '' : String(valor);
    }
  });

  // Las horas de las jornadas se guardan agrupadas, no como campos sueltos.
  if (entidad === 'practicas') {
    form.elements.mananaInicio.value = registro.jornadaManana?.inicio || '';
    form.elements.mananaFin.value = registro.jornadaManana?.fin || '';
    form.elements.tardeInicio.value = registro.jornadaTarde?.inicio || '';
    form.elements.tardeFin.value = registro.jornadaTarde?.fin || '';
    // Registros previos al campo «Periodos de práctica» (16-dic): la cantidad
    // declarada no debe ocultar periodos ya registrados.
    const registrados = Array.isArray(registro.periodos) ? registro.periodos.length : 0;
    if (registrados > (Number(form.elements.periodoPractica.value) || 1)) {
      form.elements.periodoPractica.value = String(Math.min(MAXIMO_PERIODOS, registrados));
    }
    renderizarPeriodos(registro.periodos);
    renderizarRotaciones(registro.rotaciones);
    actualizarDuracionCalculada();
  }
}

/** Actualiza el campo de solo lectura con la duración en semanas
 *  calculada a partir de las fechas de inicio y finalización. */
function actualizarDuracionCalculada() {
  const inicio = document.getElementById('pra-fechaInicio').value;
  const fin = document.getElementById('pra-fechaFin').value;
  const campo = document.getElementById('pra-duracionSemanas');
  if (!inicio || !fin || fin < inicio) {
    campo.value = '';
    return;
  }
  const semanas = calcularDuracionSemanas(inicio, fin);
  campo.value = semanas === null ? '' : String(semanas);
}

/** Ajusta títulos, banner y botones cuando entra en modo edición. */
function actualizarCabeceraFormulario(entidad, registro) {
  const corto = MENSAJES[entidad].corto;
  document.getElementById(`titulo-form-${SINGULAR[entidad]}`).textContent = `Editar ${corto.toLowerCase()}`;
  document.getElementById(`submit-${SINGULAR[entidad]}`).textContent = `Actualizar ${corto.toLowerCase()}`;

  const banner = document.getElementById(`banner-${SINGULAR[entidad]}`);
  banner.textContent = `Editando: ${descripcionRegistro(entidad, registro)}`;
  banner.classList.remove('oculto');
  document.getElementById(`cancelar-${SINGULAR[entidad]}`).classList.remove('oculto');
}

/** Devuelve un formulario a su estado inicial (modo creación). */
function reiniciarFormulario(entidad) {
  const form = obtenerForm(entidad);
  form.reset();
  limpiarErrores(form);
  edicion[entidad] = null;

  const corto = MENSAJES[entidad].corto;
  document.getElementById(`titulo-form-${SINGULAR[entidad]}`).textContent = `Registrar ${corto.toLowerCase()}`;
  document.getElementById(`submit-${SINGULAR[entidad]}`).textContent = `Registrar ${corto.toLowerCase()}`;
  document.getElementById(`banner-${SINGULAR[entidad]}`).classList.add('oculto');
  document.getElementById(`cancelar-${SINGULAR[entidad]}`).classList.add('oculto');

  if (entidad === 'practicas') {
    refrescarDatalistsRelacion();
    // Los grupos repetibles no se vacían con form.reset(): se re-renderizan
    // con una fila vacía inicial.
    renderizarPeriodos();
    renderizarRotaciones();
  }
}

/** Cancela la edición en curso (el registro no se modifica). */
function cancelarEdicion(entidad, silencioso) {
  const habiaEdicion = edicion[entidad] !== null;
  reiniciarFormulario(entidad);
  if (!silencioso && habiaEdicion) {
    mostrarToast('Edición cancelada. El registro no fue modificado.', 'info');
  }
}

/** Procesa el envío de un formulario (creación o actualización). */
function manejarEnvio(entidad, evento) {
  evento.preventDefault();
  const { ok, valores } = validarFormulario(entidad);
  if (!ok) {
    mostrarToast('Revise los campos marcados antes de continuar.', 'error');
    return;
  }

  const idEnEdicion = edicion[entidad];
  if (idEnEdicion !== null) {
    if (!buscarPorId(entidad, idEnEdicion)) {
      reiniciarFormulario(entidad);
      mostrarToast('El registro en edición ya no existe.', 'error');
      return;
    }
    actualizarRegistro(entidad, idEnEdicion, valores);
    mostrarToast(MENSAJES[entidad].actualizado, 'exito');
  } else {
    agregarRegistro(entidad, valores);
    mostrarToast(MENSAJES[entidad].creado, 'exito');
  }

  reiniciarFormulario(entidad);
  renderTabla(entidad);
  if (entidad !== 'practicas') refrescarDatalistsRelacion();
}

/** Solicita la eliminación de un registro (con confirmación y validaciones). */
function solicitarEliminar(entidad, id) {
  const registro = buscarPorId(entidad, id);
  if (!registro) return;

  // Validación de integridad referencial para estudiantes y empresas.
  if (entidad !== 'practicas') {
    const relacionadas = practicasAsociadas(entidad, id);
    if (relacionadas.length > 0) {
      const lista = relacionadas
        .map((practica) => (practica.cursoPractica ? `"${practica.cursoPractica}" (ID ${practica.id})` : `ID ${practica.id}`))
        .join(', ');
      abrirModal({
        titulo: 'No se puede eliminar',
        mensaje:
          `${MENSAJES[entidad].articulo === 'el estudiante' ? 'El estudiante' : 'La empresa'} "${registro.nombre}" tiene ` +
          `${relacionadas.length} práctica(s) académica(s) asociada(s): ${lista}. ` +
          'Elimine o edite primero dichas prácticas para poder eliminar este registro.',
        textoConfirmar: 'Entendido',
        conCancelar: false,
        esError: true,
      });
      return;
    }
  }

  abrirModal({
    titulo: `Eliminar ${MENSAJES[entidad].corto.toLowerCase()}`,
    mensaje: `¿Confirma eliminar ${MENSAJES[entidad].articulo} ${descripcionRegistro(entidad, registro)}? Esta acción no se puede deshacer.`,
    textoConfirmar: 'Sí, eliminar',
    alConfirmar: () => {
      eliminarRegistro(entidad, id);
      if (edicion[entidad] === id) reiniciarFormulario(entidad);
      renderTabla(entidad);
      refrescarDatalistsRelacion();
      mostrarToast(MENSAJES[entidad].eliminado, 'exito');
    },
  });
}

/** Etiquetas para la eliminación masiva desde la cabecera de cada tabla. */
const ETIQUETAS_MASIVAS = {
  estudiantes: { titulo: 'todos los estudiantes', uno: 'estudiante', varios: 'estudiantes' },
  empresas: { titulo: 'todas las empresas', uno: 'empresa', varios: 'empresas' },
  practicas: { titulo: 'todas las prácticas', uno: 'práctica', varios: 'prácticas' },
};

/** Solicita la eliminación de todos los registros de la entidad (con
 *  confirmación). En estudiantes y empresas se conservan los que tienen
 *  prácticas asociadas (misma regla que la eliminación individual) y se
 *  informa cuántos quedan. */
function solicitarEliminarTodos(entidad) {
  const registros = data[entidad];
  if (!registros.length) return;

  const conservados = entidad === 'practicas'
    ? []
    : registros.filter((registro) => practicasAsociadas(entidad, registro.id).length > 0);
  const eliminables = registros.filter((registro) => !conservados.includes(registro));
  const etiquetas = ETIQUETAS_MASIVAS[entidad];
  const cantidad = (n) => `${n} ${n === 1 ? etiquetas.uno : etiquetas.varios}`;

  if (!eliminables.length) {
    abrirModal({
      titulo: 'No se puede eliminar',
      mensaje:
        `No se puede eliminar ${registros.length === 1 ? 'el registro' : 'los registros'}: ` +
        `${cantidad(registros.length)} ${registros.length === 1 ? 'tiene' : 'tienen'} prácticas académicas asociadas. ` +
        'Elimine o edite primero dichas prácticas.',
      textoConfirmar: 'Entendido',
      conCancelar: false,
      esError: true,
    });
    return;
  }

  const conConservados = conservados.length
    ? ` ${conservados.length} ${conservados.length === 1 ? 'quedará' : 'quedarán'} sin eliminar porque ` +
      `${conservados.length === 1 ? 'tiene' : 'tienen'} prácticas académicas asociadas.`
    : '';
  abrirModal({
    titulo: `Eliminar ${etiquetas.titulo}`,
    mensaje:
      `Se ${eliminables.length === 1 ? 'eliminará' : 'eliminarán'} ${cantidad(eliminables.length)}.${conConservados} ` +
      'Esta acción no se puede deshacer.',
    textoConfirmar: 'Sí, eliminar todo',
    alConfirmar: () => {
      const idsEliminados = new Set(eliminables.map((registro) => Number(registro.id)));
      data[entidad] = registros.filter((registro) => !idsEliminados.has(Number(registro.id)));
      guardarDatos();
      if (edicion[entidad] !== null && !buscarPorId(entidad, edicion[entidad])) reiniciarFormulario(entidad);
      renderTabla(entidad);
      refrescarDatalistsRelacion();
      mostrarToast(
        `Se ${eliminables.length === 1 ? 'eliminó' : 'eliminaron'} ${cantidad(eliminables.length)}.` +
          (conservados.length ? ` Se conservaron ${conservados.length} con prácticas asociadas.` : ''),
        'exito'
      );
    },
  });
}

/** Cableado de eventos de un módulo completo (formulario + tabla). */
function configurarModulo(entidad) {
  const singular = SINGULAR[entidad];
  const form = obtenerForm(entidad);

  form.addEventListener('submit', (evento) => manejarEnvio(entidad, evento));

  document.getElementById(`limpiar-${singular}`).addEventListener('click', () => cancelarEdicion(entidad, true));
  document.getElementById(`cancelar-${singular}`).addEventListener('click', () => cancelarEdicion(entidad, false));
  document.getElementById(`eliminar-todos-${singular}`).addEventListener('click', () => solicitarEliminarTodos(entidad));

  configurarLimpiezaDeErrores(entidad);

  // Delegación de acciones sobre la tabla (ver / editar / eliminar / documentos).
  document.getElementById(`tbody-${entidad}`).addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (boton) {
      const id = Number(boton.dataset.id);
      if (boton.dataset.accion === 'editar') iniciarEdicion(entidad, id);
      if (boton.dataset.accion === 'documentos') abrirModalDocumentos(entidad, id);
      if (boton.dataset.accion === 'eliminar') solicitarEliminar(entidad, id);
      return;
    }
    const fila = evento.target.closest('tr.fila-resumen');
    if (fila) {
      alternarDetalle(entidad, Number(fila.dataset.id));
    }
  });
}

/* ------------------------------------------------------------
   10. Sesión (JWT) — DORMIDA
   ------------------------------------------------------------
   Cambio de enfoque del 15-dic: la etapa de entrega trabaja con la sesión
   estática del coordinador y el auth quedó dormido (login/registro siguen en
   el repo, sin enlazar). Las funciones de esta sección no se llaman hoy;
   se conservan para reactivar la puerta tras la entrega:
   configurarSesion() en init(), el Bearer en descargarDocumento() y el
   <div id="sesion-estado"> de la cabecera.
   ------------------------------------------------------------ */

/** Clave de sessionStorage: { nombre, email, token, exp } — nunca la contraseña. */
const CLAVE_SESION = 'sesionFETT';

/** ¿La app se sirve por http(s)? (sobre file:// no hay servidor ni sesión). */
const SOBRE_HTTP = window.location.protocol.startsWith('http');

/** Devuelve la sesión guardada en sessionStorage (o null si no se puede leer). */
function leerSesion() {
  try {
    const sesion = JSON.parse(sessionStorage.getItem(CLAVE_SESION) || 'null');
    return sesion && typeof sesion === 'object' ? sesion : null;
  } catch {
    return null;
  }
}

/** ¿Hay sesión guardada y sin expirar? */
function sesionValida() {
  const sesion = leerSesion();
  return Boolean(sesion && sesion.token && sesion.exp && sesion.exp > Math.floor(Date.now() / 1000));
}

/** Cierra la sesión guardada. */
function cerrarSesion() {
  sessionStorage.removeItem(CLAVE_SESION);
}

/** Pinta la zona de sesión de la cabecera según el estado actual. */
function actualizarSesionUI() {
  const zona = document.getElementById('sesion-estado');
  if (!zona) return;
  zona.replaceChildren();

  const sesion = sesionValida() ? leerSesion() : null;
  if (!sesion) {
    const enlace = document.createElement('a');
    enlace.className = 'sesion-enlace';
    enlace.href = 'login.html';
    enlace.textContent = 'Iniciar sesión';
    zona.appendChild(enlace);
    return;
  }

  const saludo = document.createElement('span');
  saludo.className = 'sesion-nombre';
  saludo.textContent = `Hola, ${sesion.nombre || sesion.email}`;

  const salir = document.createElement('button');
  salir.type = 'button';
  salir.className = 'btn-salir-sesion';
  salir.textContent = 'Salir';
  salir.addEventListener('click', () => {
    cerrarSesion();
    if (SOBRE_HTTP) window.location.replace('login.html');
    else actualizarSesionUI();
  });

  zona.append(saludo, salir);
}

/**
 * Prepara la sesión al abrir la aplicación. Sobre http(s) exige iniciar
 * sesión (el servidor la exige en /api/download); sobre file:// la app sigue
 * abierta — los datos viven en localStorage y las descargas ya requieren el
 * servidor, así que la degradación de file:// no cambia.
 */
function configurarSesion() {
  // Sesión guardada pero vencida: fuera, para no pintar un estado mentiroso.
  if (leerSesion() && !sesionValida()) cerrarSesion();

  if (SOBRE_HTTP && !sesionValida()) {
    window.location.replace('login.html');
    return;
  }
  actualizarSesionUI();
}

/* ------------------------------------------------------------
   11. Inicialización
   ------------------------------------------------------------ */

function init() {
  // Auth dormido (15-dic): sin configurarSesion() ni redirect a login.html.
  cargarDatos();
  configurarPestanas();
  configurarModal();
  configurarModalDocumentos();
  configurarCargaDatos();
  configurarGruposPractica();
  configurarModulo('estudiantes');
  configurarModulo('empresas');
  configurarModulo('practicas');

  // Duración en semanas calculada en vivo a partir de las fechas de la práctica.
  document.getElementById('pra-fechaInicio').addEventListener('change', actualizarDuracionCalculada);
  document.getElementById('pra-fechaFin').addEventListener('change', actualizarDuracionCalculada);

  // Los inputs de relación adoptan el valor canónico del datalist al confirmarse.
  document.getElementById('pra-estudiante').addEventListener('change', () => canonicalizarInputRelacion('pra-estudiante'));
  document.getElementById('pra-empresa').addEventListener('change', () => canonicalizarInputRelacion('pra-empresa'));

  refrescarDatalistsRelacion();
  renderizarPeriodos();
  renderizarRotaciones();
  renderTabla('estudiantes');
  renderTabla('empresas');
  renderTabla('practicas');
}

init();
