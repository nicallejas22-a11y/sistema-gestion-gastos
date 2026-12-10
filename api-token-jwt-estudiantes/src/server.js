require('dotenv').config();
const express = require('express');
const path = require('path');
const authRoutes = require('./auth/auth.routes');
const { verificarToken } = require('./auth/auth.middleware');
const categoriasRoutes = require('./categorias/categorias.route');
const gastosRoutes = require('./gastos/gastos.route');
const ingresosRoutes = require('./ingresos/ingresos.route');

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET en el archivo .env');
  process.exit(1);
}

const app = express();
app.use(express.json());

// 1) Rutas públicas: login y registro (NO llevan token)

app.use('/api/auth', authRoutes);

// 2) A partir de aquí TODO lo que esté bajo /api exige token Bearer
app.use('/api', verificarToken);

// 3) Rutas de gestión de gastos protegidas por JWT.
app.use('/api/categorias', categoriasRoutes);
app.use('/api/gastos', gastosRoutes);
app.use('/api/ingresos', ingresosRoutes);
app.use(express.static(path.join(__dirname, '..', 'public')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API en http://localhost:${PORT}`));
