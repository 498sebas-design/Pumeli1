require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const CLIENT_ID = process.env.ML_CLIENT_ID;
const CLIENT_SECRET = process.env.ML_CLIENT_SECRET;
const REDIRECT_URI = process.env.ML_REDIRECT_URI;

let accessToken = null;
let refreshToken = null;
let userId = null;

app.get('/auth', (req, res) => {
  const authUrl = `https://auth.mercadolibre.com.ar/authorization?response_type=code&client_id=${CLIENT_ID}&redirect_uri=${REDIRECT_URI}`;
  res.redirect(authUrl);
});

app.get('/callback', async (req, res) => {
  const { code } = req.query;
  try {
    const response = await axios.post('https://api.mercadolibre.com/oauth/token', {
      grant_type: 'authorization_code',
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code,
      redirect_uri: REDIRECT_URI
    });
    accessToken = response.data.access_token;
    refreshToken = response.data.refresh_token;
    const user = await axios.get('https://api.mercadolibre.com/users/me', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    userId = user.data.id;
    res.redirect('/');
  } catch (error) {
    res.send('Error al autenticar: ' + error.message);
  }
});

app.get('/api/status', (req, res) => {
  res.json({ authenticated: !!accessToken, userId });
});

app.get('/api/items', async (req, res) => {
  try {
    const search = await axios.get(`https://api.mercadolibre.com/users/${userId}/items/search?limit=50`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const ids = search.data.results;
    if (!ids || ids.length === 0) return res.json([]);
    const chunks = [];
    for (let i = 0; i < ids.length; i += 20) chunks.push(ids.slice(i, i + 20));
    let items = [];
    for (const chunk of chunks) {
      const detail = await axios.get(`https://api.mercadolibre.com/items?ids=${chunk.join(',')}&attributes=id,title,price,status,catalog_product_id`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      items = items.concat(detail.data.map(d => {
        const item = d.body;
        let tipo = 'TR';
        if (item.catalog_product_id) tipo = 'CTS';
        return { ...item, tipo };
      }));
    }
    const { costoDeVinculo, getVinculo } = require('./vinculos');
    const tc = getTC();
    items = items.map(it => {
      const comps = getVinculo(it.id);
      return { ...it, costoReal: costoDeVinculo(it.id, tc), codigos: comps.map(c => c.codigo) };
    });
    res.json(items);
  } catch (error) {
    res.status(401).json({ error: 'No autenticado' });
  }
});

app.get('/api/config', (req, res) => {
  const { getConfig } = require('./config');
  res.json(getConfig());
});

app.post('/api/config', (req, res) => {
  const { getConfig, saveConfig } = require('./config');
  const current = getConfig();
  const updated = { ...current, ...req.body };
  saveConfig(updated);
  res.json({ ok: true, config: updated });
});

app.post('/api/calcular', (req, res) => {
  const { calcularPrecios } = require('./config');
  const { precioVenta, costoCompra, tipoPeso, categoria, conCuotas, precioMayorista } = req.body;
  const resultado = calcularPrecios(
    parseFloat(precioVenta),
    parseFloat(costoCompra),
    tipoPeso || 'd',
    categoria || 'Mates y Accesorios',
    conCuotas || false,
    precioMayorista ? parseFloat(precioMayorista) : null
  );
  res.json(resultado);
});

app.get('/api/groups', (req, res) => {
  const { getGroups } = require('./groups');
  res.json(getGroups());
});

app.post('/api/groups', (req, res) => {
  const { saveGroups } = require('./groups');
  saveGroups(req.body);
  res.json({ ok: true });
});

app.post('/api/groups/new', (req, res) => {
  const { getGroups, saveGroups } = require('./groups');
  const data = getGroups();
  const newGroup = {
    id: Date.now().toString(),
    name: req.body.name || 'Nuevo grupo',
    color: req.body.color || '#ffe600',
    items: []
  };
  data.groups.push(newGroup);
  saveGroups(data);
  res.json(newGroup);
});

app.put('/api/groups/:id', (req, res) => {
  const { getGroups, saveGroups } = require('./groups');
  const data = getGroups();
  const group = data.groups.find(g => g.id === req.params.id);
  if (group) {
    group.name = req.body.name || group.name;
    group.color = req.body.color || group.color;
    saveGroups(data);
  }
  res.json({ ok: true });
});

app.delete('/api/groups/:id', (req, res) => {
  const { getGroups, saveGroups } = require('./groups');
  const data = getGroups();
  const group = data.groups.find(g => g.id === req.params.id);
  if (group) {
    data.ungrouped = [...(data.ungrouped || []), ...group.items];
    data.groups = data.groups.filter(g => g.id !== req.params.id);
    saveGroups(data);
  }
  res.json({ ok: true });
});

app.post('/api/groups/:id/items', (req, res) => {
  const { getGroups, saveGroups } = require('./groups');
  const data = getGroups();
  const { itemId } = req.body;
  data.groups.forEach(g => { g.items = g.items.filter(i => i !== itemId); });
  data.ungrouped = (data.ungrouped || []).filter(i => i !== itemId);
  const group = data.groups.find(g => g.id === req.params.id);
  if (group) group.items.push(itemId);
  saveGroups(data);
  res.json({ ok: true });
});

app.put('/api/groups/:id/items', (req, res) => {
  const { getGroups, saveGroups } = require('./groups');
  const data = getGroups();
  const group = data.groups.find(g => g.id === req.params.id);
  if (group) {
    group.items = req.body.items;
    saveGroups(data);
  }
  res.json({ ok: true });
});

// Historial
app.get('/api/historial', (req, res) => {
  const { getHistorial } = require('./historial');
  res.json(getHistorial());
});

// Actualizar precio en ML — flujo completo
app.post('/api/items/:id/actualizar-precio', async (req, res) => {
  const { agregarEntrada } = require('./historial');
  const { id } = req.params;
  const { precioVenta, precioInflado, precioMayorista, tituloPublicacion } = req.body;

  const entrada = {
    mla: id,
    titulo: tituloPublicacion || id,
    precioVenta,
    precioInflado,
    precioMayorista,
    pasos: []
  };

  try {
    // Paso 1: Obtener item actual
    const itemActual = await axios.get(`https://api.mercadolibre.com/items/${id}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    entrada.precioAnterior = itemActual.data.price;

    // Paso 2: Obtener promociones activas
    let promocionesActivas = [];
    try {
      const promos = await axios.get(
        `https://api.mercadolibre.com/seller-promotions/items/${id}?app_version=v2`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      promocionesActivas = promos.data || [];
      entrada.pasos.push({ paso: 'Obtener promociones', ok: true, cantidad: promocionesActivas.length });
    } catch (e) {
      entrada.pasos.push({ paso: 'Obtener promociones', ok: false, error: e.message });
    }

    // Paso 3: Eliminar promociones activas
    for (const promo of promocionesActivas) {
      try {
        await axios.delete(
          `https://api.mercadolibre.com/seller-promotions/${promo.id}/items/${id}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        entrada.pasos.push({ paso: `Eliminar promo ${promo.id}`, ok: true });
      } catch (e) {
        entrada.pasos.push({ paso: `Eliminar promo ${promo.id}`, ok: false, error: e.message });
      }
    }

    // Paso 4: Actualizar precio base e inflado
    await axios.put(`https://api.mercadolibre.com/items/${id}`,
      { price: precioInflado },
      { headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' } }
    );
    entrada.pasos.push({ paso: 'Actualizar precio base', ok: true, precio: precioInflado });

    // Paso 5: Actualizar precio mayorista si existe
    if (precioMayorista) {
      try {
        await axios.put(`https://api.mercadolibre.com/items/${id}`,
          { sale_terms: [{ id: 'PRICE', value_name: precioMayorista.toString() }] },
          { headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' } }
        );
        entrada.pasos.push({ paso: 'Actualizar precio mayorista', ok: true, precio: precioMayorista });
      } catch (e) {
        entrada.pasos.push({ paso: 'Actualizar precio mayorista', ok: false, error: e.message });
      }
    }

    // Paso 6: Obtener campañas activas y aplicar descuento
    try {
      const { getConfig } = require('./config');
      const config = getConfig();
      const descuento = config.descuentoPromo * 100;

      const campanas = await axios.get(
        `https://api.mercadolibre.com/seller-promotions/search?seller_id=${userId}&type=PRICE_DISCOUNT&status=started`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      const campanasActivas = campanas.data?.results || [];
      for (const campana of campanasActivas) {
        try {
          await axios.post(
            `https://api.mercadolibre.com/seller-promotions/${campana.id}/items`,
            { item_id: id, price: precioInflado, discount_percentage: descuento },
            { headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' } }
          );
          entrada.pasos.push({ paso: `Aplicar descuento ${descuento}% en campaña ${campana.id}`, ok: true });
        } catch (e) {
          entrada.pasos.push({ paso: `Aplicar descuento en campaña ${campana.id}`, ok: false, error: e.message });
        }
      }
    } catch (e) {
      entrada.pasos.push({ paso: 'Obtener campañas', ok: false, error: e.message });
    }

    entrada.resultado = 'exitoso';
    agregarEntrada(entrada);
    res.json({ ok: true, entrada });

  } catch (error) {
    entrada.resultado = 'error';
    entrada.error = error.response?.data || error.message;
    agregarEntrada(entrada);
    res.status(500).json({ ok: false, error: entrada.error, entrada });
  }
});
app.get('/api/test-item', async (req, res) => {
  try {
    const response = await axios.get('https://api.mercadolibre.com/items/MLA2088227818', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
// ===== Catálogo de productos =====
const productosModule = require('./productos');

function getTC() {
  const { getConfig } = require('./config');
  const c = getConfig() || {};
  return c.tipoCambio || c.TC || c.tipo_cambio || c.tipoDeCambio || 1530;
}

app.get('/api/productos', (req, res) => {
  res.json(productosModule.getProductos());
});

app.post('/api/productos', (req, res) => {
  try {
    res.json(productosModule.guardarProducto(req.body));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete('/api/productos/:codigo', (req, res) => {
  productosModule.eliminarProducto(req.params.codigo);
  res.json({ ok: true });
});

app.post('/api/productos/importar', (req, res) => {
  const total = productosModule.importar(req.body.filas || [], { reemplazar: !!req.body.reemplazar });
  res.json({ ok: true, total });
});

app.get('/api/productos/:codigo/costo', (req, res) => {
  res.json({ codigo: req.params.codigo, costo: productosModule.costoProducto(req.params.codigo, getTC()) });
});

// ===== Vínculos: costos por publicación =====
app.get('/api/vinculos', (req, res) => {
  const { getVinculos } = require('./vinculos');
  res.json(getVinculos());
});

app.get('/api/vinculos/:mla', (req, res) => {
  const { getVinculo } = require('./vinculos');
  res.json(getVinculo(req.params.mla));
});

app.post('/api/vinculos/:mla', (req, res) => {
  const { saveVinculo } = require('./vinculos');
  res.json(saveVinculo(req.params.mla, req.body.componentes || []));
});

app.listen(process.env.PORT, () => {
  console.log(`Pumeli corriendo en http://localhost:${process.env.PORT}`);
});