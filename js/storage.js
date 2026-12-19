(function (root) {
  'use strict';

  var STORAGE_KEY = 'ghana_alu_glass_estimate_app_v1';
  var SCHEMA_VERSION = 1;
  var WEEK_MS = 7 * 24 * 60 * 60 * 1000;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function defaultBusiness() {
    return {
      businessName: '',
      ownerName: '',
      address: '',
      phone: '',
      whatsapp: '',
      email: '',
      logoDataUrl: '',
      signatureDataUrl: '',
      paymentDetails: '',
      defaultTerms: '50% deposit before work starts. Balance payable on completion. Estimate valid for 14 days.',
      defaultNotes: 'Prices include fabrication and installation as listed. Any extra work requested on site will be quoted separately.',
      estimatePrefix: 'EST-',
      nextEstimateNumber: 1,
      invoicePrefix: 'INV-',
      nextInvoiceNumber: 1,
      defaultValidityDays: 14,
      defaultDepositPercent: 50,
      defaultVatRate: 15,
      lastBackupAt: null
    };
  }

  function createEmptyState() {
    var starter = (root.CatalogDefaults && root.CatalogDefaults.STARTER_CATALOG)
      ? root.CatalogDefaults.STARTER_CATALOG.map(function (c) { return Object.assign({}, c); })
      : [];
    return {
      schemaVersion: SCHEMA_VERSION,
      business: defaultBusiness(),
      catalog: starter,
      clients: [],
      estimates: []
    };
  }

  function loadState() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      var parsed = JSON.parse(raw);
      return normalizeState(parsed);
    } catch (err) {
      console.error('Failed to load saved data:', err);
      return createEmptyState();
    }
  }

  function normalizeState(data) {
    var base = createEmptyState();
    if (!data || typeof data !== 'object') return base;
    return {
      schemaVersion: SCHEMA_VERSION,
      business: Object.assign(defaultBusiness(), data.business || {}),
      catalog: Array.isArray(data.catalog) ? data.catalog : base.catalog,
      clients: Array.isArray(data.clients) ? data.clients : [],
      estimates: Array.isArray(data.estimates) ? data.estimates : []
    };
  }

  function saveState(state) {
    try {
      var serialized = JSON.stringify(state);
      root.localStorage.setItem(STORAGE_KEY, serialized);
      return { ok: true, bytes: serialized.length };
    } catch (err) {
      console.error('Failed to save data:', err);
      return {
        ok: false,
        error: 'Storage is full on this device. Please export a backup and try using a smaller logo/signature image.'
      };
    }
  }

  function formatDocNumber(prefix, num) {
    var cleanPrefix = typeof prefix === 'string' ? prefix : 'EST-';
    var n = Math.max(1, parseInt(num, 10) || 1);
    return cleanPrefix + String(n).padStart(4, '0');
  }

  function consumeNextEstimateNumber(state) {
    var num = Math.max(1, parseInt(state.business.nextEstimateNumber, 10) || 1);
    var formatted = formatDocNumber(state.business.estimatePrefix || 'EST-', num);
    state.business.nextEstimateNumber = num + 1;
    return formatted;
  }

  function consumeNextInvoiceNumber(state) {
    var num = Math.max(1, parseInt(state.business.nextInvoiceNumber, 10) || 1);
    var formatted = formatDocNumber(state.business.invoicePrefix || 'INV-', num);
    state.business.nextInvoiceNumber = num + 1;
    return formatted;
  }

  /**
   * Remember or update a client in the Clients list whenever an estimate is saved.
   */
  function upsertClientFromEstimate(state, estimate) {
    var name = (estimate.clientName || '').trim();
    if (!name) return;
    var phone = (estimate.clientPhone || '').trim();
    var existing = state.clients.find(function (c) {
      if (phone && c.phone && c.phone.replace(/\D/g, '') === phone.replace(/\D/g, '')) {
        return true;
      }
      return c.name.toLowerCase() === name.toLowerCase();
    });

    if (existing) {
      existing.name = name;
      if (phone) existing.phone = phone;
      if (estimate.clientAddress) existing.address = estimate.clientAddress.trim();
      if (estimate.siteLocation) existing.siteLocation = estimate.siteLocation.trim();
      existing.updatedAt = new Date().toISOString();
    } else {
      state.clients.push({
        id: uid('cli'),
        name: name,
        phone: phone,
        address: (estimate.clientAddress || '').trim(),
        siteLocation: (estimate.siteLocation || '').trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
  }

  function isBackupDue(state) {
    var hasRecords = (state.estimates && state.estimates.length > 0) || Boolean(state.business.businessName);
    if (!hasRecords) return false;
    var last = state.business && state.business.lastBackupAt;
    if (!last) return true;
    var elapsed = Date.now() - new Date(last).getTime();
    return Number.isNaN(elapsed) || elapsed >= WEEK_MS;
  }

  function exportBackupJson(state) {
    var payload = {
      app: 'GhanaAluGlassEstimate',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: state
    };
    return JSON.stringify(payload, null, 2);
  }

  function validateBackupJson(jsonText) {
    var parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { ok: false, error: 'This file is not a valid JSON backup file.' };
    }
    var inner = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!inner || typeof inner !== 'object' || (!Array.isArray(inner.estimates) && !inner.business)) {
      return { ok: false, error: 'This backup file does not contain valid Estimate app data.' };
    }
    var normalized = normalizeState(inner);
    return {
      ok: true,
      state: normalized,
      summary: {
        estimates: normalized.estimates.length,
        clients: normalized.clients.length,
        catalog: normalized.catalog.length,
        exportedAt: parsed.exportedAt || null
      }
    };
  }

  function estimateStorageBytes() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY) || '';
      return raw.length;
    } catch (e) {
      return 0;
    }
  }

  function todayIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  root.Store = {
    STORAGE_KEY: STORAGE_KEY,
    uid: uid,
    defaultBusiness: defaultBusiness,
    createEmptyState: createEmptyState,
    loadState: loadState,
    saveState: saveState,
    formatDocNumber: formatDocNumber,
    consumeNextEstimateNumber: consumeNextEstimateNumber,
    consumeNextInvoiceNumber: consumeNextInvoiceNumber,
    upsertClientFromEstimate: upsertClientFromEstimate,
    isBackupDue: isBackupDue,
    exportBackupJson: exportBackupJson,
    validateBackupJson: validateBackupJson,
    estimateStorageBytes: estimateStorageBytes,
    todayIso: todayIso
  };
})(typeof self !== 'undefined' ? self : this);
