(function () {
  'use strict';

  var state = Store.loadState();
  var currentEstimate = null;
  var activeFilterStatus = 'All';
  var printStyle = 'detailed';
  var deferredInstallPrompt = null;
  var toastTimer = null;
  var backupBannerDismissed = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return PrintDoc.esc(s); }

  function showToast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function persistState() {
    var res = Store.saveState(state);
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    updateHeader();
    updateBackupBanner();
    return true;
  }

  function updateHeader() {
    var name = (state.business && state.business.businessName) ? state.business.businessName : 'Alu & Glass Estimate';
    $('header-biz-name').textContent = name;
    $('header-sub').textContent = state.estimates.length + ' saved • Offline ready';
    var mark = $('header-logo-mark');
    if (state.business && state.business.logoDataUrl) {
      mark.innerHTML = '<img src="' + esc(state.business.logoDataUrl) + '" alt="logo" style="width:100%;height:100%;object-fit:cover;border-radius:6px;">';
    } else {
      mark.textContent = 'GH₵';
    }
  }

  function updateBackupBanner() {
    var due = !backupBannerDismissed && Store.isBackupDue(state);
    $('backup-banner').classList.toggle('hidden', !due);
    var statusEl = $('backup-status-text');
    if (statusEl) {
      var kb = Math.round(Store.estimateStorageBytes() / 1024);
      if (state.business.lastBackupAt) {
        statusEl.textContent = 'Last backup: ' + new Date(state.business.lastBackupAt).toLocaleDateString() + ' • Storage used: ~' + kb + ' KB';
      } else {
        statusEl.textContent = 'No backup exported yet • Storage used: ~' + kb + ' KB';
      }
    }
  }

  function openModal(title, bodyHtml, footHtml) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHtml;
    $('modal-foot').innerHTML = footHtml || '<button type="button" class="btn" id="modal-ok-close">Close</button>';
    $('modal-backdrop').classList.add('open');
    var okClose = $('modal-ok-close');
    if (okClose) okClose.addEventListener('click', closeModal);
  }

  function closeModal() {
    $('modal-backdrop').classList.remove('open');
    $('modal-body').innerHTML = '';
    $('modal-foot').innerHTML = '';
  }

  function confirmDialog(title, message, confirmLabel, onConfirm, danger) {
    openModal(
      title,
      '<p style="margin:0;line-height:1.5;">' + esc(message) + '</p>',
      '<button type="button" class="btn" id="dlg-cancel">Cancel</button>' +
      '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" id="dlg-ok">' + esc(confirmLabel) + '</button>'
    );
    $('dlg-cancel').addEventListener('click', closeModal);
    $('dlg-ok').addEventListener('click', function () {
      closeModal();
      onConfirm();
    });
  }

  function switchView(viewName) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    var target = $('view-' + viewName);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'estimates') renderEstimatesList();
    if (viewName === 'builder') {
      if (!currentEstimate) currentEstimate = createNewEstimateDraft();
      renderBuilder();
    }
    if (viewName === 'catalog') renderCatalogView();
    if (viewName === 'clients') renderClientsView();
    if (viewName === 'settings') renderSettingsView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function createEmptyJob(name) {
    return {
      id: Store.uid('job'),
      name: name || '',
      notes: '',
      materials: [],
      workmanship: [],
      otherCosts: []
    };
  }

  function createEmptyMaterial(preset) {
    var p = preset || {};
    return {
      id: Store.uid('mat'),
      name: p.name || '',
      spec: p.spec || '',
      qty: 1,
      unit: p.unit || 'pcs',
      pricingMode: p.pricingMode || 'piece',
      lengthMode: p.lengthMode || 'auto',
      useDimensions: Boolean(p.useDimensions),
      width: '',
      height: '',
      dimUnit: 'mm',
      wastagePercent: Number(p.defaultWastage) || 0,
      unitPricePesewas: Number(p.unitPricePesewas) || 0
    };
  }

  function createNewEstimateDraft(prefillClient) {
    var biz = state.business;
    var previewNum = Store.formatDocNumber(biz.estimatePrefix || 'EST-', biz.nextEstimateNumber || 1);
    return {
      id: Store.uid('est'),
      isNew: true,
      number: previewNum,
      invoiceNumber: '',
      status: 'Draft',
      date: Store.todayIso(),
      validityDays: Number(biz.defaultValidityDays) || 14,
      clientName: prefillClient ? prefillClient.name : '',
      clientPhone: prefillClient ? (prefillClient.phone || '') : '',
      clientAddress: prefillClient ? (prefillClient.address || '') : '',
      siteLocation: prefillClient ? (prefillClient.siteLocation || '') : '',
      jobs: [createEmptyJob('')],
      marginPercent: 0,
      contingencyPercent: 0,
      discountType: 'percent',
      discountValue: 0,
      discountAmountPesewas: 0,
      vatEnabled: false,
      vatRate: Number(biz.defaultVatRate) || 15,
      depositType: 'percent',
      depositPercent: Number(biz.defaultDepositPercent) >= 0 ? Number(biz.defaultDepositPercent) : 50,
      depositAmountPesewas: 0,
      terms: biz.defaultTerms || '',
      notes: biz.defaultNotes || '',
      payments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function cloneEstimate(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function renderEstimatesList() {
    var query = ($('search-estimates').value || '').trim().toLowerCase();
    var container = $('estimates-list');

    var filtered = state.estimates.filter(function (est) {
      if (activeFilterStatus !== 'All' && est.status !== activeFilterStatus) return false;
      if (!query) return true;
      var hay = [est.number, est.invoiceNumber, est.clientName, est.clientPhone, est.siteLocation]
        .join(' ')
        .toLowerCase();
      return hay.indexOf(query) !== -1;
    });

    filtered.sort(function (a, b) {
      return String(b.updatedAt || b.date || '').localeCompare(String(a.updatedAt || a.date || ''));
    });

    if (filtered.length === 0) {
      container.innerHTML =
        '<div class="card empty">' +
          '<div class="empty-ico">📄</div>' +
          '<p><strong>' + (state.estimates.length === 0 ? 'No estimates saved yet.' : 'No matching estimates found.') + '</strong></p>' +
          '<button type="button" class="btn btn-primary" id="btn-empty-new">+ Create First Estimate</button>' +
        '</div>';
      $('btn-empty-new').addEventListener('click', function () {
        currentEstimate = createNewEstimateDraft();
        switchView('builder');
      });
      return;
    }

    container.innerHTML = filtered.map(function (est) {
      var calc = Calc.calculateEstimate(est);
      var displayNum = (est.status === 'Invoiced' && est.invoiceNumber)
        ? esc(est.invoiceNumber) + ' <span class="text-small text-muted">(' + esc(est.number) + ')</span>'
        : esc(est.number);
      var jobsCount = (est.jobs || []).length;
      var jobsLabel = jobsCount === 1 ? '1 job' : jobsCount + ' jobs';
      var paidLine = calc.amountPaidPesewas > 0
        ? ' • Paid: ' + Money.format(calc.amountPaidPesewas) + ' • Bal: ' + Money.format(calc.balanceDuePesewas)
        : '';

      return '<div class="est-item">' +
        '<div class="est-item-top">' +
          '<div style="min-width:0;">' +
            '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:2px;">' +
              '<span class="est-num">' + displayNum + '</span>' +
              '<span class="badge badge-' + esc(est.status) + '">' + esc(est.status) + '</span>' +
            '</div>' +
            '<div class="est-client">' + esc(est.clientName || 'Unnamed Client') + '</div>' +
            '<div class="est-meta">' + esc(est.date || '') + ' • ' + jobsLabel + (est.siteLocation ? ' • ' + esc(est.siteLocation) : '') + paidLine + '</div>' +
          '</div>' +
          '<div class="est-amount">' + Money.format(calc.grandTotalPesewas) + '</div>' +
        '</div>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-sm btn-primary" data-action="open" data-id="' + esc(est.id) + '">Open / Edit</button>' +
          '<button type="button" class="btn btn-sm btn-accent" data-action="print" data-id="' + esc(est.id) + '">Print / PDF</button>' +
          '<button type="button" class="btn btn-sm" data-action="duplicate" data-id="' + esc(est.id) + '">Duplicate</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="' + esc(est.id) + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderBuilder() {
    var est = currentEstimate;
    $('builder-errors').classList.add('hidden');
    $('builder-errors').innerHTML = '';

    $('builder-heading').textContent = est.isNew ? 'New Estimate' : ('Editing ' + (est.invoiceNumber || est.number));
    $('est-status').value = est.status || 'Draft';
    $('est-number').value = est.number || '';
    $('est-invoice-number').value = est.invoiceNumber || '';
    $('invoice-number-wrap').style.display = (est.invoiceNumber || est.status === 'Invoiced') ? 'flex' : 'none';
    $('btn-convert-invoice').style.display = est.invoiceNumber ? 'none' : 'inline-flex';
    $('est-date').value = est.date || Store.todayIso();
    $('est-validity').value = est.validityDays !== undefined ? est.validityDays : 14;
    $('est-client-name').value = est.clientName || '';
    $('est-client-phone').value = est.clientPhone || '';
    $('est-client-address').value = est.clientAddress || '';
    $('est-site-location').value = est.siteLocation || '';

    $('est-margin').value = est.marginPercent ? est.marginPercent : '';
    $('est-contingency').value = est.contingencyPercent ? est.contingencyPercent : '';
    $('est-deposit-pct').value = est.depositPercent !== undefined ? est.depositPercent : 50;
    $('est-discount-type').value = est.discountType || 'percent';
    $('est-discount-val').value = est.discountType === 'amount'
      ? (est.discountAmountPesewas ? Money.toInputValue(est.discountAmountPesewas) : '')
      : (est.discountValue ? est.discountValue : '');
    $('est-vat-enabled').checked = Boolean(est.vatEnabled);
    $('est-vat-rate').value = est.vatRate !== undefined ? est.vatRate : 15;
    $('est-terms').value = est.terms || '';
    $('est-notes').value = est.notes || '';

    renderJobs();
    renderPayments();
    updateLiveTotals();
  }

  function renderJobs() {
    var container = $('jobs-container');
    var jobs = currentEstimate.jobs || [];
    if (jobs.length === 0) {
      container.innerHTML = '<div class="card empty"><p>No jobs yet. Tap <strong>+ Add Job</strong> to begin.</p></div>';
      return;
    }

    container.innerHTML = jobs.map(function (job, jIdx) {
      var matsHtml = (job.materials || []).map(function (m, mIdx) {
        return renderMaterialRowHtml(jIdx, mIdx, m);
      }).join('');

      var workHtml = (job.workmanship || []).map(function (w, wIdx) {
        return renderWorkmanshipRowHtml(jIdx, wIdx, w);
      }).join('');

      var otherHtml = (job.otherCosts || []).map(function (o, oIdx) {
        return renderOtherCostRowHtml(jIdx, oIdx, o);
      }).join('');

      return '<div class="job-card" data-job-idx="' + jIdx + '">' +
        '<div class="job-header">' +
          '<input type="text" class="job-name-input" data-jfield="name" data-jidx="' + jIdx + '" value="' + esc(job.name) + '" placeholder="Job name (e.g. Kitchen sliding window, Staircase balustrade)">' +
          '<button type="button" class="btn btn-sm" data-job-act="dup" data-jidx="' + jIdx + '">Duplicate</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-job-act="del" data-jidx="' + jIdx + '">Remove</button>' +
        '</div>' +

        '<div class="field mb-8">' +
          '<label>Job notes (optional)</label>' +
          '<input type="text" data-jfield="notes" data-jidx="' + jIdx + '" value="' + esc(job.notes || '') + '" placeholder="e.g. Bronze powder-coated frame, tinted glass">' +
        '</div>' +

        '<div class="sub-block">' +
          '<div class="sub-block-title">' +
            '<span>Materials List</span>' +
            '<div class="btn-row">' +
              '<button type="button" class="btn btn-sm btn-primary" data-job-act="add-catalog" data-jidx="' + jIdx + '">+ From Catalog</button>' +
              '<button type="button" class="btn btn-sm" data-job-act="add-custom" data-jidx="' + jIdx + '">+ Custom Material</button>' +
            '</div>' +
          '</div>' +
          (matsHtml || '<p class="text-small text-muted" style="margin:0 0 8px;">No materials added yet. Tap <strong>+ From Catalog</strong> or <strong>+ Custom Material</strong>.</p>') +
        '</div>' +

        '<div class="sub-block">' +
          '<div class="sub-block-title">' +
            '<span>Workmanship (Labour)</span>' +
            '<button type="button" class="btn btn-sm" data-job-act="add-work" data-jidx="' + jIdx + '">+ Add Labour</button>' +
          '</div>' +
          (workHtml || '<p class="text-small text-muted" style="margin:0 0 8px;">Add fabrication, installation, welding, glazing, or finishing.</p>') +
        '</div>' +

        '<div class="sub-block">' +
          '<div class="sub-block-title">' +
            '<span>Other Costs (Transport / Equipment)</span>' +
            '<button type="button" class="btn btn-sm" data-job-act="add-other" data-jidx="' + jIdx + '">+ Add Cost</button>' +
          '</div>' +
          (otherHtml || '<p class="text-small text-muted" style="margin:0 0 8px;">Optional: transport, scaffolding, equipment hire, etc.</p>') +
        '</div>' +

        '<div class="job-summary-bar" id="job-summary-' + jIdx + '">' +
          '<div>Materials <span class="val" data-jsum="mat">GH₵ 0.00</span></div>' +
          '<div>Workmanship <span class="val" data-jsum="work">GH₵ 0.00</span></div>' +
          '<div>Other Costs <span class="val" data-jsum="other">GH₵ 0.00</span></div>' +
          '<div class="total-cell">Job Total <span class="val" data-jsum="total">GH₵ 0.00</span></div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderMaterialRowHtml(jIdx, mIdx, m) {
    var showDims = Boolean(m.useDimensions || m.pricingMode === 'area' || m.pricingMode === 'length');
    var priceDisplay = m.unitPricePesewas ? Money.toInputValue(m.unitPricePesewas) : '';
    var priceLabel = m.pricingMode === 'area' ? 'Price / m² (GH₵)' : (m.pricingMode === 'length' ? 'Price / m (GH₵)' : 'Unit Price (GH₵)');

    var dimBox = '';
    if (showDims) {
      var lengthModeSelect = m.pricingMode === 'length'
        ? '<div class="field"><label>Length calc</label><select data-mfield="lengthMode" data-jidx="' + jIdx + '" data-midx="' + mIdx + '">' +
            '<option value="auto"' + ((m.lengthMode || 'auto') === 'auto' ? ' selected' : '') + '>Auto (perimeter if W &amp; H)</option>' +
            '<option value="perimeter"' + (m.lengthMode === 'perimeter' ? ' selected' : '') + '>Perimeter 2×(W+H)</option>' +
            '<option value="width"' + (m.lengthMode === 'width' ? ' selected' : '') + '>Width only</option>' +
            '<option value="height"' + (m.lengthMode === 'height' ? ' selected' : '') + '>Height only</option>' +
          '</select></div>'
        : '';

      dimBox = '<div class="dim-box">' +
        '<div class="grid-4">' +
          '<div class="field"><label>Width</label><input type="number" min="0" step="any" data-mfield="width" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.width) + '" placeholder="e.g. 1200"></div>' +
          '<div class="field"><label>Height</label><input type="number" min="0" step="any" data-mfield="height" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.height) + '" placeholder="e.g. 1500"></div>' +
          '<div class="field"><label>Dim Unit</label><select data-mfield="dimUnit" data-jidx="' + jIdx + '" data-midx="' + mIdx + '">' +
            '<option value="mm"' + (m.dimUnit === 'mm' ? ' selected' : '') + '>mm</option>' +
            '<option value="cm"' + (m.dimUnit === 'cm' ? ' selected' : '') + '>cm</option>' +
            '<option value="m"' + (m.dimUnit === 'm' ? ' selected' : '') + '>m</option>' +
            '<option value="ft"' + (m.dimUnit === 'ft' ? ' selected' : '') + '>ft</option>' +
          '</select></div>' +
          lengthModeSelect +
        '</div>' +
        '<div class="dim-summary" id="dim-sum-' + jIdx + '-' + mIdx + '"></div>' +
      '</div>';
    }

    return '<div class="mat-row">' +
      '<div class="mat-row-head">' +
        '<span class="mat-index">Material #' + (mIdx + 1) + '</span>' +
        '<span class="mat-line-total" id="mat-total-' + jIdx + '-' + mIdx + '">GH₵ 0.00</span>' +
        '<button type="button" class="btn btn-sm btn-danger" data-mat-del="1" data-jidx="' + jIdx + '" data-midx="' + mIdx + '">Remove</button>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Material Name <span class="req">*</span></label><input type="text" data-mfield="name" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.name) + '" placeholder="e.g. 10mm Tempered glass"></div>' +
        '<div class="field"><label>Size / Spec (shown on printout)</label><input type="text" data-mfield="spec" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.spec || '') + '" placeholder="e.g. Clear / Bronze / Grade 304"></div>' +
      '</div>' +
      '<div class="grid-4 mt-8">' +
        '<div class="field"><label>Qty <span class="req">*</span></label><input type="number" min="0" step="any" data-mfield="qty" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.qty) + '"></div>' +
        '<div class="field"><label>Unit</label><input type="text" data-mfield="unit" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.unit || 'pcs') + '" placeholder="pcs, panels"></div>' +
        '<div class="field"><label>Price By</label><select data-mfield="pricingMode" data-jidx="' + jIdx + '" data-midx="' + mIdx + '">' +
          '<option value="piece"' + (m.pricingMode === 'piece' ? ' selected' : '') + '>By piece</option>' +
          '<option value="area"' + (m.pricingMode === 'area' ? ' selected' : '') + '>By area (m²)</option>' +
          '<option value="length"' + (m.pricingMode === 'length' ? ' selected' : '') + '>By length (m)</option>' +
        '</select></div>' +
        '<div class="field"><label>' + priceLabel + '</label><input type="number" min="0" step="0.01" data-mfield="unitPrice" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(priceDisplay) + '" placeholder="0.00"></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;">' +
        '<label class="toggle-line"><input type="checkbox" data-mfield="useDimensions" data-jidx="' + jIdx + '" data-midx="' + mIdx + '"' + (showDims ? ' checked' : '') + '> Enter Width × Height dimensions</label>' +
        '<div class="field" style="flex-direction:row;align-items:center;gap:6px;">' +
          '<label style="white-space:nowrap;">Wastage %</label>' +
          '<input type="number" min="0" step="0.5" data-mfield="wastagePercent" data-jidx="' + jIdx + '" data-midx="' + mIdx + '" value="' + esc(m.wastagePercent || 0) + '" style="width:84px;">' +
        '</div>' +
      '</div>' +
      dimBox +
    '</div>';
  }

  function renderWorkmanshipRowHtml(jIdx, wIdx, w) {
    var rateDisplay = w.ratePesewas ? Money.toInputValue(w.ratePesewas) : '';
    var types = ['Fabrication', 'Installation', 'Welding', 'Glazing', 'Finishing', 'Other'];
    var opts = types.map(function (t) {
      return '<option value="' + t + '"' + (w.type === t ? ' selected' : '') + '>' + t + '</option>';
    }).join('');
    var qtyDisabled = w.mode === 'fixed' ? ' disabled' : '';
    var qtyPlaceholder = w.mode === 'sqm' ? 'Auto from glass m²' : (w.mode === 'day' ? 'Days' : '1');

    return '<div class="simple-row">' +
      '<div class="mat-row-head">' +
        '<span class="mat-index">Labour #' + (wIdx + 1) + '</span>' +
        '<span class="mat-line-total" id="work-total-' + jIdx + '-' + wIdx + '">GH₵ 0.00</span>' +
        '<button type="button" class="btn btn-sm btn-danger" data-work-del="1" data-jidx="' + jIdx + '" data-widx="' + wIdx + '">Remove</button>' +
      '</div>' +
      '<div class="grid-4">' +
        '<div class="field"><label>Type</label><select data-wfield="type" data-jidx="' + jIdx + '" data-widx="' + wIdx + '">' + opts + '</select></div>' +
        '<div class="field"><label>Charge By</label><select data-wfield="mode" data-jidx="' + jIdx + '" data-widx="' + wIdx + '">' +
          '<option value="fixed"' + (w.mode === 'fixed' ? ' selected' : '') + '>Fixed amount</option>' +
          '<option value="day"' + (w.mode === 'day' ? ' selected' : '') + '>Per day</option>' +
          '<option value="sqm"' + (w.mode === 'sqm' ? ' selected' : '') + '>Per m²</option>' +
        '</select></div>' +
        '<div class="field"><label>Qty (days / m²)</label><input type="number" min="0" step="any" data-wfield="qty" data-jidx="' + jIdx + '" data-widx="' + wIdx + '" value="' + esc(w.mode === 'fixed' ? 1 : (w.qty || '')) + '" placeholder="' + qtyPlaceholder + '"' + qtyDisabled + '></div>' +
        '<div class="field"><label>Rate / Amount (GH₵)</label><input type="number" min="0" step="0.01" data-wfield="rate" data-jidx="' + jIdx + '" data-widx="' + wIdx + '" value="' + esc(rateDisplay) + '" placeholder="0.00"></div>' +
      '</div>' +
      '<div class="field mt-8"><label>Description (optional)</label><input type="text" data-wfield="description" data-jidx="' + jIdx + '" data-widx="' + wIdx + '" value="' + esc(w.description || '') + '" placeholder="e.g. 2 artisans installing on 1st floor"></div>' +
    '</div>';
  }

  function renderOtherCostRowHtml(jIdx, oIdx, o) {
    var amtDisplay = o.amountPesewas ? Money.toInputValue(o.amountPesewas) : '';
    return '<div class="simple-row">' +
      '<div class="grid-3">' +
        '<div class="field"><label>Cost Label</label><input type="text" list="other-cost-presets" data-ofield="label" data-jidx="' + jIdx + '" data-oidx="' + oIdx + '" value="' + esc(o.label || '') + '" placeholder="e.g. Transport, Scaffolding hire"></div>' +
        '<div class="field"><label>Amount (GH₵)</label><input type="number" min="0" step="0.01" data-ofield="amount" data-jidx="' + jIdx + '" data-oidx="' + oIdx + '" value="' + esc(amtDisplay) + '" placeholder="0.00"></div>' +
        '<div class="field" style="justify-content:flex-end;">' +
          '<button type="button" class="btn btn-sm btn-danger" data-other-del="1" data-jidx="' + jIdx + '" data-oidx="' + oIdx + '">Remove</button>' +
        '</div>' +
      '</div>' +
      '<div class="field mt-8"><label>Notes (optional)</label><input type="text" data-ofield="notes" data-jidx="' + jIdx + '" data-oidx="' + oIdx + '" value="' + esc(o.notes || '') + '" placeholder="e.g. Delivery truck to East Legon"></div>' +
    '</div>';
  }

  function renderPayments() {
    var list = $('payments-list');
    var payments = currentEstimate.payments || [];
    if (payments.length === 0) {
      list.innerHTML = '<p class="text-small text-muted" style="margin:0;">No payments recorded yet. Use <strong>+ Record Payment</strong> when the client pays a deposit or part-payment.</p>';
      return;
    }

    list.innerHTML = payments.map(function (p, idx) {
      return '<div class="simple-row" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">' +
        '<div><strong>' + Money.format(p.amountPesewas) + '</strong> • ' + esc(p.date || '') + (p.method ? ' • ' + esc(p.method) : '') + (p.note ? '<div class="text-small text-muted">' + esc(p.note) + '</div>' : '') + '</div>' +
        '<button type="button" class="btn btn-sm btn-danger" data-pay-del="1" data-pidx="' + idx + '">Remove</button>' +
      '</div>';
    }).join('');
  }

  function updateLiveTotals() {
    if (!currentEstimate) return;
    var calc = Calc.calculateEstimate(currentEstimate);

    calc.jobs.forEach(function (job, jIdx) {
      job.materials.forEach(function (m, mIdx) {
        var lineEl = $('mat-total-' + jIdx + '-' + mIdx);
        if (lineEl) lineEl.textContent = Money.format(m.lineTotalPesewas);
        var dimEl = $('dim-sum-' + jIdx + '-' + mIdx);
        if (dimEl) {
          var parts = [];
          if (m.unitAreaSqM > 0) parts.push('Area: ' + m.unitAreaSqM + ' m² each (' + m.totalAreaSqM + ' m² total)');
          if (m.unitLengthM > 0 && m.pricingMode === 'length') parts.push('Length: ' + m.unitLengthM + ' m each (' + m.totalLengthM + ' m total)');
          if (m.wastagePercent > 0 && (m.pricingMode === 'area' || m.pricingMode === 'length')) {
            parts.push('With ' + m.wastagePercent + '% waste: ' + m.billableMeasure + ' ' + m.measureUnit);
          }
          dimEl.textContent = parts.join('  •  ');
        }
      });

      job.workmanship.forEach(function (w, wIdx) {
        var wEl = $('work-total-' + jIdx + '-' + wIdx);
        if (wEl) wEl.textContent = Money.format(w.totalPesewas);
      });

      var sumBar = $('job-summary-' + jIdx);
      if (sumBar) {
        sumBar.querySelector('[data-jsum="mat"]').textContent = Money.format(job.materialsSubtotalPesewas);
        sumBar.querySelector('[data-jsum="work"]').textContent = Money.format(job.workmanshipSubtotalPesewas);
        sumBar.querySelector('[data-jsum="other"]').textContent = Money.format(job.otherCostsSubtotalPesewas);
        sumBar.querySelector('[data-jsum="total"]').textContent = Money.format(job.jobTotalPesewas);
      }
    });

    var html = '';
    html += '<div class="tot-row"><span class="lbl">Materials Total (base cost)</span><span class="amt">' + Money.format(calc.rawMaterialsTotalPesewas) + '</span></div>';
    html += '<div class="tot-row"><span class="lbl">Workmanship Total (base cost)</span><span class="amt">' + Money.format(calc.rawWorkmanshipTotalPesewas) + '</span></div>';
    html += '<div class="tot-row"><span class="lbl">Other Costs Total (base cost)</span><span class="amt">' + Money.format(calc.rawOtherCostsTotalPesewas) + '</span></div>';

    if (calc.hiddenMarkupPesewas > 0) {
      html += '<div class="tot-row hidden-box">' +
        '<span>🔒 Owner-only hidden markup (' +
        (calc.marginPercent > 0 ? 'Margin ' + calc.marginPercent + '%: ' + Money.format(calc.marginPesewas) : '') +
        (calc.marginPercent > 0 && calc.contingencyPercent > 0 ? ' + ' : '') +
        (calc.contingencyPercent > 0 ? 'Contingency ' + calc.contingencyPercent + '%: ' + Money.format(calc.contingencyPesewas) : '') +
        ') — <em>hidden &amp; blended into printout prices</em></span>' +
        '<span class="amt">+' + Money.format(calc.hiddenMarkupPesewas) + '</span>' +
      '</div>';
    }

    html += '<div class="tot-row"><span class="lbl">Client Subtotal</span><span class="amt">' + Money.format(calc.clientSubtotalPesewas) + '</span></div>';

    if (calc.discountPesewas > 0) {
      html += '<div class="tot-row"><span class="lbl">Discount</span><span class="amt">-' + Money.format(calc.discountPesewas) + '</span></div>';
    }
    if (calc.vatEnabled) {
      html += '<div class="tot-row"><span class="lbl">VAT / Levies (' + esc(calc.vatRate) + '%)</span><span class="amt">' + Money.format(calc.vatPesewas) + '</span></div>';
    }

    html += '<div class="tot-row grand"><span>GRAND TOTAL</span><span>' + Money.format(calc.grandTotalPesewas) + '</span></div>';
    html += '<div class="tot-row"><span class="lbl">Deposit Required (' + esc(calc.depositPercent) + '%)</span><span class="amt">' + Money.format(calc.depositRequiredPesewas) + '</span></div>';
    html += '<div class="tot-row"><span class="lbl">Balance After Deposit</span><span class="amt">' + Money.format(calc.balanceAfterDepositPesewas) + '</span></div>';

    if (calc.amountPaidPesewas > 0) {
      html += '<div class="tot-row"><span class="lbl">Payments Received</span><span class="amt" style="color:var(--success);">' + Money.format(calc.amountPaidPesewas) + '</span></div>';
      html += '<div class="tot-row"><span class="lbl"><strong>Remaining Balance Due</strong></span><span class="amt" style="color:var(--danger);">' + Money.format(calc.balanceDuePesewas) + '</span></div>';
    }

    $('totals-breakdown').innerHTML = html;
    $('sticky-grand-total').textContent = Money.format(calc.grandTotalPesewas);
  }

  function showValidationErrors(errors) {
    var box = $('builder-errors');
    box.innerHTML = '<strong>Please fix these before continuing:</strong><ul>' +
      errors.map(function (e) { return '<li>' + esc(e.message) + '</li>'; }).join('') +
      '</ul>';
    box.classList.remove('hidden');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function saveCurrentEstimate(silent) {
    var check = Calc.validateEstimate(currentEstimate);
    if (!check.valid) {
      showValidationErrors(check.errors);
      return false;
    }
    $('builder-errors').classList.add('hidden');

    if (currentEstimate.isNew) {
      var expected = Store.formatDocNumber(state.business.estimatePrefix || 'EST-', state.business.nextEstimateNumber || 1);
      if (currentEstimate.number === expected) {
        Store.consumeNextEstimateNumber(state);
      }
      currentEstimate.isNew = false;
      currentEstimate.createdAt = new Date().toISOString();
    }
    currentEstimate.updatedAt = new Date().toISOString();

    var copy = cloneEstimate(currentEstimate);
    var idx = state.estimates.findIndex(function (e) { return e.id === copy.id; });
    if (idx >= 0) {
      state.estimates[idx] = copy;
    } else {
      state.estimates.push(copy);
    }

    Store.upsertClientFromEstimate(state, copy);
    if (!persistState()) return false;

    $('builder-heading').textContent = 'Editing ' + (currentEstimate.invoiceNumber || currentEstimate.number);
    if (!silent) showToast('Saved ' + (currentEstimate.invoiceNumber || currentEstimate.number));
    return true;
  }

  function openCatalogPicker(jIdx) {
    var cats = ['All'].concat(CatalogDefaults.CATEGORIES);
    var catOptions = cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    openModal(
      'Quick-Add from Catalog',
      '<div class="grid-2 mb-12">' +
        '<div class="field"><input type="search" id="pick-search" placeholder="Search glass, rollers, pipe..."></div>' +
        '<div class="field"><select id="pick-cat">' + catOptions + '</select></div>' +
      '</div>' +
      '<div id="pick-list"></div>',
      '<button type="button" class="btn" id="pick-custom">+ Custom Material Instead</button>' +
      '<button type="button" class="btn" id="pick-close">Done</button>'
    );

    function renderPickList() {
      var q = ($('pick-search').value || '').trim().toLowerCase();
      var cat = $('pick-cat').value;
      var items = state.catalog.filter(function (item) {
        if (cat !== 'All' && item.category !== cat) return false;
        if (!q) return true;
        return (item.name + ' ' + (item.spec || '') + ' ' + item.category).toLowerCase().indexOf(q) !== -1;
      });
      if (items.length === 0) {
        $('pick-list').innerHTML = '<p class="text-small text-muted">No matching materials found.</p>';
        return;
      }
      $('pick-list').innerHTML = items.map(function (item) {
        var modeText = item.pricingMode === 'area' ? '/ m²' : (item.pricingMode === 'length' ? '/ m' : '/ ' + item.unit);
        return '<button type="button" class="catalog-pick-item" data-pick-id="' + esc(item.id) + '">' +
          '<div><strong>' + esc(item.name) + '</strong><div class="text-small text-muted">' + esc(item.spec || item.category) + '</div></div>' +
          '<div style="text-align:right;white-space:nowrap;"><strong>' + Money.format(item.unitPricePesewas) + '</strong><div class="text-small text-muted">' + esc(modeText) + '</div></div>' +
        '</button>';
      }).join('');
    }

    renderPickList();
    $('pick-search').addEventListener('input', renderPickList);
    $('pick-cat').addEventListener('change', renderPickList);
    $('pick-close').addEventListener('click', closeModal);
    $('pick-custom').addEventListener('click', function () {
      currentEstimate.jobs[jIdx].materials.push(createEmptyMaterial());
      closeModal();
      renderJobs();
      updateLiveTotals();
    });
    $('pick-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick-id]');
      if (!btn) return;
      var item = state.catalog.find(function (c) { return c.id === btn.dataset.pickId; });
      if (!item) return;
      currentEstimate.jobs[jIdx].materials.push(createEmptyMaterial(item));
      renderJobs();
      updateLiveTotals();
      showToast('Added: ' + item.name);
    });
  }

  function openShoppingListModal() {
    var result = Calc.buildShoppingList(currentEstimate);
    if (result.items.length === 0) {
      openModal('Materials Shopping List', '<p class="text-muted">Add materials to your jobs first to build a shopping list.</p>');
      return;
    }

    var rows = result.items.map(function (item) {
      var buyQty = (item.pricingMode === 'area' || item.pricingMode === 'length')
        ? item.totalBillableMeasure + ' ' + esc(item.measureUnit) + ' (' + item.totalQty + ' ' + esc(item.unit) + ')'
        : item.totalBillableMeasure + ' ' + esc(item.unit);
      var dimsHtml = item.dimensions.length
        ? '<div class="text-small text-muted">' + esc(item.dimensions.join(', ')) + '</div>'
        : '';
      return '<tr>' +
        '<td><strong>' + esc(item.name) + '</strong>' + (item.spec ? '<div class="text-small text-muted">' + esc(item.spec) + '</div>' : '') + dimsHtml + '</td>' +
        '<td>' + esc(item.jobs.join(', ')) + '</td>' +
        '<td class="num"><strong>' + buyQty + '</strong></td>' +
        '<td class="num">' + Money.format(item.totalCostPesewas) + '</td>' +
      '</tr>';
    }).join('');

    openModal(
      'Materials Shopping List — ' + (currentEstimate.number || ''),
      '<p class="text-small text-muted mb-8">Totals include cutting wastage % and are summed across all jobs in this estimate.</p>' +
      '<div class="table-wrap"><table class="data-table">' +
        '<thead><tr><th>Material &amp; Sizes</th><th>Used In</th><th class="num">Qty to Buy</th><th class="num">Est. Cost</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '<tfoot><tr><th colspan="3" class="num">Total Materials Cost</th><th class="num">' + Money.format(result.totalMaterialsCostPesewas) + '</th></tr></tfoot>' +
      '</table></div>',
      '<button type="button" class="btn btn-primary" id="shop-copy">Copy List</button>' +
      '<button type="button" class="btn" id="shop-close">Close</button>'
    );

    $('shop-close').addEventListener('click', closeModal);
    $('shop-copy').addEventListener('click', function () {
      var text = 'Shopping List — ' + (currentEstimate.number || '') + '\n' +
        result.items.map(function (i) {
          var q = (i.pricingMode === 'area' || i.pricingMode === 'length')
            ? i.totalBillableMeasure + ' ' + i.measureUnit
            : i.totalBillableMeasure + ' ' + i.unit;
          return '- ' + i.name + (i.spec ? ' (' + i.spec + ')' : '') + ': ' + q + ' [' + Money.format(i.totalCostPesewas) + ']';
        }).join('\n') +
        '\nTotal: ' + Money.format(result.totalMaterialsCostPesewas);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { showToast('Shopping list copied!'); });
      } else {
        showToast('Long-press the table to copy.');
      }
    });
  }

  function openAddPaymentModal() {
    var calc = Calc.calculateEstimate(currentEstimate);
    var defaultAmt = calc.amountPaidPesewas === 0 && calc.depositRequiredPesewas > 0
      ? Money.toInputValue(calc.depositRequiredPesewas)
      : (calc.balanceDuePesewas > 0 ? Money.toInputValue(calc.balanceDuePesewas) : '');

    openModal(
      'Record Payment',
      '<div class="grid">' +
        '<div class="field"><label>Amount Received (GH₵) <span class="req">*</span></label><input type="number" id="pay-amount" min="0.01" step="0.01" value="' + esc(defaultAmt) + '"></div>' +
        '<div class="field"><label>Date</label><input type="date" id="pay-date" value="' + Store.todayIso() + '"></div>' +
        '<div class="field"><label>Method</label><select id="pay-method"><option value="Mobile Money">Mobile Money (MoMo)</option><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="Cheque">Cheque</option></select></div>' +
        '<div class="field"><label>Note (optional)</label><input type="text" id="pay-note" placeholder="e.g. 50% deposit, MoMo ref..."></div>' +
      '</div>',
      '<button type="button" class="btn" id="pay-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="pay-save">Add Payment</button>'
    );

    $('pay-cancel').addEventListener('click', closeModal);
    $('pay-save').addEventListener('click', function () {
      var pesewas = Money.parseToPesewas($('pay-amount').value);
      if (!pesewas || pesewas <= 0) {
        showToast('Enter a valid amount greater than 0.');
        return;
      }
      currentEstimate.payments.push({
        id: Store.uid('pay'),
        amountPesewas: pesewas,
        date: $('pay-date').value || Store.todayIso(),
        method: $('pay-method').value,
        note: $('pay-note').value.trim()
      });
      closeModal();
      renderPayments();
      updateLiveTotals();
      showToast('Payment added — remember to Save.');
    });
  }

  function openClientPickerModal() {
    if (state.clients.length === 0) {
      openModal('Saved Clients', '<p class="text-muted">No saved clients yet. Clients are saved automatically when you save an estimate.</p>');
      return;
    }
    var listHtml = state.clients.map(function (c) {
      return '<button type="button" class="catalog-pick-item" data-cpick-id="' + esc(c.id) + '">' +
        '<div><strong>' + esc(c.name) + '</strong><div class="text-small text-muted">' + esc(c.phone || '') + (c.siteLocation ? ' • ' + esc(c.siteLocation) : '') + '</div></div>' +
        '<span class="btn btn-sm">Use</span>' +
      '</button>';
    }).join('');
    openModal('Choose Saved Client', listHtml);
    $('modal-body').addEventListener('click', function handler(e) {
      var btn = e.target.closest('[data-cpick-id]');
      if (!btn) return;
      var c = state.clients.find(function (x) { return x.id === btn.dataset.cpickId; });
      if (!c) return;
      currentEstimate.clientName = c.name;
      currentEstimate.clientPhone = c.phone || '';
      currentEstimate.clientAddress = c.address || '';
      currentEstimate.siteLocation = c.siteLocation || '';
      $('modal-body').removeEventListener('click', handler);
      closeModal();
      renderBuilder();
    });
  }

  function renderCatalogView() {
    var catFilter = $('catalog-cat-filter');
    if (catFilter.options.length === 0) {
      ['All'].concat(CatalogDefaults.CATEGORIES).forEach(function (c) {
        var opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        catFilter.appendChild(opt);
      });
    }
    var q = ($('catalog-search').value || '').trim().toLowerCase();
    var selectedCat = catFilter.value || 'All';

    var items = state.catalog.filter(function (item) {
      if (selectedCat !== 'All' && item.category !== selectedCat) return false;
      if (!q) return true;
      return (item.name + ' ' + (item.spec || '') + ' ' + item.category).toLowerCase().indexOf(q) !== -1;
    });

    var tbody = $('catalog-tbody');
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No materials found.</td></tr>';
      return;
    }

    tbody.innerHTML = items.map(function (item) {
      var pricing = item.pricingMode === 'area' ? 'Area (m²)' : (item.pricingMode === 'length' ? 'Length (m)' : 'Piece (' + esc(item.unit) + ')');
      return '<tr>' +
        '<td><strong>' + esc(item.name) + '</strong>' + (item.spec ? '<div class="text-small text-muted">' + esc(item.spec) + '</div>' : '') + '</td>' +
        '<td>' + esc(item.category) + '</td>' +
        '<td>' + pricing + '</td>' +
        '<td class="num">' + Money.format(item.unitPricePesewas) + '</td>' +
        '<td class="num">' + esc(item.defaultWastage || 0) + '%</td>' +
        '<td><div class="btn-row">' +
          '<button type="button" class="btn btn-sm" data-cat-edit="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-cat-del="' + esc(item.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function openCatalogEditorModal(existingItem) {
    var item = existingItem || {
      id: '',
      category: CatalogDefaults.CATEGORIES[0],
      name: '',
      spec: '',
      unit: 'pcs',
      pricingMode: 'piece',
      lengthMode: 'auto',
      useDimensions: false,
      defaultWastage: 0,
      unitPricePesewas: 0
    };
    var catOpts = CatalogDefaults.CATEGORIES.map(function (c) {
      return '<option value="' + esc(c) + '"' + (item.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');

    openModal(
      existingItem ? 'Edit Catalog Material' : 'Add Catalog Material',
      '<div class="grid-2">' +
        '<div class="field"><label>Material Name <span class="req">*</span></label><input type="text" id="ce-name" value="' + esc(item.name) + '"></div>' +
        '<div class="field"><label>Category</label><select id="ce-cat">' + catOpts + '</select></div>' +
        '<div class="field"><label>Size / Spec</label><input type="text" id="ce-spec" value="' + esc(item.spec || '') + '"></div>' +
        '<div class="field"><label>Unit</label><input type="text" id="ce-unit" value="' + esc(item.unit || 'pcs') + '" placeholder="pcs, panels, lengths, tubes"></div>' +
        '<div class="field"><label>Price By</label><select id="ce-mode">' +
          '<option value="piece"' + (item.pricingMode === 'piece' ? ' selected' : '') + '>By piece</option>' +
          '<option value="area"' + (item.pricingMode === 'area' ? ' selected' : '') + '>By area (m²)</option>' +
          '<option value="length"' + (item.pricingMode === 'length' ? ' selected' : '') + '>By length (m)</option>' +
        '</select></div>' +
        '<div class="field"><label>Default Price (GH₵)</label><input type="number" id="ce-price" min="0" step="0.01" value="' + esc(item.unitPricePesewas ? Money.toInputValue(item.unitPricePesewas) : '') + '" placeholder="0.00"></div>' +
        '<div class="field"><label>Default Wastage %</label><input type="number" id="ce-waste" min="0" step="0.5" value="' + esc(item.defaultWastage || 0) + '"></div>' +
      '</div>',
      '<button type="button" class="btn" id="ce-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="ce-save">Save Material</button>'
    );

    $('ce-cancel').addEventListener('click', closeModal);
    $('ce-save').addEventListener('click', function () {
      var name = $('ce-name').value.trim();
      if (!name) {
        showToast('Material name is required.');
        return;
      }
      var rawPrice = $('ce-price').value.trim();
      var pesewas = rawPrice === '' ? 0 : Money.parseToPesewas(rawPrice);
      if (pesewas === null || pesewas < 0) {
        showToast('Price cannot be negative.');
        return;
      }
      var waste = Number($('ce-waste').value) || 0;
      if (waste < 0) {
        showToast('Wastage % cannot be negative.');
        return;
      }
      var mode = $('ce-mode').value;
      var updated = {
        id: existingItem ? existingItem.id : Store.uid('cat'),
        category: $('ce-cat').value,
        name: name,
        spec: $('ce-spec').value.trim(),
        unit: $('ce-unit').value.trim() || 'pcs',
        pricingMode: mode,
        lengthMode: mode === 'length' ? (item.lengthMode || 'auto') : 'auto',
        useDimensions: mode === 'area' || mode === 'length',
        defaultWastage: waste,
        unitPricePesewas: pesewas
      };
      if (existingItem) {
        var idx = state.catalog.findIndex(function (c) { return c.id === existingItem.id; });
        if (idx >= 0) state.catalog[idx] = updated;
      } else {
        state.catalog.unshift(updated);
      }
      persistState();
      closeModal();
      renderCatalogView();
      showToast('Material saved to catalog.');
    });
  }

  function renderClientsView() {
    var q = ($('client-search').value || '').trim().toLowerCase();
    var items = state.clients.filter(function (c) {
      if (!q) return true;
      return (c.name + ' ' + (c.phone || '') + ' ' + (c.address || '') + ' ' + (c.siteLocation || '')).toLowerCase().indexOf(q) !== -1;
    });
    var tbody = $('clients-tbody');
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">No saved clients yet.</td></tr>';
      return;
    }

    tbody.innerHTML = items.map(function (c) {
      var count = state.estimates.filter(function (e) {
        return (e.clientName || '').toLowerCase() === (c.name || '').toLowerCase();
      }).length;
      return '<tr>' +
        '<td><strong>' + esc(c.name) + '</strong></td>' +
        '<td>' + esc(c.phone || '-') + '</td>' +
        '<td>' + esc(c.address || '') + (c.siteLocation ? '<div class="text-small text-muted">Site: ' + esc(c.siteLocation) + '</div>' : '') + '</td>' +
        '<td class="num">' + count + '</td>' +
        '<td><div class="btn-row">' +
          '<button type="button" class="btn btn-sm btn-primary" data-cli-new="' + esc(c.id) + '">+ Estimate</button>' +
          '<button type="button" class="btn btn-sm" data-cli-edit="' + esc(c.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-cli-del="' + esc(c.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function openClientEditorModal(existingClient) {
    var c = existingClient || { name: '', phone: '', address: '', siteLocation: '' };
    openModal(
      existingClient ? 'Edit Client' : 'Add Client',
      '<div class="grid">' +
        '<div class="field"><label>Client Name <span class="req">*</span></label><input type="text" id="cl-name" value="' + esc(c.name) + '"></div>' +
        '<div class="field"><label>Phone / WhatsApp</label><input type="tel" id="cl-phone" value="' + esc(c.phone || '') + '"></div>' +
        '<div class="field"><label>Address</label><input type="text" id="cl-addr" value="' + esc(c.address || '') + '"></div>' +
        '<div class="field"><label>Default Site Location</label><input type="text" id="cl-site" value="' + esc(c.siteLocation || '') + '"></div>' +
      '</div>',
      '<button type="button" class="btn" id="cl-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="cl-save">Save Client</button>'
    );
    $('cl-cancel').addEventListener('click', closeModal);
    $('cl-save').addEventListener('click', function () {
      var name = $('cl-name').value.trim();
      if (!name) {
        showToast('Client name is required.');
        return;
      }
      if (existingClient) {
        existingClient.name = name;
        existingClient.phone = $('cl-phone').value.trim();
        existingClient.address = $('cl-addr').value.trim();
        existingClient.siteLocation = $('cl-site').value.trim();
        existingClient.updatedAt = new Date().toISOString();
      } else {
        state.clients.push({
          id: Store.uid('cli'),
          name: name,
          phone: $('cl-phone').value.trim(),
          address: $('cl-addr').value.trim(),
          siteLocation: $('cl-site').value.trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
      persistState();
      closeModal();
      renderClientsView();
      showToast('Client saved.');
    });
  }

  function renderSettingsView() {
    var b = state.business;
    $('biz-name').value = b.businessName || '';
    $('biz-owner').value = b.ownerName || '';
    $('biz-phone').value = b.phone || '';
    $('biz-whatsapp').value = b.whatsapp || '';
    $('biz-email').value = b.email || '';
    $('biz-address').value = b.address || '';
    $('biz-payment').value = b.paymentDetails || '';
    $('biz-terms').value = b.defaultTerms || '';
    $('biz-notes').value = b.defaultNotes || '';
    $('biz-est-prefix').value = b.estimatePrefix || 'EST-';
    $('biz-next-est').value = b.nextEstimateNumber || 1;
    $('biz-inv-prefix').value = b.invoicePrefix || 'INV-';
    $('biz-next-inv').value = b.nextInvoiceNumber || 1;
    $('biz-default-validity').value = b.defaultValidityDays !== undefined ? b.defaultValidityDays : 14;
    $('biz-default-deposit').value = b.defaultDepositPercent !== undefined ? b.defaultDepositPercent : 50;
    $('biz-default-vat').value = b.defaultVatRate !== undefined ? b.defaultVatRate : 15;

    if (b.logoDataUrl) {
      $('biz-logo-preview').innerHTML = '<img src="' + esc(b.logoDataUrl) + '" alt="Business logo">';
      $('btn-remove-logo').style.display = 'inline-flex';
    } else {
      $('biz-logo-preview').innerHTML = '<span class="text-small text-muted">No logo uploaded yet</span>';
      $('btn-remove-logo').style.display = 'none';
    }

    if (b.signatureDataUrl) {
      $('biz-sig-preview').innerHTML = '<img src="' + esc(b.signatureDataUrl) + '" alt="Signature">';
      $('btn-remove-sig').style.display = 'inline-flex';
    } else {
      $('biz-sig-preview').innerHTML = '<span class="text-small text-muted">No signature uploaded yet</span>';
      $('btn-remove-sig').style.display = 'none';
    }
    updateBackupBanner();
  }

  function compressImageFile(file, maxWidth, maxHeight, callback) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var w = img.width;
        var h = img.height;
        var ratio = Math.min(1, maxWidth / w, maxHeight / h);
        var cw = Math.max(1, Math.round(w * ratio));
        var ch = Math.max(1, Math.round(h * ratio));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        callback(canvas.toDataURL('image/png'));
      };
      img.onerror = function () { showToast('Could not read that image file.'); };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function exportBackup() {
    var json = Store.exportBackupJson(state);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'estimate-backup-' + Store.todayIso() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    state.business.lastBackupAt = new Date().toISOString();
    persistState();
    showToast('Backup file exported!');
  }

  function openPrintPreview() {
    if (!saveCurrentEstimate(true)) return;
    renderPrintPreview();
    switchView('print');
  }

  function renderPrintPreview() {
    var calc = Calc.calculateEstimate(currentEstimate);
    $('print-preview-area').innerHTML = PrintDoc.renderDocument(currentEstimate, state.business, calc, printStyle);
    document.querySelectorAll('#print-style-toggle .pill').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.style === printStyle);
    });
  }

  function shareOnWhatsApp() {
    if (!saveCurrentEstimate(true)) return;
    var calc = Calc.calculateEstimate(currentEstimate);
    var url = PrintDoc.buildWhatsAppUrl(currentEstimate, state.business, calc);
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Opening WhatsApp — attach your saved PDF!');
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { switchView(btn.dataset.view); });
    });

    $('btn-header-new').addEventListener('click', function () {
      currentEstimate = createNewEstimateDraft();
      switchView('builder');
    });
    $('btn-new-estimate').addEventListener('click', function () {
      currentEstimate = createNewEstimateDraft();
      switchView('builder');
    });

    $('btn-banner-backup').addEventListener('click', exportBackup);
    $('btn-banner-dismiss').addEventListener('click', function () {
      backupBannerDismissed = true;
      updateBackupBanner();
    });

    $('modal-close').addEventListener('click', closeModal);
    $('modal-backdrop').addEventListener('click', function (e) {
      if (e.target === $('modal-backdrop')) closeModal();
    });

    $('search-estimates').addEventListener('input', renderEstimatesList);
    $('status-filters').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill');
      if (!btn) return;
      activeFilterStatus = btn.dataset.status;
      document.querySelectorAll('#status-filters .pill').forEach(function (p) {
        p.classList.toggle('active', p === btn);
      });
      renderEstimatesList();
    });

    $('estimates-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var id = btn.dataset.id;
      var est = state.estimates.find(function (x) { return x.id === id; });
      if (!est) return;
      var act = btn.dataset.action;

      if (act === 'open') {
        currentEstimate = cloneEstimate(est);
        currentEstimate.isNew = false;
        switchView('builder');
      } else if (act === 'print') {
        currentEstimate = cloneEstimate(est);
        currentEstimate.isNew = false;
        renderPrintPreview();
        switchView('print');
      } else if (act === 'duplicate') {
        var dup = cloneEstimate(est);
        dup.id = Store.uid('est');
        dup.isNew = false;
        dup.number = Store.consumeNextEstimateNumber(state);
        dup.invoiceNumber = '';
        dup.status = 'Draft';
        dup.date = Store.todayIso();
        dup.payments = [];
        dup.createdAt = new Date().toISOString();
        dup.updatedAt = new Date().toISOString();
        state.estimates.push(dup);
        persistState();
        renderEstimatesList();
        showToast('Duplicated as ' + dup.number);
      } else if (act === 'delete') {
        confirmDialog(
          'Delete Estimate?',
          'Are you sure you want to permanently delete ' + (est.invoiceNumber || est.number) + ' for ' + (est.clientName || 'this client') + '?',
          'Yes, Delete',
          function () {
            state.estimates = state.estimates.filter(function (x) { return x.id !== id; });
            if (currentEstimate && currentEstimate.id === id) currentEstimate = null;
            persistState();
            renderEstimatesList();
            showToast('Estimate deleted.');
          },
          true
        );
      }
    });

    $('est-status').addEventListener('change', function () {
      currentEstimate.status = this.value;
      $('invoice-number-wrap').style.display = (currentEstimate.invoiceNumber || this.value === 'Invoiced') ? 'flex' : 'none';
    });
    $('est-number').addEventListener('input', function () { currentEstimate.number = this.value; });
    $('est-invoice-number').addEventListener('input', function () { currentEstimate.invoiceNumber = this.value; });
    $('est-date').addEventListener('change', function () { currentEstimate.date = this.value; });
    $('est-validity').addEventListener('input', function () { currentEstimate.validityDays = Number(this.value) || 0; });
    $('est-client-name').addEventListener('input', function () { currentEstimate.clientName = this.value; });
    $('est-client-phone').addEventListener('input', function () { currentEstimate.clientPhone = this.value; });
    $('est-client-address').addEventListener('input', function () { currentEstimate.clientAddress = this.value; });
    $('est-site-location').addEventListener('input', function () { currentEstimate.siteLocation = this.value; });
    $('btn-pick-client').addEventListener('click', openClientPickerModal);
    $('btn-shopping-list').addEventListener('click', openShoppingListModal);

    $('btn-convert-invoice').addEventListener('click', function () {
      if (!saveCurrentEstimate(true)) return;
      var previewInv = Store.formatDocNumber(state.business.invoicePrefix || 'INV-', state.business.nextInvoiceNumber || 1);
      confirmDialog(
        'Convert to Invoice?',
        'This will keep all jobs and items and assign invoice number ' + previewInv + '. You can then record deposits and part-payments.',
        'Convert to Invoice',
        function () {
          currentEstimate.invoiceNumber = Store.consumeNextInvoiceNumber(state);
          currentEstimate.status = 'Invoiced';
          saveCurrentEstimate(true);
          renderBuilder();
          showToast('Converted to ' + currentEstimate.invoiceNumber);
        },
        false
      );
    });

    function addJob() {
      currentEstimate.jobs.push(createEmptyJob(''));
      renderJobs();
      updateLiveTotals();
      var cards = document.querySelectorAll('.job-card');
      if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    $('btn-add-job').addEventListener('click', addJob);
    $('btn-add-job-bottom').addEventListener('click', addJob);

    $('jobs-container').addEventListener('click', function (e) {
      var actBtn = e.target.closest('[data-job-act]');
      if (actBtn) {
        var jIdx = Number(actBtn.dataset.jidx);
        var act = actBtn.dataset.jobAct;
        if (act === 'dup') {
          var copy = cloneEstimate(currentEstimate.jobs[jIdx]);
          copy.id = Store.uid('job');
          copy.name = (copy.name || 'Job') + ' (Copy)';
          currentEstimate.jobs.splice(jIdx + 1, 0, copy);
          renderJobs();
          updateLiveTotals();
        } else if (act === 'del') {
          confirmDialog(
            'Remove Job?',
            'Remove "' + (currentEstimate.jobs[jIdx].name || 'this job') + '" and all its items?',
            'Remove Job',
            function () {
              currentEstimate.jobs.splice(jIdx, 1);
              renderJobs();
              updateLiveTotals();
            },
            true
          );
        } else if (act === 'add-catalog') {
          openCatalogPicker(jIdx);
        } else if (act === 'add-custom') {
          currentEstimate.jobs[jIdx].materials.push(createEmptyMaterial());
          renderJobs();
          updateLiveTotals();
        } else if (act === 'add-work') {
          currentEstimate.jobs[jIdx].workmanship.push({
            id: Store.uid('wrk'),
            type: 'Installation',
            description: '',
            mode: 'fixed',
            qty: 1,
            ratePesewas: 0
          });
          renderJobs();
          updateLiveTotals();
        } else if (act === 'add-other') {
          currentEstimate.jobs[jIdx].otherCosts.push({
            id: Store.uid('oth'),
            label: 'Transport',
            notes: '',
            amountPesewas: 0
          });
          renderJobs();
          updateLiveTotals();
        }
        return;
      }

      var matDel = e.target.closest('[data-mat-del]');
      if (matDel) {
        currentEstimate.jobs[Number(matDel.dataset.jidx)].materials.splice(Number(matDel.dataset.midx), 1);
        renderJobs();
        updateLiveTotals();
        return;
      }

      var workDel = e.target.closest('[data-work-del]');
      if (workDel) {
        currentEstimate.jobs[Number(workDel.dataset.jidx)].workmanship.splice(Number(workDel.dataset.widx), 1);
        renderJobs();
        updateLiveTotals();
        return;
      }

      var otherDel = e.target.closest('[data-other-del]');
      if (otherDel) {
        currentEstimate.jobs[Number(otherDel.dataset.jidx)].otherCosts.splice(Number(otherDel.dataset.oidx), 1);
        renderJobs();
        updateLiveTotals();
      }
    });

    $('jobs-container').addEventListener('input', handleJobFieldChange);
    $('jobs-container').addEventListener('change', handleJobFieldChange);

    function handleJobFieldChange(e) {
      var el = e.target;
      var jIdx = Number(el.dataset.jidx);
      if (Number.isNaN(jIdx) || !currentEstimate.jobs[jIdx]) return;
      var job = currentEstimate.jobs[jIdx];

      if (el.dataset.jfield) {
        job[el.dataset.jfield] = el.value;
        return;
      }

      if (el.dataset.mfield) {
        var m = job.materials[Number(el.dataset.midx)];
        if (!m) return;
        var f = el.dataset.mfield;
        if (f === 'useDimensions') {
          m.useDimensions = el.checked;
          if (!el.checked && (m.pricingMode === 'area' || m.pricingMode === 'length')) {
            m.pricingMode = 'piece';
          }
          renderJobs();
        } else if (f === 'pricingMode') {
          m.pricingMode = el.value;
          if (el.value === 'area' || el.value === 'length') {
            m.useDimensions = true;
          }
          renderJobs();
        } else if (f === 'unitPrice') {
          var rawP = el.value.trim();
          var p = Money.parseToPesewas(rawP);
          if (rawP !== '' && p === null) {
            showToast('Amount is invalid or too large.');
            m.unitPricePesewas = 0;
          } else {
            m.unitPricePesewas = p === null ? 0 : p;
          }
        } else if (f === 'qty' || f === 'wastagePercent' || f === 'width' || f === 'height') {
          m[f] = el.value === '' ? '' : Number(el.value);
        } else {
          m[f] = el.value;
        }
        updateLiveTotals();
        return;
      }

      if (el.dataset.wfield) {
        var w = job.workmanship[Number(el.dataset.widx)];
        if (!w) return;
        var wf = el.dataset.wfield;
        if (wf === 'mode') {
          w.mode = el.value;
          if (el.value === 'fixed') w.qty = 1;
          else if (el.value === 'day' && (!w.qty || w.qty <= 0)) w.qty = 1;
          else if (el.value === 'sqm') w.qty = 0;
          renderJobs();
        } else if (wf === 'rate') {
          var rawRp = el.value.trim();
          var rp = Money.parseToPesewas(rawRp);
          if (rawRp !== '' && rp === null) {
            showToast('Rate is invalid or too large.');
            w.ratePesewas = 0;
          } else {
            w.ratePesewas = rp === null ? 0 : rp;
          }
        } else if (wf === 'qty') {
          w.qty = el.value === '' ? 0 : Number(el.value);
        } else {
          w[wf] = el.value;
        }
        updateLiveTotals();
        return;
      }

      if (el.dataset.ofield) {
        var o = job.otherCosts[Number(el.dataset.oidx)];
        if (!o) return;
        if (el.dataset.ofield === 'amount') {
          var rawOp = el.value.trim();
          var op = Money.parseToPesewas(rawOp);
          if (rawOp !== '' && op === null) {
            showToast('Amount is invalid or too large.');
            o.amountPesewas = 0;
          } else {
            o.amountPesewas = op === null ? 0 : op;
          }
        } else {
          o[el.dataset.ofield] = el.value;
        }
        updateLiveTotals();
      }
    }

    $('est-margin').addEventListener('input', function () {
      currentEstimate.marginPercent = this.value === '' ? 0 : Number(this.value);
      updateLiveTotals();
    });
    $('est-contingency').addEventListener('input', function () {
      currentEstimate.contingencyPercent = this.value === '' ? 0 : Number(this.value);
      updateLiveTotals();
    });
    $('est-deposit-pct').addEventListener('input', function () {
      currentEstimate.depositPercent = this.value === '' ? 0 : Number(this.value);
      updateLiveTotals();
    });
    $('est-discount-type').addEventListener('change', function () {
      currentEstimate.discountType = this.value;
      $('est-discount-val').value = '';
      currentEstimate.discountValue = 0;
      currentEstimate.discountAmountPesewas = 0;
      updateLiveTotals();
    });
    $('est-discount-val').addEventListener('input', function () {
      if (currentEstimate.discountType === 'amount') {
        var rawDp = this.value.trim();
        var dp = Money.parseToPesewas(rawDp);
        if (rawDp !== '' && dp === null) {
          showToast('Discount amount is invalid or too large.');
          currentEstimate.discountAmountPesewas = 0;
        } else {
          currentEstimate.discountAmountPesewas = dp === null ? 0 : dp;
        }
      } else {
        currentEstimate.discountValue = this.value === '' ? 0 : Number(this.value);
      }
      updateLiveTotals();
    });
    $('est-vat-enabled').addEventListener('change', function () {
      currentEstimate.vatEnabled = this.checked;
      updateLiveTotals();
    });
    $('est-vat-rate').addEventListener('input', function () {
      currentEstimate.vatRate = this.value === '' ? 0 : Number(this.value);
      updateLiveTotals();
    });
    $('est-terms').addEventListener('input', function () { currentEstimate.terms = this.value; });
    $('est-notes').addEventListener('input', function () { currentEstimate.notes = this.value; });

    $('btn-add-payment').addEventListener('click', openAddPaymentModal);
    $('payments-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pay-del]');
      if (!btn) return;
      var pidx = Number(btn.dataset.pidx);
      confirmDialog('Remove Payment?', 'Remove this recorded payment entry?', 'Remove', function () {
        currentEstimate.payments.splice(pidx, 1);
        renderPayments();
        updateLiveTotals();
      }, true);
    });

    $('btn-save-est').addEventListener('click', function () { saveCurrentEstimate(false); });
    $('btn-preview-est').addEventListener('click', openPrintPreview);
    $('btn-whatsapp-est').addEventListener('click', shareOnWhatsApp);

    $('btn-add-catalog-item').addEventListener('click', function () { openCatalogEditorModal(null); });
    $('catalog-search').addEventListener('input', renderCatalogView);
    $('catalog-cat-filter').addEventListener('change', renderCatalogView);
    $('catalog-tbody').addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-cat-edit]');
      if (editBtn) {
        var it = state.catalog.find(function (x) { return x.id === editBtn.dataset.catEdit; });
        if (it) openCatalogEditorModal(it);
        return;
      }
      var delBtn = e.target.closest('[data-cat-del]');
      if (delBtn) {
        var target = state.catalog.find(function (x) { return x.id === delBtn.dataset.catDel; });
        if (!target) return;
        confirmDialog('Delete Catalog Material?', 'Delete "' + target.name + '" from your catalog?', 'Delete', function () {
          state.catalog = state.catalog.filter(function (x) { return x.id !== target.id; });
          persistState();
          renderCatalogView();
        }, true);
      }
    });

    $('btn-add-client').addEventListener('click', function () { openClientEditorModal(null); });
    $('client-search').addEventListener('input', renderClientsView);
    $('clients-tbody').addEventListener('click', function (e) {
      var newBtn = e.target.closest('[data-cli-new]');
      if (newBtn) {
        var cli = state.clients.find(function (x) { return x.id === newBtn.dataset.cliNew; });
        currentEstimate = createNewEstimateDraft(cli);
        switchView('builder');
        return;
      }
      var editBtn = e.target.closest('[data-cli-edit]');
      if (editBtn) {
        var ce = state.clients.find(function (x) { return x.id === editBtn.dataset.cliEdit; });
        if (ce) openClientEditorModal(ce);
        return;
      }
      var delBtn = e.target.closest('[data-cli-del]');
      if (delBtn) {
        var cd = state.clients.find(function (x) { return x.id === delBtn.dataset.cliDel; });
        if (!cd) return;
        confirmDialog('Delete Client?', 'Remove "' + cd.name + '" from your saved clients list? (Past estimates will NOT be deleted.)', 'Delete', function () {
          state.clients = state.clients.filter(function (x) { return x.id !== cd.id; });
          persistState();
          renderClientsView();
        }, true);
      }
    });

    $('biz-logo-input').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      compressImageFile(file, 360, 200, function (dataUrl) {
        state.business.logoDataUrl = dataUrl;
        persistState();
        renderSettingsView();
        showToast('Logo uploaded!');
      });
    });
    $('btn-remove-logo').addEventListener('click', function () {
      confirmDialog('Remove Logo?', 'Remove your saved business logo?', 'Remove', function () {
        state.business.logoDataUrl = '';
        persistState();
        renderSettingsView();
      }, true);
    });
    $('biz-sig-input').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      compressImageFile(file, 420, 160, function (dataUrl) {
        state.business.signatureDataUrl = dataUrl;
        persistState();
        renderSettingsView();
        showToast('Signature uploaded!');
      });
    });
    $('btn-remove-sig').addEventListener('click', function () {
      confirmDialog('Remove Signature?', 'Remove your saved signature image?', 'Remove', function () {
        state.business.signatureDataUrl = '';
        persistState();
        renderSettingsView();
      }, true);
    });
    $('btn-save-settings').addEventListener('click', function () {
      var nextEst = Math.max(1, parseInt($('biz-next-est').value, 10) || 1);
      var nextInv = Math.max(1, parseInt($('biz-next-inv').value, 10) || 1);
      state.business.businessName = $('biz-name').value.trim();
      state.business.ownerName = $('biz-owner').value.trim();
      state.business.phone = $('biz-phone').value.trim();
      state.business.whatsapp = $('biz-whatsapp').value.trim();
      state.business.email = $('biz-email').value.trim();
      state.business.address = $('biz-address').value.trim();
      state.business.paymentDetails = $('biz-payment').value;
      state.business.defaultTerms = $('biz-terms').value;
      state.business.defaultNotes = $('biz-notes').value;
      state.business.estimatePrefix = $('biz-est-prefix').value || 'EST-';
      state.business.nextEstimateNumber = nextEst;
      state.business.invoicePrefix = $('biz-inv-prefix').value || 'INV-';
      state.business.nextInvoiceNumber = nextInv;
      state.business.defaultValidityDays = Math.max(0, Number($('biz-default-validity').value) || 0);
      state.business.defaultDepositPercent = Math.min(100, Math.max(0, Number($('biz-default-deposit').value) || 0));
      state.business.defaultVatRate = Math.max(0, Number($('biz-default-vat').value) || 0);
      persistState();
      showToast('Business setup saved!');
    });

    $('btn-export-backup').addEventListener('click', exportBackup);
    $('input-import-backup').addEventListener('change', function () {
      var input = this;
      var file = input.files && input.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var check = Store.validateBackupJson(ev.target.result);
        input.value = '';
        if (!check.ok) {
          showToast(check.error);
          return;
        }
        confirmDialog(
          'Restore Backup?',
          'This will replace your current device data with ' + check.summary.estimates + ' estimates, ' +
          check.summary.clients + ' clients, and ' + check.summary.catalog + ' catalog materials. Continue?',
          'Yes, Restore',
          function () {
            state = check.state;
            currentEstimate = null;
            persistState();
            renderSettingsView();
            showToast('Backup restored successfully!');
          },
          true
        );
      };
      reader.readAsText(file);
    });

    $('btn-print-back').addEventListener('click', function () { switchView('builder'); });
    $('print-style-toggle').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill');
      if (!btn) return;
      printStyle = btn.dataset.style;
      renderPrintPreview();
    });
    $('btn-do-print').addEventListener('click', function () {
      window.print();
    });
    $('btn-print-whatsapp').addEventListener('click', shareOnWhatsApp);

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      $('btn-install').style.display = 'inline-flex';
    });
    $('btn-install').addEventListener('click', function () {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(function () {
        deferredInstallPrompt = null;
        $('btn-install').style.display = 'none';
      });
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function (err) {
          console.warn('Service worker registration skipped:', err);
        });
      });
    }
  }

  function init() {
    var dl = document.createElement('datalist');
    dl.id = 'other-cost-presets';
    ['Transport', 'Scaffolding hire', 'Equipment hire', 'Site measurement', 'Crane / lifting', 'Waste disposal'].forEach(function (label) {
      var opt = document.createElement('option');
      opt.value = label;
      dl.appendChild(opt);
    });
    document.body.appendChild(dl);

    updateHeader();
    updateBackupBanner();
    bindEvents();
    renderEstimatesList();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
