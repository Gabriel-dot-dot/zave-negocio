import { defaults, metrics, project, simulate } from '../business.mjs';

export function makePlan() {
  return {
    id: null, name: 'Proyección inicial', horizon: 12, initialActive: 0, target: 0,
    scenarios: defaults().map(input => ({ ...input, fixed: 1 })),
    expenses: [
      { id: 'equipo', name: 'Equipo y operación', amount: 28000, start: 1, end: null },
      { id: 'software', name: 'Software y alojamiento', amount: 7000, start: 1, end: null },
      { id: 'administracion', name: 'Administración y soporte', amount: 10000, start: 1, end: null },
    ],
  };
}

function requiredClients(input, row, target) {
  const contribution = input.price * input.paid / 100 - input.service;
  const toCover = row.fixed + row.acquisition + target;
  if (contribution <= 0 && toCover > 0) return null;
  // Round up both counts so the displayed threshold covers the requested amount.
  const active = toCover ? Math.ceil(toCover / contribution) : 0;
  const paying = toCover ? Math.ceil(toCover / contribution * input.paid / 100) : 0;
  return { active, paying, gap: Math.max(0, Math.ceil(paying - row.paying)) };
}

export function forecast(plan) {
  const { horizon, initialActive, target, expenses, scenarios } = plan;
  const fixedByMonth = Array.from({ length: horizon }, (_, i) => expenses
    .filter(cost => cost.start <= i + 1 && (cost.end === null || cost.end >= i + 1))
    .reduce((sum, cost) => sum + cost.amount, 0));
  const settings = { horizon, initialActive, fixedByMonth, risk: true };
  const cases = scenarios.map(input => {
    const result = project(input, settings);
    const months = result.months.map(row => ({
      ...row, threshold: requiredClients(input, row, 0), goal: requiredClients(input, row, target),
    }));
    const last = months.at(-1);
    return { ...result, months, last, capital: -Math.min(0, -input.setup, ...months.map(row => row.cash)) };
  });
  const midpoint = cases[1];
  const effects = metrics.map(metric => {
    const base = scenarios[1][metric.key];
    const variants = [0, 2].map(index => {
      const value = scenarios[index][metric.key];
      const result = project({ ...scenarios[1], [metric.key]: value }, settings);
      return { value, cash: result.cash - midpoint.cash, paying: result.months.at(-1).paying - midpoint.last.paying };
    });
    return { ...metric, base, variants };
  });
  return { cases, fixedByMonth, simulation: simulate(scenarios, 10000, 2026, settings), effects };
}
