import { metrics, scenarios } from '../business.mjs';
import { forecast, makePlan } from './forecast.mjs';

const storageKey = 'proyecciones-financieras.v1';
const get = id => document.getElementById(id);
const moneyFormat = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 });
const countFormat = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 });
const pctFormat = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 1 });
const amount = value => (value < 0 ? '−' : '') + 'RD$ ' + moneyFormat.format(Math.abs(value));
const count = value => value == null ? 'No alcanzable' : countFormat.format(value);
const pct = value => value === null ? '—' : pctFormat.format(value) + ' %';
const when = value => value === null ? 'Fuera del horizonte' : 'Mes ' + value;
const tone = value => value < 0 ? 'loss' : value > 0 ? 'gain' : '';
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const form = get('plan');
const costsForm = get('gasto');
const variables = metrics.filter(metric => metric.key !== 'fixed');
let saved = [];
let plan = makePlan();

try {
  const data = JSON.parse(localStorage.getItem(storageKey));
  if (data) {
    saved = data.saved;
    plan = data.draft;
  }
} catch {
  // The initial projection remains available when storage cannot be read.
}
let results = forecast(plan);
let selected = 1;
let editingCost;
let pending = false;

function persist(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ saved, draft: plan }));
    get('estado').textContent = message;
  } catch {
    get('estado').textContent = message + ' El navegador solo permite conservar estos cambios en esta sesión.';
  }
}

function table(caption, headers, rows) {
  return `<table><caption>${caption}</caption><thead><tr>${headers.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function financeTable(caption, headers, rows) {
  return `<div class="scroll" tabindex="0" role="region" aria-label="${caption}">${table(caption, headers, rows)}</div>`;
}

function renderForm() {
  for (const key of ['name', 'horizon', 'initialActive', 'target']) form.elements.namedItem(key).value = plan[key];
  get('variables').innerHTML = table('Supuestos por escenario', ['Métrica', ...scenarios], variables.map(metric => [
    metric.label, ...scenarios.map((label, index) =>
      `<input type="number" min="0" max="${metric.max}" step="any" required name="${metric.key}-${index}" value="${plan.scenarios[index][metric.key]}" aria-label="${metric.label}, ${label}">`),
  ]));
  get('guardar').hidden = !plan.id;
  get('plan-error').textContent = '';
  pending = false;
}

function renderLibrary(value = plan.id) {
  const select = get('guardadas');
  select.replaceChildren(new Option('Selecciona una proyección', ''), ...saved.map(item => new Option(item.name, item.id)));
  select.value = value ?? '';
  get('cargar').disabled = select.value === '';
}

function renderCosts() {
  const first = results.fixedByMonth[0];
  const last = results.fixedByMonth.at(-1);
  get('lista-costos').innerHTML = `<div class="cost-total"><div><span>Costos fijos en mes 1</span><strong>${amount(first)}</strong></div>
    <div><span>En mes ${plan.horizon}</span><strong>${amount(last)}</strong></div></div>
    ${plan.expenses.length ? `<ul class="cost-ledger">${plan.expenses.map(cost => `<li>
      <div><strong>${esc(cost.name)}</strong><p>${amount(cost.amount)} al mes · ${cost.end === null ? 'Desde mes ' + cost.start : 'Mes ' + cost.start + ' a ' + cost.end}</p></div>
      <div class="controls"><button type="button" class="small secondary" data-cost-action="edit" data-id="${esc(cost.id)}" aria-label="Editar ${esc(cost.name)}">Editar</button>
        <button type="button" class="small secondary" data-cost-action="remove" data-id="${esc(cost.id)}" aria-label="Quitar ${esc(cost.name)}">Quitar</button></div></li>`).join('')}</ul>`
      : '<p class="hint">Agrega un costo fijo para incluirlo en los resultados.</p>'}`;
}

function stat(label, value, hint, color = '') {
  return `<article class="stat ${color}"><p>${label}</p><strong>${value}</strong><small>${hint}</small></article>`;
}

function renderResults() {
  const { cases, simulation, effects } = results;
  const current = cases[selected];
  const { last } = current;
  const { horizon } = plan;
  const target = plan.target ? 'Para lograr ' + amount(plan.target) + ' de utilidad mensual' : 'Para cubrir costos mensuales';
  get('resumen').innerHTML = `<div class="summary-heading"><div><h2>${esc(plan.name)}</h2><p>Mes ${horizon} de la proyección</p></div>
    <div class="segments" role="group" aria-label="Escenario para revisar">${scenarios.map((label, i) => `<button type="button" data-scenario="${i}" aria-pressed="${i === selected}">${label}</button>`).join('')}</div></div>
    <div class="stat-grid">
      ${stat('Clientes de pago esperados', count(last.paying), count(last.active) + ' usuarios activos en total', 'stat-feature')}
      ${stat('Clientes de pago necesarios', count(last.goal?.paying), last.goal ? target + ' · ' + count(last.goal.active) + ' activos' : 'Revisa el precio, la conversión o el costo por activo')}
      ${stat('Clientes de pago que faltan', last.goal ? count(last.goal.gap) : '—', last.goal && !last.goal.gap ? 'El escenario alcanza la meta' : 'Frente a los clientes esperados')}
      ${stat('Caja acumulada', amount(last.cash), 'Capital mínimo estimado: ' + amount(current.capital), tone(last.cash))}
    </div>`;

  const comparison = [
    ['Usuarios activos en mes ' + horizon, ...cases.map(item => count(item.last.active))],
    ['Clientes de pago esperados', ...cases.map(item => count(item.last.paying))],
    ['Clientes de pago para cubrir costos', ...cases.map(item => count(item.last.threshold?.paying))],
    ['Clientes de pago para la utilidad objetivo', ...cases.map(item => count(item.last.goal?.paying))],
    ['Ingresos acumulados', ...cases.map(item => amount(item.revenue))],
    ['Resultado operativo acumulado', ...cases.map(item => amount(item.operating))],
    ['Margen bruto', ...cases.map(item => pct(item.grossMargin))],
    ['Margen operativo', ...cases.map(item => pct(item.operatingMargin))],
    ['Caja acumulada', ...cases.map(item => amount(item.cash))],
    ['Capital mínimo estimado', ...cases.map(item => amount(item.capital))],
    ['Primer mes de equilibrio operativo', ...cases.map(item => when(item.operatingMonth))],
    ['Primer mes con caja acumulada ≥ 0', ...cases.map(item => when(item.payback))],
  ];
  get('analisis').innerHTML = `<div class="results-grid">
    <section class="panel" aria-label="Comparar escenarios">${financeTable('Comparación de escenarios', ['Resultado', ...scenarios], comparison)}</section>
    <section class="panel probability"><p class="kicker">MONTE CARLO · ${count(simulation.runs)} CORRIDAS</p><h3>Rango de clientes y caja</h3>
      <p class="hint">Resultados simulados al finalizar el mes ${horizon}. El rango P10–P90 cubre el 80 % central.</p>
      ${financeTable('Resultados simulados', ['Medida', 'P10', 'P50', 'P90'], [
        ['Clientes de pago', count(simulation.paying.p10), count(simulation.paying.p50), count(simulation.paying.p90)],
        ['Usuarios activos', count(simulation.active.p10), count(simulation.active.p50), count(simulation.active.p90)],
        ['Caja', amount(simulation.p10), amount(simulation.p50), amount(simulation.p90)],
      ])}
      <dl><div><dt>Clientes de pago esperados (promedio)</dt><dd>${count(simulation.paying.mean)}</dd></div>
      <div><dt>Caja esperada (promedio)</dt><dd>${amount(simulation.mean)}</dd></div>
      <div><dt>Recupera la caja dentro del horizonte</dt><dd>${pct(simulation.recovered)}</dd></div></dl>
    </section></div>
    <section class="panel monthly" aria-label="Flujo mensual">${financeTable('Flujo mensual · ' + scenarios[selected],
      ['Mes', 'Altas activas', 'Activos', 'De pago', 'De pago para cubrir costos', 'Ingresos', 'Costos fijos', 'Captación', 'Servicio', 'Resultado operativo', 'Caja'],
      current.months.map(row => [row.month, count(row.newActive), count(row.active), count(row.paying), count(row.threshold?.paying),
        ...[row.sales, row.fixed, row.acquisition, row.service, row.profit, row.cash].map(value => `<span class="${tone(value)}">${amount(value)}</span>`)]))}</section>
    <section class="panel impacts"><h3>Influencia de cada métrica</h3><p class="hint">Se aumenta un 10 % una métrica del escenario base a la vez, hasta su máximo. Para costos fijos, el aumento se aplica a todo el registro.</p>
      ${financeTable('Sensibilidad frente al escenario base', ['Métrica', 'Qué mueve', 'Cambio en clientes de pago', 'Cambio en caja'], effects.map(effect => [
        effect.key === 'fixed' ? 'Costos fijos registrados' : effect.label, effect.effect,
        `<span class="${tone(effect.payingDifference)}">${effect.payingDifference >= .5 ? '+' : ''}${count(effect.payingDifference)}</span>`,
        `<span class="${tone(effect.difference)}">${effect.difference > 0 ? '+' : ''}${amount(effect.difference)}</span>`,
      ]))}
    </section>`;
}

function readForm() {
  if (!form.reportValidity()) return null;
  const name = form.elements.name.value.trim();
  if (!name) {
    get('plan-error').textContent = 'Escribe un nombre para la proyección.';
    form.elements.name.focus();
    return null;
  }
  const inputs = scenarios.map((_, index) => ({
    ...Object.fromEntries(variables.map(metric => [metric.key, form.elements.namedItem(metric.key + '-' + index).valueAsNumber])),
    fixed: 1,
  }));
  for (const { key, label } of variables) {
    const ends = [inputs[0][key], inputs[2][key]];
    if (inputs[1][key] < Math.min(...ends) || inputs[1][key] > Math.max(...ends)) {
      get('plan-error').textContent = label + ' debe tener un valor base entre los dos extremos.';
      form.elements.namedItem(key + '-1').focus();
      return null;
    }
  }
  return {
    ...plan, name, scenarios: inputs, horizon: form.elements.horizon.valueAsNumber,
    initialActive: form.elements.initialActive.valueAsNumber, target: form.elements.target.valueAsNumber,
  };
}

function applyForm(save) {
  const next = readForm();
  if (!next) return;
  if (save === 'new') next.id = crypto.randomUUID();
  plan = next;
  if (save) {
    const copies = saved.filter(item => item.id !== plan.id);
    saved = [structuredClone(plan), ...copies];
    renderLibrary();
    get('guardar').hidden = false;
  }
  pending = false;
  get('plan-error').textContent = '';
  recalculate(save ? 'Proyección guardada.' : 'Proyección calculada.');
}

function recalculate(message) {
  results = forecast(plan);
  renderCosts();
  renderResults();
  persist(message + (pending ? ' Todavía hay supuestos pendientes de calcular.' : ''));
}

function resetCostForm() {
  editingCost = undefined;
  costsForm.reset();
  get('gasto-error').textContent = '';
  get('gasto-submit').textContent = 'Agregar costo';
  get('gasto-cancelar').hidden = true;
}

costsForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = costsForm.elements;
  const name = fields.name.value.trim();
  const start = fields.start.valueAsNumber;
  const end = fields.end.value === '' ? null : fields.end.valueAsNumber;
  if (!name || (end !== null && end < start)) {
    get('gasto-error').textContent = !name ? 'Escribe el concepto del costo.' : 'El mes final debe ser igual o posterior al inicial.';
    (name ? fields.end : fields.name).focus();
    return;
  }
  const cost = { id: editingCost ?? crypto.randomUUID(), name, start, end, amount: fields.amount.valueAsNumber };
  const message = editingCost ? 'Costo actualizado.' : 'Costo agregado.';
  plan.expenses = editingCost ? plan.expenses.map(item => item.id === cost.id ? cost : item) : [...plan.expenses, cost];
  resetCostForm();
  recalculate(message);
  fields.name.focus();
});

get('lista-costos').addEventListener('click', event => {
  const button = event.target.closest('[data-cost-action]');
  if (!button) return;
  const cost = plan.expenses.find(item => item.id === button.dataset.id);
  if (button.dataset.costAction === 'remove') {
    if (editingCost === cost.id) resetCostForm();
    plan.expenses = plan.expenses.filter(item => item !== cost);
    recalculate('Costo quitado.');
    costsForm.elements.name.focus();
    return;
  }
  editingCost = cost.id;
  for (const field of ['name', 'amount', 'start', 'end']) costsForm.elements.namedItem(field).value = cost[field] ?? '';
  get('gasto-submit').textContent = 'Actualizar costo';
  get('gasto-cancelar').hidden = false;
  costsForm.elements.name.focus();
});
get('gasto-cancelar').addEventListener('click', () => { resetCostForm(); costsForm.elements.name.focus(); });
form.addEventListener('submit', event => { event.preventDefault(); applyForm(); });
form.addEventListener('input', () => {
  pending = true;
  get('estado').textContent = 'Hay cambios pendientes de calcular.';
});
get('guardar-nueva').addEventListener('click', () => applyForm('new'));
get('guardar').addEventListener('click', () => applyForm('existing'));
get('guardadas').addEventListener('change', event => { get('cargar').disabled = !event.target.value; });
get('cargar').addEventListener('click', () => {
  const item = saved.find(entry => entry.id === get('guardadas').value);
  if (!item) return;
  plan = structuredClone(item);
  selected = 1;
  resetCostForm();
  renderForm();
  recalculate('Proyección abierta.');
});
get('resumen').addEventListener('click', event => {
  const button = event.target.closest('[data-scenario]');
  if (!button) return;
  selected = Number(button.dataset.scenario);
  renderResults();
  get('resumen').querySelector('[aria-pressed=true]').focus();
});

renderLibrary();
renderForm();
renderCosts();
renderResults();
