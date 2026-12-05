export const metrics = [
  { key: 'visits', label: 'Visitas nuevas al mes', values: [3500, 6000, 9500], max: 1000000, effect: 'Amplía la entrada de usuarios al embudo.' },
  { key: 'activation', label: 'Activación (%)', values: [10, 18, 27], max: 100, effect: 'Determina cuántas visitas se convierten en usuarios activos.' },
  { key: 'paid', label: 'Conversión a pago (%)', values: [3, 7, 11], max: 100, effect: 'Determina qué proporción de los activos genera ingresos.' },
  { key: 'churn', label: 'Pérdida mensual de activos (%)', values: [16, 9, 5], max: 100, effect: 'Reduce la base activa retenida y los ingresos futuros. También reduce el costo de atenderla.' },
  { key: 'price', label: 'Precio mensual (RD$)', values: [169, 249, 329], max: 1000000, effect: 'Aumenta el ingreso por cada usuario de pago, con la conversión fija.' },
  { key: 'service', label: 'Costo por activo al mes (RD$)', values: [8, 5, 3], max: 1000000, effect: 'Se aplica a todos los usuarios activos, incluidos los gratuitos.' },
  { key: 'acquisition', label: 'Costo por visita (RD$)', values: [8, 5, 3], max: 1000000, effect: 'Aumenta el gasto de captación por cada visita nueva.' },
  { key: 'fixed', label: 'Costos fijos mensuales (RD$)', values: [65000, 45000, 35000], max: 10000000, effect: 'Aumenta el gasto operativo de cada mes.' },
  { key: 'setup', label: 'Inversión inicial (RD$)', values: [220000, 150000, 100000], max: 10000000, effect: 'Reduce la caja acumulada desde el mes cero y puede retrasar la recuperación.' },
];

export const scenarios = ['Pesimista', 'Base', 'Optimista'];
export const defaults = () => scenarios.map((_, index) =>
  Object.fromEntries(metrics.map(metric => [metric.key, metric.values[index]])));

export function project(input, { horizon = 12, initialActive = 0, fixedByMonth } = {}) {
  let active = initialActive;
  let revenue = 0;
  let direct = 0;
  let operating = 0;
  let operatingMonth = null;
  let payback = null;
  const acquisition = input.visits * input.acquisition;
  const months = [];
  for (let month = 1; month <= horizon; month++) {
    const newActive = input.visits * input.activation / 100;
    active = active * (1 - input.churn / 100) + newActive;
    const paying = active * input.paid / 100;
    const sales = paying * input.price;
    const service = active * input.service;
    const fixed = fixedByMonth ? fixedByMonth[month - 1] * input.fixed : input.fixed;
    const profit = sales - service - acquisition - fixed;
    revenue += sales;
    direct += service;
    operating += profit;
    const cash = operating - input.setup;
    if (operatingMonth === null && profit >= 0) operatingMonth = month;
    if (payback === null && cash >= 0) payback = month;
    months.push({ month, active, newActive, paying, sales, service, acquisition, fixed, profit, cash });
  }
  return {
    months, revenue, direct, operating, cash: operating - input.setup, operatingMonth, payback,
    grossMargin: revenue > 0 ? (revenue - direct) / revenue * 100 : null,
    operatingMargin: revenue > 0 ? operating / revenue * 100 : null,
  };
}

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function triangular(u, low, mode, high) {
  const width = high - low;
  if (!width) return low;
  return u < (mode - low) / width
    ? low + Math.sqrt(u * width * (mode - low))
    : high - Math.sqrt((1 - u) * width * (high - mode));
}

function quantile(sorted, share) {
  const index = (sorted.length - 1) * share;
  const start = Math.floor(index);
  return sorted[start] + (sorted[Math.ceil(index)] - sorted[start]) * (index - start);
}

export function simulate(inputs, runs = 10000, seed = 2026, options) {
  const random = randomSource(seed);
  const cash = [];
  const paying = [];
  const active = [];
  let profitable = 0;
  let recovered = 0;
  let negative = 0;
  const risk = options?.risk ? metrics.map(({ key }) => ({
    key, fixed: inputs[0][key] === inputs[2][key], cash: [], paying: [],
  })) : [];
  for (let i = 0; i < runs; i++) {
    const sample = Object.fromEntries(metrics.map(({ key }) => {
      const bounds = [inputs[0][key], inputs[2][key]];
      return [key, triangular(random(), Math.min(...bounds), inputs[1][key], Math.max(...bounds))];
    }));
    const result = project(sample, options);
    cash.push(result.cash);
    paying.push(result.months.at(-1).paying);
    active.push(result.months.at(-1).active);
    if (result.cash < 0) negative++;
    if (result.operating > 0) profitable++;
    if (result.payback !== null) recovered++;
    for (const metric of risk) {
      if (metric.fixed) continue;
      const fixedResult = project({ ...sample, [metric.key]: inputs[1][metric.key] }, options);
      metric.cash.push(fixedResult.cash);
      metric.paying.push(fixedResult.months.at(-1).paying);
    }
  }
  cash.sort((a, b) => a - b);
  paying.sort((a, b) => a - b);
  active.sort((a, b) => a - b);
  const binCount = 18;
  const step = (cash.at(-1) - cash[0]) / binCount;
  const counts = Array(step ? binCount : 1).fill(0);
  for (const value of cash) counts[step ? Math.min(binCount - 1, Math.floor((value - cash[0]) / step)) : 0]++;
  const cashDeviation = deviation(cash);
  const payingStats = distribution(paying);
  return {
    runs, seed, profitable: profitable / runs * 100, recovered: recovered / runs * 100,
    negative: negative / runs * 100, cashDeviation,
    mean: cash.reduce((sum, value) => sum + value, 0) / runs,
    p10: quantile(cash, .1), p50: quantile(cash, .5), p90: quantile(cash, .9),
    paying: payingStats, active: distribution(active),
    risk: risk.map(metric => ({
      key: metric.key, fixed: metric.fixed,
      cash: metric.fixed ? cashDeviation : deviation(metric.cash),
      paying: metric.fixed ? payingStats.deviation : deviation(metric.paying),
    })),
    bins: counts.map((count, index) => ({ start: cash[0] + index * step, end: cash[0] + (index + 1) * step, count })),
  };
}

function deviation(values, mean = values.reduce((sum, value) => sum + value, 0) / values.length) {
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}

function distribution(sorted) {
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return {
    mean, deviation: deviation(sorted, mean),
    p10: quantile(sorted, .1), p50: quantile(sorted, .5), p90: quantile(sorted, .9),
  };
}

export function sensitivity(inputs, options) {
  const baseline = project(inputs[1], options);
  return metrics.map(metric => {
    const value = inputs[1][metric.key];
    const next = Math.min(metric.max, value * 1.1);
    const result = project({ ...inputs[1], [metric.key]: next }, options);
    return { ...metric, value, next, difference: result.cash - baseline.cash,
      payingDifference: result.months.at(-1).paying - baseline.months.at(-1).paying, payback: result.payback };
  }).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
}
