const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'pumeli-config.json');

const DEFAULT_CONFIG = {
  costoOperativo: 0.35,
  descuentoPromo: 0.20,
  factorInflado: 0.80,
  diferenciaMayorista: 1000,
  tipoCambio: 1465,
  porcentaje3Cuotas: 0.0799,
  comisiones: {
    "Mates y Accesorios": 0.1435,
    "Sets y Combos": 0.1435,
    "Termos": 0.16,
    "Botellas": 0.16,
    "Vasos Térmicos": 0.16
  },
  tablaEnvios: {
    a: { hasta15999: 1255, hasta23999: 2500, hasta32999: 3030, hasta49999: 7230, mayor50000: 7720 },
    b: { hasta15999: 1255, hasta23999: 2500, hasta32999: 3030, hasta49999: 7230, mayor50000: 7720 },
    c: { hasta15999: 1255, hasta23999: 2500, hasta32999: 3030, hasta49999: 7230, mayor50000: 7720 },
    d: { hasta15999: 1265, hasta23999: 2500, hasta32999: 3030, hasta49999: 7230, mayor50000: 7720 },
    e: { hasta15999: 1275, hasta23999: 2500, hasta32999: 3030, hasta49999: 7470, mayor50000: 7970 },
    f: { hasta15999: 1290, hasta23999: 2575, hasta32999: 3050, hasta49999: 8250, mayor50000: 8710 },
    g: { hasta15999: 1310, hasta23999: 2620, hasta32999: 3100, hasta49999: 9190, mayor50000: 9860 },
    h: { hasta15999: 1365, hasta23999: 2735, hasta32999: 3240, hasta49999: 10050, mayor50000: 10760 },
    j: { hasta15999: 1395, hasta23999: 2790, hasta32999: 3305, hasta49999: 11080, mayor50000: 11830 },
    k: { hasta15999: 1420, hasta23999: 2850, hasta32999: 3445, hasta49999: 12090, mayor50000: 12840 },
    m: { hasta15999: 1450, hasta23999: 2850, hasta32999: 3510, hasta49999: 13050, mayor50000: 13920 },
    n: { hasta15999: 1470, hasta23999: 2920, hasta32999: 3510, hasta49999: 14060, mayor50000: 14930 },
    o: { hasta15999: 1470, hasta23999: 2965, hasta32999: 3570, hasta49999: 16790, mayor50000: 17830 }
  }
};

function getConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      return { ...DEFAULT_CONFIG, ...JSON.parse(data) };
    }
  } catch (e) {}
  return DEFAULT_CONFIG;
}

function saveConfig(newConfig) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(newConfig, null, 2));
}

function calcularEnvio(tipoPeso, precioVenta) {
  const config = getConfig();
  const tabla = config.tablaEnvios[tipoPeso];
  if (!tabla) return 0;
  if (precioVenta <= 15999) return tabla.hasta15999;
  if (precioVenta <= 23999) return tabla.hasta23999;
  if (precioVenta <= 32999) return tabla.hasta32999;
  if (precioVenta <= 49999) return tabla.hasta49999;
  return tabla.mayor50000;
}

function calcularPrecios(precioVenta, costoCompra, tipoPeso, categoria, conCuotas, precioMayorista) {
  const config = getConfig();
  const precioInflado = Math.round(precioVenta / config.factorInflado);
  const mayorista = precioMayorista || (precioVenta - config.diferenciaMayorista);
  const comision = config.comisiones[categoria] || 0.1435;
  const comisionML = precioVenta * comision;
  const costoOp = costoCompra * config.costoOperativo;
  const costoEnvio = calcularEnvio(tipoPeso, precioVenta);
  const costoCuotas = conCuotas ? precioVenta * config.porcentaje3Cuotas : 0;
  const costoTotal = costoCompra + comisionML + costoOp + costoEnvio + costoCuotas;

  // Utilidad precio de venta
  const precioSinIVA = precioVenta / 1.15;
  const utilidad = ((precioSinIVA - costoTotal) / precioSinIVA * 100).toFixed(1);
  const utilidadPesos = Math.round(precioSinIVA - costoTotal);

 // Utilidad mayorista — recalcula comisión y costo sobre precio mayorista
  const comisionMayorista = mayorista * comision;
  const costoTotalMayorista = costoCompra + comisionMayorista + costoOp + costoEnvio + costoCuotas;
  const mayoristaSinIVA = mayorista / 1.15;
  const utilidadMayorista = ((mayoristaSinIVA - costoTotalMayorista) / mayoristaSinIVA * 100).toFixed(1);
  const utilidadMayoristaPesos = Math.round(mayoristaSinIVA - costoTotalMayorista);

  return {
    precioVenta,
    precioInflado,
    precioMayorista: mayorista,
    precioSinIVA: Math.round(precioSinIVA),
    comisionML: Math.round(comisionML),
    costoOp: Math.round(costoOp),
    costoEnvio,
    costoCuotas: Math.round(costoCuotas),
    costoTotal: Math.round(costoTotal),
    utilidad: parseFloat(utilidad),
    utilidadPesos,
    utilidadMayorista: parseFloat(utilidadMayorista),
    utilidadMayoristaPesos
  };
}

module.exports = { getConfig, saveConfig, calcularPrecios, calcularEnvio };