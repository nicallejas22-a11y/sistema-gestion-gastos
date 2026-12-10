const express = require('express');
const supabase = require('../config/supabase');

const router = express.Router();

function responderError(error, res, accion) {
  if (['42703', 'PGRST204'].includes(error.code) && error.message.includes('id_usuario')) {
    return res.status(503).json({
      error: 'La base aún no está preparada para categorías por cuenta. Ejecuta supabase/aislar-categorias-por-usuario.sql en Supabase.',
    });
  }
  console.error(`Error al ${accion} categorías:`, error.message);
  return res.status(500).json({ error: `No se pudieron ${accion} las categorías` });
}

function idValido(id) {
  return /^\d+$/.test(id) && Number(id) > 0;
}

function validarCategoria(body, parcial) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'El cuerpo de la solicitud no es válido' };
  }
  const cambios = {};
  if (!parcial || Object.prototype.hasOwnProperty.call(body, 'nombre')) {
    if (typeof body.nombre !== 'string' || !body.nombre.trim()) {
      return { error: 'El nombre de la categoría es obligatorio' };
    }
    cambios.nombre = body.nombre.trim();
  }
  if (!parcial || Object.prototype.hasOwnProperty.call(body, 'descripcion')) {
    if (body.descripcion !== undefined && body.descripcion !== null && typeof body.descripcion !== 'string') {
      return { error: 'La descripción debe ser texto o null' };
    }
    cambios.descripcion = body.descripcion == null ? null : body.descripcion.trim();
  }
  if (parcial && !Object.keys(cambios).length) {
    return { error: 'Debe enviar nombre o descripción para actualizar' };
  }
  return { cambios };
}

router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('categorias')
      .select('id, nombre, descripcion')
      .eq('id_usuario', req.usuario.id)
      .order('nombre');
    if (error) throw error;
    res.json({ datos: data });
  } catch (error) {
    responderError(error, res, 'consultar');
  }
});

router.post('/', async (req, res) => {
  const validacion = validarCategoria(req.body, false);
  if (validacion.error) return res.status(400).json({ error: validacion.error });

  try {
    const { data, error } = await supabase
      .from('categorias')
      .insert({ ...validacion.cambios, id_usuario: req.usuario.id })
      .select('id, nombre, descripcion')
      .single();
    if (error) throw error;
    res.status(201).json({ categoria: data });
  } catch (error) {
    responderError(error, res, 'crear');
  }
});

router.put('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  const validacion = validarCategoria(req.body, true);
  if (validacion.error) return res.status(400).json({ error: validacion.error });

  try {
    const { data, error } = await supabase
      .from('categorias')
      .update(validacion.cambios)
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select('id, nombre, descripcion')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Categoría no encontrada' });
    res.json({ categoria: data });
  } catch (error) {
    responderError(error, res, 'actualizar');
  }
});

router.delete('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  try {
    const { data, error } = await supabase
      .from('categorias')
      .delete()
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select('id')
      .maybeSingle();
    if (error) {
      if (error.code === '23503') {
        return res.status(409).json({ error: 'No se puede eliminar: hay gastos asociados a esta categoría' });
      }
      throw error;
    }
    if (!data) return res.status(404).json({ error: 'Categoría no encontrada' });
    res.status(204).end();
  } catch (error) {
    responderError(error, res, 'eliminar');
  }
});

module.exports = router;