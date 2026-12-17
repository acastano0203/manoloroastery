// Datos de la empresa que salen en el encabezado de los documentos (pantalla, PDF y correo).
export const NEGOCIO = {
  nombre: 'GRUPO EMPRESARIAL ESPERANZA SAS',
  nit: '901.814.648-4',
  direccion: 'FINCA DON MANOLO VEREDA EL ESTANQUILLO',
  telefono: '(57) 3187880930',
  ciudad: 'Dosquebradas - Colombia',
  correo: 'contabilidadesperanzasas@gmail.com',
  nota: 'Este documento es una remisión. No reemplaza la factura electrónica.',
}

/** Renglones que van debajo del nombre en el encabezado. */
export const DATOS_NEGOCIO = [
  `NIT ${NEGOCIO.nit}`, NEGOCIO.direccion, `Tel: ${NEGOCIO.telefono}`, NEGOCIO.ciudad, NEGOCIO.correo,
]
