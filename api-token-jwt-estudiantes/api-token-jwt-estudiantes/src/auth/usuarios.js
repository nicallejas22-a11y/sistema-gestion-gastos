// ============================================================
//  ACCESO A USUARIOS
//  >>> ESTE ES EL ÚNICO ARCHIVO QUE CADA ESTUDIANTE DEBE ADAPTAR <<<
//
//  Aquí los usuarios están en memoria para que el ejemplo funcione
//  sin base de datos. Reemplace el cuerpo de las funciones por una
//  consulta a su propia base de datos (MySQL, PostgreSQL, MongoDB...).
//  Lo importante es que devuelvan el mismo formato:
//     { id, usuario, passwordHash, rol }
// ============================================================
const bcrypt = require('bcryptjs');
const supabase = require('../config/supabase');

async function buscarPorUsuario(usuario) {

  const { data, error } = await supabase
    .from('usuarios')
    .select('id,usuario,password_hash,rol')
    .eq('usuario', usuario);

  if (error) {
    throw error;
  }
  if (!data || data.length === 0) {
    return null;
  }

  const usuarioEncontrado = data[0];

  return {
    id: usuarioEncontrado.id,
    usuario: usuarioEncontrado.usuario,
    passwordHash: usuarioEncontrado.password_hash,
    rol: usuarioEncontrado.rol
  };
}

async function crearUsuario({ usuario, password, rol = 'usuario' }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const { data, error } = await supabase
    .from('usuarios')
    .insert([
      {
        usuario,
        password_hash: passwordHash,
        rol
      }
    ])
    .select();

  if (error) {
    throw error;
  }

  return {
    id: data[0].id,
    usuario: data[0].usuario,
    rol: data[0].rol
  };
}

module.exports = { buscarPorUsuario, crearUsuario };