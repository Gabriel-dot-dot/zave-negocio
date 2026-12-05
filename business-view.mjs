import { defaults, metrics, project, scenarios, sensitivity, simulate } from './business.mjs';

const key = 'modo-ahorro.negocio.v1';
const number = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pesos = value => (value < 0 ? '−' : '') + 'RD$ ' + number.format(Math.abs(value));
const ratio = value => value === null ? '—' : decimal.format(value) + ' %';
const month = value => value === null ? 'Fuera de 12 meses' : 'Mes ' + value;
const tone = value => value < 0 ? 'negative' : value > 0 ? 'positive' : '';
let inputs;
try { inputs = JSON.parse(localStorage.getItem(key)) ?? defaults(); }
catch { inputs = defaults(); }
let results = simulate(inputs);

export function businessPage(heading) {
  return heading('Simulador de negocio', 'Proyecta el primer año de Zave con supuestos editables.') + `
    <section class="business-results" id="resultados-negocio" aria-label="Resultados de la simulación">${renderResults()}</section>
    <section class="panel business-inputs" aria-labelledby="supuestos">
      <div class="business-section-heading"><h2 id="supuestos">Supuestos por escenario</h2><p>Los valores son ilustrativos. Para Monte Carlo, la base debe quedar entre los dos extremos.</p></div>
      <form id="form-negocio">
        <div class="table-scroll" tabindex="0" role="region" aria-label="Supuestos editables">
          <table class="finance-table"><thead><tr><th scope="col">Métrica</th>${scenarios.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          <tbody>${metrics.map(metric => `<tr><th scope="row">${metric.label}</th>${scenarios.map((label, index) => `<td><input type="number" step="any" min="0" max="${metric.max}" required name="${metric.key}-${index}" value="${inputs[index][metric.key]}" aria-label="${metric.label}, ${label}"></td>`).join('')}</tr>`).join('')}</tbody></table>
        </div>
        <p class="form-error" role="alert"></p>
        <div class="card-actions"><button class="button button--dark" type="submit">Calcular simulación</button><button class="button button--secondary" id="restaurar-negocio" type="button">Restaurar supuestos</button></div>
        <p id="estado-negocio" class="note" role="status"></p>
      </form>
    </section>
    <div id="analisis-negocio">${renderAnalysis()}</div>
    <details class="panel model-notes"><summary>Cómo se calcula el modelo</summary>
      <ul>
        <li>Activos del mes = activos del mes anterior × (1 − pérdida mensual) + visitas nuevas × activación. El mes cero empieza con cero activos. Se usan volúmenes esperados, incluidos valores fraccionarios.</li>
        <li>Ingresos de suscripción = activos × conversión a pago × precio. Los aportes del grupo y el saldo de inversión quedan fuera de los ingresos del negocio.</li>
        <li>Margen bruto = (ingresos − costo de servicio) ÷ ingresos. Margen operativo = (ingresos − servicio − captación − costos fijos) ÷ ingresos. Ambos se calculan sobre el año completo.</li>
        <li>Caja acumulada = resultado operativo acumulado − inversión inicial. Se asume cobro y pago en el mismo mes. El modelo excluye impuestos, deuda y financiamiento.</li>
        <li>Monte Carlo toma un valor independiente por métrica y lo mantiene durante los 12 meses. Usa distribuciones triangulares con los extremos de los escenarios y la base como moda. La semilla fija permite repetir el resultado.</li>
        <li>Equilibrio operativo es el primer mes con resultado operativo mensual ≥ 0. Recuperación de caja es el primer cierre de mes con caja acumulada ≥ 0. P10, P50 y P90 son percentiles de la caja del mes 12.</li>
      </ul></details>`;
}

function renderResults() {
  const { p10, p50, p90, mean, recovered, profitable } = results;
  return `<div class="business-hero">
    <div><p class="eyebrow">MONTE CARLO · ${number.format(results.runs)} CORRIDAS</p><h2>Caja al mes 12</h2><p class="business-big">${pesos(p50)}</p><p>Mediana simulada · P50</p></div>
    <div class="business-kpis">
      <div><strong>${pesos(mean)}</strong><span>Caja esperada</span></div>
      <div><strong>${ratio(recovered)}</strong><span>Recupera caja en 12 meses</span></div>
      <div><strong>${ratio(profitable)}</strong><span>Utilidad operativa anual positiva</span></div>
    </div></div>
    <section class="panel business-distribution" aria-labelledby="distribucion"><div class="business-section-heading"><h2 id="distribucion">Distribución de caja</h2><p>El intervalo P10–P90 contiene el 80 % central de las corridas.</p></div>
    <div class="histogram" aria-hidden="true">${results.bins.map(bin => `<span class="${bin.end <= 0 ? 'histogram-loss' : ''}" style="--frequency:${bin.count / Math.max(...results.bins.map(item => item.count)) * 100}%"></span>`).join('')}</div>
    <dl class="percentiles">${[['P10', p10], ['P50', p50], ['P90', p90]].map(([label, value]) => `<div><dt>${label}</dt><dd class="${tone(value)}">${pesos(value)}</dd></div>`).join('')}</dl>
    </section>`;
}

function renderAnalysis() {
  const forecasts = inputs.map(project);
  const fields = [
    ['Ingresos', 'revenue', pesos], ['Margen bruto', 'grossMargin', ratio], ['Resultado operativo', 'operating', pesos],
    ['Margen operativo', 'operatingMargin', ratio], ['Caja acumulada', 'cash', pesos],
    ['Equilibrio operativo', 'operatingMonth', month], ['Recuperación de caja', 'payback', month],
  ];
  return `<section class="panel business-inputs" aria-labelledby="escenarios"><div class="business-section-heading"><h2 id="escenarios">Comparación de escenarios</h2><p>Resultados acumulados del primer año y meses hasta el equilibrio.</p></div>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Resultados por escenario"><table class="finance-table"><thead><tr><th scope="col">Resultado</th>${scenarios.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>
    ${fields.map(([label, field, format]) => `<tr><th scope="row">${label}</th>${forecasts.map(item => `<td class="${tone(item[field])}">${format(item[field])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <details class="monthly-results"><summary>Ver flujo mensual del escenario base</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Flujo mensual base"><table class="finance-table">
      <thead><tr><th scope="col">Mes</th><th scope="col">Activos</th><th scope="col">Ingresos</th><th scope="col">Resultado operativo</th><th scope="col">Caja acumulada</th></tr></thead>
      <tbody>${forecasts[1].months.map(row => `<tr><th scope="row">${row.month}</th><td>${number.format(row.active)}</td><td>${pesos(row.sales)}</td><td class="${tone(row.profit)}">${pesos(row.profit)}</td><td class="${tone(row.cash)}">${pesos(row.cash)}</td></tr>`).join('')}</tbody></table></div></details>
    </section>
    <section class="panel business-inputs" aria-labelledby="sensibilidad"><div class="business-section-heading"><h2 id="sensibilidad">Cuánto influye cada métrica</h2><p>Cambio en la caja del mes 12 al subir un 10 % cada métrica base por separado, hasta el máximo del campo.</p></div>
    <ul class="impact-list">${sensitivity(inputs).map(item => `<li><div><strong>${item.label}</strong><p>${item.effect}</p><small>${decimal.format(item.value)} → ${decimal.format(item.next)} · Recuperación: ${month(item.payback)}</small></div><strong class="${tone(item.difference)}">${item.difference > 0 ? '+' : ''}${pesos(item.difference)}</strong></li>`).join('')}</ul></section>`;
}

function update(form, next) {
  inputs = next;
  results = simulate(inputs);
  document.querySelector('#resultados-negocio').innerHTML = renderResults();
  document.querySelector('#analisis-negocio').innerHTML = renderAnalysis();
  document.querySelector('#estado-negocio').textContent = 'Resultados actualizados.';
  form.querySelector('.form-error').textContent = '';
  try { localStorage.setItem(key, JSON.stringify(inputs)); }
  catch { document.querySelector('#estado-negocio').textContent = 'Resultados actualizados para esta sesión.'; }
}

export function bindBusiness(container) {
  container.addEventListener('submit', event => {
    const form = event.target;
    if (form.id !== 'form-negocio') return;
    event.preventDefault();
    const next = scenarios.map((_, index) => Object.fromEntries(metrics.map(({ key }) =>
      [key, form.elements.namedItem(key + '-' + index).valueAsNumber])));
    for (const { key, label } of metrics) {
      const bounds = [next[0][key], next[2][key]];
      if (next[1][key] < Math.min(...bounds) || next[1][key] > Math.max(...bounds)) {
        form.querySelector('.form-error').textContent = label + ': el valor base debe quedar entre los extremos.';
        form.elements.namedItem(key + '-1').focus();
        return;
      }
    }
    update(form, next);
  });
  container.addEventListener('click', event => {
    if (event.target.id !== 'restaurar-negocio') return;
    const form = document.querySelector('#form-negocio');
    const next = defaults();
    for (const [index, scenario] of next.entries()) {
      for (const [key, value] of Object.entries(scenario)) form.elements.namedItem(key + '-' + index).value = value;
    }
    update(form, next);
  });
}
