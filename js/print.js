(function (root) {
  'use strict';

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Format a Ghana (or international) phone number for WhatsApp wa.me links.
   * Converts local Ghanaian numbers like "024 123 4567" -> "233241234567".
   */
  function normalizeWhatsAppNumber(phone) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0') && digits.length === 10) {
      digits = '233' + digits.slice(1);
    }
    return digits;
  }

  function buildWhatsAppUrl(estimate, business, calc) {
    var isInvoice = estimate.status === 'Invoiced' && estimate.invoiceNumber;
    var docLabel = isInvoice ? 'Invoice ' + estimate.invoiceNumber : 'Estimate ' + (estimate.number || '');
    var bizName = (business && business.businessName) ? business.businessName : 'our company';
    var totalStr = root.Money.format(calc.grandTotalPesewas);
    var depositStr = root.Money.format(calc.depositRequiredPesewas);

    var lines = [
      'Hello ' + (estimate.clientName || 'valued client') + ',',
      'Please find attached your ' + docLabel + ' from ' + bizName + '.',
      'Total: ' + totalStr
    ];

    if (isInvoice && calc.amountPaidPesewas > 0) {
      lines.push('Paid: ' + root.Money.format(calc.amountPaidPesewas));
      lines.push('Balance Due: ' + root.Money.format(calc.balanceDuePesewas));
    } else if (calc.depositRequiredPesewas > 0) {
      lines.push('Deposit Required: ' + depositStr);
    }

    if (estimate.siteLocation) {
      lines.push('Site: ' + estimate.siteLocation);
    }
    lines.push('Thank you for your business!');

    var message = lines.join('\n');
    var num = normalizeWhatsAppNumber(estimate.clientPhone);
    var base = num ? 'https://wa.me/' + num : 'https://wa.me/';
    return base + '?text=' + encodeURIComponent(message);
  }

  function renderJobDetailed(job, idx) {
    var rows = '';
    job.materials.forEach(function (m) {
      var details = esc(m.name);
      if (m.spec) details += '<div style="font-size:10.5px;color:#475569;">' + esc(m.spec) + '</div>';
      if (m.dimLabel) {
        details += '<div style="font-size:10.5px;color:#0f2942;font-weight:600;">Size: ' + esc(m.dimLabel);
        if (m.pricingMode === 'area' && m.unitAreaSqM > 0) {
          details += ' (' + m.unitAreaSqM + ' m² each)';
        } else if (m.pricingMode === 'length' && m.unitLengthM > 0) {
          details += ' (' + m.unitLengthM + ' m each)';
        }
        details += '</div>';
      }
      if (m.wastagePercent > 0) {
        details += '<div style="font-size:10px;color:#64748b;">Includes ' + esc(m.wastagePercent) + '% cutting wastage</div>';
      }

      var qtyLabel = m.qty + ' ' + esc(m.unit);
      if ((m.pricingMode === 'area' || m.pricingMode === 'length') && m.billableMeasure > 0) {
        qtyLabel += '<div style="font-size:10px;color:#475569;">' + m.billableMeasure + ' ' + esc(m.measureUnit) + '</div>';
      }

      rows += '<tr>' +
        '<td>' + details + '</td>' +
        '<td class="num">' + qtyLabel + '</td>' +
        '<td class="num">' + root.Money.format(m.clientUnitPricePesewas) + '</td>' +
        '<td class="num">' + root.Money.format(m.clientLineTotalPesewas) + '</td>' +
      '</tr>';
    });

    job.workmanship.forEach(function (w) {
      var wDesc = 'Workmanship — ' + esc(w.type);
      if (w.description) wDesc += ': ' + esc(w.description);
      var wQty = w.mode === 'fixed' ? 'Fixed' : (w.qty + ' ' + esc(w.unitLabel));
      var wRate = w.mode === 'fixed'
        ? root.Money.format(w.clientTotalPesewas)
        : (w.qty > 0 ? root.Money.format(root.Money.roundHalfAway(w.clientTotalPesewas / w.qty)) : root.Money.format(0));

      rows += '<tr style="background:#f8fafc;">' +
        '<td><strong>' + wDesc + '</strong></td>' +
        '<td class="num">' + wQty + '</td>' +
        '<td class="num">' + wRate + '</td>' +
        '<td class="num">' + root.Money.format(w.clientTotalPesewas) + '</td>' +
      '</tr>';
    });

    job.otherCosts.forEach(function (o) {
      var oLabel = esc(o.label);
      if (o.notes) oLabel += ' — <span style="color:#475569;">' + esc(o.notes) + '</span>';
      rows += '<tr style="background:#f8fafc;">' +
        '<td>' + oLabel + '</td>' +
        '<td class="num">1</td>' +
        '<td class="num">' + root.Money.format(o.clientAmountPesewas) + '</td>' +
        '<td class="num">' + root.Money.format(o.clientAmountPesewas) + '</td>' +
      '</tr>';
    });

    if (!rows) {
      rows = '<tr><td colspan="4" style="text-align:center;color:#64748b;">No items listed for this job.</td></tr>';
    }

    var notesHtml = job.notes
      ? '<div style="font-size:11px;color:#475569;padding:4px 8px;border:1px solid #cbd5e1;border-bottom:0;background:#fffdf7;">' + esc(job.notes) + '</div>'
      : '';

    return '<div class="doc-job">' +
      '<div class="doc-job-head">' +
        '<span>' + (idx + 1) + '. ' + esc(job.name) + '</span>' +
        '<span>' + root.Money.format(job.clientJobTotalPesewas) + '</span>' +
      '</div>' +
      notesHtml +
      '<table class="doc-table">' +
        '<thead><tr>' +
          '<th style="width:50%;">Description / Dimensions</th>' +
          '<th class="num" style="width:16%;">Qty / Measure</th>' +
          '<th class="num" style="width:17%;">Unit Price</th>' +
          '<th class="num" style="width:17%;">Total</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table>' +
      '<div class="doc-job-totals">' +
        '<span>Materials: <strong>' + root.Money.format(job.clientMaterialsSubtotalPesewas) + '</strong></span>' +
        '<span>Workmanship: <strong>' + root.Money.format(job.clientWorkmanshipSubtotalPesewas) + '</strong></span>' +
        (job.clientOtherCostsSubtotalPesewas > 0
          ? '<span>Other: <strong>' + root.Money.format(job.clientOtherCostsSubtotalPesewas) + '</strong></span>'
          : '') +
        '<span>Job Total: <strong>' + root.Money.format(job.clientJobTotalPesewas) + '</strong></span>' +
      '</div>' +
    '</div>';
  }

  function renderSummaryTable(jobs) {
    var rows = jobs.map(function (job, idx) {
      var dimParts = [];
      job.materials.forEach(function (m) {
        if (m.dimLabel) {
          var part = m.qty + '× ' + m.name + ' (' + m.dimLabel + ')';
          if (dimParts.length < 4) dimParts.push(esc(part));
        }
      });
      var desc = '';
      if (job.notes) desc += '<div>' + esc(job.notes) + '</div>';
      if (dimParts.length > 0) {
        desc += '<div style="font-size:10.5px;color:#475569;margin-top:2px;">' + dimParts.join(' • ') + '</div>';
      }
      if (!desc) {
        desc = '<div style="font-size:10.5px;color:#64748b;">Supply, fabrication &amp; installation as agreed</div>';
      }
      return '<tr>' +
        '<td style="width:6%;text-align:center;">' + (idx + 1) + '</td>' +
        '<td style="width:70%;"><strong>' + esc(job.name) + '</strong>' + desc + '</td>' +
        '<td class="num" style="width:24%;font-weight:700;">' + root.Money.format(job.clientJobTotalPesewas) + '</td>' +
      '</tr>';
    }).join('');

    return '<table class="doc-table">' +
      '<thead><tr>' +
        '<th style="text-align:center;">#</th>' +
        '<th>Job Description</th>' +
        '<th class="num">Amount (GH₵)</th>' +
      '</tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="3" style="text-align:center;">No jobs added.</td></tr>') + '</tbody>' +
    '</table>';
  }

  function renderDocument(estimate, business, calc, style) {
    var printStyle = style === 'summary' ? 'summary' : 'detailed';
    var isInvoice = estimate.status === 'Invoiced' && estimate.invoiceNumber;
    var docTitle = isInvoice ? 'INVOICE' : 'ESTIMATE';
    var docNumber = isInvoice ? estimate.invoiceNumber : (estimate.number || 'EST-0001');
    var validUntil = (!isInvoice && estimate.date && Number(estimate.validityDays) > 0)
      ? root.Calc.addDays(estimate.date, estimate.validityDays)
      : '';

    var logoHtml = business.logoDataUrl
      ? '<img class="doc-logo" src="' + esc(business.logoDataUrl) + '" alt="Business logo">'
      : '';

    var bizLines = [];
    if (business.ownerName) bizLines.push('Attn: ' + esc(business.ownerName));
    if (business.address) bizLines.push(esc(business.address));
    var contactParts = [];
    if (business.phone) contactParts.push('Tel: ' + esc(business.phone));
    if (business.whatsapp && business.whatsapp !== business.phone) {
      contactParts.push('WhatsApp: ' + esc(business.whatsapp));
    }
    if (contactParts.length) bizLines.push(contactParts.join(' | '));
    if (business.email) bizLines.push(esc(business.email));

    var clientLines = ['<div style="font-size:14px;font-weight:800;color:#0f2942;">' + esc(estimate.clientName || 'Client Name') + '</div>'];
    if (estimate.clientPhone) clientLines.push('<div>Tel: ' + esc(estimate.clientPhone) + '</div>');
    if (estimate.clientAddress) clientLines.push('<div>' + esc(estimate.clientAddress) + '</div>');
    if (estimate.siteLocation) clientLines.push('<div><strong>Site:</strong> ' + esc(estimate.siteLocation) + '</div>');

    var jobsHtml = printStyle === 'summary'
      ? renderSummaryTable(calc.jobs)
      : calc.jobs.map(renderJobDetailed).join('');

    var totalsRows = '';
    if (printStyle === 'detailed') {
      totalsRows += '<tr><td>Materials Total</td><td>' + root.Money.format(calc.clientMaterialsTotalPesewas) + '</td></tr>';
      totalsRows += '<tr><td>Workmanship Total</td><td>' + root.Money.format(calc.clientWorkmanshipTotalPesewas) + '</td></tr>';
      if (calc.clientOtherCostsTotalPesewas > 0) {
        totalsRows += '<tr><td>Other Costs</td><td>' + root.Money.format(calc.clientOtherCostsTotalPesewas) + '</td></tr>';
      }
    }
    totalsRows += '<tr><td>Subtotal</td><td>' + root.Money.format(calc.clientSubtotalPesewas) + '</td></tr>';

    if (calc.discountPesewas > 0) {
      var discLabel = calc.discountType === 'percent' ? 'Discount (' + calc.discountValue + '%)' : 'Discount';
      totalsRows += '<tr><td>' + esc(discLabel) + '</td><td>-' + root.Money.format(calc.discountPesewas) + '</td></tr>';
    }
    if (calc.vatEnabled && calc.vatPesewas > 0) {
      totalsRows += '<tr><td>VAT / Levies (' + esc(calc.vatRate) + '%)</td><td>' + root.Money.format(calc.vatPesewas) + '</td></tr>';
    }

    totalsRows += '<tr class="grand"><td>GRAND TOTAL</td><td>' + root.Money.format(calc.grandTotalPesewas) + '</td></tr>';

    if (isInvoice || calc.amountPaidPesewas > 0) {
      if (calc.amountPaidPesewas > 0) {
        totalsRows += '<tr><td>Amount Paid</td><td>' + root.Money.format(calc.amountPaidPesewas) + '</td></tr>';
      }
      totalsRows += '<tr class="balance"><td>Balance Due</td><td>' + root.Money.format(calc.balanceDuePesewas) + '</td></tr>';
    } else if (calc.depositRequiredPesewas > 0) {
      var depLabel = calc.depositType === 'percent'
        ? 'Deposit Required (' + calc.depositPercent + '%)'
        : 'Deposit Required';
      totalsRows += '<tr><td>' + esc(depLabel) + '</td><td>' + root.Money.format(calc.depositRequiredPesewas) + '</td></tr>';
      totalsRows += '<tr class="balance"><td>Balance on Completion</td><td>' + root.Money.format(calc.balanceAfterDepositPesewas) + '</td></tr>';
    }

    var termsParts = [];
    if (business.paymentDetails) {
      termsParts.push('<strong>Payment Details:</strong>\n' + esc(business.paymentDetails));
    }
    if (estimate.terms) {
      termsParts.push('<strong>Terms:</strong>\n' + esc(estimate.terms));
    }
    if (estimate.notes) {
      termsParts.push('<strong>Notes:</strong>\n' + esc(estimate.notes));
    }

    var paymentsHtml = '';
    if (Array.isArray(estimate.payments) && estimate.payments.length > 0) {
      var pRows = estimate.payments.map(function (p) {
        return '<li>' + esc(p.date || '') + ' — ' + root.Money.format(p.amountPesewas) +
          (p.method ? ' (' + esc(p.method) + ')' : '') +
          (p.note ? ' — ' + esc(p.note) : '') + '</li>';
      }).join('');
      paymentsHtml = '<div style="margin-top:8px;font-size:11px;"><strong>Payments Recorded:</strong><ul style="margin:3px 0 0;padding-left:18px;">' + pRows + '</ul></div>';
    }

    var sigImgHtml = business.signatureDataUrl
      ? '<img class="doc-sig-img" src="' + esc(business.signatureDataUrl) + '" alt="Authorized signature">'
      : '';

    return '<article class="a4-sheet">' +
      '<div class="doc-header">' +
        '<div class="doc-biz">' +
          logoHtml +
          '<div>' +
            '<h1 class="doc-biz-name">' + esc(business.businessName || 'Your Business Name') + '</h1>' +
            '<div class="doc-biz-meta">' + bizLines.join('<br>') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="doc-title-box">' +
          '<div class="doc-type">' + docTitle + '</div>' +
          '<div class="doc-num">' + esc(docNumber) + '</div>' +
          (isInvoice && estimate.number ? '<div style="font-size:11px;color:#475569;">Ref: ' + esc(estimate.number) + '</div>' : '') +
        '</div>' +
      '</div>' +

      '<div class="doc-meta-grid">' +
        '<div>' +
          '<div class="doc-meta-label">Prepared For</div>' +
          clientLines.join('') +
        '</div>' +
        '<div>' +
          '<div class="doc-meta-label">Document Details</div>' +
          '<div><strong>Date:</strong> ' + esc(estimate.date || '') + '</div>' +
          (validUntil ? '<div><strong>Valid Until:</strong> ' + esc(validUntil) + ' (' + esc(estimate.validityDays) + ' days)</div>' : '') +
          '<div><strong>Currency:</strong> Ghana Cedis (GH₵)</div>' +
        '</div>' +
      '</div>' +

      jobsHtml +

      '<div class="doc-totals-wrap">' +
        '<table class="doc-totals">' + totalsRows + '</table>' +
      '</div>' +

      paymentsHtml +

      '<div class="doc-footer-grid">' +
        '<div class="doc-terms">' + termsParts.join('\n\n') + '</div>' +
        '<div class="doc-sig-box' + (sigImgHtml ? ' has-img' : '') + '">' +
          sigImgHtml +
          '<div class="doc-sig-line">Authorized Signature' + (business.ownerName ? ' — ' + esc(business.ownerName) : '') + '</div>' +
          '<div class="doc-sig-line" style="margin-top:26px;">Client Acceptance &amp; Date</div>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  root.PrintDoc = {
    esc: esc,
    normalizeWhatsAppNumber: normalizeWhatsAppNumber,
    buildWhatsAppUrl: buildWhatsAppUrl,
    renderDocument: renderDocument
  };
})(typeof self !== 'undefined' ? self : this);
