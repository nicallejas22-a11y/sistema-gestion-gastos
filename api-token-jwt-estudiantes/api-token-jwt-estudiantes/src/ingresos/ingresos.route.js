const express = require('express');
const supabase = require('../config/supabase');

const router = express.Router();
const INGRESO_SELECT = 'id, concepto, valor, fecha, id_usuario';

function idValido(id) {
  return /^\d+$/.test(id) && Number(id) > 0;
}

function validarIngreso(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'El cuerpo de la solicitud no es válido' };
  }
  if (typeof body.concepto !== 'string' || !body.concepto.trim()) {
    return { error: 'El concepto es obligatorio' };
  }
  const valor = Number(body.valor);
  if (body.valor === '' || !Number.isFinite(valor) || valor <= 0) {
    return { error: 'El valor debe ser un número mayor que cero' };
  }
  const fecha = body.fecha ? new Date(body.fecha) : new Date();
  if (Number.isNaN(fecha.getTime())) {
    return { error: 'La fecha no es válida' };
  }
  return { cambios: { concepto: body.concepto.trim(), valor, fecha: fecha.toISOString() } };
}

function validarAjuste(body) {
  const valor = body && Number(body.valor);
  if (!body || body.valor === '' || !Number.isFinite(valor) || valor <= 0) {
    return { error: 'El valor del ajuste debe ser un número mayor que cero' };
  }
  return { valor };
}

router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('ingresos')
      .select(INGRESO_SELECT)
      .eq('id_usuario', req.usuario.id)
      .order('fecha', { ascending: false });
    if (error) throw error;
    res.json({ datos: data });
  } catch (error) {
    console.error('Error al consultar ingresos:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar los ingresos' });
  }
});

router.post('/', async (req, res) => {
  const validacion = validarIngreso(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });
  try {
    const { data, error } = await supabase
      .from('ingresos')
      .insert({ ...validacion.cambios, id_usuario: req.usuario.id })
      .select(INGRESO_SELECT)
      .single();
    if (error) throw error;
    res.status(201).json({ ingreso: data });
  } catch (error) {
    console.error('Error al crear ingreso:', error.message);
    res.status(500).json({ error: 'No se pudo crear el ingreso' });
  }
});

async function ajustarIngreso(req, res, operacion) {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  const validacion = validarAjuste(req.body);
  if (validacion.error) return res.status(400).json({ error: validacion.error });

  try {
    const { data: actual, error: errorConsulta } = await supabase
      .from('ingresos')
      .select('id, valor')
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .maybeSingle();
    if (errorConsulta) throw errorConsulta;
    if (!actual) return res.status(404).json({ error: 'Ingreso no encontrado' });

    const valorActual = Number(actual.valor);
    const valorNuevo = operacion === 'sumar'
      ? valorActual + validacion.valor
      : valorActual - validacion.valor;
    if (valorNuevo < 0) {
      return res.status(400).json({ error: 'El descuento no puede superar el valor actual del ingreso' });
    }

    const { data, error } = await supabase
      .from('ingresos')
      .update({ valor: valorNuevo })
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select(INGRESO_SELECT)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Ingreso no encontrado' });
    res.json({ ingreso: data });
  } catch (error) {
    console.error(`Error al ${operacion} el ingreso:`, error.message);
    res.status(500).json({ error: `No se pudo ${operacion} el ingreso` });
  }
}

router.put('/:id/sumar', (req, res) => ajustarIngreso(req, res, 'sumar'));
router.put('/:id/descontar', (req, res) => ajustarIngreso(req, res, 'descontar'));

router.delete('/:id', async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ error: 'El id no es válido' });
  try {
    const { data, error } = await supabase
      .from('ingresos')
      .delete()
      .eq('id', req.params.id)
      .eq('id_usuario', req.usuario.id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Ingreso no encontrado' });
    res.status(204).end();
  } catch (error) {
    console.error('Error al eliminar ingreso:', error.message);
    res.status(500).json({ error: 'No se pudo eliminar el ingreso' });
  }
});

module.exports = router;