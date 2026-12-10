const express = require('express');
const supabase = require('../config/supabase');

const router = express.Router();
const GASTO_SELECT = 'id, descripcion, valor, fecha, id_usuario, id_categoria, categorias(id, nombre, descripcion)';

function idValido(id) {
  return /^\d+$/.test(id) && Number(id) > 0;
}

function validarGasto(body, parcial) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'El cuerpo de la solicitud no es válido' };
  }
  const cambios = {};
  if (!parcial || Object.prototype.hasOwnProperty.call(body, 'descripcion')) {
    if (typeof body.descripcion !== 'string' || !body.descripcion.trim()) {
      return { error: 'La descripción es obligatoria' };
    }
    cambios.descripcion = body.descripcion.trim();
  }
  if (!parcial || Object.prototype.hasOwnProperty.call(body, 'valor')) {
    const valor = Number(body.valor);
    if (body.valor === '' || !Number.isFinite(valor) || valor <= 0) {
      return { error: 'El valor debe ser un número mayor que cero' };
    }
    cambios.valor = valor;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'fecha')) {
    if (body.fecha === null) {
      cambios.fecha = null;
    } else {
      const fecha = new Date(body.fecha);
      if (!body.fecha || Number.isNaN(fecha.getTime())) {
        return { error: 'La fecha no es válida' };
      }
      cambios.fecha = fecha.toISOString();
    }
  }
  if (!parcial || Object.prototype.hasOwnProperty.call(body, 'id_categoria')) {
    if (!idValido(String(body.id_categoria || ''))) {
      return { error: 'id_categoria debe ser un entero positivo' };
    }
    cambios.id_categoria = Number(body.id_categoria);
  }
  if (parcial && !Object.keys(cambios).length) {
    return { error: 'Debe enviar al menos un campo para actualizar' };
  }
  return { cambios };
}

router.get('/categoria/:id_categoria', async (req, res) => {
  const { id_categoria } = req.params;
  if (!idValido(id_categoria)) return res.status(400).json({ error: 'id_categoria no es válido' });
  try {
    const { data, error } = await supabase
      .from('gastos')
      .select(GASTO_SELECT)
      .eq('id_usuario', req.usuario.id)
      .eq('id_categoria', id_categoria)
      .order('fecha', { ascending: false });
    if (error) throw error;
    res.json({ datos: data });
  } catch (error) {
    console.error('Error al buscar gastos por categoría:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar los gastos' });
  }
});

router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('gastos')
      .select(GASTO_SELECT)
      .eq('id_usuario', req.usuario.id)
      .order('fecha', { ascending: false });
    if (error) throw error;
    res.json({ datos: data });
  } catch (error) {
    console.error('Error al consultar gastos:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar los gastos' });
  }
});

router.post('/', async (req, res) => {
  const validacion = validarGasto(req.body, false);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  try {
    const { data, error } = await supabase
      .from('gastos')
      .insert({
        ...validacion.cambios,
        fecha: validacion.cambios.fecha || new Date().toISOString(),
        id_usuario: req.usuario.id,
      })
      .select(GASTO_SELECT)
      .single();
    if (error) throw error;
    res.status(201).json({ gasto: data });
  } catch (error) {
    console.error('Error al crear gasto:', error.message);
    if (error.code === '23503') {
      return res.status(400).json({ error: 'La categoría indicada no existe' });
    }
    res.status(500).json({ error: 'No se pudo crear el gasto' });
  }
});

router.put('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  const validacion = validarGasto(req.body, true);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  try {
    const { data, error } = await supabase
      .from('gastos')
      .update(validacion.cambios)
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select(GASTO_SELECT)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Gasto no encontrado' });
    res.json({ gasto: data });
  } catch (error) {
    console.error('Error al actualizar gasto:', error.message);
    if (error.code === '23503') {
      return res.status(400).json({ error: 'La categoría indicada no existe' });
    }
    res.status(500).json({ error: 'No se pudo actualizar el gasto' });
  }
});

router.delete('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  try {
    const { data, error } = await supabase
      .from('gastos')
      .delete()
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Gasto no encontrado' });
    res.status(204).end();
  } catch (error) {
    console.error('Error al eliminar gasto:', error.message);
    res.status(500).json({ error: 'No se pudo eliminar el gasto' });
  }
});

router.get('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  try {
    const { data, error } = await supabase
      .from('gastos')
      .select(GASTO_SELECT)
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Gasto no encontrado' });
    res.json({ gasto: data });
  } catch (error) {
    console.error('Error al consultar gasto:', error.message);
    res.status(500).json({ error: 'No se pudo consultar el gasto' });
  }
});

module.exports = router;