const TOKEN = 'claro_token';
const state = {
  user: null,
  view: 'resumen',
  authMode: 'login',
  expenses: [],
  incomes: [],
  categories: [],
  currency: 'COP',
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const currentDate = new Date().toISOString().slice(0, 10);
$('#month').value = currentDate.slice(0, 7);
$('#record-date').value = currentDate;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function formatMoney(value) {
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: state.currency,
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  } catch {
    return `${state.currency} ${(Number(value) || 0).toFixed(2)}`;
  }
}

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : '';
}

function formatDate(value) {
  const date = dateOnly(value);
  if (!date) return 'Sin fecha';
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(year, month - 1, day));
}

function categoryName(expense) {
  const category = Array.isArray(expense.categorias) ? expense.categorias[0] : expense.categorias;
  return category && category.nombre ? category.nombre : 'Sin categoría';
}

function showNotice(message, error) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.classList.toggle('error', Boolean(error));
  notice.classList.add('visible');
  clearTimeout(showNotice.timer);
  showNotice.timer = setTimeout(() => notice.classList.remove('visible'), 3200);
}

function logout(showMessage) {
  localStorage.removeItem(TOKEN);
  state.user = null;
  $('#application').hidden = true;
  $('#auth').hidden = false;
  $('#password').value = '';
  if (showMessage) showNotice('Sesión cerrada.');
}

async function request(path, options) {
  const settings = options || {};
  const headers = { ...(settings.headers || {}) };
  const token = localStorage.getItem(TOKEN);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (settings.body) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...settings, headers });
  if (response.status === 401 && token) {
    logout(false);
    throw new Error('Tu sesión terminó. Inicia sesión de nuevo.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud');
  return data;
}

function setAuthMode(mode) {
  state.authMode = mode;
  const register = mode === 'register';
  $('#auth-kicker').textContent = register ? 'EMPIEZA AQUÍ' : 'QUÉ BUENO VERTE';
  $('#auth-title').textContent = register ? 'Crea tu cuenta' : 'Bienvenido de vuelta';
  $('#auth-description').textContent = register ? 'Registra tus movimientos con más claridad.' : 'Ingresa para revisar tus finanzas.';
  $('#auth-submit').innerHTML = register ? 'Crear cuenta <span>→</span>' : 'Iniciar sesión <span>→</span>';
  $('#auth-toggle-copy').textContent = register ? '¿Ya tienes una cuenta?' : '¿Primera vez aquí?';
  $('#toggle-auth').textContent = register ? 'Iniciar sesión' : 'Crear una cuenta';
  $('#password').autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-error').textContent = '';
}

async function enterApplication(user) {
  state.user = user;
  const username = user.usuario || 'Usuario';
  $('#account-name').textContent = username;
  $('#avatar').textContent = username.charAt(0).toLocaleUpperCase('es');
  $('#welcome-name').textContent = username;
  $('#auth').hidden = true;
  $('#application').hidden = false;
  try {
    await loadData();
  } catch (error) {
    showNotice(error.message, true);
  }
}

async function loadData() {
  const [expenses, incomes, categories] = await Promise.all([
    request('/api/gastos'),
    request('/api/ingresos'),
    request('/api/categorias'),
  ]);
  state.expenses = expenses.datos || [];
  state.incomes = incomes.datos || [];
  state.categories = categories.datos || [];
  render();
}

function currentMonthRecords(records) {
  const month = $('#month').value;
  return records.filter((record) => dateOnly(record.fecha).startsWith(month));
}

function allMovements(expenses, incomes) {
  const rows = [
    ...expenses.map((item) => ({ ...item, kind: 'gasto', label: categoryName(item) })),
    ...incomes.map((item) => ({ ...item, kind: 'ingreso', label: 'Ingreso' })),
  ];
  return rows.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}

function render() {
  const monthExpenses = currentMonthRecords(state.expenses);
  const monthIncomes = currentMonthRecords(state.incomes);
  const totalExpenses = monthExpenses.reduce((sum, item) => sum + Number(item.valor), 0);
  const totalIncomes = monthIncomes.reduce((sum, item) => sum + Number(item.valor), 0);
  $('#balance').textContent = formatMoney(totalIncomes - totalExpenses);
  $('#total-income').textContent = formatMoney(totalIncomes);
  $('#total-expense').textContent = formatMoney(totalExpenses);
  $('#income-count').textContent = `${monthIncomes.length} ${monthIncomes.length === 1 ? 'registro' : 'registros'} este mes`;
  $('#expense-count').textContent = `${monthExpenses.length} ${monthExpenses.length === 1 ? 'registro' : 'registros'} este mes`;

  const recent = allMovements(monthExpenses, monthIncomes).slice(0, 5);
  $('#recent').innerHTML = recent.length
    ? recent.map(renderMovement).join('')
    : '<div class="empty"><strong>Aún no hay movimientos</strong>Agrega un gasto o ingreso para empezar.</div>';
  renderBreakdown(monthExpenses);
  renderExpenses();
  renderIncomes();
  renderCategories();
  renderCategorySelects();
}

function renderMovement(item) {
  const income = item.kind === 'ingreso';
  return `<div class="movement-row"><div class="movement-main">
    <span class="movement-symbol ${income ? 'income' : 'expense'}">${income ? '↙' : '↗'}</span>
    <span class="movement-text"><strong>${escapeHtml(item.concepto || item.descripcion)}</strong><small>${escapeHtml(item.label)} · ${escapeHtml(formatDate(item.fecha))}</small></span>
  </div><span class="movement-value ${income ? 'income' : 'expense'}">${income ? '+' : '−'}${escapeHtml(formatMoney(item.valor))}</span></div>`;
}

function renderBreakdown(expenses) {
  const groups = expenses.reduce((result, expense) => {
    const name = categoryName(expense);
    result[name] = (result[name] || 0) + Number(expense.valor);
    return result;
  }, {});
  const categories = Object.entries(groups).sort((a, b) => b[1] - a[1]);
  if (!categories.length) {
    $('#breakdown').innerHTML = '<div class="empty">Tus gastos por categoría aparecerán aquí.</div>';
    return;
  }
  const largest = Math.max(...categories.map((entry) => entry[1]), 1);
  $('#breakdown').innerHTML = categories.slice(0, 6).map(([name, value]) => {
    const width = Math.max(4, Math.round((value / largest) * 100));
    return `<div><div class="bar-label"><span>${escapeHtml(name)}</span><span>${escapeHtml(formatMoney(value))}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div></div>`;
  }).join('');
}

function renderExpenses(filtered) {
  const search = $('#expense-search').value.trim().toLocaleLowerCase('es');
  let expenses = filtered || state.expenses;
  const categoryId = $('#expense-category-filter').value;
  if (!filtered && categoryId) expenses = expenses.filter((item) => String(item.id_categoria) === categoryId);
  if (search) expenses = expenses.filter((item) =>
    `${item.descripcion} ${categoryName(item)}`.toLocaleLowerCase('es').includes(search));
  $('#expenses-count').textContent = `${expenses.length} ${expenses.length === 1 ? 'gasto' : 'gastos'}`;
  $('#expenses-list').innerHTML = expenses.length ? expenses.map((item) => `
    <div class="record-row">
      <div class="movement-main record-main"><span class="movement-symbol expense">↗</span><span class="movement-text"><strong>${escapeHtml(item.descripcion)}</strong><small>Gasto</small></span></div>
      <span class="record-category">${escapeHtml(categoryName(item))}</span><span class="record-date">${escapeHtml(formatDate(item.fecha))}</span>
      <div class="record-actions"><strong class="movement-value expense">${escapeHtml(formatMoney(item.valor))}</strong><button class="action" type="button" data-edit-expense="${escapeHtml(item.id)}">Editar</button><button class="action danger" type="button" data-delete-expense="${escapeHtml(item.id)}">Borrar</button></div>
    </div>`).join('') : '<div class="empty"><strong>No hay gastos para mostrar</strong>Registra un gasto o cambia el filtro.</div>';
  $('#expenses-list').querySelectorAll('[data-edit-expense]').forEach((button) => button.addEventListener('click', () => editExpense(button.dataset.editExpense)));
  $('#expenses-list').querySelectorAll('[data-delete-expense]').forEach((button) => button.addEventListener('click', () => deleteExpense(button.dataset.deleteExpense)));
}

function renderIncomes() {
  $('#incomes-count').textContent = `${state.incomes.length} ${state.incomes.length === 1 ? 'ingreso' : 'ingresos'}`;
  $('#incomes-list').innerHTML = state.incomes.length ? state.incomes.map((item) => `
    <div class="record-row">
      <div class="movement-main record-main"><span class="movement-symbol income">↙</span><span class="movement-text"><strong>${escapeHtml(item.concepto)}</strong><small>Ingreso</small></span></div>
      <span class="record-category">—</span><span class="record-date">${escapeHtml(formatDate(item.fecha))}</span>
      <div class="record-actions"><strong class="movement-value income">${escapeHtml(formatMoney(item.valor))}</strong>
        <button class="action" type="button" data-adjust-income="sumar" data-id="${escapeHtml(item.id)}" aria-label="Sumar a ${escapeHtml(item.concepto)}">＋</button>
        <button class="action" type="button" data-adjust-income="descontar" data-id="${escapeHtml(item.id)}" aria-label="Descontar de ${escapeHtml(item.concepto)}">−</button>
        <button class="action danger" type="button" data-delete-income="${escapeHtml(item.id)}">Borrar</button></div>
    </div>`).join('') : '<div class="empty"><strong>Aún no hay ingresos</strong>Registra tu primer ingreso.</div>';
  $('#incomes-list').querySelectorAll('[data-adjust-income]').forEach((button) => button.addEventListener('click', () => adjustIncome(button.dataset.id, button.dataset.adjustIncome)));
  $('#incomes-list').querySelectorAll('[data-delete-income]').forEach((button) => button.addEventListener('click', () => deleteIncome(button.dataset.deleteIncome)));
}

function renderCategories() {
  $('#categories-list').innerHTML = state.categories.length ? state.categories.map((category) => `
    <div class="category-row"><span class="movement-symbol expense">▦</span><span class="category-info"><strong>${escapeHtml(category.nombre)}</strong><small>${escapeHtml(category.descripcion || 'Sin descripción')}</small></span>
      <button class="action" type="button" data-edit-category="${escapeHtml(category.id)}">Editar</button><button class="action danger" type="button" data-delete-category="${escapeHtml(category.id)}">Borrar</button></div>`).join('') : '<div class="empty"><strong>No hay categorías todavía</strong>Crea una para poder registrar gastos.</div>';
  $('#categories-list').querySelectorAll('[data-edit-category]').forEach((button) => button.addEventListener('click', () => editCategory(button.dataset.editCategory)));
  $('#categories-list').querySelectorAll('[data-delete-category]').forEach((button) => button.addEventListener('click', () => deleteCategory(button.dataset.deleteCategory)));
}

function renderCategorySelects(selectedId) {
  const options = state.categories.map((category) =>
    `<option value="${escapeHtml(category.id)}">${escapeHtml(category.nombre)}</option>`).join('');
  $('#expense-category-filter').innerHTML = `<option value="">Todas las categorías</option>${options}`;
  const select = $('#record-category');
  select.innerHTML = options || '<option value="">Crea una categoría primero</option>';
  select.disabled = !state.categories.length;
  if (selectedId) select.value = String(selectedId);
}

function setView(view) {
  state.view = view;
  $$('.view').forEach((section) => { section.hidden = section.id !== `view-${view}`; });
  $$('[data-view]').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
    if (button.tagName === 'A') button.setAttribute('aria-current', button.dataset.view === view ? 'page' : 'false');
  });
  const labels = { resumen: 'Resumen', gastos: 'Gastos', ingresos: 'Ingresos', categorias: 'Categorías' };
  $('#page-title').textContent = labels[view];
  $('#add-label').textContent = view === 'gastos' ? 'Nuevo gasto' : view === 'ingresos' ? 'Nuevo ingreso' : 'Nuevo movimiento';
  $('#add-movement').hidden = view === 'categorias';
}

function openExpense(expense) {
  $('#movement-title').textContent = expense ? 'Editar gasto' : 'Nuevo gasto';
  $('#concept-label').textContent = 'Descripción';
  $('#record-id').value = expense ? expense.id : '';
  $('#concept').value = expense ? expense.descripcion : '';
  $('#amount').value = expense ? expense.valor : '';
  $('#record-date').value = expense ? dateOnly(expense.fecha) : currentDate;
  $('#category-field').hidden = false;
  renderCategorySelects(expense && expense.id_categoria);
  $('#save-record').textContent = expense ? 'Guardar cambios' : 'Guardar gasto';
  $('#movement-dialog').showModal();
}

function openIncome() {
  $('#movement-title').textContent = 'Nuevo ingreso';
  $('#concept-label').textContent = 'Concepto';
  $('#record-id').value = '';
  $('#concept').value = '';
  $('#amount').value = '';
  $('#record-date').value = currentDate;
  $('#category-field').hidden = true;
  $('#save-record').textContent = 'Guardar ingreso';
  $('#movement-dialog').showModal();
}

function editExpense(id) {
  const expense = state.expenses.find((item) => String(item.id) === String(id));
  if (expense) openExpense(expense);
}

async function deleteExpense(id) {
  const expense = state.expenses.find((item) => String(item.id) === String(id));
  if (!expense || !confirm(`¿Eliminar el gasto "${expense.descripcion}"?`)) return;
  try {
    await request(`/api/gastos/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadData();
    showNotice('Gasto eliminado.');
  } catch (error) { showNotice(error.message, true); }
}

async function adjustIncome(id, action) {
  const value = prompt(action === 'sumar' ? '¿Cuánto deseas sumar?' : '¿Cuánto deseas descontar?');
  if (value === null) return;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    showNotice('Escribe un valor mayor que cero.', true);
    return;
  }
  try {
    await request(`/api/ingresos/${encodeURIComponent(id)}/${action}`, {
      method: 'PUT',
      body: JSON.stringify({ valor: amount }),
    });
    await loadData();
    showNotice(action === 'sumar' ? 'Ingreso actualizado.' : 'Monto descontado.');
  } catch (error) { showNotice(error.message, true); }
}

async function deleteIncome(id) {
  const income = state.incomes.find((item) => String(item.id) === String(id));
  if (!income || !confirm(`¿Eliminar el ingreso "${income.concepto}"?`)) return;
  try {
    await request(`/api/ingresos/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadData();
    showNotice('Ingreso eliminado.');
  } catch (error) { showNotice(error.message, true); }
}

function openCategory(category) {
  $('#category-dialog-title').textContent = category ? 'Editar categoría' : 'Nueva categoría';
  $('#category-id').value = category ? category.id : '';
  $('#category-name').value = category ? category.nombre : '';
  $('#category-description').value = category ? category.descripcion || '' : '';
  $('#category-dialog').showModal();
}

function editCategory(id) {
  const category = state.categories.find((item) => String(item.id) === String(id));
  if (category) openCategory(category);
}

async function deleteCategory(id) {
  const category = state.categories.find((item) => String(item.id) === String(id));
  if (!category || !confirm(`¿Eliminar la categoría "${category.nombre}"?`)) return;
  try {
    await request(`/api/categorias/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadData();
    showNotice('Categoría eliminada.');
  } catch (error) { showNotice(error.message, true); }
}

$('#toggle-auth').addEventListener('click', () => setAuthMode(state.authMode === 'login' ? 'register' : 'login'));
$('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#auth-submit');
  button.disabled = true;
  $('#auth-error').textContent = '';
  const usuario = $('#username').value.trim();
  const password = $('#password').value;
  try {
    if (state.authMode === 'register') {
      await request('/api/auth/registro', { method: 'POST', body: JSON.stringify({ usuario, password }) });
    }
    const login = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario, password }) });
    localStorage.setItem(TOKEN, login.access_token);
    const profile = await request('/api/auth/perfil');
    await enterApplication(profile.usuario);
  } catch (error) {
    $('#auth-error').textContent = error.message;
  } finally { button.disabled = false; }
});

$('#logout').addEventListener('click', () => logout(true));
$$('[data-view]').forEach((button) => button.addEventListener('click', (event) => {
  event.preventDefault();
  setView(button.dataset.view);
}));
$('#add-movement').addEventListener('click', () => {
  if (state.view === 'ingresos') openIncome();
  else openExpense();
});
$('#month').addEventListener('change', render);
$('#expense-search').addEventListener('input', () => renderExpenses());
$('#expense-category-filter').addEventListener('change', async () => {
  const id = $('#expense-category-filter').value;
  if (!id) {
    renderExpenses();
    return;
  }
  try {
    const result = await request(`/api/gastos/categoria/${encodeURIComponent(id)}`);
    renderExpenses(result.datos || []);
  } catch (error) { showNotice(error.message, true); }
});
$('#movement-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = $('#record-id').value;
  const fecha = $('#record-date').value;
  const isExpense = $('#category-field').hidden === false;
  if (isExpense && !state.categories.length) {
    showNotice('Crea una categoría antes de guardar el gasto.', true);
    return;
  }
  const payload = {
    [isExpense ? 'descripcion' : 'concepto']: $('#concept').value.trim(),
    valor: Number($('#amount').value),
    fecha: new Date(`${fecha}T00:00:00.000Z`).toISOString(),
  };
  if (isExpense) payload.id_categoria = Number($('#record-category').value);
  const endpoint = isExpense ? `/api/gastos${id ? `/${encodeURIComponent(id)}` : ''}` : '/api/ingresos';
  const saveButton = $('#save-record');
  saveButton.disabled = true;
  try {
    await request(endpoint, { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    $('#movement-dialog').close();
    await loadData();
    showNotice(id ? 'Gasto actualizado.' : isExpense ? 'Gasto guardado.' : 'Ingreso guardado.');
  } catch (error) { showNotice(error.message, true); }
  finally { saveButton.disabled = false; }
});

$('#add-category').addEventListener('click', () => openCategory(null));
$('#category-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = $('#category-id').value;
  const payload = { nombre: $('#category-name').value.trim(), descripcion: $('#category-description').value.trim() || null };
  const saveButton = $('#category-form button[type="submit"]');
  saveButton.disabled = true;
  try {
    await request(`/api/categorias${id ? `/${encodeURIComponent(id)}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    $('#category-dialog').close();
    await loadData();
    showNotice(id ? 'Categoría actualizada.' : 'Categoría creada.');
  } catch (error) { showNotice(error.message, true); }
  finally { saveButton.disabled = false; }
});
$$('.close-dialog').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));

async function initialize() {
  setView('resumen');
  const token = localStorage.getItem(TOKEN);
  if (!token) return;
  try {
    const profile = await request('/api/auth/perfil');
    await enterApplication(profile.usuario);
  } catch (error) {
    if (localStorage.getItem(TOKEN)) showNotice(error.message, true);
  }
}

initialize();