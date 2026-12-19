(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./money.js'));
  } else {
    root.Calc = factory(root.Money);
  }
})(typeof self !== 'undefined' ? self : this, function (Money) {
  'use strict';

  var UNIT_TO_METERS = {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    ft: 0.3048
  };

  function toMeters(value, unit) {
    var num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 0;
    var factor = UNIT_TO_METERS[unit || 'mm'] || 0.001;
    return num * factor;
  }

  function roundDec(val, decimals) {
    var places = typeof decimals === 'number' ? decimals : 4;
    if (!Number.isFinite(val)) return 0;
    var mult = Math.pow(10, places);
    return Math.round((val + Number.EPSILON) * mult) / mult;
  }

  function calculateDimensions(mat) {
    var useDimensions = Boolean(mat.useDimensions);
    if (!useDimensions) {
      return {
        hasDimensions: false,
        widthM: 0,
        heightM: 0,
        unitAreaSqM: 0,
        unitLengthM: 0,
        label: ''
      };
    }

    var unit = mat.dimUnit || 'mm';
    var width = Number(mat.width) || 0;
    var height = Number(mat.height) || 0;
    var widthM = toMeters(width, unit);
    var heightM = toMeters(height, unit);

    var unitAreaSqM = widthM > 0 && heightM > 0 ? roundDec(widthM * heightM, 4) : 0;

    var lengthMode = mat.lengthMode || 'auto';
    var unitLengthM = 0;
    if (lengthMode === 'width') {
      unitLengthM = roundDec(widthM, 4);
    } else if (lengthMode === 'height') {
      unitLengthM = roundDec(heightM, 4);
    } else if (lengthMode === 'perimeter') {
      unitLengthM = widthM > 0 && heightM > 0 ? roundDec(2 * (widthM + heightM), 4) : roundDec(widthM + heightM, 4);
    } else {
      if (widthM > 0 && heightM > 0) {
        unitLengthM = roundDec(2 * (widthM + heightM), 4);
      } else {
        unitLengthM = roundDec(widthM + heightM, 4);
      }
    }

    var label = '';
    if (width > 0 && height > 0) {
      label = formatDimNumber(width) + ' × ' + formatDimNumber(height) + ' ' + unit;
    } else if (width > 0) {
      label = formatDimNumber(width) + ' ' + unit;
    } else if (height > 0) {
      label = formatDimNumber(height) + ' ' + unit;
    }

    return {
      hasDimensions: width > 0 || height > 0,
      widthM: roundDec(widthM, 4),
      heightM: roundDec(heightM, 4),
      unitAreaSqM: unitAreaSqM,
      unitLengthM: unitLengthM,
      label: label
    };
  }

  function formatDimNumber(n) {
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : String(roundDec(n, 2));
  }

  function calculateMaterialLine(mat) {
    var qty = Number(mat.qty);
    if (!Number.isFinite(qty) || qty < 0) qty = 0;

    var unitPricePesewas = Number.isFinite(mat.unitPricePesewas) ? Money.roundHalfAway(mat.unitPricePesewas) : 0;
    if (unitPricePesewas < 0) unitPricePesewas = 0;

    var wastagePercent = Number(mat.wastagePercent);
    if (!Number.isFinite(wastagePercent) || wastagePercent < 0) wastagePercent = 0;

    var pricingMode = mat.pricingMode || 'piece';
    var dims = calculateDimensions(mat);

    var baseMeasure = qty;
    var measureUnit = mat.unit || 'pcs';
    var totalAreaSqM = dims.unitAreaSqM > 0 ? roundDec(dims.unitAreaSqM * qty, 4) : 0;
    var totalLengthM = dims.unitLengthM > 0 ? roundDec(dims.unitLengthM * qty, 4) : 0;

    if (pricingMode === 'area' && dims.hasDimensions) {
      baseMeasure = totalAreaSqM;
      measureUnit = 'm²';
    } else if (pricingMode === 'length' && dims.hasDimensions) {
      baseMeasure = totalLengthM;
      measureUnit = 'm';
    }

    var wastageFactor = 1 + wastagePercent / 100;
    var billableMeasure = roundDec(baseMeasure * wastageFactor, 4);
    var baseTotalPesewas = Money.multiplyPesewas(unitPricePesewas, baseMeasure);
    var lineTotalPesewas = Money.multiplyPesewas(unitPricePesewas, billableMeasure);
    var wastageCostPesewas = lineTotalPesewas - baseTotalPesewas;

    return {
      id: mat.id || '',
      name: mat.name || '',
      spec: mat.spec || '',
      qty: qty,
      unit: mat.unit || 'pcs',
      pricingMode: pricingMode,
      dimUnit: mat.dimUnit || 'mm',
      dimLabel: dims.label,
      unitAreaSqM: dims.unitAreaSqM,
      unitLengthM: dims.unitLengthM,
      totalAreaSqM: totalAreaSqM,
      totalLengthM: totalLengthM,
      baseMeasure: baseMeasure,
      measureUnit: measureUnit,
      wastagePercent: wastagePercent,
      billableMeasure: billableMeasure,
      unitPricePesewas: unitPricePesewas,
      baseTotalPesewas: baseTotalPesewas,
      wastageCostPesewas: wastageCostPesewas,
      lineTotalPesewas: lineTotalPesewas
    };
  }

  function calculateWorkmanshipLine(item, jobTotalAreaSqM) {
    var mode = item.mode || 'fixed';
    var ratePesewas = Number.isFinite(item.ratePesewas) ? Money.roundHalfAway(item.ratePesewas) : 0;
    if (ratePesewas < 0) ratePesewas = 0;

    var qty = Number(item.qty);
    if (!Number.isFinite(qty) || qty < 0) qty = 0;

    var effectiveQty = 1;
    var unitLabel = 'fixed';
    if (mode === 'fixed') {
      effectiveQty = 1;
      unitLabel = 'fixed';
    } else if (mode === 'day') {
      effectiveQty = qty;
      unitLabel = qty === 1 ? 'day' : 'days';
    } else if (mode === 'sqm') {
      effectiveQty = qty > 0 ? qty : roundDec(jobTotalAreaSqM || 0, 4);
      unitLabel = 'm²';
    }

    var totalPesewas = Money.multiplyPesewas(ratePesewas, effectiveQty);

    return {
      id: item.id || '',
      type: item.type || 'Workmanship',
      description: item.description || '',
      mode: mode,
      ratePesewas: ratePesewas,
      qty: effectiveQty,
      enteredQty: qty,
      unitLabel: unitLabel,
      totalPesewas: totalPesewas
    };
  }

  function calculateOtherCostLine(item) {
    var amountPesewas = Number.isFinite(item.amountPesewas) ? Money.roundHalfAway(item.amountPesewas) : 0;
    if (amountPesewas < 0) amountPesewas = 0;
    return {
      id: item.id || '',
      label: item.label || 'Other cost',
      notes: item.notes || '',
      amountPesewas: amountPesewas
    };
  }

  function calculateJob(job) {
    var materialsInput = Array.isArray(job.materials) ? job.materials : [];
    var workmanshipInput = Array.isArray(job.workmanship) ? job.workmanship : [];
    var otherCostsInput = Array.isArray(job.otherCosts) ? job.otherCosts : [];

    var materials = materialsInput.map(calculateMaterialLine);
    var materialsSubtotalPesewas = materials.reduce(function (sum, m) { return sum + m.lineTotalPesewas; }, 0);
    var totalAreaSqM = roundDec(
      materials.reduce(function (sum, m) { return sum + (m.totalAreaSqM || 0); }, 0),
      4
    );
    var totalWastagePesewas = materials.reduce(function (sum, m) { return sum + m.wastageCostPesewas; }, 0);

    var workmanship = workmanshipInput.map(function (w) {
      return calculateWorkmanshipLine(w, totalAreaSqM);
    });
    var workmanshipSubtotalPesewas = workmanship.reduce(function (sum, w) { return sum + w.totalPesewas; }, 0);

    var otherCosts = otherCostsInput.map(calculateOtherCostLine);
    var otherCostsSubtotalPesewas = otherCosts.reduce(function (sum, o) { return sum + o.amountPesewas; }, 0);

    var jobTotalPesewas = materialsSubtotalPesewas + workmanshipSubtotalPesewas + otherCostsSubtotalPesewas;

    return {
      id: job.id || '',
      name: job.name || 'Untitled Job',
      notes: job.notes || '',
      materials: materials,
      workmanship: workmanship,
      otherCosts: otherCosts,
      totalAreaSqM: totalAreaSqM,
      totalWastagePesewas: totalWastagePesewas,
      materialsSubtotalPesewas: materialsSubtotalPesewas,
      workmanshipSubtotalPesewas: workmanshipSubtotalPesewas,
      otherCostsSubtotalPesewas: otherCostsSubtotalPesewas,
      jobTotalPesewas: jobTotalPesewas
    };
  }

  function calculateEstimate(estimate) {
    var jobsInput = Array.isArray(estimate.jobs) ? estimate.jobs : [];
    var jobs = jobsInput.map(calculateJob);

    var rawMaterialsTotalPesewas = jobs.reduce(function (s, j) { return s + j.materialsSubtotalPesewas; }, 0);
    var rawWorkmanshipTotalPesewas = jobs.reduce(function (s, j) { return s + j.workmanshipSubtotalPesewas; }, 0);
    var rawOtherCostsTotalPesewas = jobs.reduce(function (s, j) { return s + j.otherCostsSubtotalPesewas; }, 0);
    var rawSubtotalPesewas = rawMaterialsTotalPesewas + rawWorkmanshipTotalPesewas + rawOtherCostsTotalPesewas;

    var marginPercent = Number(estimate.marginPercent);
    if (!Number.isFinite(marginPercent) || marginPercent < 0) marginPercent = 0;
    var contingencyPercent = Number(estimate.contingencyPercent);
    if (!Number.isFinite(contingencyPercent) || contingencyPercent < 0) contingencyPercent = 0;

    var marginPesewas = Money.percentOf(rawSubtotalPesewas, marginPercent);
    var contingencyPesewas = Money.percentOf(rawSubtotalPesewas, contingencyPercent);
    var hiddenMarkupPesewas = marginPesewas + contingencyPesewas;

    var clientSubtotalPesewas = rawSubtotalPesewas + hiddenMarkupPesewas;

    var jobWeights = jobs.map(function (j) { return j.jobTotalPesewas; });
    var allocatedJobTotals = jobs.length > 0
      ? Money.allocateProportionally(clientSubtotalPesewas, jobWeights)
      : [];

    var clientJobs = jobs.map(function (job, idx) {
      var clientJobTotal = allocatedJobTotals[idx] !== undefined ? allocatedJobTotals[idx] : job.jobTotalPesewas;
      var lineWeights = [];
      job.materials.forEach(function (m) { lineWeights.push(m.lineTotalPesewas); });
      job.workmanship.forEach(function (w) { lineWeights.push(w.totalPesewas); });
      job.otherCosts.forEach(function (o) { lineWeights.push(o.amountPesewas); });

      var allocatedLines = lineWeights.length > 0
        ? Money.allocateProportionally(clientJobTotal, lineWeights)
        : [];

      var cursor = 0;
      var clientMaterials = job.materials.map(function (m) {
        var newTotal = allocatedLines[cursor++];
        var newUnitPrice = m.billableMeasure > 0
          ? Money.roundHalfAway(newTotal / m.billableMeasure)
          : m.unitPricePesewas;
        return Object.assign({}, m, {
          clientLineTotalPesewas: newTotal,
          clientUnitPricePesewas: newUnitPrice
        });
      });

      var clientWorkmanship = job.workmanship.map(function (w) {
        var newTotal = allocatedLines[cursor++];
        return Object.assign({}, w, {
          clientTotalPesewas: newTotal
        });
      });

      var clientOtherCosts = job.otherCosts.map(function (o) {
        var newTotal = allocatedLines[cursor++];
        return Object.assign({}, o, {
          clientAmountPesewas: newTotal
        });
      });

      var clientMaterialsSubtotal = clientMaterials.reduce(function (s, m) { return s + m.clientLineTotalPesewas; }, 0);
      var clientWorkmanshipSubtotal = clientWorkmanship.reduce(function (s, w) { return s + w.clientTotalPesewas; }, 0);
      var clientOtherCostsSubtotal = clientOtherCosts.reduce(function (s, o) { return s + o.clientAmountPesewas; }, 0);

      return Object.assign({}, job, {
        materials: clientMaterials,
        workmanship: clientWorkmanship,
        otherCosts: clientOtherCosts,
        clientMaterialsSubtotalPesewas: clientMaterialsSubtotal,
        clientWorkmanshipSubtotalPesewas: clientWorkmanshipSubtotal,
        clientOtherCostsSubtotalPesewas: clientOtherCostsSubtotal,
        clientJobTotalPesewas: clientJobTotal
      });
    });

    var clientMaterialsTotalPesewas = clientJobs.reduce(function (s, j) { return s + j.clientMaterialsSubtotalPesewas; }, 0);
    var clientWorkmanshipTotalPesewas = clientJobs.reduce(function (s, j) { return s + j.clientWorkmanshipSubtotalPesewas; }, 0);
    var clientOtherCostsTotalPesewas = clientJobs.reduce(function (s, j) { return s + j.clientOtherCostsSubtotalPesewas; }, 0);

    var discountType = estimate.discountType === 'amount' ? 'amount' : 'percent';
    var discountValue = Number(estimate.discountValue);
    if (!Number.isFinite(discountValue) || discountValue < 0) discountValue = 0;

    var discountPesewas = 0;
    if (discountType === 'percent') {
      var clampedPct = Math.min(discountValue, 100);
      discountPesewas = Money.percentOf(clientSubtotalPesewas, clampedPct);
    } else {
      discountPesewas = Money.roundHalfAway(estimate.discountAmountPesewas || 0);
      if (discountPesewas < 0) discountPesewas = 0;
      if (discountPesewas > clientSubtotalPesewas) discountPesewas = clientSubtotalPesewas;
    }

    var taxableSubtotalPesewas = clientSubtotalPesewas - discountPesewas;

    var vatEnabled = Boolean(estimate.vatEnabled);
    var vatRate = Number(estimate.vatRate);
    if (!Number.isFinite(vatRate) || vatRate < 0) vatRate = 0;
    var vatPesewas = vatEnabled ? Money.percentOf(taxableSubtotalPesewas, vatRate) : 0;

    var grandTotalPesewas = taxableSubtotalPesewas + vatPesewas;

    var depositType = estimate.depositType === 'amount' ? 'amount' : 'percent';
    var depositPercent = Number(estimate.depositPercent);
    if (!Number.isFinite(depositPercent) || depositPercent < 0) depositPercent = 0;
    var depositRequiredPesewas = 0;
    if (depositType === 'percent') {
      depositRequiredPesewas = Money.percentOf(grandTotalPesewas, Math.min(depositPercent, 100));
    } else {
      depositRequiredPesewas = Math.min(
        Math.max(0, Money.roundHalfAway(estimate.depositAmountPesewas || 0)),
        grandTotalPesewas
      );
    }

    var payments = Array.isArray(estimate.payments) ? estimate.payments : [];
    var amountPaidPesewas = payments.reduce(function (s, p) {
      var amt = Number.isFinite(p.amountPesewas) ? Money.roundHalfAway(p.amountPesewas) : 0;
      return s + (amt > 0 ? amt : 0);
    }, 0);

    var balanceAfterDepositPesewas = grandTotalPesewas - depositRequiredPesewas;
    var balanceDuePesewas = grandTotalPesewas - amountPaidPesewas;

    return {
      jobs: clientJobs,
      rawMaterialsTotalPesewas: rawMaterialsTotalPesewas,
      rawWorkmanshipTotalPesewas: rawWorkmanshipTotalPesewas,
      rawOtherCostsTotalPesewas: rawOtherCostsTotalPesewas,
      rawSubtotalPesewas: rawSubtotalPesewas,
      marginPercent: marginPercent,
      contingencyPercent: contingencyPercent,
      marginPesewas: marginPesewas,
      contingencyPesewas: contingencyPesewas,
      hiddenMarkupPesewas: hiddenMarkupPesewas,
      clientMaterialsTotalPesewas: clientMaterialsTotalPesewas,
      clientWorkmanshipTotalPesewas: clientWorkmanshipTotalPesewas,
      clientOtherCostsTotalPesewas: clientOtherCostsTotalPesewas,
      clientSubtotalPesewas: clientSubtotalPesewas,
      discountType: discountType,
      discountValue: discountValue,
      discountPesewas: discountPesewas,
      taxableSubtotalPesewas: taxableSubtotalPesewas,
      vatEnabled: vatEnabled,
      vatRate: vatRate,
      vatPesewas: vatPesewas,
      grandTotalPesewas: grandTotalPesewas,
      depositType: depositType,
      depositPercent: depositPercent,
      depositRequiredPesewas: depositRequiredPesewas,
      balanceAfterDepositPesewas: balanceAfterDepositPesewas,
      amountPaidPesewas: amountPaidPesewas,
      balanceDuePesewas: balanceDuePesewas
    };
  }

  function buildShoppingList(estimate) {
    var calc = calculateEstimate(estimate);
    var map = Object.create(null);
    var list = [];

    calc.jobs.forEach(function (job) {
      job.materials.forEach(function (m) {
        var name = (m.name || '').trim();
        if (!name) return;
        var spec = (m.spec || '').trim();
        var key = [
          name.toLowerCase(),
          spec.toLowerCase(),
          m.measureUnit.toLowerCase(),
          m.unit.toLowerCase()
        ].join('|');

        if (!map[key]) {
          var entry = {
            key: key,
            name: name,
            spec: spec,
            unit: m.unit,
            measureUnit: m.measureUnit,
            pricingMode: m.pricingMode,
            totalQty: 0,
            totalBaseMeasure: 0,
            totalBillableMeasure: 0,
            totalCostPesewas: 0,
            jobs: [],
            dimensions: []
          };
          map[key] = entry;
          list.push(entry);
        }

        var row = map[key];
        row.totalQty = roundDec(row.totalQty + m.qty, 4);
        row.totalBaseMeasure = roundDec(row.totalBaseMeasure + m.baseMeasure, 4);
        row.totalBillableMeasure = roundDec(row.totalBillableMeasure + m.billableMeasure, 4);
        row.totalCostPesewas += m.lineTotalPesewas;
        if (row.jobs.indexOf(job.name) === -1) {
          row.jobs.push(job.name);
        }
        if (m.dimLabel) {
          row.dimensions.push(m.qty + '× (' + m.dimLabel + ')');
        }
      });
    });

    list.sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });

    var totalMaterialsCostPesewas = list.reduce(function (s, r) { return s + r.totalCostPesewas; }, 0);
    return {
      items: list,
      totalMaterialsCostPesewas: totalMaterialsCostPesewas
    };
  }

  function validateEstimate(estimate) {
    var errors = [];

    if (!estimate.clientName || !String(estimate.clientName).trim()) {
      errors.push({ field: 'clientName', message: 'Please enter the client name.' });
    }
    if (!estimate.date || !String(estimate.date).trim()) {
      errors.push({ field: 'date', message: 'Please choose an estimate date.' });
    }
    var validityDays = Number(estimate.validityDays);
    if (!Number.isFinite(validityDays) || validityDays < 0) {
      errors.push({ field: 'validityDays', message: 'Validity days cannot be negative.' });
    }

    var jobs = Array.isArray(estimate.jobs) ? estimate.jobs : [];
    if (jobs.length === 0) {
      errors.push({ field: 'jobs', message: 'Add at least one job (for example, "Kitchen sliding window").' });
    }

    jobs.forEach(function (job, jIdx) {
      var jobLabel = job.name && String(job.name).trim() ? String(job.name).trim() : 'Job #' + (jIdx + 1);
      if (!job.name || !String(job.name).trim()) {
        errors.push({ field: 'jobName', jobIndex: jIdx, message: 'Job #' + (jIdx + 1) + ' needs a name.' });
      }

      var mats = Array.isArray(job.materials) ? job.materials : [];
      mats.forEach(function (m, mIdx) {
        var rowLabel = jobLabel + ' — Material #' + (mIdx + 1);
        if (!m.name || !String(m.name).trim()) {
          errors.push({ field: 'matName', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': material name is required.' });
        }
        var qty = Number(m.qty);
        if (!Number.isFinite(qty) || qty <= 0) {
          errors.push({ field: 'matQty', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': quantity must be greater than 0.' });
        }
        if (m.unitPricePesewas < 0 || !Number.isFinite(m.unitPricePesewas)) {
          errors.push({ field: 'matPrice', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': unit price cannot be negative.' });
        }
        var wastage = Number(m.wastagePercent);
        if (Number.isFinite(wastage) && wastage < 0) {
          errors.push({ field: 'matWastage', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': wastage % cannot be negative.' });
        }

        if (m.useDimensions || m.pricingMode === 'area' || m.pricingMode === 'length') {
          var w = Number(m.width);
          var h = Number(m.height);
          if (m.pricingMode === 'area') {
            if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
              errors.push({
                field: 'matDims',
                jobIndex: jIdx,
                matIndex: mIdx,
                message: rowLabel + ': width and height must both be greater than 0 for area pricing.'
              });
            }
          } else if (m.pricingMode === 'length') {
            var lm = m.lengthMode || 'auto';
            if (lm === 'width' && (!Number.isFinite(w) || w <= 0)) {
              errors.push({ field: 'matDims', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': width must be greater than 0.' });
            } else if (lm === 'height' && (!Number.isFinite(h) || h <= 0)) {
              errors.push({ field: 'matDims', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': height must be greater than 0.' });
            } else if (lm === 'perimeter' && ((!Number.isFinite(w) || w <= 0) || (!Number.isFinite(h) || h <= 0))) {
              errors.push({ field: 'matDims', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': width and height must both be greater than 0 for perimeter.' });
            } else if ((!Number.isFinite(w) || w <= 0) && (!Number.isFinite(h) || h <= 0)) {
              errors.push({ field: 'matDims', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': enter a width or height greater than 0.' });
            }
          } else if (m.useDimensions) {
            if ((m.width !== '' && m.width !== null && m.width !== undefined && (!Number.isFinite(w) || w <= 0)) ||
                (m.height !== '' && m.height !== null && m.height !== undefined && (!Number.isFinite(h) || h <= 0))) {
              errors.push({ field: 'matDims', jobIndex: jIdx, matIndex: mIdx, message: rowLabel + ': dimensions must be greater than 0.' });
            }
          }
        }
      });

      var works = Array.isArray(job.workmanship) ? job.workmanship : [];
      works.forEach(function (w, wIdx) {
        var rowLabel = jobLabel + ' — Workmanship #' + (wIdx + 1);
        if (!Number.isFinite(w.ratePesewas) || w.ratePesewas < 0) {
          errors.push({ field: 'workRate', jobIndex: jIdx, message: rowLabel + ': rate cannot be negative.' });
        }
        if (w.mode === 'day' && (!Number.isFinite(Number(w.qty)) || Number(w.qty) <= 0)) {
          errors.push({ field: 'workQty', jobIndex: jIdx, message: rowLabel + ': days must be greater than 0.' });
        }
        if (w.mode === 'sqm' && w.qty !== '' && w.qty !== null && w.qty !== undefined && Number(w.qty) < 0) {
          errors.push({ field: 'workQty', jobIndex: jIdx, message: rowLabel + ': area (m²) cannot be negative.' });
        }
      });

      var others = Array.isArray(job.otherCosts) ? job.otherCosts : [];
      others.forEach(function (o, oIdx) {
        if (!Number.isFinite(o.amountPesewas) || o.amountPesewas < 0) {
          errors.push({ field: 'otherAmount', jobIndex: jIdx, message: jobLabel + ' — Other cost #' + (oIdx + 1) + ': amount cannot be negative.' });
        }
      });
    });

    if (Number(estimate.marginPercent) < 0) {
      errors.push({ field: 'marginPercent', message: 'Profit margin % cannot be negative.' });
    }
    if (Number(estimate.contingencyPercent) < 0) {
      errors.push({ field: 'contingencyPercent', message: 'Contingency % cannot be negative.' });
    }
    if (estimate.vatEnabled && Number(estimate.vatRate) < 0) {
      errors.push({ field: 'vatRate', message: 'VAT / levies rate cannot be negative.' });
    }
    if (estimate.discountType === 'percent' && (Number(estimate.discountValue) < 0 || Number(estimate.discountValue) > 100)) {
      errors.push({ field: 'discount', message: 'Discount percentage must be between 0 and 100.' });
    }
    if (estimate.discountType === 'amount' && Number(estimate.discountAmountPesewas) < 0) {
      errors.push({ field: 'discount', message: 'Discount amount cannot be negative.' });
    }
    if (estimate.depositType !== 'amount') {
      var depPct = Number(estimate.depositPercent);
      if (!Number.isFinite(depPct) || depPct < 0 || depPct > 100) {
        errors.push({ field: 'depositPercent', message: 'Deposit percentage must be between 0 and 100.' });
      }
    }

    return { valid: errors.length === 0, errors: errors };
  }

  function addDays(dateStr, days) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
    var parts = dateStr.split('-').map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + Math.max(0, Math.round(Number(days) || 0)));
    var y = dt.getUTCFullYear();
    var m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    var d = String(dt.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  return {
    UNIT_TO_METERS: UNIT_TO_METERS,
    toMeters: toMeters,
    roundDec: roundDec,
    calculateDimensions: calculateDimensions,
    calculateMaterialLine: calculateMaterialLine,
    calculateWorkmanshipLine: calculateWorkmanshipLine,
    calculateOtherCostLine: calculateOtherCostLine,
    calculateJob: calculateJob,
    calculateEstimate: calculateEstimate,
    buildShoppingList: buildShoppingList,
    validateEstimate: validateEstimate,
    addDays: addDays
  };
});
