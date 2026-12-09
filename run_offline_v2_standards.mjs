// Offline probe: what do the house-standard generators produce for
// Hearthwood Columbus (CM 116)? Fixture = the generator-relevant slice of
// project_data, pulled 2026-12-08; returns re-sized the same day (528K
// handling units: DTC eaches + B2B cases). Not a test; a calibration harness.
import * as calc from './tools/cost-model/calc.js?v=20261208-v6c';

const ch = (key, name, uom, value, activity, assumptions, conversions) =>
  ({ key, name, primary: { uom, value, activity, source: 'manual' }, overrides: [], assumptions, conversions,
     seasonality: { preset: 'flat', monthly_shares: new Array(12).fill(1 / 12) } });
const L = (activity_name, volume, base_uph, mhe_type, hourly_rate, annual_hours) =>
  ({ activity_name, volume, base_uph, mhe_type, hourly_rate, annual_hours, employment_type: 'permanent' });

export const HEARTHWOOD = {
  projectDetails: { name: 'Hearthwood Home — Columbus DC', vertical: 'ecommerce', storageEnvironment: 'ambient', contractTerm: 5, taxRate: 25 },
  facility: { dockDoors: 12, totalSqft: 150000, daysOnHand: 22, clearHeight: 36, clearHeightFt: 36, tiAllowancePsf: 20 },
  shifts: { shiftsPerDay: 1, hoursPerShift: 8, daysPerWeek: 5, weeksPerYear: 52, directUtilization: 85, ptoHoursPerYear: 80, holidayHoursPerYear: 64, bonusPct: 5 },
  financial: { gaMargin: 4.5, mgmtFeeMargin: 7.5, targetMargin: 12, discountRate: 10, reinvestRate: 8, volumeGrowth: 3, laborEscalation: 4, annualEscalation: 3 },
  laborCosting: { overtimePct: 5, turnoverPct: 45, defaultBurdenPct: 32 },
  channels: [
    ch('outbound', 'DTC e-commerce', 'orders', 1400000, 'outbound', { returnsPercent: 18, peakSurgeFactor: 2.5, inboundOutboundRatio: 1.05 },
      { unitsPerCase: 12, unitsPerLine: 1, linesPerOrder: 2, weightPerUnit: 0.85, casesPerPallet: 40, weightUnit: 'lbs' }),
    ch('b2b-retail', 'B2B retail / wholesale', 'orders', 600000, 'outbound', { returnsPercent: 2, peakSurgeFactor: 1.4, inboundOutboundRatio: 1.02 },
      { unitsPerCase: 12, unitsPerLine: 12, linesPerOrder: 2, weightPerUnit: 1.5, casesPerPallet: 36, weightUnit: 'lbs' }),
    ch('reverse', 'Reverse logistics', 'units', 528000, 'returns', { returnsPercent: 0, peakSurgeFactor: 1.8, inboundOutboundRatio: 0.85 },
      { unitsPerCase: 12, unitsPerLine: 1.5, linesPerOrder: 1.5, weightPerUnit: 0.85, casesPerPallet: 40, weightUnit: 'lbs' }),
  ],
  laborLines: [
    L('Inbound Receiving', 55000, 12, 'pallet_jack', 22, 4583.33),
    L('Putaway to Reserve', 55000, 25, 'reach_truck', 24, 2200),
    L('Forward Replen', 1400000, 60, 'reach_truck', 24, 23333.33),
    L('DTC Each Pick', 2800000, 110, 'walkie_rider', 20, 25454.55),
    L('DTC Pack & Ship', 1400000, 50, 'manual', 20, 28000),
    L('B2B Case Pick', 3000000, 180, 'walkie_rider', 22, 16666.67),
    L('B2B Stage & Load', 60000, 12, 'sit_down_forklift', 22, 5000),
    L('Returns Processing', 528000, 50, 'manual', 20, 10560),
  ],
  indirectLaborLines: [
    ['Team Lead', 5], ['Supervisor', 3], ['Operations Manager', 1], ['Inventory Control', 2], ['Receiving / Shipping Clerk', 1],
    ['Customer Service Rep', 2], ['IT Support', 1], ['Maintenance Technician', 1], ['Janitorial Supervisor', 1], ['Account Manager', 1], ['General Manager', 1],
  ].map(([role_name, headcount]) => ({ role_name, headcount })),
  equipmentLines: [], overheadLines: [], startupLines: [], vasLines: [],
};

export function runStandards(state) {
  const m = { ...state };
  m.indirectLaborLines = calc.autoGenerateIndirectLabor(m, {});
  m.equipmentLines = calc.autoGenerateEquipment(m, { mlv: null, planningRatiosMap: null });
  m.overheadLines = calc.autoGenerateOverhead(m);
  m.startupLines = calc.autoGenerateStartup(m);
  return m;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = runStandards(HEARTHWOOD);
  const opHrs = calc.operatingHours(HEARTHWOOD.shifts);
  const directFte = HEARTHWOOD.laborLines.reduce((a, l) => a + l.annual_hours / opHrs, 0);
  const ind = m.indirectLaborLines.reduce((a, l) => a + (l.headcount || 0), 0);
  console.log('opHrs', opHrs, 'direct FTE', directFte.toFixed(1));
  console.log('\nINDIRECT', ind, 'HC =', (ind / (directFte + ind) * 100).toFixed(1) + '% of total');
  for (const l of m.indirectLaborLines) console.log('  ', l.role_name, l.headcount);
  console.log('\nEQUIPMENT $/yr', Math.round(calc.totalEquipmentCost(m.equipmentLines)));
  for (const l of m.equipmentLines) console.log('  ', l.equipment_name, 'qty', l.quantity, 'mo', l.monthly_cost, 'acq', l.acquisition_cost, l.line_type);
  console.log('\nOVERHEAD $/yr', Math.round(calc.totalOverheadCost(m.overheadLines)));
  for (const l of m.overheadLines) console.log('  ', l.category.padEnd(32), Math.round(l.annual_cost || l.monthly_cost * 12));
  console.log('\nSTARTUP $', Math.round(calc.totalStartupCapital(m.startupLines)));
  for (const l of m.startupLines) console.log('  ', String(l.description).padEnd(40), Math.round(l.one_time_cost));
}
