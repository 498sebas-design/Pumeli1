// vinculos.js — Costos asignados a cada publicación.
// Relaciona un MLA con una lista de ítems del catálogo (productos, grabado, packaging...).
// Mismo patrón de persistencia en JSON que el resto de los módulos.
//
// Estructura de vinculos.json:
// {
//   "MLA1351835811": [ { "codigo": "3010", "cantidad": 1 }, { "codigo": "GRAB-LASER", "cantidad": 2 } ],
//   ...
// }

const fs = require('fs');
const path = require('path');
const productos = require('./productos');

const FILE = path.join(__dirname, 'vinculos.json');

function leer() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return {};
  }
}

function escribir(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getVinculos() {
  return leer();
}

function getVinculo(mla) {
  return leer()[mla] || [];
}

function saveVinculo(mla, componentes) {
  const data = leer();
  data[mla] = (componentes || [])
    .filter(c => c && c.codigo)
    .map(c => ({ codigo: String(c.codigo).trim(), cantidad: parseFloat(c.cantidad) || 1 }));
  escribir(data);
  return data[mla];
}

// Costo real en pesos de una publicación = suma de (costo de cada ítem x cantidad).
// Devuelve null si la publicación todavía no tiene costos asignados.
function costoDeVinculo(mla, tc) {
  const comps = getVinculo(mla);
  if (!comps.length) return null;
  return comps.reduce((sum, c) => sum + productos.costoProducto(c.codigo, tc) * (c.cantidad || 1), 0);
}

module.exports = { getVinculos, getVinculo, saveVinculo, costoDeVinculo };