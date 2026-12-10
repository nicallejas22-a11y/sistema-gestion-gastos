// ============================================================
//  RUTAS DE AUTENTICACIÓN
//    POST /api/auth/login     -> recibe usuario y password, devuelve el token
//    POST /api/auth/registro  -> crea un usuario (opcional)
//    GET  /api/auth/perfil    -> devuelve los datos del token (requiere token)
// ============================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { buscarPorUsuario, crearUsuario } = require('./usuarios');
const { verificarToken } = require('./auth.middleware');

const router = express.Router();

function generarToken(usuario) {
  const payload = { id: usuario.id, usuario: usuario.usuario, rol: usuario.rol };
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
}

router.post('/login', async (req, res) => {
  try {
    const { usuario, password } = req.body || {};
    if (!usuario || !password) {
      return res.status(400).json({ error: 'usuario y password son obligatorios' });
    }

    const encontrado = await buscarPorUsuario(usuario);
    // Mismo mensaje en ambos casos para no revelar si el usuario existe
    if (!encontrado || !(await bcrypt.compare(password, encontrado.passwordHash))) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    const token = generarToken(encontrado);
    res.json({
      token_type: 'Bearer',
      access_token: token,
      expires_in: process.env.JWT_EXPIRES_IN || '1h',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.post('/registro', async (req, res) => {
  try {
    const { usuario, password } = req.body || {};
    if (!usuario || !password) {
      return res.status(400).json({ error: 'usuario y password son obligatorios' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }
    if (await buscarPorUsuario(usuario)) {
      return res.status(409).json({ error: 'El usuario ya existe' });
    }
    const nuevo = await crearUsuario({ usuario, password });
    res.status(201).json(nuevo);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.get('/perfil', verificarToken, (req, res) => {
  res.json({ usuario: req.usuario });
});


module.exports = router;
