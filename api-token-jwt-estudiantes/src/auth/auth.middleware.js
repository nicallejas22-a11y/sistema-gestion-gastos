// ============================================================
//  MIDDLEWARE: exige "Authorization: Bearer <token>"
//  Úselo delante de cualquier ruta que quiera proteger.
// ============================================================
const jwt = require('jsonwebtoken');

function verificarToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [tipo, token] = header.split(' ');

  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Token no enviado. Use el header Authorization: Bearer <token>' });
  }

  try {
    // Si es válido, guardamos los datos del usuario en req.usuario
    req.usuario = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    const mensaje = err.name === 'TokenExpiredError' ? 'Token expirado' : 'Token inválido';
    return res.status(401).json({ error: mensaje });
  }
}

// Opcional: restringir por rol. Ej: router.delete('/x', verificarToken, permitirRoles('admin'), ...)
function permitirRoles(...roles) {
  return (req, res, next) => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) {
      return res.status(403).json({ error: 'No tiene permisos para este recurso' });
    }
    next();
  };
}

module.exports = { verificarToken, permitirRoles };
