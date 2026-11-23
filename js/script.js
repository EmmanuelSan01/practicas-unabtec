'use strict';

/* ============================================================
   Gestión de Prácticas Académicas · Facultad de Estudios
   Técnicos y Tecnológicos — Lógica del prototipo

   Capas del script:
     1. Configuración y estado global
     2. Capa de almacenamiento (localStorage)
     3. Utilidades generales
     4. Navegación por pestañas
     5. Notificaciones (toasts) y modal de confirmación
     6. Validación de formularios
     7. Selects de relación (prácticas)
     8. Render de tablas y filas de detalle
     9. Operaciones CRUD y flujo de edición / eliminación
    10. Inicialización
   ============================================================ */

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
  practicas: 9,
};

const TIPOS_DOCUMENTO = {
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  TI: 'Tarjeta de identidad',
  RC: 'Registro civil',
  PA: 'Pasaporte',
  PE: 'Permiso especial de permanencia',
  OT: 'Otro',
};

const NIVELES_RIESGO = {
  I: 'I · Riesgo mínimo',
  II: 'II · Riesgo bajo',
  III: 'III · Riesgo medio',
  IV: 'IV · Riesgo alto',
  V: 'V · Riesgo máximo',
};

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

/** Calcula la edad a partir de una fecha de nacimiento ISO. */
function calcularEdad(fechaISO) {
  if (!fechaISO) return null;
  const nacimiento = new Date(`${fechaISO}T00:00:00`);
  if (Number.isNaN(nacimiento.getTime())) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const meses = hoy.getMonth() - nacimiento.getMonth();
  if (meses < 0 || (meses === 0 && hoy.getDate() < nacimiento.getDate())) edad -= 1;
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
    nombre: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 100 },
    tipoDocumento: { requerido: true },
    numeroDocumento: { requerido: true, tipo: 'texto', patron: /^[A-Za-z0-9.-]{4,20}$/, mensaje: 'Ingrese un número de documento válido (4 a 20 caracteres).' },
    lugarExpedicion: { tipo: 'texto', maxLen: 80 },
    fechaNacimiento: { requerido: true, tipo: 'fecha' },
    edad: { tipo: 'numero', min: 15, max: 100 },
    idEstudiantil: { requerido: true, tipo: 'texto', patron: /^[A-Za-z0-9-]{3,20}$/, mensaje: 'Ingrese un ID estudiantil válido (3 a 20 caracteres).' },
    semestre: { requerido: true, tipo: 'numero', min: 1, max: 12 },
    cohorte: { tipo: 'texto', maxLen: 30 },
    telefono: { requerido: true, tipo: 'telefono' },
    correo: { requerido: true, tipo: 'email' },
    eps: { tipo: 'texto', maxLen: 60 },
    contactoEmergenciaNombre: { tipo: 'texto', maxLen: 100 },
    contactoEmergenciaTelefono: { tipo: 'telefono' },
  },
  empresas: {
    nombre: { requerido: true, tipo: 'texto', minLen: 2, maxLen: 120 },
    nit: { requerido: true, tipo: 'texto', patron: /^[0-9]{6,12}(-[0-9])?$/, mensaje: 'Ingrese un NIT válido (ej.: 900123456-7).' },
    sectorSocioeconomico: { requerido: true },
    direccion: { requerido: true, tipo: 'texto', minLen: 5, maxLen: 150 },
    jornada: {},
    representanteLegalNombre: { tipo: 'texto', maxLen: 120 },
    representanteLegalTipoDocumento: {},
    representanteLegalNumeroDocumento: { tipo: 'texto', patron: /^[A-Za-z0-9.-]{4,20}$/, mensaje: 'Ingrese un número de documento válido (4 a 20 caracteres).' },
  },
  practicas: {
    estudianteId: { requerido: true, tipo: 'numero', min: 1 },
    empresaId: { requerido: true, tipo: 'numero', min: 1 },
    periodoAcademico: { requerido: true, tipo: 'texto', minLen: 2, maxLen: 40 },
    periodoPractica: { tipo: 'texto', maxLen: 40 },
    cursoPractica: { tipo: 'texto', maxLen: 80 },
    fechaInicio: { requerido: true, tipo: 'fecha' },
    fechaFin: { requerido: true, tipo: 'fecha' },
    duracionSemanas: { tipo: 'numero', min: 1, max: 60 },
    duracionMeses: { tipo: 'numero', min: 1, max: 24 },
    tipoPractica: { requerido: true },
    areaDesarrollo: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 120 },
    tipoVinculacion: { requerido: true },
    jornada: {},
    horario: { tipo: 'texto', maxLen: 80 },
    dedicacionHoras: { tipo: 'numero', min: 1, max: 60 },
    remuneracion: { tipo: 'booleano' },
    arl: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 60 },
    pagadorArl: { requerido: true },
    nivelRiesgo: { requerido: true },
    tutorEmpresarialNombre: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 120 },
    tutorEmpresarialCargo: { tipo: 'texto', maxLen: 100 },
    tutorEmpresarialTipoDocumento: {},
    tutorEmpresarialNumeroDocumento: { tipo: 'texto', patron: /^[A-Za-z0-9.-]{4,20}$/, mensaje: 'Ingrese un número de documento válido (4 a 20 caracteres).' },
    tutorEmpresarialTelefono: { tipo: 'telefono' },
    tutorEmpresarialCorreo: { tipo: 'email' },
    profesorMonitorNombre: { requerido: true, tipo: 'texto', minLen: 3, maxLen: 120 },
    profesorMonitorTelefono: { tipo: 'telefono' },
    profesorMonitorTelefonoInstitucional: { tipo: 'telefono' },
    profesorMonitorCorreo: { tipo: 'email' },
  },
};

/** Lee el valor crudo de un control del formulario. */
function leerValorInput(input) {
  if (input.type === 'checkbox') return input.checked;
  const valor = input.value.trim();
  return valor === '' ? null : valor;
}

/** Valida el formulario de una entidad y devuelve { ok, valores, errores }. */
function validarFormulario(entidad) {
  const form = obtenerForm(entidad);
  const valores = {};
  const errores = {};

  for (const [campo, reglas] of Object.entries(REGLAS[entidad])) {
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
    if (input) input.focus();
  }

  return { ok: Object.keys(errores).length === 0, valores, errores };
}

/** Validaciones de contexto que dependen de varios campos. */
function validacionesAdicionales(entidad, valores, errores) {
  if (entidad === 'estudiantes') {
    if (valores.fechaNacimiento && valores.fechaNacimiento > hoyISO()) {
      errores.fechaNacimiento = 'La fecha de nacimiento no puede ser posterior al día de hoy.';
    }
    if (valores.edad !== null && valores.fechaNacimiento) {
      const esperada = calcularEdad(valores.fechaNacimiento);
      if (esperada !== null && Math.abs(esperada - valores.edad) > 1) {
        errores.edad = 'La edad no coincide con la fecha de nacimiento indicada.';
      }
    }
  }

  if (entidad === 'empresas') {
    const nombre = valores.representanteLegalNombre;
    const tipo = valores.representanteLegalTipoDocumento;
    const numero = valores.representanteLegalNumeroDocumento;
    if ((nombre || tipo || numero) && (!nombre || !tipo || !numero)) {
      if (!nombre) errores.representanteLegalNombre = 'Complete el nombre si diligencia datos del representante legal.';
      if (!tipo) errores.representanteLegalTipoDocumento = 'Seleccione el tipo de documento del representante legal.';
      if (!numero) errores.representanteLegalNumeroDocumento = 'Complete el número de documento del representante legal.';
    }
  }

  if (entidad === 'practicas') {
    if (valores.fechaInicio && valores.fechaFin && valores.fechaFin < valores.fechaInicio) {
      errores.fechaFin = 'La fecha de finalización debe ser igual o posterior a la fecha de inicio.';
    }
    if (valores.estudianteId !== null && !buscarPorId('estudiantes', valores.estudianteId)) {
      errores.estudianteId = 'El estudiante seleccionado no existe. Verifique los registros.';
    }
    if (valores.empresaId !== null && !buscarPorId('empresas', valores.empresaId)) {
      errores.empresaId = 'La empresa seleccionada no existe. Verifique los registros.';
    }
  }
}

/** Muestra el mensaje de error junto al campo correspondiente. */
function marcarError(entidad, campo, mensaje) {
  const form = obtenerForm(entidad);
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
  form.querySelectorAll('.campo.invalido, .campo-check.invalido').forEach((contenedor) => {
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
    const contenedor = evento.target.closest('.campo') || evento.target.closest('.campo-check');
    if (!contenedor || !contenedor.classList.contains('invalido')) return;
    contenedor.classList.remove('invalido');
    const mensaje = contenedor.querySelector('.error-msg');
    if (mensaje) mensaje.textContent = '';
    evento.target.removeAttribute('aria-invalid');
  });
}

/* ------------------------------------------------------------
   7. Selects de relación (prácticas)
   ------------------------------------------------------------ */

/** Reconstruye las opciones de los selects de estudiante y empresa. */
function refrescarSelectsRelacion() {
  poblarSelect(
    document.getElementById('pra-estudianteId'),
    data.estudiantes.map((est) => ({
      valor: est.id,
      texto: `${est.nombre} · ID ${est.idEstudiantil || 'sin ID'}`,
    })),
    '— Sin estudiantes registrados —'
  );
  poblarSelect(
    document.getElementById('pra-empresaId'),
    data.empresas.map((emp) => ({
      valor: emp.id,
      texto: `${emp.nombre} · NIT ${emp.nit || 'sin NIT'}`,
    })),
    '— Sin empresas registradas —'
  );
  actualizarAvisoPracticas();
}

/** Puebla un select conservando la selección actual si sigue válida. */
function poblarSelect(select, opciones, textoVacio) {
  const valorActual = select.value;
  select.innerHTML = '';
  if (!opciones.length) {
    select.add(new Option(textoVacio, ''));
    return;
  }
  select.add(new Option('Seleccione una opción', ''));
  opciones.forEach((opcion) => select.add(new Option(opcion.texto, String(opcion.valor))));
  if (valorActual && opciones.some((opcion) => String(opcion.valor) === valorActual)) {
    select.value = valorActual;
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

/** Botones de acción de una fila. */
function botonesAccion(id) {
  return `
    <div class="acciones-fila">
      <button type="button" class="btn-mini" data-accion="ver" data-id="${id}">Ver</button>
      <button type="button" class="btn-mini btn-mini-editar" data-accion="editar" data-id="${id}">Editar</button>
      <button type="button" class="btn-mini btn-mini-eliminar" data-accion="eliminar" data-id="${id}">Eliminar</button>
    </div>`;
}

/** Fila resumen de un estudiante. */
function filaEstudiante(r) {
  return `
    <tr class="fila-resumen" data-id="${r.id}">
      <td>${r.id}</td>
      <td>${esc(r.nombre)}</td>
      <td>${esc(r.tipoDocumento)} ${esc(r.numeroDocumento)}</td>
      <td>${esc(r.idEstudiantil) || '—'}</td>
      <td>${r.semestre ?? '—'}</td>
      <td>${esc(r.telefono) || '—'}</td>
      <td>${esc(r.correo) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id)}</td>
    </tr>`;
}

/** Fila resumen de una empresa. */
function filaEmpresa(r) {
  return `
    <tr class="fila-resumen" data-id="${r.id}">
      <td>${r.id}</td>
      <td>${esc(r.nombre)}</td>
      <td>${esc(r.nit)}</td>
      <td>${esc(r.sectorSocioeconomico) || '—'}</td>
      <td>${esc(r.direccion)}</td>
      <td>${esc(r.representanteLegalNombre) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id)}</td>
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
    <tr class="fila-resumen" data-id="${r.id}">
      <td>${r.id}</td>
      <td>${estudiante ? esc(estudiante.nombre) : '<em>No encontrado</em>'}</td>
      <td>${empresa ? esc(empresa.nombre) : '<em>No encontrado</em>'}</td>
      <td>${esc(r.periodoAcademico) || '—'}</td>
      <td>${esc(r.tipoPractica) || '—'}</td>
      <td>${esc(r.areaDesarrollo) || '—'}</td>
      <td>${fechas}</td>
      <td>${esc(r.tutorEmpresarialNombre) || '—'}</td>
      <td class="col-acciones">${botonesAccion(r.id)}</td>
    </tr>`;
}

/** Renderiza la tabla completa de una entidad. */
function renderTabla(entidad) {
  const tbody = document.getElementById(`tbody-${entidad}`);
  document.getElementById(`badge-${entidad}`).textContent = String(data[entidad].length);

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
        ['edad', 'Edad'],
      ],
    },
    {
      titulo: 'Datos académicos',
      campos: [
        ['idEstudiantil', 'ID estudiantil'],
        ['semestre', 'Semestre'],
        ['cohorte', 'Cohorte'],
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
        ['contactoEmergenciaNombre', 'Nombre del contacto'],
        ['contactoEmergenciaTelefono', 'Teléfono del contacto'],
      ],
    },
  ],
  empresas: [
    {
      titulo: 'Datos generales',
      campos: [
        ['nombre', 'Nombre (escenario de práctica)'],
        ['nit', 'NIT'],
        ['sectorSocioeconomico', 'Sector socioeconómico'],
        ['direccion', 'Dirección'],
        ['jornada', 'Jornada'],
      ],
    },
    {
      titulo: 'Representante legal',
      campos: [
        ['representanteLegalNombre', 'Nombre del representante'],
        ['representanteLegalTipoDocumento', 'Tipo de documento'],
        ['representanteLegalNumeroDocumento', 'Número de documento'],
      ],
    },
  ],
  practicas: [
    {
      titulo: 'Vinculación y contexto',
      campos: [
        ['estudianteId', 'Estudiante'],
        ['empresaId', 'Empresa'],
        ['periodoAcademico', 'Periodo académico'],
        ['periodoPractica', 'Periodo de práctica'],
        ['cursoPractica', 'Curso de práctica'],
        ['tipoPractica', 'Tipo de práctica'],
        ['tipoVinculacion', 'Tipo de vinculación'],
        ['areaDesarrollo', 'Área de desarrollo'],
      ],
    },
    {
      titulo: 'Fechas, jornada y dedicación',
      campos: [
        ['fechaInicio', 'Fecha de inicio'],
        ['fechaFin', 'Fecha de finalización'],
        ['duracionSemanas', 'Duración (semanas)'],
        ['duracionMeses', 'Duración (meses)'],
        ['jornada', 'Jornada'],
        ['horario', 'Horario'],
        ['dedicacionHoras', 'Dedicación (horas semanales)'],
        ['remuneracion', 'Remuneración'],
      ],
    },
    {
      titulo: 'Seguridad social (ARL)',
      campos: [
        ['arl', 'ARL (aseguradora)'],
        ['pagadorArl', 'Pagador de la ARL'],
        ['nivelRiesgo', 'Nivel de riesgo'],
      ],
    },
    {
      titulo: 'Tutor empresarial',
      campos: [
        ['tutorEmpresarialNombre', 'Nombre'],
        ['tutorEmpresarialCargo', 'Cargo'],
        ['tutorEmpresarialTipoDocumento', 'Tipo de documento'],
        ['tutorEmpresarialNumeroDocumento', 'Número de documento'],
        ['tutorEmpresarialTelefono', 'Teléfono'],
        ['tutorEmpresarialCorreo', 'Correo electrónico'],
      ],
    },
    {
      titulo: 'Profesor monitor',
      campos: [
        ['profesorMonitorNombre', 'Nombre'],
        ['profesorMonitorTelefono', 'Teléfono'],
        ['profesorMonitorTelefonoInstitucional', 'Teléfono institucional'],
        ['profesorMonitorCorreo', 'Correo electrónico'],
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
  if (valor === null || valor === undefined || valor === '') return '—';
  if (clave === 'remuneracion') return valor ? 'Sí' : 'No';
  if (clave.startsWith('fecha')) return formatearFecha(valor);
  if (clave === 'tipoDocumento' || clave === 'representanteLegalTipoDocumento' || clave === 'tutorEmpresarialTipoDocumento') {
    return esc(TIPOS_DOCUMENTO[valor] || valor);
  }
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
function alternarDetalle(entidad, id, boton) {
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
  boton.textContent = oculto ? 'Ver' : 'Ocultar';
  boton.setAttribute('aria-expanded', String(!oculto));
}

/* ------------------------------------------------------------
   9. Operaciones CRUD y flujo de edición / eliminación
   ------------------------------------------------------------ */

/** Carga un registro en el formulario para editarlo. */
function iniciarEdicion(entidad, id) {
  const registro = buscarPorId(entidad, id);
  if (!registro) return;
  if (entidad === 'practicas') refrescarSelectsRelacion();
  poblarFormulario(entidad, registro);
  edicion[entidad] = id;
  actualizarCabeceraFormulario(entidad, registro);
  obtenerForm(entidad).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Escribe los valores de un registro en el formulario correspondiente. */
function poblarFormulario(entidad, registro) {
  const form = obtenerForm(entidad);
  Object.keys(REGLAS[entidad]).forEach((campo) => {
    const input = form.elements[campo];
    if (!input) return;
    const valor = registro[campo];
    if (input.type === 'checkbox') {
      input.checked = !!valor;
    } else {
      input.value = valor === null || valor === undefined ? '' : String(valor);
    }
  });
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

  if (entidad === 'practicas') refrescarSelectsRelacion();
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
  if (entidad !== 'practicas') refrescarSelectsRelacion();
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
        .map((practica) => (practica.periodoAcademico ? `"${practica.periodoAcademico}" (ID ${practica.id})` : `ID ${practica.id}`))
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
      refrescarSelectsRelacion();
      mostrarToast(MENSAJES[entidad].eliminado, 'exito');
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

  configurarLimpiezaDeErrores(entidad);

  // Delegación de acciones sobre la tabla (ver / editar / eliminar).
  document.getElementById(`tbody-${entidad}`).addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    if (boton.dataset.accion === 'ver') alternarDetalle(entidad, id, boton);
    if (boton.dataset.accion === 'editar') iniciarEdicion(entidad, id);
    if (boton.dataset.accion === 'eliminar') solicitarEliminar(entidad, id);
  });
}

/* ------------------------------------------------------------
   10. Inicialización
   ------------------------------------------------------------ */

function init() {
  cargarDatos();
  configurarPestanas();
  configurarModal();
  configurarModulo('estudiantes');
  configurarModulo('empresas');
  configurarModulo('practicas');

  // Cálculo automático de la edad a partir de la fecha de nacimiento.
  document.getElementById('est-fechaNacimiento').addEventListener('change', () => {
    const edad = calcularEdad(document.getElementById('est-fechaNacimiento').value);
    if (edad !== null) document.getElementById('est-edad').value = edad;
  });

  refrescarSelectsRelacion();
  renderTabla('estudiantes');
  renderTabla('empresas');
  renderTabla('practicas');
}

init();
