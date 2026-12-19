'use strict';

const assert = require('assert');
const Money = require('../js/money.js');
const Calc = require('../js/calc.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
  }
}

console.log('\n=== Money (Integer Pesewas) Tests ===');

test('parseToPesewas converts GH₵ strings accurately without float drift', () => {
  assert.strictEqual(Money.parseToPesewas('19.99'), 1999);
  assert.strictEqual(Money.parseToPesewas('1,234.50'), 123450);
  assert.strictEqual(Money.parseToPesewas('GH₵ 500'), 50000);
  assert.strictEqual(Money.parseToPesewas('0.10'), 10);
  assert.strictEqual(Money.parseToPesewas('0.20'), 20);
  assert.strictEqual(Money.parseToPesewas('12.345'), 1235);
  assert.strictEqual(Money.parseToPesewas('12.344'), 1234);
  assert.strictEqual(Money.parseToPesewas(''), null);
  assert.strictEqual(Money.parseToPesewas('abc'), null);
  assert.strictEqual(Money.parseToPesewas('-5.25'), -525);
});

test('format displays GH₵ with commas and 2 decimals', () => {
  assert.strictEqual(Money.format(0), 'GH₵ 0.00');
  assert.strictEqual(Money.format(5), 'GH₵ 0.05');
  assert.strictEqual(Money.format(123456), 'GH₵ 1,234.56');
  assert.strictEqual(Money.format(100000000), 'GH₵ 1,000,000.00');
  assert.strictEqual(Money.format(-25050), '-GH₵ 250.50');
  assert.strictEqual(Money.format(999999999999), 'GH₵ 9,999,999,999.99');
});

test('integer pesewas addition avoids 0.1 + 0.2 floating point error', () => {
  const a = Money.parseToPesewas('0.10');
  const b = Money.parseToPesewas('0.20');
  assert.strictEqual(a + b, 30);
  assert.strictEqual(Money.format(a + b), 'GH₵ 0.30');
});

test('allocateProportionally sums EXACTLY to target total', () => {
  const parts = Money.allocateProportionally(1000, [1, 1, 1]);
  assert.strictEqual(parts.reduce((a, b) => a + b, 0), 1000);
  assert.deepStrictEqual(parts, [334, 333, 333]);

  const parts2 = Money.allocateProportionally(115000, [40000, 35000, 25000]);
  assert.strictEqual(parts2.reduce((a, b) => a + b, 0), 115000);
});

console.log('\n=== Dimension & Area / Length Tests ===');

test('toMeters converts mm, cm, m, ft accurately', () => {
  assert.strictEqual(Calc.toMeters(1200, 'mm'), 1.2);
  assert.strictEqual(Calc.toMeters(150, 'cm'), 1.5);
  assert.strictEqual(Calc.toMeters(2.5, 'm'), 2.5);
  assert.ok(Math.abs(Calc.toMeters(10, 'ft') - 3.048) < 1e-6);
});

test('glass area calculation in mm (1200 x 1500 mm = 1.8 m²)', () => {
  const dims = Calc.calculateDimensions({
    useDimensions: true,
    width: 1200,
    height: 1500,
    dimUnit: 'mm',
    pricingMode: 'area'
  });
  assert.strictEqual(dims.unitAreaSqM, 1.8);
  assert.strictEqual(dims.label, '1200 × 1500 mm');
  assert.strictEqual(dims.unitLengthM, 5.4);
});

test('aluminium running length supports width, height, and perimeter', () => {
  const widthOnly = Calc.calculateDimensions({
    useDimensions: true, width: 240, height: 120, dimUnit: 'cm', lengthMode: 'width'
  });
  assert.strictEqual(widthOnly.unitLengthM, 2.4);

  const heightOnly = Calc.calculateDimensions({
    useDimensions: true, width: 240, height: 120, dimUnit: 'cm', lengthMode: 'height'
  });
  assert.strictEqual(heightOnly.unitLengthM, 1.2);

  const perimeter = Calc.calculateDimensions({
    useDimensions: true, width: 240, height: 120, dimUnit: 'cm', lengthMode: 'perimeter'
  });
  assert.strictEqual(perimeter.unitLengthM, 7.2);
});

test('dimensions in ft calculate area correctly (4ft x 5ft = 1.8581 m²)', () => {
  const dims = Calc.calculateDimensions({
    useDimensions: true, width: 4, height: 5, dimUnit: 'ft', pricingMode: 'area'
  });
  assert.strictEqual(dims.unitAreaSqM, 1.8581);
});

console.log('\n=== Material Line & Wastage Tests ===');

test('area-priced tempered glass with 5% wastage', () => {
  const line = Calc.calculateMaterialLine({
    name: '10mm Tempered glass',
    qty: 2,
    unit: 'panels',
    useDimensions: true,
    width: 1200,
    height: 1500,
    dimUnit: 'mm',
    pricingMode: 'area',
    wastagePercent: 5,
    unitPricePesewas: 45000
  });
  assert.strictEqual(line.totalAreaSqM, 3.6);
  assert.strictEqual(line.billableMeasure, 3.78);
  assert.strictEqual(line.baseTotalPesewas, 162000);
  assert.strictEqual(line.wastageCostPesewas, 8100);
  assert.strictEqual(line.lineTotalPesewas, 170100);
});

test('piece-priced hardware ignores dimensions for price and adds wastage', () => {
  const line = Calc.calculateMaterialLine({
    name: 'Sliding rollers',
    qty: 10,
    unit: 'pcs',
    pricingMode: 'piece',
    wastagePercent: 0,
    unitPricePesewas: 3500
  });
  assert.strictEqual(line.billableMeasure, 10);
  assert.strictEqual(line.lineTotalPesewas, 35000);
});

test('length-priced aluminium frame with 10% wastage', () => {
  const line = Calc.calculateMaterialLine({
    name: 'Aluminium frame profile',
    qty: 1,
    unit: 'lengths',
    useDimensions: true,
    width: 2000,
    height: 1500,
    dimUnit: 'mm',
    pricingMode: 'length',
    lengthMode: 'perimeter',
    wastagePercent: 10,
    unitPricePesewas: 10000
  });
  assert.strictEqual(line.totalLengthM, 7);
  assert.strictEqual(line.billableMeasure, 7.7);
  assert.strictEqual(line.lineTotalPesewas, 77000);
});

console.log('\n=== Workmanship & Job Subtotal Tests ===');

test('workmanship supports fixed, per day, and per m² (auto from job area)', () => {
  const job = Calc.calculateJob({
    name: 'Kitchen sliding window',
    materials: [
      {
        name: '8mm Clear glass',
        qty: 2,
        unit: 'panels',
        useDimensions: true,
        width: 1000,
        height: 1500,
        dimUnit: 'mm',
        pricingMode: 'area',
        wastagePercent: 0,
        unitPricePesewas: 20000
      }
    ],
    workmanship: [
      { type: 'Fabrication', mode: 'fixed', ratePesewas: 30000 },
      { type: 'Installation', mode: 'day', qty: 2, ratePesewas: 25000 },
      { type: 'Glazing', mode: 'sqm', qty: 0, ratePesewas: 5000 }
    ],
    otherCosts: [
      { label: 'Transport', amountPesewas: 12000 },
      { label: 'Scaffolding hire', amountPesewas: 8000 }
    ]
  });

  assert.strictEqual(job.materialsSubtotalPesewas, 60000);
  assert.strictEqual(job.totalAreaSqM, 3);
  assert.strictEqual(job.workmanshipSubtotalPesewas, 95000);
  assert.strictEqual(job.otherCostsSubtotalPesewas, 20000);
  assert.strictEqual(job.jobTotalPesewas, 175000);
});

console.log('\n=== Full Estimate Totals, Hidden Margin, Discount, VAT, Deposit Tests ===');

const sampleEstimate = {
  clientName: 'Kwame Mensah',
  date: '2026-12-19',
  validityDays: 14,
  marginPercent: 10,
  contingencyPercent: 5,
  discountType: 'percent',
  discountValue: 10,
  vatEnabled: true,
  vatRate: 15,
  depositType: 'percent',
  depositPercent: 50,
  payments: [
    { amountPesewas: 50000, date: '2026-12-19', method: 'MoMo' }
  ],
  jobs: [
    {
      name: 'Kitchen window',
      materials: [{ name: 'Glass', qty: 1, unit: 'pcs', pricingMode: 'piece', unitPricePesewas: 60000 }],
      workmanship: [{ type: 'Install', mode: 'fixed', ratePesewas: 20000 }],
      otherCosts: [{ label: 'Transport', amountPesewas: 0 }]
    },
    {
      name: 'Staircase balustrade',
      materials: [{ name: 'Stainless pipe', qty: 2, unit: 'pcs', pricingMode: 'piece', unitPricePesewas: 10000 }],
      workmanship: [],
      otherCosts: []
    }
  ]
};

test('hidden margin & contingency are added and allocated EXACTLY to client jobs/lines', () => {
  const res = Calc.calculateEstimate(sampleEstimate);
  assert.strictEqual(res.rawSubtotalPesewas, 100000);
  assert.strictEqual(res.marginPesewas, 10000);
  assert.strictEqual(res.contingencyPesewas, 5000);
  assert.strictEqual(res.clientSubtotalPesewas, 115000);

  const sumJobs = res.jobs.reduce((s, j) => s + j.clientJobTotalPesewas, 0);
  assert.strictEqual(sumJobs, res.clientSubtotalPesewas);
  assert.strictEqual(
    res.clientMaterialsTotalPesewas + res.clientWorkmanshipTotalPesewas + res.clientOtherCostsTotalPesewas,
    res.clientSubtotalPesewas
  );

  assert.strictEqual(res.discountPesewas, 11500);
  assert.strictEqual(res.taxableSubtotalPesewas, 103500);
  assert.strictEqual(res.vatPesewas, 15525);
  assert.strictEqual(res.grandTotalPesewas, 119025);
  assert.strictEqual(res.depositRequiredPesewas, 59513);
  assert.strictEqual(res.amountPaidPesewas, 50000);
  assert.strictEqual(res.balanceDuePesewas, 69025);
});

test('fixed amount discount clamps to subtotal (never negative total)', () => {
  const res = Calc.calculateEstimate({
    clientName: 'Ama',
    date: '2026-12-19',
    discountType: 'amount',
    discountAmountPesewas: 50000,
    vatEnabled: false,
    jobs: [
      {
        name: 'Mirror',
        materials: [{ name: 'Mirror', qty: 1, unit: 'pcs', unitPricePesewas: 30000 }],
        workmanship: [],
        otherCosts: []
      }
    ]
  });
  assert.strictEqual(res.discountPesewas, 30000);
  assert.strictEqual(res.grandTotalPesewas, 0);
});

test('very large GH₵ totals stay integer-exact', () => {
  const res = Calc.calculateEstimate({
    clientName: 'Large Commercial Tower',
    date: '2026-12-19',
    vatEnabled: true,
    vatRate: 15,
    jobs: [
      {
        name: 'Full facade',
        materials: [{ name: '12mm Tempered glass', qty: 500, unit: 'panels', unitPricePesewas: 1500000 }],
        workmanship: [{ type: 'Install', mode: 'fixed', ratePesewas: 250000000 }],
        otherCosts: []
      }
    ]
  });
  assert.strictEqual(res.clientSubtotalPesewas, 1000000000);
  assert.strictEqual(res.vatPesewas, 150000000);
  assert.strictEqual(res.grandTotalPesewas, 1150000000);
  assert.strictEqual(Money.format(res.grandTotalPesewas), 'GH₵ 11,500,000.00');
});

test('shopping list aggregates identical materials across multiple jobs', () => {
  const list = Calc.buildShoppingList({
    jobs: [
      {
        name: 'Window 1',
        materials: [
          { name: 'Silicone', spec: 'Clear neutral', qty: 2, unit: 'tubes', pricingMode: 'piece', unitPricePesewas: 4500 },
          { name: '8mm Glass', spec: 'Clear', qty: 1, unit: 'panels', useDimensions: true, width: 1000, height: 1000, dimUnit: 'mm', pricingMode: 'area', wastagePercent: 10, unitPricePesewas: 20000 }
        ]
      },
      {
        name: 'Window 2',
        materials: [
          { name: 'Silicone', spec: 'Clear neutral', qty: 3, unit: 'tubes', pricingMode: 'piece', unitPricePesewas: 4500 },
          { name: '8mm Glass', spec: 'Clear', qty: 2, unit: 'panels', useDimensions: true, width: 1000, height: 1000, dimUnit: 'mm', pricingMode: 'area', wastagePercent: 10, unitPricePesewas: 20000 }
        ]
      }
    ]
  });
  const silicone = list.items.find(i => i.name === 'Silicone');
  const glass = list.items.find(i => i.name === '8mm Glass');
  assert.strictEqual(silicone.totalQty, 5);
  assert.strictEqual(silicone.totalCostPesewas, 22500);
  assert.strictEqual(silicone.jobs.length, 2);
  assert.strictEqual(glass.totalQty, 3);
  assert.strictEqual(glass.totalBillableMeasure, 3.3);
  assert.strictEqual(glass.totalCostPesewas, 66000);
});

console.log('\n=== Validation & Date Tests ===');

test('validateEstimate blocks empty client, negative prices, zero dimensions', () => {
  const v = Calc.validateEstimate({
    clientName: '',
    date: '2026-12-19',
    validityDays: 14,
    jobs: [
      {
        name: '',
        materials: [
          {
            name: 'Glass',
            qty: 0,
            unitPricePesewas: -100,
            pricingMode: 'area',
            useDimensions: true,
            width: 0,
            height: 1000
          }
        ],
        workmanship: [{ mode: 'day', qty: 0, ratePesewas: -50 }],
        otherCosts: [{ amountPesewas: -10 }]
      }
    ]
  });
  assert.strictEqual(v.valid, false);
  assert.ok(v.errors.some(e => e.field === 'clientName'));
  assert.ok(v.errors.some(e => e.field === 'jobName'));
  assert.ok(v.errors.some(e => e.field === 'matQty'));
  assert.ok(v.errors.some(e => e.field === 'matPrice'));
  assert.ok(v.errors.some(e => e.field === 'matDims'));
  assert.ok(v.errors.some(e => e.field === 'workRate'));
  assert.ok(v.errors.some(e => e.field === 'workQty'));
  assert.ok(v.errors.some(e => e.field === 'otherAmount'));
});

test('validateEstimate passes for valid estimate', () => {
  const v = Calc.validateEstimate(sampleEstimate);
  assert.strictEqual(v.valid, true);
  assert.strictEqual(v.errors.length, 0);
});

test('addDays handles month/year rollover cleanly', () => {
  assert.strictEqual(Calc.addDays('2026-12-19', 14), '2027-01-02');
  assert.strictEqual(Calc.addDays('2026-02-20', 10), '2026-03-02');
});

test('validateEstimate blocks invalid deposit percentage', () => {
  const v = Calc.validateEstimate({
    clientName: 'Ama',
    date: '2026-12-19',
    validityDays: 14,
    depositPercent: 120,
    jobs: [{ name: 'Window', materials: [], workmanship: [], otherCosts: [] }]
  });
  assert.strictEqual(v.valid, false);
  assert.ok(v.errors.some(e => e.field === 'depositPercent'));
});

test('50 jobs with hidden margin allocate EXACTLY with zero missing pesewas', () => {
  const manyJobs = [];
  for (let i = 1; i <= 50; i++) {
    manyJobs.push({
      name: `Job #${i} - Very long description for aluminium sliding window with bronze powder coat and tinted safety glass`,
      materials: [
        { name: '10mm Tempered glass', qty: 1, unit: 'panels', useDimensions: true, width: 1200 + i, height: 1500, dimUnit: 'mm', pricingMode: 'area', wastagePercent: 5, unitPricePesewas: 33333 }
      ],
      workmanship: [
        { type: 'Installation', mode: 'fixed', ratePesewas: 15017 }
      ],
      otherCosts: []
    });
  }
  const res = Calc.calculateEstimate({
    clientName: 'Mega Estate Developer Ghana Ltd',
    date: '2026-12-19',
    marginPercent: 12.5,
    contingencyPercent: 3.3,
    vatEnabled: true,
    vatRate: 15,
    jobs: manyJobs
  });
  const sumClientJobs = res.jobs.reduce((s, j) => s + j.clientJobTotalPesewas, 0);
  assert.strictEqual(sumClientJobs, res.clientSubtotalPesewas);
  assert.strictEqual(
    res.clientMaterialsTotalPesewas + res.clientWorkmanshipTotalPesewas + res.clientOtherCostsTotalPesewas,
    res.clientSubtotalPesewas
  );
  res.jobs.forEach((j) => {
    const lineSum = j.materials.reduce((s, m) => s + m.clientLineTotalPesewas, 0) +
      j.workmanship.reduce((s, w) => s + w.clientTotalPesewas, 0) +
      j.otherCosts.reduce((s, o) => s + o.clientAmountPesewas, 0);
    assert.strictEqual(lineSum, j.clientJobTotalPesewas);
  });
});

console.log(`\nResults: ${passed} passed, ${failed} failed.\n`);
process.exit(failed > 0 ? 1 : 0);
