(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Money = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CURRENCY_SYMBOL = 'GH\u20B5';
  var MAX_SAFE_PESEWAS = 90000000000000; // GH₵ 900,000,000,000.00 (well under Number.MAX_SAFE_INTEGER)

  /**
   * Convert a GH₵ string or number (like "125.50" or "1,200") into integer pesewas.
   * Uses string parsing instead of floating-point multiplication to avoid precision drift.
   * Returns null if invalid or empty.
   */
  function parseToPesewas(input) {
    if (input === null || input === undefined) return null;
    if (typeof input === 'number') {
      if (!Number.isFinite(input)) return null;
      var fixed = input.toFixed(2);
      return parseToPesewas(fixed);
    }
    var raw = String(input).trim();
    if (raw === '') return null;

    // Strip currency symbol, spaces, and thousands commas
    var cleaned = raw
      .replace(/GH[₵¢]/gi, '')
      .replace(/GHS/gi, '')
      .replace(/[\s,]/g, '');

    if (!/^[+-]?\d+(\.\d+)?$/.test(cleaned)) {
      return null;
    }

    var negative = cleaned.startsWith('-');
    var unsigned = cleaned.replace(/^[+-]/, '');
    var parts = unsigned.split('.');
    var cedisPart = parts[0] || '0';
    var decPart = parts[1] || '';

    // Round half away from zero at the 2nd decimal place
    var pStr = (decPart + '00').slice(0, 2);
    var extraDigit = decPart.length > 2 ? parseInt(decPart.charAt(2), 10) : 0;

    var cedis = Number(cedisPart);
    var pesewasFrac = Number(pStr);
    if (!Number.isSafeInteger(cedis)) return null;

    var total = cedis * 100 + pesewasFrac;
    if (extraDigit >= 5) {
      total += 1;
    }
    if (!Number.isSafeInteger(total) || total > MAX_SAFE_PESEWAS) {
      return null;
    }
    return negative ? -total : total;
  }

  /**
   * Safely round a floating point number to an integer (half away from zero).
   */
  function roundHalfAway(val) {
    if (!Number.isFinite(val)) return 0;
    return val < 0 ? -Math.floor(-val + 0.5) : Math.floor(val + 0.5);
  }

  /**
   * Multiply an integer pesewa amount by a decimal factor (e.g. quantity, area, percentage)
   * and return integer pesewas.
   */
  function multiplyPesewas(pesewas, factor) {
    if (!Number.isFinite(pesewas) || !Number.isFinite(factor)) return 0;
    return roundHalfAway(pesewas * factor);
  }

  /**
   * Calculate a percentage (e.g. ratePercent = 15 for 15%) of integer pesewas.
   */
  function percentOf(pesewas, ratePercent) {
    if (!Number.isFinite(pesewas) || !Number.isFinite(ratePercent)) return 0;
    return roundHalfAway((pesewas * ratePercent) / 100);
  }

  /**
   * Format integer pesewas as "GH₵ 1,234.50".
   * Uses manual comma grouping so output is consistent across all phones/browsers.
   */
  function format(pesewas, options) {
    var opts = options || {};
    var includeSymbol = opts.symbol !== false;
    var safe = Number.isFinite(pesewas) ? roundHalfAway(pesewas) : 0;
    var negative = safe < 0;
    var abs = Math.abs(safe);

    var cedis = Math.floor(abs / 100);
    var p = abs % 100;

    var cedisStr = String(cedis).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var pStr = p < 10 ? '0' + p : String(p);

    var sign = negative ? '-' : '';
    var prefix = includeSymbol ? CURRENCY_SYMBOL + ' ' : '';
    return sign + prefix + cedisStr + '.' + pStr;
  }

  /**
   * Format integer pesewas as a plain decimal string for <input> values, e.g. "1250.50".
   */
  function toInputValue(pesewas) {
    if (!Number.isFinite(pesewas) || pesewas === 0) return '0.00';
    var negative = pesewas < 0;
    var abs = Math.abs(roundHalfAway(pesewas));
    var cedis = Math.floor(abs / 100);
    var p = abs % 100;
    return (negative ? '-' : '') + cedis + '.' + (p < 10 ? '0' + p : String(p));
  }

  /**
   * Distribute an integer target total across items proportionally to their weights,
   * using the largest-remainder method so the resulting integers ALWAYS sum exactly
   * to `targetTotal` (no missing or extra 1 pesewa!).
   */
  function allocateProportionally(targetTotal, weights) {
    var target = roundHalfAway(targetTotal);
    var n = weights.length;
    if (n === 0) return [];

    var cleanWeights = weights.map(function (w) {
      return Number.isFinite(w) && w > 0 ? w : 0;
    });
    var sumWeights = cleanWeights.reduce(function (a, b) { return a + b; }, 0);

    if (sumWeights <= 0) {
      // Split evenly if all weights are zero
      var base = Math.floor(target / n);
      var rem = target - base * n;
      return cleanWeights.map(function (_, idx) {
        return base + (idx < rem ? 1 : 0);
      });
    }

    var exacts = cleanWeights.map(function (w) {
      return (target * w) / sumWeights;
    });
    var floors = exacts.map(function (e) {
      return Math.floor(e);
    });
    var remainder = target - floors.reduce(function (a, b) { return a + b; }, 0);

    // Sort indices by largest fractional remainder first
    var order = exacts.map(function (e, idx) {
      return { idx: idx, frac: e - floors[idx] };
    });
    order.sort(function (a, b) {
      if (b.frac !== a.frac) return b.frac - a.frac;
      return a.idx - b.idx;
    });

    var result = floors.slice();
    for (var i = 0; i < remainder; i++) {
      result[order[i % n].idx] += 1;
    }
    return result;
  }

  return {
    CURRENCY_SYMBOL: CURRENCY_SYMBOL,
    MAX_SAFE_PESEWAS: MAX_SAFE_PESEWAS,
    parseToPesewas: parseToPesewas,
    roundHalfAway: roundHalfAway,
    multiplyPesewas: multiplyPesewas,
    percentOf: percentOf,
    format: format,
    toInputValue: toInputValue,
    allocateProportionally: allocateProportionally
  };
});
