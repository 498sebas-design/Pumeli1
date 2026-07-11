// productos.js — Catálogo interno de productos de Pumeli
// Mismo patrón que config.js / groups.js / historial.js: persistencia en JSON.
//
// Estructura de un producto:
// {
//   codigo:    "3010",          // SKU interno. CLAVE que vincula con publicaciones (MLA).
//   nombre:    "MATE ACERO INOXIDABLE VIAJERO",
//   categoria: "MATES",
//   moneda:    "ARS" | "USD",   // en qué moneda está cargado el costo
//   costoUSD:  0,                // se usa si moneda === "USD"
//   costoARS:  3200,             // se usa si moneda === "ARS"
//   tipoPeso:  "a",             // a..h, para la tabla de envío Colecta Full
//   alto: 0, ancho: 0, prof: 0,  // dimensiones en cm (para peso volumétrico futuro)
//   componentes: []              // COMBO: [{ codigo: "3076", cantidad: 1 }, ...]
// }

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'productos.json');

function leer() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return { productos: [] };
  }
}

function escribir(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getProductos() {
  return leer().productos;
}

function getProducto(codigo) {
  return getProductos().find(p => p.codigo === codigo) || null;
}

// Crea o actualiza (por codigo). Devuelve el producto guardado.
function guardarProducto(producto) {
  const data = leer();
  producto.codigo = String(producto.codigo || '').trim();
  if (!producto.codigo) throw new Error('El producto necesita un código');
  const i = data.productos.findIndex(p => p.codigo === producto.codigo);
  if (i >= 0) data.productos[i] = { ...data.productos[i], ...producto };
  else data.productos.push(producto);
  escribir(data);
  return producto;
}

function eliminarProducto(codigo) {
  const data = leer();
  data.productos = data.productos.filter(p => p.codigo !== codigo);
  escribir(data);
}

// Costo en pesos de UN producto simple (sin contemplar que sea combo).
// tc = tipo de cambio global (viene de config).
function costoBase(producto, tc) {
  if (!producto) return 0;
  if (producto.moneda === 'USD') return Math.round((producto.costoUSD || 0) * (tc || 0));
  return producto.costoARS || 0;
}

// Costo en pesos TOTAL. Si es combo, suma sus componentes (recursivo).
// Igual que tu Excel: el combo no tiene costo propio, lo arma sumando partes.
function costoProducto(codigo, tc) {
  const p = getProducto(codigo);
  if (!p) return 0;
  if (p.componentes && p.componentes.length) {
    return p.componentes.reduce(
      (sum, c) => sum + costoProducto(c.codigo, tc) * (c.cantidad || 1),
      0
    );
  }
  return costoBase(p, tc);
}

// Importar desde filas pegadas de Excel/CSV.
// filas: [{ codigo, nombre, categoria, costoUSD, costoARS, tipoPeso }]
// Si una fila trae costoUSD > 0 se marca como USD; si no, ARS.
function importar(filas, { reemplazar = false } = {}) {
  const data = leer();
  if (reemplazar) data.productos = [];
  for (const f of filas) {
    const codigo = String(f.codigo || '').trim();
    if (!codigo) continue;
    const usd = parseFloat(f.costoUSD) || 0;
    const prod = {
      codigo,
      nombre: (f.nombre || '').trim(),
      categoria: (f.categoria || '').trim(),
      moneda: usd > 0 ? 'USD' : 'ARS',
      costoUSD: usd,
      costoARS: parseFloat(f.costoARS) || 0,
      tipoPeso: (f.tipoPeso || '').trim(),
      alto: parseFloat(f.alto) || 0,
      ancho: parseFloat(f.ancho) || 0,
      prof: parseFloat(f.prof) || 0,
      componentes: Array.isArray(f.componentes) ? f.componentes : []
    };
    const i = data.productos.findIndex(p => p.codigo === codigo);
    if (i >= 0) data.productos[i] = { ...data.productos[i], ...prod };
    else data.productos.push(prod);
  }
  escribir(data);
  return data.productos.length;
}

module.exports = {
  getProductos,
  getProducto,
  guardarProducto,
  eliminarProducto,
  costoBase,
  costoProducto,
  importar
};
