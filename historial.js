const fs = require('fs');
const path = require('path');

const HISTORIAL_FILE = path.join(__dirname, 'pumeli-historial.json');

function getHistorial() {
  try {
    if (fs.existsSync(HISTORIAL_FILE)) {
      return JSON.parse(fs.readFileSync(HISTORIAL_FILE, 'utf8'));
    }
  } catch (e) {}
  return [];
}

function agregarEntrada(entrada) {
  const historial = getHistorial();
  historial.unshift({
    id: Date.now().toString(),
    fecha: new Date().toISOString(),
    ...entrada
  });
  // Mantener solo los últimos 500 registros
  if (historial.length > 500) historial.splice(500);
  fs.writeFileSync(HISTORIAL_FILE, JSON.stringify(historial, null, 2));
}

module.exports = { getHistorial, agregarEntrada };