/* BM-SPEND v5.4 — Module: ocr.js (Modales, recadrage/compression image, OCR local (fra.traineddata.gz) & formulaires) */
/* =========================================================================
   9. MODALS & INTERACTIVE FLOWS
   ========================================================================= */
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}


function renderCustomSelect(id, options, selectedVal) {
  const sel = options.find((o) => String(o.value) === String(selectedVal)) || options[0] || { value: '', label: '—' };
  return `
    <div class="bm-select" data-bm-select="${esc(id)}">
      <input type="hidden" id="${esc(id)}" value="${esc(sel.value)}" />
      <button type="button" class="bm-select-trigger">
        <span class="bm-select-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(sel.label)}</span>
        <span style="color:var(--text-secondary);flex-shrink:0;display:inline-flex;transform:rotate(90deg);">${icon('ChevronRight', 16)}</span>
      </button>
      <div class="bm-select-menu">
        ${options.map((o) => `
          <button type="button" class="bm-select-option ${String(o.value) === String(sel.value) ? 'selected' : ''}" data-val="${esc(o.value)}">
            <span>${esc(o.label)}</span>
            ${String(o.value) === String(sel.value) ? icon('CircleCheck', 15) : ''}
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function buildClientSelectOptions(clientNames, currentVal = '') {
  const list = [...clientNames];
  if (currentVal && !list.some((n) => n.toLowerCase() === currentVal.toLowerCase())) {
    list.unshift(currentVal);
  }
  return [{ value: '', label: 'Aucun client' }, ...list.map((n) => ({ value: n, label: n }))];
}

function initCustomSelects(container) {
  if (!container) return;
  container.querySelectorAll('.bm-select').forEach((wrap) => {
    const trigger = wrap.querySelector('.bm-select-trigger');
    const hidden = wrap.querySelector('input[type="hidden"]');
    const labelEl = wrap.querySelector('.bm-select-label');
    trigger.onclick = (e) => {
      e.stopPropagation();
      const wasOpen = wrap.classList.contains('open');
      container.querySelectorAll('.bm-select.open').forEach((x) => x.classList.remove('open'));
      if (!wasOpen) wrap.classList.add('open');
    };
    wrap.querySelectorAll('.bm-select-option').forEach((opt) => {
      opt.onclick = (e) => {
        e.stopPropagation();
        const val = opt.getAttribute('data-val');
        hidden.value = val;
        labelEl.textContent = opt.querySelector('span').textContent;
        wrap.querySelectorAll('.bm-select-option').forEach((o) => {
          const isSel = o === opt;
          o.classList.toggle('selected', isSel);
          const existingSvg = o.querySelector('svg');
          if (existingSvg) existingSvg.remove();
          if (isSel) o.insertAdjacentHTML('beforeend', icon('CircleCheck', 15));
        });
        wrap.classList.remove('open');
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      };
    });
  });
  container.addEventListener('click', () => {
    container.querySelectorAll('.bm-select.open').forEach((x) => x.classList.remove('open'));
  });
}


function renderCustomDateInput(id, isoVal) {
  const val = (isoVal || todayISO()).slice(0, 10);
  return `
    <div class="bm-date" data-bm-date="${esc(id)}">
      <input type="hidden" id="${esc(id)}" value="${esc(val)}" />
      <button type="button" class="bm-select-trigger">
        <span class="bm-date-label tabular">${formatDateFR(val)}</span>
        <span style="color:var(--accent);display:inline-flex;">${icon('CalendarDays', 18)}</span>
      </button>
    </div>
  `;
}

function openCalendarOverlay(initialIso, onSelect) {
  let selIso = (initialIso || todayISO()).slice(0, 10);
  const parts = selIso.split('-').map(Number);
  let viewYear = parts[0] || new Date().getFullYear();
  let viewMonth = (parts[1] || (new Date().getMonth() + 1)) - 1; // 0-indexed
  const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

  const ov = document.createElement('div');
  ov.className = 'modal-backdrop';
  ov.style.zIndex = '96';
  ov.innerHTML = `
    <div class="modal-sheet" style="max-width:420px;">
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="color:var(--accent);display:inline-flex;">${icon('CalendarDays', 18)}</span>
          <strong>Choisir une date</strong>
        </div>
        <button type="button" class="icon-btn" id="cal-close" style="min-width:36px;min-height:36px;">${icon('X', 18)}</button>
      </div>
      <div class="modal-body" style="padding:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <button type="button" class="icon-btn" id="cal-prev" style="min-width:40px;min-height:40px;">${icon('ChevronLeft', 18)}</button>
          <strong id="cal-month-title" style="font-size:15px;"></strong>
          <button type="button" class="icon-btn" id="cal-next" style="min-width:40px;min-height:40px;">${icon('ChevronRight', 18)}</button>
        </div>
        <div class="bm-cal-grid">
          ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<div class="bm-cal-dow">${d}</div>`).join('')}
        </div>
        <div class="bm-cal-grid" id="cal-days"></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary btn-sm" id="cal-today" style="flex:1;">Aujourd’hui</button>
        <button type="button" class="btn btn-primary btn-sm" id="cal-ok" style="flex:2;">Valider (${formatDateFR(selIso)})</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);

  const renderCal = () => {
    ov.querySelector('#cal-month-title').textContent = `${MONTHS_FR[viewMonth]} ${viewYear}`;
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayStr = todayISO();

    let cells = '';
    for (let i = 0; i < startOffset; i++) cells += '<div></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cls = ['bm-cal-day', iso === todayStr ? 'today' : '', iso === selIso ? 'selected' : ''].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-cal-iso="${iso}">${d}</button>`;
    }
    const daysEl = ov.querySelector('#cal-days');
    daysEl.innerHTML = cells;
    daysEl.querySelectorAll('[data-cal-iso]').forEach((b) => {
      b.onclick = () => {
        selIso = b.getAttribute('data-cal-iso');
        ov.querySelector('#cal-ok').textContent = `Valider (${formatDateFR(selIso)})`;
        renderCal();
      };
    });
  };
  renderCal();

  ov.querySelector('#cal-prev').onclick = () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    renderCal();
  };
  ov.querySelector('#cal-next').onclick = () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    renderCal();
  };
  ov.querySelector('#cal-today').onclick = () => {
    selIso = todayISO();
    const tp = selIso.split('-').map(Number);
    viewYear = tp[0]; viewMonth = tp[1] - 1;
    ov.querySelector('#cal-ok').textContent = `Valider (${formatDateFR(selIso)})`;
    renderCal();
  };
  ov.querySelector('#cal-close').onclick = () => ov.remove();
  ov.querySelector('#cal-ok').onclick = () => { ov.remove(); onSelect(selIso); };
}

function initCustomDates(container) {
  if (!container) return;
  container.querySelectorAll('.bm-date').forEach((wrap) => {
    const trigger = wrap.querySelector('.bm-select-trigger');
    const hidden = wrap.querySelector('input[type="hidden"]');
    const labelEl = wrap.querySelector('.bm-date-label');
    trigger.onclick = () => {
      openCalendarOverlay(hidden.value, (newIso) => {
        hidden.value = newIso;
        labelEl.textContent = formatDateFR(newIso);
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
  });
}

function showModal(title, bodyHtml, footerHtml = '') {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <strong style="font-size:16px;">${esc(title)}</strong>
          <button class="icon-btn" style="min-width:38px;min-height:38px;" id="modal-close-btn" aria-label="Fermer">${icon('X', 18)}</button>
        </div>
        <div class="modal-body" id="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer" id="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  initCustomSelects(document.getElementById('modal-body'));
  initCustomDates(document.getElementById('modal-body'));
  document.getElementById('modal-close-btn').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };
}

function confirmAction(title, message, onConfirm, danger = true) {
  showModal(title, `<p style="margin:0 0 8px;">${esc(message)}</p>`, `
    <button class="btn btn-secondary" style="flex:1" id="conf-cancel">Annuler</button>
    <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" style="flex:1" id="conf-ok">Confirmer</button>
  `);
  document.getElementById('conf-cancel').onclick = closeModal;
  document.getElementById('conf-ok').onclick = async () => {
    closeModal();
    await onConfirm();
  };
}

/* =========================================================================
   10. IMAGE COMPRESSION & OCR HELPERS (Section 9 & 10)
   ========================================================================= */
function compressImageFile(file, quality = 0.70) {
  return new Promise((resolve, reject) => {
    if (file.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = () => resolve({ dataUrl: reader.result, mimeType: 'application/pdf', name: file.name, size: file.size });
      reader.onerror = () => reject(new Error('Lecture PDF impossible.'));
      reader.readAsDataURL(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const r = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl, mimeType: 'image/jpeg', name: file.name, size: Math.round(dataUrl.length * 0.75) });
      };
      img.onerror = () => reject(new Error('Image invalide.'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Lecture image impossible.'));
    reader.readAsDataURL(file);
  });
}

function rotateDataUrl(dataUrl, deg = 90) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const rad = (deg * Math.PI) / 180;
      if (deg % 180 !== 0) { canvas.width = img.height; canvas.height = img.width; }
      else { canvas.width = img.width; canvas.height = img.height; }
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve(canvas.toDataURL('image/jpeg', 0.76));
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

function parseOcrText(text) {
  const result = { amount: null, date: null, vendor: null, location: null, categoryId: null };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const stampLine = lines.find((l) => /STATION|SHELL|VIVO\s+ENERGY|TOTAL|AFRIQUIA|WINXO|OLA\s+ENERGY|PETROM|ZIZ|DROGUISTE|QUINCAILLERIE|HOTEL|HÔTEL|RESTAURANT|RESTARURANT|CAFE|CAFÉ|BURGER\s+KING|LA\s+PAUSE|AUTOROUTE/i.test(l));
  if (stampLine) result.vendor = stampLine.slice(0, 48);
  else if (lines.length > 0) result.vendor = lines[0].slice(0, 48);

  result.warnings = [];
  const parseOcrNum = (raw, allowNeg = false) => {
    const r = parseStrictCents(raw, { allowNegative: allowNeg, allowZero: false, allowAmbiguousThousands: false });
    if (!r.ok && r.error) result.warnings.push(r.error);
    return r.ok ? r.cents / 100 : NaN;
  };
  const NUM_PAT = '-?(?:\\d{1,3}(?:[ \\t.]\\d{3})+(?:[.,]\\d{1,3})?|\\d{1,7}(?:[.,]\\d{1,3})?)(?!\\d|[.,]\\d)';
  const stripDatesAndTimes = (s) => String(s || '')
    .replace(/\b\d{1,2}[\/\-.]\d{1,2}[\/\-.](?:20)?\d{2}\b/g, ' | ')
    .replace(/\b\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}\b/g, ' | ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' | ');
  const cleanLines = lines
    .filter((l) => !/(?:TOTAL\s*H\.?T\.?|MONTANT\s*H\.?T\.?|SOUS[-\s]*TOTAL|\bT\.?V\.?A\.?\b|TAUX\s*TVA|\bREMISE\b|MONNAIE\s*RENDUE|MONTANT\s*RE[CÇ]U|ENCAISSER|ENCAISSEMENT|\bRENDU\b|\bCHANGE\b|PRIX\s*UNITAIRE|QUANTIT[EÉ]|\bQTE\b|\bICE\b|\bCNSS\b|\bPATENTE\b|\bTERMINAL\b|\bTICKET\b|\bTRANS\b|FID[EÉ]LIT[EÉ]|\bIF\s*:)/i.test(l))
    .map(stripDatesAndTimes);
  const cleanText = cleanLines.join('\n');

  // Lines representing tendered payment or change returned (NEVER the expense total!)
  const PAYMENT_NOISE_RE = /(?:\bRENDU(?:E)?\b|\bMONNAIE\b|\bCHANGE\b|\bR[EÈ]GLEMENT\b|\bESP[EÈ]CES?\b|\bCASH\b|\bRE[CÇ]U\b|\bVERS[EÉ]\b|\bDONN[EÉ]\b|\bTENDERED\b|\bRESTE\s+[AÀ]\s+RENDRE\b|\bPAY[EÉ]\s*:|\bMONTANT\s+RE[CÇ]U\b)/i;
  const nonPayCleanLines = cleanLines.filter((l) => !PAYMENT_NOISE_RE.test(l));
  const nonPayCleanText = nonPayCleanLines.join('\n') || cleanText;

  // 1) Prioritize TTC / T.T.C / NET A PAYER / MONTANT A PAYER / GRAND TOTAL (preserving negative sign for credit notes)
  const ttcRe = new RegExp(`(?:(?:TOTAL|MONTANT|NET)\\s*\\(?T\\.?T\\.?C\\.?\\)?|NET\\s*[AÀ]\\s*PAYER|MONTANT\\s*[AÀ]\\s*PAYER|TOTAL\\s*[AÀ]\\s*PAYER|TOTAL\\s*GENERAL|GRAND\\s*TOTAL|AMOUNT\\s*DUE|\\bT\\.?T\\.?C\\.?\\b)[^-\\d\\n]{0,36}(${NUM_PAT})`, 'i');
  const ttcMatch = nonPayCleanText.match(ttcRe) || cleanText.match(ttcRe) || stripDatesAndTimes(text).match(ttcRe);
  if (ttcMatch) {
    const val = parseOcrNum(ttcMatch[1], true);
    if (Number.isFinite(val) && val !== 0) result.amount = val.toFixed(2);
  }
  // 1b) Moroccan BL / Facture horizontal TTC table: "Montant (H.T) | Taux T.V.A. | Montant T.V.A. | Montant T.T.C" with values on following line(s)
  if (!result.amount) {
    const ttcHeaderIdx = lines.findIndex((l) => /\bT\.?T\.?C\.?\b/i.test(l));
    if (ttcHeaderIdx !== -1) {
      const decTokRe = /(-?(?:\d{1,3}(?:[ \t.]\d{3})+[.,]\d{1,3}|\d{1,7}[.,]\d{2,3}))(?!\d|\s*%)/g;
      const footerRe = /(?:\bCAPITAL\b|\bICE\b|\bCNSS\b|\bPATENTE\b|\bR\.?C\.?\b|\bI\.?F\.?\b|\bRIB\b|\bBMCE\b|\bATTIJARI\b|\bBCP\b|\bT[EÉ]L\b|\bFAX\b|MERCI|ARR[EÊ]T[EÉ])/i;
      const rawAfter = lines[ttcHeaderIdx].replace(/^.*\bT\.?T\.?C\.?\b/i, '');
      const sameLineNums = [...stripDatesAndTimes(rawAfter).matchAll(decTokRe)]
        .map((m) => parseOcrNum(m[1], true))
        .filter((n) => Number.isFinite(n) && n !== 0);
      if (sameLineNums.length > 0) {
        result.amount = sameLineNums[sameLineNums.length - 1].toFixed(2);
      } else {
        const nextCandidates = [];
        for (let i = ttcHeaderIdx + 1; i < Math.min(lines.length, ttcHeaderIdx + 6); i++) {
          const ln = lines[i];
          if (footerRe.test(ln)) break;
          // Strip percentage tokens like "20 %" or "20%"
          const lnNoPct = stripDatesAndTimes(ln).replace(/\b\d{1,2}(?:[.,]\d+)?\s*%/g, ' ');
          const nums = [...lnNoPct.matchAll(decTokRe)]
            .map((m) => parseOcrNum(m[1], true))
            .filter((n) => Number.isFinite(n) && n !== 0);
          if (nums.length > 0) {
            nextCandidates.push(...nums);
            // If a single row holds 3+ values (HT, TVA, TTC), last value is TTC — stop immediately
            if (nums.length >= 2) {
              result.amount = nums[nums.length - 1].toFixed(2);
              break;
            }
          }
        }
        if (!result.amount && nextCandidates.length > 0) {
          result.amount = Math.max(...nextCandidates).toFixed(2);
        }
      }
    }
  }
  if (!result.amount && result.warnings.length === 0) {
    const totLine = cleanLines.find((l) => /(?:\bTOTAL\b(?!\s*H\.?T)|\bMONTANT\b(?!\s*H\.?T)|\bSOMME\b|\bAVANCE\b|اجمال[ىي])/i.test(l));
    if (totLine) {
      const decLineRe = /(-?(?:\d{1,3}(?:[ \t.]\d{3})+[.,]\d{1,3}|\d{1,7}[.,]\d{1,3}))(?!\d)/g;
      const decOnLine = [...totLine.matchAll(decLineRe)]
        .map((m) => parseOcrNum(m[1], true))
        .filter((n) => Number.isFinite(n) && n !== 0);
      if (decOnLine.length > 0) {
        result.amount = decOnLine[decOnLine.length - 1].toFixed(2);
      } else {
        const totRe = new RegExp(`(?:\\bTOTAL\\b(?!\\s*H\\.?T)|\\bMONTANT\\b(?!\\s*H\\.?T)|\\bSOMME\\b|\\bAVANCE\\b)[^-\\d]{0,20}(${NUM_PAT})`, 'i');
        const totalMatch = cleanText.match(totRe);
        if (totalMatch) {
          const val = parseOcrNum(totalMatch[1], true);
          if (Number.isFinite(val) && val !== 0) result.amount = val.toFixed(2);
        }
      }
    }
  }
  // 2) Explicit currency amount (exclude Règlement / Espèces / Rendu monnaie / Change lines)
  if (!result.amount && result.warnings.length === 0) {
    const curRe = new RegExp(`(${NUM_PAT})[ \\t]*(?:DHS?|MAD)\\b`, 'gi');
    const allCurMatches = [...cleanText.matchAll(curRe)]
      .map((m) => parseOcrNum(m[1], true))
      .filter((n) => Number.isFinite(n) && n !== 0);
    const hasPayNoise = cleanLines.some((l) => PAYMENT_NOISE_RE.test(l));
    // Two-column receipt safety: if OCR split labels & amounts and a "paid - change = total" triplet exists, pick total
    if (hasPayNoise && allCurMatches.length >= 3) {
      const tail3 = allCurMatches.slice(-3);
      const [a, b, c] = tail3;
      if (a > 0 && b > a && c > 0 && Math.abs((b - c) - a) < 0.02) {
        result.amount = a.toFixed(2);
      }
    }
    if (!result.amount) {
      const safeCurMatches = [...nonPayCleanText.matchAll(curRe)]
        .map((m) => parseOcrNum(m[1], true))
        .filter((n) => Number.isFinite(n) && n !== 0);
      if (safeCurMatches.length > 0) {
        result.amount = safeCurMatches[safeCurMatches.length - 1].toFixed(2);
      } else if (allCurMatches.length > 0) {
        result.amount = allCurMatches[0].toFixed(2);
      }
    }
  }
  // 3) Decimal numbers fallback (excluding Règlement / Espèces / Rendu monnaie / Change lines)
  if (!result.amount && result.warnings.length === 0) {
    const decRe = new RegExp(`(-?(?:\\d{1,3}(?:[\\s.]\\d{3})+[.,]\\d{1,3}|\\d{1,7}[.,]\\d{2,3}))(?!\\d)`, 'g');
    const nums = [...nonPayCleanText.matchAll(decRe)].map((m) => parseOcrNum(m[1], true)).filter((n) => Number.isFinite(n) && n !== 0);
    if (nums.length > 0) {
      const posNums = nums.filter((n) => n > 0 && n < 50000);
      result.amount = (posNums.length > 0 ? Math.max(...posNums) : nums[nums.length - 1]).toFixed(2);
    }
  }
  // 4) French written amount fallback (e.g. "Cinq mille Dirhams")
  if (!result.amount) {
    const wordNums = { 'dix mille': 10000, 'neuf mille': 9000, 'huit mille': 8000, 'sept mille': 7000, 'six mille': 6000, 'cinq mille': 5000, 'quatre mille': 4000, 'trois mille': 3000, 'deux mille': 2000, mille: 1000 };
    const low = text.toLowerCase();
    for (const [k, v] of Object.entries(wordNums)) {
      if (low.includes(k)) { result.amount = v.toFixed(2); break; }
    }
  }

  // Date extraction: labeled French "Date : DD-MM-YYYY" first, then ISO YYYY-MM-DD, then DD/MM/YYYY, DD.MM.YY, or DD/MM
  const labeledFrDateMatch = text.match(/\bDATE\s*:?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.]((?:20)?\d{2})\b/i);
  if (labeledFrDateMatch) {
    const dd = parseInt(labeledFrDateMatch[1], 10);
    const mm = parseInt(labeledFrDateMatch[2], 10);
    const yyyy = labeledFrDateMatch[3].length === 2 ? `20${labeledFrDateMatch[3]}` : labeledFrDateMatch[3];
    const candidateIso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (isValidISODate(candidateIso)) result.date = candidateIso;
  }
  const isoDateMatch = !result.date ? text.match(/\b(20\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/) : null;
  if (isoDateMatch) {
    const candidateIso = `${isoDateMatch[1]}-${String(parseInt(isoDateMatch[2], 10)).padStart(2, '0')}-${String(parseInt(isoDateMatch[3], 10)).padStart(2, '0')}`;
    if (isValidISODate(candidateIso)) result.date = candidateIso;
  }
  if (!result.date) {
    const dateMatch = text.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.]((?:20)?\d{2})/);
    if (dateMatch) {
      const dd = parseInt(dateMatch[1], 10);
      const mm = parseInt(dateMatch[2], 10);
      const yyyy = dateMatch[3].length === 2 ? `20${dateMatch[3]}` : dateMatch[3];
      const candidateIso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      if (isValidISODate(candidateIso)) result.date = candidateIso;
    }
  }
  if (!result.date) {
    const shortDateMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})(?=\s+\d{1,2}:\d{2}|\s*$)/m);
    if (shortDateMatch) {
      const dd = parseInt(shortDateMatch[1], 10);
      const mm = parseInt(shortDateMatch[2], 10);
      const yyyy = String(new Date().getFullYear());
      const candidateIso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      if (isValidISODate(candidateIso)) result.date = candidateIso;
    }
  }

  if (!result.date) {
    const months = {
      JAN: 1, JANV: 1, JANVIER: 1,
      FEB: 2, FEV: 2, 'FÉV': 2, FEVRIER: 2, 'FÉVRIER': 2,
      MAR: 3, MARS: 3,
      APR: 4, AVR: 4, AVRIL: 4,
      MAY: 5, MAI: 5,
      JUN: 6, JUIN: 6,
      JUL: 7, JUIL: 7, JUILLET: 7,
      AUG: 8, AOU: 8, 'AOÛ': 8, AOUT: 8, 'AOÛT': 8,
      SEP: 9, SEPT: 9, SEPTEMBRE: 9,
      OCT: 10, OCTOBRE: 10,
      NOV: 11, NOVEMBRE: 11,
      DEC: 12, 'DÉC': 12, DECEMBRE: 12, 'DÉCEMBRE': 12,
    };
    const mDate = text.toUpperCase().match(/\b(\d{1,2})\s+([A-ZÉÛ]{3,9})\.?\s+(20\d{2})\b/);
    if (mDate && months[mDate[2]]) {
      const candidateIso = `${mDate[3]}-${String(months[mDate[2]]).padStart(2, '0')}-${String(parseInt(mDate[1], 10)).padStart(2, '0')}`;
      if (isValidISODate(candidateIso)) result.date = candidateIso;
    }
  }

  const upper = text.toUpperCase();
  if (/\b(?:RESTAURANT|RESTARURANT|CAFE|CAFÉ|SNACK|TACOS|REPAS|DEJEUNER|DÉJEUNER|DINER|DÎNER|BOISSON|CHOCOLAT|BRASSERIE|PIZZERIA|BURGER|FRIES|DINEIN|DINE\s+IN|SANDWICH|PAIN\s+SUISSE|PATISSERIE|PÂTISSERIE|BOULANGERIE|SUR\s+PLACE|AIR\s+DE\s+REPOS|ESPRESSO|MIEL|AMLOU|ATAY|FOOD\s*&\s*DRINK|POMME\s+DE\s+PAIN|CR[EÊ]PE|BOISSONS?|GAZEUSE|PINA\s+COLADA|MENU\s+FERMIER|TARTE|POTATOES|OULM[EÈ]S|SPRITE|COKE|COCA[-\s]*COLA|FRITES|CHICKEN|GLOVO|LA\s+PAUSE|RESTAUTRANT|COUSCOUS|POULET|TAJINE|EAU\s+MIN[EÉ]RALE|TABLE\s*:)\b/.test(upper)) result.categoryId = 'cat_repas';
  else if (/\b(?:SHELL|AFRIQUIA|TOTALENERGIES|TOTAL\s+ENERGIES|STATION\s+TOTAL|WINXO|OLA\s+ENERGY|STATION\s+OLA|PETROM|ZIZ|GASOIL|ESSENCE|CARBURANT|DIESEL|FUELSAVE|POMPE)\b/.test(upper)) result.categoryId = 'cat_carburant';
  else if (/\b(?:HOTEL|HÔTEL|IBIS|RIAD|CHAMBRE|NUITEE|HEBERGEMENT)\b/.test(upper)) result.categoryId = 'cat_hotel';
  else if (/\b(?:ADM|PEAGE|PÉAGE|JAWAZ|GARE\s+DE\s+PEAGE)\b/.test(upper) || (/\bAUTOROUTE\b/.test(upper) && !/AIR\s+DE\s+REPOS/i.test(upper))) result.categoryId = 'cat_peage';
  else if (/\b(?:PARKING|STATIONNEMENT)\b/.test(upper)) result.categoryId = 'cat_parking';
  else if (/\b(?:DROGUISTE|QUINCAILLERIE|BRICOLAGE|BRICOMA|MATERIEL|PIECES|GANTS?|NITRILE|PROTECTION|ELECTRIQUE|ÉLECTRIQUE|FOURNITURE|RELAIS|DISJONCTEUR|CABLE|CÂBLE|LUMI[EÈ]RE)\b/.test(upper)) result.categoryId = 'cat_pieces';

  const cities = ['Ait Melloul', 'Agadir', 'Rabat', 'Casablanca', 'Bouznika', 'Taroudant', 'Marrakech', 'Tanger', 'Fès', 'Meknès', 'Oujda', 'Kénitra', 'Safi', 'El Jadida', 'Settat', 'Berrechid', 'Mohammedia', 'Témara', 'Salé', 'Nador', 'Tétouan', 'Beni Mellal', 'Guelmim', 'Laâyoune', 'Dakhla', 'Ouarzazate', 'Essaouira', 'Tiznit', 'Larache', 'Benguerir', 'Ben Guerir', 'Biougra'];
  const upperNoSpace = upper.replace(/\s+/g, '');
  for (const c of cities) {
    const norm = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (upper.includes(norm) || upperNoSpace.includes(norm.replace(/\s+/g, ''))) { result.location = c; break; }
  }

  return result;
}

async function preprocessImageForOcr(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxCur = Math.max(img.width, img.height);
      const scale = maxCur < 1200 ? Math.min(2.2, 1600 / Math.max(1, maxCur)) : 1;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const idata = ctx.getImageData(0, 0, w, h);
      const d = idata.data;
      const n = w * h;
      const gray = new Uint8Array(n);
      const hist = new Uint32Array(256);
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxC = Math.max(r, g, b);
        const stdL = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = Math.min(255, Math.round(0.65 * maxC + 0.35 * stdL));
        gray[p] = v;
        hist[v]++;
      }
      let acc = 0, lo = 0, hi = 255;
      const pLo = n * 0.02, pHi = n * 0.88;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc < pLo) lo = v;
        if (acc < pHi) hi = v;
      }
      const span = Math.max(24, hi - lo);
      const norm = new Uint8Array(n);
      for (let p = 0; p < n; p++) {
        const val = Math.round(((gray[p] - lo) * 255) / span);
        norm[p] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
      const integ = new Int32Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) {
        let rowSum = 0;
        const rowOff = y * w;
        const iRow = (y + 1) * (w + 1);
        const iPrev = y * (w + 1);
        for (let x = 0; x < w; x++) {
          rowSum += norm[rowOff + x];
          integ[iRow + x + 1] = integ[iPrev + x + 1] + rowSum;
        }
      }
      const rad = Math.max(10, Math.round(Math.min(w, h) * 0.025));
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - rad), y1 = Math.min(h - 1, y + rad);
        for (let x = 0; x < w; x++) {
          const x0 = Math.max(0, x - rad), x1 = Math.min(w - 1, x + rad);
          const area = (x1 - x0 + 1) * (y1 - y0 + 1);
          const sum = integ[(y1 + 1) * (w + 1) + (x1 + 1)]
            - integ[y0 * (w + 1) + (x1 + 1)]
            - integ[(y1 + 1) * (w + 1) + x0]
            + integ[y0 * (w + 1) + x0];
          const localMean = sum / area;
          const p = y * w + x;
          const c = norm[p] < localMean - 11 ? 0 : 255;
          const i = p * 4;
          d[i] = d[i + 1] = d[i + 2] = c;
        }
      }
      ctx.putImageData(idata, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

let _ocrScriptPromise = null;
let _ocrWorkerPromise = null;
let _ocrProgressCb = null;

function loadTesseractScript() {
  if (window.Tesseract) return Promise.resolve();
  if (_ocrScriptPromise) return _ocrScriptPromise;
  const urls = [
    './vendor/tesseract.min.js'
  ];
  _ocrScriptPromise = new Promise(async (resolve, reject) => {
    for (const src of urls) {
      try {
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = src;
          s.onload = res;
          s.onerror = () => rej(new Error(`Échec chargement ${src}`));
          document.head.appendChild(s);
        });
        if (window.Tesseract) { resolve(); return; }
      } catch (_) {}
    }
    _ocrScriptPromise = null;
    reject(new Error(!navigator.onLine
      ? 'Mode hors ligne : l’OCR nécessite une première connexion pour télécharger le moteur de lecture.'
      : 'Impossible de charger le moteur OCR (vérifiez votre connexion Internet).'));
  });
  return _ocrScriptPromise;
}

async function getOcrWorker(onProgress) {
  _ocrProgressCb = typeof onProgress === 'function' ? onProgress : null;
  await loadTesseractScript();
  if (!_ocrWorkerPromise) {
    _ocrWorkerPromise = (async () => {
      const worker = await window.Tesseract.createWorker('fra', 1, {
        langPath: './vendor/tessdata',
        gzip: true,
        logger: (m) => {
          if (_ocrProgressCb && m && m.status) {
            const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : null;
            _ocrProgressCb(m.status, pct);
          }
        }
      });
      return worker;
    })().catch((err) => {
      _ocrWorkerPromise = null;
      throw err;
    });
  }
  return _ocrWorkerPromise;
}

function withOcrTimeout(promise, ms = 45000) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('Délai OCR dépassé (vérifiez la connexion ou réessayez).')), ms))
  ]);
}

async function scanDocumentNative() {
  return new Promise((resolve, reject) => {
    const bridge = (typeof window !== 'undefined' && window.BMSpendSecure) ? window.BMSpendSecure : null;
    if (!bridge || typeof bridge.scanDocument !== 'function') {
      reject(new Error('DocumentScanner unavailable'));
      return;
    }
    const cbName = '__bmDocScanCb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    window[cbName] = (ok, dataUrlOrErr, rawText) => {
      try { delete window[cbName]; } catch (_) {}
      if (ok) resolve({ dataUrl: String(dataUrlOrErr || ''), text: String(rawText || '') });
      else reject(new Error(String(dataUrlOrErr || 'cancelled')));
    };
    try {
      bridge.scanDocument(cbName);
    } catch (e) {
      try { delete window[cbName]; } catch (_) {}
      reject(e);
    }
  });
}

async function runMlKitOcrNative(dataUrl) {
  return new Promise((resolve, reject) => {
    const bridge = (typeof window !== 'undefined' && window.BMSpendSecure) ? window.BMSpendSecure : null;
    if (!bridge || typeof bridge.recognizeText !== 'function') {
      reject(new Error('MLKit unavailable'));
      return;
    }
    const cbName = '__bmMlKitCb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const timer = setTimeout(() => {
      try { delete window[cbName]; } catch (_) {}
      reject(new Error('MLKit timeout'));
    }, 15000);
    window[cbName] = (ok, textOrErr) => {
      clearTimeout(timer);
      try { delete window[cbName]; } catch (_) {}
      if (ok) resolve(String(textOrErr || ''));
      else reject(new Error(String(textOrErr || 'Lecture automatique impossible')));
    };
    try {
      bridge.recognizeText(dataUrl, cbName);
    } catch (e) {
      clearTimeout(timer);
      try { delete window[cbName]; } catch (_) {}
      reject(e);
    }
  });
}

/* =========================================================================
   LECTURE IA OPTIONNELLE DES BONS MANUSCRITS (BYOK — clé locale uniquement)
   ========================================================================= */
function parseDataUrlParts(dataUrl) {
  const m = /^data:([^;]+);base64,(.+)$/s.exec(String(dataUrl || ''));
  if (!m) return { mimeType: 'image/jpeg', base64: '' };
  return { mimeType: m[1] || 'image/jpeg', base64: m[2] || '' };
}

function buildAiReceiptPrompt() {
  const cats = (state?.categories || []).map((c) => `${c.id}: ${c.name}`).join(', ');
  return [
    'Analyse cette image de ticket de caisse ou bon manuscrit (français ou arabe, Maroc).',
    'Extrais uniquement les informations réellement visibles.',
    'RÈGLE CRITIQUE POUR LE MONTANT : prends toujours le TOTAL À PAYER / NET À PAYER / TTC. Ne prends JAMAIS le montant donné en espèces, le règlement ni le rendu monnaie.',
    `Catégories disponibles (choisis un ID exact ou null) : ${cats || 'aucune'}.`,
    'Réponds STRICTEMENT en JSON valide sans texte autour :',
    '{"amount": "60.00" ou null, "date": "YYYY-MM-DD" ou null, "location": "ville" ou null, "vendor": "commerçant" ou null, "categoryId": "id" ou null, "btNumber": "référence" ou null}'
  ].join('\n');
}

function extractAiJsonObject(rawText) {
  const cleaned = String(rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch (_) {}
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch (_) {}
  }
  return null;
}

function normalizeAiReceiptResult(obj) {
  if (!obj || typeof obj !== 'object') return null;
  let amount = null;
  if (obj.amount !== null && obj.amount !== undefined && obj.amount !== '') {
    const raw = String(obj.amount).replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const n = parseFloat(raw);
    if (Number.isFinite(n) && n !== 0) amount = n.toFixed(2);
  }
  const date = (typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim())) ? obj.date.trim() : null;
  const location = (typeof obj.location === 'string' && obj.location.trim()) ? obj.location.trim().slice(0, 60) : null;
  const vendor = (typeof obj.vendor === 'string' && obj.vendor.trim()) ? obj.vendor.trim().slice(0, 48) : null;
  const btNumber = (typeof obj.btNumber === 'string' && obj.btNumber.trim()) ? obj.btNumber.trim().slice(0, 32) : null;
  const validCatIds = new Set((state?.categories || []).map((c) => c.id));
  const categoryId = (typeof obj.categoryId === 'string' && validCatIds.has(obj.categoryId)) ? obj.categoryId : null;
  if (!amount && !date && !location && !vendor && !categoryId && !btNumber) return null;
  return { amount, date, vendor, location, categoryId, btNumber, warnings: [] };
}

async function runAiReceiptOcr(dataUrl, onProgress = null) {
  const cfg = state?.settings?.aiOcr || {};
  const apiKey = String(cfg.apiKey || '').trim();
  const provider = cfg.provider || 'gemini';
  if (!cfg.enabled || !apiKey) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const { mimeType, base64 } = parseDataUrlParts(dataUrl);
  if (!base64) return null;
  const prompt = buildAiReceiptPrompt();
  const lbl = provider === 'openai' ? 'OpenAI' : provider === 'claude' ? 'Claude' : 'Gemini';
  if (onProgress) onProgress(`Lecture intelligente (${lbl})...`, 40);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    let rawOut = '';
    if (provider === 'gemini') {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json' }
          })
        }
      );
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const json = await resp.json();
      rawOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (provider === 'openai') {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: dataUrl } }
            ]
          }]
        })
      });
      if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
      const json = await resp.json();
      rawOut = json?.choices?.[0]?.message?.content || '';
    } else if (provider === 'claude') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 400,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mimeType, data: base64 } },
              { type: 'text', text: prompt }
            ]
          }]
        })
      });
      if (!resp.ok) throw new Error(`Claude HTTP ${resp.status}`);
      const json = await resp.json();
      rawOut = json?.content?.[0]?.text || '';
    }
    const parsed = normalizeAiReceiptResult(extractAiJsonObject(rawOut));
    if (parsed && onProgress) onProgress('Analyse terminée', 100);
    return parsed ? { ...parsed, source: `ai_${provider}`, rawText: rawOut } : null;
  } finally {
    clearTimeout(timer);
  }
}

async function runOcrOnImage(dataUrl, onProgress = null) {
  const aiCfg = state?.settings?.aiOcr;
  if (aiCfg && aiCfg.enabled && String(aiCfg.apiKey || '').trim()) {
    try {
      const aiRes = await runAiReceiptOcr(dataUrl, onProgress);
      if (aiRes) return aiRes;
    } catch (_) {
      if (typeof toast === 'function') toast('Lecture IA indisponible — bascule sur la lecture locale.', 'warn', 3500);
    }
  }
  if (typeof window !== 'undefined' && window.BMSpendSecure && typeof window.BMSpendSecure.recognizeText === 'function') {
    try {
      if (onProgress) onProgress('Lecture du ticket en cours...', 35);
      const mlText = await runMlKitOcrNative(dataUrl);
      if (mlText && mlText.trim().length > 2) {
        if (onProgress) onProgress('Analyse terminée', 100);
        return { ...parseOcrText(mlText), rawText: mlText };
      }
    } catch (_) {
      // Fallback automatique vers Tesseract hors ligne
    }
  }
  let worker;
  try {
    worker = await withOcrTimeout(getOcrWorker(onProgress), 45000);
    const { data } = await withOcrTimeout(worker.recognize(dataUrl), 45000);
    let parsed = parseOcrText(data.text || '');
    if (!parsed.amount || !parsed.date || !parsed.categoryId) {
      const enhanced = await preprocessImageForOcr(dataUrl);
      const { data: data2 } = await withOcrTimeout(worker.recognize(enhanced), 45000);
      const parsed2 = parseOcrText(data2.text || '');
      parsed = {
        amount: parsed.amount || parsed2.amount,
        date: parsed.date || parsed2.date,
        vendor: parsed.vendor || parsed2.vendor,
        location: parsed.location || parsed2.location,
        categoryId: parsed.categoryId || parsed2.categoryId
      };
    }
    try { localStorage.setItem('bm_ocr_offline_ready', '1'); } catch (_) {}
    return parsed;
  } catch (err) {
    if (_ocrWorkerPromise) {
      _ocrWorkerPromise.then((w) => w && w.terminate && w.terminate()).catch(() => {});
      _ocrWorkerPromise = null;
    }
    if (!navigator.onLine) {
      throw new Error('Mode hors ligne : l’OCR nécessite une première connexion ou « Préparer l’OCR hors ligne » dans Réglages.');
    }
    throw err;
  } finally {
    _ocrProgressCb = null;
  }
}



async function launchLiveCamera(onCapture) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Caméra web non supportée ici. Utilisez la PWA installée sur Chrome.', 'warn');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const ov = document.createElement('div');
    ov.className = 'modal-backdrop';
    ov.style.zIndex = '80';
    ov.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-header"><strong>Caméra — Justificatif</strong><button type="button" class="icon-btn" id="lc-close">${icon('X', 18)}</button></div>
        <div class="modal-body" style="padding:10px;text-align:center;">
          <video id="lc-video" autoplay playsinline style="width:100%;max-height:60vh;border-radius:12px;background:#000;"></video>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" style="flex:1" id="lc-cancel">Annuler</button>
          <button type="button" class="btn btn-primary" style="flex:2" id="lc-snap">${icon('Camera', 18)} Prendre la photo</button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    const vid = ov.querySelector('#lc-video');
    vid.srcObject = stream;
    const stopCam = () => { stream.getTracks().forEach((tr) => tr.stop()); ov.remove(); };
    ov.querySelector('#lc-close').onclick = stopCam;
    ov.querySelector('#lc-cancel').onclick = stopCam;
    ov.querySelector('#lc-snap').onclick = () => {
      const c = document.createElement('canvas');
      c.width = vid.videoWidth || 1280;
      c.height = vid.videoHeight || 960;
      c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.72);
      stopCam();
      onCapture(dataUrl);
    };
  } catch (err) {
    toast('Accès caméra refusé ou bloqué par cet aperçu. Fonctionne dans Chrome/PWA.', 'warn');
  }
}

function openReceiptSimplePreview(dataUrl, { onRescan, onDelete } = {}) {
  const ov = document.createElement('div');
  ov.className = 'modal-backdrop';
  ov.style.zIndex = '90';
  ov.innerHTML = `
    <div class="modal-sheet" style="max-height:92vh;display:flex;flex-direction:column;">
      <div class="modal-header" style="margin-bottom:10px;">
        <strong>Aperçu du justificatif</strong>
        <button type="button" class="icon-btn" id="rp-close" aria-label="Fermer">${icon('X', 18)}</button>
      </div>
      <div style="flex:1;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;background:#000;border-radius:16px;padding:8px;">
        <img src="${esc(safeMediaSrc(dataUrl))}" alt="Justificatif" style="max-width:100%;max-height:62vh;object-fit:contain;border-radius:8px;" />
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        ${onDelete ? `<button type="button" class="btn btn-danger" style="flex:1;" id="rp-del">${icon('Trash2', 16)} Supprimer</button>` : ''}
        ${onRescan ? `<button type="button" class="btn btn-secondary" style="flex:1.2;" id="rp-rescan">${icon('ScanTicket', 16)} Re-scanner</button>` : ''}
        <button type="button" class="btn btn-primary" style="flex:1;" id="rp-ok">Fermer</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#rp-close').onclick = close;
  ov.querySelector('#rp-ok').onclick = close;
  ov.onclick = (e) => { if (e.target === ov) close(); };
  const delBtn = ov.querySelector('#rp-del');
  if (delBtn) delBtn.onclick = () => { close(); onDelete(); };
  const rescanBtn = ov.querySelector('#rp-rescan');
  if (rescanBtn) rescanBtn.onclick = () => { close(); onRescan(); };
}

function openPhotoEditorModal(initialDataUrl, { onConfirm, onRetake }) {
  let currentUrl = initialDataUrl;
  const ov = document.createElement('div');
  ov.className = 'modal-backdrop';
  ov.style.zIndex = '85';
  ov.innerHTML = `
    <div class="modal-sheet">
      <div class="modal-header">
        <strong>Aperçu & Recadrage</strong>
        <button type="button" class="icon-btn" id="pe-close" style="min-width:38px;min-height:38px;">${icon('X', 18)}</button>
      </div>
      <div class="modal-body" style="padding:12px;">
        <div class="small muted" style="margin-bottom:8px;text-align:center;">Glissez les coins pour recadrer le justificatif</div>
        <div id="pe-stage" style="position:relative;width:100%;max-height:44vh;background:#000;border-radius:12px;overflow:hidden;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;">
          <img id="pe-img" src="${currentUrl}" style="display:block;max-width:100%;max-height:44vh;pointer-events:none;" />
          <div id="pe-box" style="position:absolute;border:2px solid #34D399;box-shadow:0 0 0 9999px rgba(0,0,0,0.52);cursor:move;">
            <div data-h="nw" style="position:absolute;top:-10px;left:-10px;width:24px;height:24px;border-radius:999px;background:#10B981;border:2px solid #fff;"></div>
            <div data-h="ne" style="position:absolute;top:-10px;right:-10px;width:24px;height:24px;border-radius:999px;background:#10B981;border:2px solid #fff;"></div>
            <div data-h="sw" style="position:absolute;bottom:-10px;left:-10px;width:24px;height:24px;border-radius:999px;background:#10B981;border:2px solid #fff;"></div>
            <div data-h="se" style="position:absolute;bottom:-10px;right:-10px;width:24px;height:24px;border-radius:999px;background:#10B981;border:2px solid #fff;"></div>
          </div>
        </div>
        <div class="grid-3" style="margin-top:10px;">
          <button type="button" class="btn btn-secondary btn-sm" id="pe-auto">${icon('Sparkles', 15)} Auto</button>
          <button type="button" class="btn btn-secondary btn-sm" id="pe-rot">${icon('RotateCw', 15)} Pivoter 90°</button>
          <button type="button" class="btn btn-secondary btn-sm" id="pe-reset">Image entière</button>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-danger" style="flex:1" id="pe-retake">${icon('Camera', 16)} Refaire</button>
        <button type="button" class="btn btn-primary" style="flex:2" id="pe-ok">${icon('CircleCheck', 16)} Valider</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);

  const img = ov.querySelector('#pe-img');
  const stage = ov.querySelector('#pe-stage');
  const box = ov.querySelector('#pe-box');
  let crop = { x: 0, y: 0, w: 100, h: 100 }; // relative to img rect in px

  const getImgBounds = () => {
    const sr = stage.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    return { ox: ir.left - sr.left, oy: ir.top - sr.top, iw: ir.width, ih: ir.height };
  };

  const syncBox = () => {
    const b = getImgBounds();
    box.style.left = `${b.ox + crop.x}px`;
    box.style.top = `${b.oy + crop.y}px`;
    box.style.width = `${crop.w}px`;
    box.style.height = `${crop.h}px`;
  };

  const resetCrop = () => {
    const b = getImgBounds();
    crop = { x: 0, y: 0, w: Math.max(40, b.iw), h: Math.max(40, b.ih) };
    syncBox();
  };

  const detectReceiptBounds = () => {
    const b = getImgBounds();
    if (!img.naturalWidth || !img.naturalHeight || b.iw < 40 || b.ih < 40) return null;
    try {
      const maxDim = 180;
      const sc = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const cw = Math.max(24, Math.round(img.naturalWidth * sc));
      const ch = Math.max(24, Math.round(img.naturalHeight * sc));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch).data;

      const n = cw * ch;
      const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), lum = new Float32Array(n);
      for (let i = 0, p = 0; i < n; i++, p += 4) {
        const r = data[p], g = data[p + 1], bl = data[p + 2];
        R[i] = r; G[i] = g; B[i] = bl;
        lum[i] = 0.299 * r + 0.587 * g + 0.114 * bl;
      }

      // 1. Sample central 36% x 46% zone to learn this receipt's paper color (brightest 35% pixels = paper, not ink)
      const cy0 = Math.floor(ch * 0.27), cy1 = Math.ceil(ch * 0.73);
      const cx0 = Math.floor(cw * 0.32), cx1 = Math.ceil(cw * 0.68);
      const samples = [];
      for (let y = cy0; y < cy1; y++) {
        const off = y * cw;
        for (let x = cx0; x < cx1; x++) samples.push(off + x);
      }
      samples.sort((a, b) => lum[a] - lum[b]);
      const topStart = Math.floor(samples.length * 0.65);
      const topIdx = samples.slice(topStart);
      const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] || 0; };
      const pR = med(topIdx.map((i) => R[i]));
      const pG = med(topIdx.map((i) => G[i]));
      const pB = med(topIdx.map((i) => B[i]));
      const pLum = Math.max(60, 0.299 * pR + 0.587 * pG + 0.114 * pB);

      // 2. Match paper pixels (handles cool outdoor shade, warm indoor light, and mild gradients)
      const isPaper = new Uint8Array(n);
      const minLum = Math.max(80, pLum * 0.62);
      for (let i = 0; i < n; i++) {
        if (lum[i] < minLum) continue;
        const dAvg = (Math.abs(R[i] - pR) + Math.abs(G[i] - pG) + Math.abs(B[i] - pB)) / 3;
        if (dAvg >= 72) continue;
        const scale = Math.max(60, lum[i]) / pLum;
        const cDist = (Math.abs(R[i] - pR * scale) + Math.abs(G[i] - pG * scale) + Math.abs(B[i] - pB * scale)) / 3;
        if (cDist < 22) isPaper[i] = 1;
      }

      // 3. Morphological close (fill printed dark ink lines inside the receipt)
      const closed = new Uint8Array(isPaper);
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const idx = y * cw + x;
          if (!isPaper[idx]) {
            let cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const roff = (y + dy) * cw;
              for (let dx = -1; dx <= 1; dx++) cnt += isPaper[roff + x + dx];
            }
            if (cnt >= 5) closed[idx] = 1;
          }
        }
      }

      // 4. Morphological erode (break thin glare bridges to background)
      const eroded = new Uint8Array(n);
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const idx = y * cw + x;
          if (closed[idx]) {
            let cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const roff = (y + dy) * cw;
              for (let dx = -1; dx <= 1; dx++) cnt += closed[roff + x + dx];
            }
            if (cnt >= 6) eroded[idx] = 1;
          }
        }
      }

      // 5. Connected components BFS: pick the largest component overlapping the center
      const visited = new Uint8Array(n);
      const q = new Int32Array(n);
      let bestScore = -1;
      let bestPts = null;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const start = y * cw + x;
          if (!eroded[start] || visited[start]) continue;
          let head = 0, tail = 0, centerHits = 0;
          q[tail++] = start;
          visited[start] = 1;
          const pts = [];
          while (head < tail) {
            const cur = q[head++];
            pts.push(cur);
            const py = (cur / cw) | 0;
            const px = cur - py * cw;
            if (py >= cy0 && py < cy1 && px >= cx0 && px < cx1) centerHits++;
            if (py > 0) { const nb = cur - cw; if (eroded[nb] && !visited[nb]) { visited[nb] = 1; q[tail++] = nb; } }
            if (py < ch - 1) { const nb = cur + cw; if (eroded[nb] && !visited[nb]) { visited[nb] = 1; q[tail++] = nb; } }
            if (px > 0) { const nb = cur - 1; if (eroded[nb] && !visited[nb]) { visited[nb] = 1; q[tail++] = nb; } }
            if (px < cw - 1) { const nb = cur + 1; if (eroded[nb] && !visited[nb]) { visited[nb] = 1; q[tail++] = nb; } }
          }
          if (pts.length < n * 0.04 || centerHits === 0) continue;
          const compScore = centerHits * 2 + pts.length * 0.5;
          if (compScore > bestScore) {
            bestScore = compScore;
            bestPts = pts;
          }
        }
      }

      if (!bestPts) return null;

      const rowCounts = new Int32Array(ch);
      const colCounts = new Int32Array(cw);
      for (let k = 0; k < bestPts.length; k++) {
        const cur = bestPts[k];
        const py = (cur / cw) | 0;
        const px = cur - py * cw;
        rowCounts[py]++;
        colCounts[px]++;
      }
      const nzR = Array.from(rowCounts).filter((v) => v > 0).sort((a, b) => a - b);
      const nzC = Array.from(colCounts).filter((v) => v > 0).sort((a, b) => a - b);
      if (!nzR.length || !nzC.length) return null;
      const medR = nzR[Math.floor(nzR.length / 2)];
      const medC = nzC[Math.floor(nzC.length / 2)];

      let top = 0, bottom = ch - 1, left = 0, right = cw - 1;
      while (top < ch - 1 && rowCounts[top] < Math.max(2, medR * 0.35)) top++;
      while (bottom > top && rowCounts[bottom] < Math.max(2, medR * 0.35)) bottom--;
      while (left < cw - 1 && colCounts[left] < Math.max(2, medC * 0.35)) left++;
      while (right > left && colCounts[right] < Math.max(2, medC * 0.35)) right--;

      const padX = Math.max(2, Math.round(cw * 0.02));
      const padY = Math.max(2, Math.round(ch * 0.02));
      left = Math.max(0, left - padX);
      right = Math.min(cw - 1, right + padX);
      top = Math.max(0, top - padY);
      bottom = Math.min(ch - 1, bottom + padY);

      const rw = (right - left + 1) / cw;
      const rh = (bottom - top + 1) / ch;
      if (rw < 0.18 || rh < 0.18) return null;

      return {
        x: Math.round((left / cw) * b.iw),
        y: Math.round((top / ch) * b.ih),
        w: Math.max(40, Math.round(rw * b.iw)),
        h: Math.max(40, Math.round(rh * b.ih))
      };
    } catch (_) {
      return null;
    }
  };

  const autoCrop = (notify = false) => {
    const b = getImgBounds();
    const detected = detectReceiptBounds();
    if (detected) {
      crop = {
        x: Math.max(0, Math.min(b.iw - 40, detected.x)),
        y: Math.max(0, Math.min(b.ih - 40, detected.y)),
        w: Math.min(b.iw, detected.w),
        h: Math.min(b.ih, detected.h)
      };
      syncBox();
      if (notify) toast('Recadrage automatique appliqué.', 'ok');
    } else {
      resetCrop();
      if (notify) toast('Bordures non détectées : image entière sélectionnée.', 'info');
    }
  };

  img.onload = () => setTimeout(() => autoCrop(false), 30);
  if (img.complete) setTimeout(() => autoCrop(false), 30);

  let dragMode = null, startX = 0, startY = 0, startCrop = null;
  const getPt = (e) => (e.touches && e.touches[0]) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };

  const onDown = (e) => {
    const h = e.target.getAttribute('data-h');
    if (!h && e.target !== box) return;
    e.preventDefault();
    dragMode = h || 'move';
    const pt = getPt(e);
    startX = pt.x; startY = pt.y;
    startCrop = { ...crop };
  };
  const onMove = (e) => {
    if (!dragMode) return;
    e.preventDefault();
    const pt = getPt(e);
    const dx = pt.x - startX, dy = pt.y - startY;
    const b = getImgBounds();
    const minSz = 36;
    let { x, y, w, h } = startCrop;
    if (dragMode === 'move') {
      x = Math.max(0, Math.min(b.iw - w, x + dx));
      y = Math.max(0, Math.min(b.ih - h, y + dy));
    } else {
      if (dragMode.includes('e')) w = Math.max(minSz, Math.min(b.iw - x, w + dx));
      if (dragMode.includes('s')) h = Math.max(minSz, Math.min(b.ih - y, h + dy));
      if (dragMode.includes('w')) {
        const nx = Math.max(0, Math.min(x + w - minSz, x + dx));
        w = w + (x - nx); x = nx;
      }
      if (dragMode.includes('n')) {
        const ny = Math.max(0, Math.min(y + h - minSz, y + dy));
        h = h + (y - ny); y = ny;
      }
    }
    crop = { x, y, w, h };
    syncBox();
  };
  const onUp = () => { dragMode = null; };

  stage.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  stage.addEventListener('touchstart', onDown, { passive: false });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  const cleanup = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('touchmove', onMove);
    window.removeEventListener('touchend', onUp);
    ov.remove();
  };

  ov.querySelector('#pe-close').onclick = cleanup;
  ov.querySelector('#pe-auto').onclick = () => autoCrop(true);
  ov.querySelector('#pe-reset').onclick = resetCrop;
  ov.querySelector('#pe-rot').onclick = async () => {
    currentUrl = await rotateDataUrl(currentUrl, 90);
    img.src = currentUrl;
  };
  ov.querySelector('#pe-retake').onclick = () => {
    cleanup();
    if (onRetake) onRetake();
  };
  ov.querySelector('#pe-ok').onclick = () => {
    const b = getImgBounds();
    const scaleX = img.naturalWidth / Math.max(1, b.iw);
    const scaleY = img.naturalHeight / Math.max(1, b.ih);
    const sx = Math.max(0, Math.round(crop.x * scaleX));
    const sy = Math.max(0, Math.round(crop.y * scaleY));
    const sw = Math.max(10, Math.round(crop.w * scaleX));
    const sh = Math.max(10, Math.round(crop.h * scaleY));
    const canvas = document.createElement('canvas');
    canvas.width = sw; canvas.height = sh;
    canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const outUrl = canvas.toDataURL('image/jpeg', 0.72);
    cleanup();
    onConfirm(outUrl);
  };
}

/* =========================================================================
   11. FORMS: ADVANCE & EXPENSE (Sections 7, 8, 9, 10)
   ========================================================================= */
function openAdvanceModal(editAdvance = null) {
  const isEdit = !!editAdvance;
  const _suggestAdvRef = (isoDate) => {
    const m = String(isoDate || todayISO()).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const base = m ? `${m[3]}${m[2]}${m[1].slice(2)}` : '';
    if (!base) return '';
    const exists = (r) => state.advances.some((a) => a.reference.toLowerCase() === r.toLowerCase() && (!isEdit || a.id !== editAdvance.id));
    if (!exists(base)) return base;
    let n = 2;
    while (exists(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  };
  const defaultRef = isEdit ? editAdvance.reference : _suggestAdvRef(todayISO());
  const clientNames = [...new Set(state.clients.filter((c) => c.status !== 'archive').map((c) => c.name))];
  const locNames = [...new Set(state.locations.map((l) => l.name))];
  let advAttachments = isEdit
    ? state.attachments.filter((a) => a.advanceId === editAdvance.id && !a.expenseId).map((a) => ({ ...a }))
    : [];

  const advInitCli = isEdit ? (editAdvance.clientName || '') : '';
  const advCliOpts = [{ value: '', label: 'Aucun client' }, ...clientNames.map((n) => ({ value: n, label: n }))];
  const advInitMode = isEdit ? (editAdvance.receptionMode || 'Espèces') : 'Espèces';
  const advModeOpts = ['Espèces', 'Virement', 'Chèque', 'Carte professionnelle', 'Autre'].map((m) => ({ value: m, label: m }));
  const advChev = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg>';

  showModal(isEdit ? `Modifier ${editAdvance.reference}` : 'Nouvelle avance', `
    <form id="adv-form">
      <div class="nd-hero-row">
        <div class="nd-amt-wrap">
          <div class="nd-amt-label">Montant reçu (MAD)</div>
          <input class="nd-amt-input tabular" inputmode="decimal" id="adv-amount" placeholder="0,00" value="${isEdit ? fromCents(editAdvance.initialAmountCents) : ''}" required />
        </div>
        <div class="nd-scan-chip ${advAttachments.length > 0 ? 'has-file' : ''}" id="adv-scan-chip">
          <input type="file" accept="image/*" capture="environment" id="adv-cam-top" class="file-overlay-input" aria-label="Scanner le bon d'avance" />
          ${icon('ScanTicket', 21)}
          <span id="adv-scan-lbl">${advAttachments.length > 0 ? 'Bon ✓' : 'Scanner'}</span>
        </div>
      </div>

      <div class="nd-sub-links">
        <span>Bon d’avance facultatif</span>
        <span class="nd-file-links">
          <span class="nd-file-link"><input type="file" accept="image/*" multiple id="adv-gal-input" class="file-overlay-input" aria-label="Photo" />Photo</span>
          <span class="nd-file-link"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf" multiple id="adv-file-input" class="file-overlay-input" aria-label="Fichier" />PDF / Fichier</span>
        </span>
      </div>
      <div id="adv-ocr-bar" style="display:none;margin-bottom:8px;">
        <button type="button" class="btn btn-secondary btn-sm btn-block" id="adv-ocr-btn">${icon('Sparkles', 15)} Lire le bon automatiquement</button>
      </div>
      <div class="thumb-grid" id="adv-thumbs" style="margin-bottom:${advAttachments.length > 0 ? '8px' : '0'};"></div>

      <div class="nd-grid2">
        <div class="nd-field">
          <label style="display:flex;justify-content:space-between;align-items:center;"><span>Référence *</span>${!isEdit ? '<span class="nd-ref-badge">Auto unique</span>' : ''}</label>
          <input class="nd-in" id="adv-ref" placeholder="JJMMAA" value="${esc(defaultRef)}" required />
        </div>
        <div class="nd-field">
          <label>Date de réception *</label>
          ${renderCustomDateInput('adv-date', isEdit ? editAdvance.date : todayISO())}
        </div>
      </div>

      <div class="nd-grid2">
        <div class="nd-field" data-nd-adv-dd="adv-client">
          <label>Client</label>
          <input type="hidden" id="adv-client" value="${esc(advInitCli)}" />
          <button type="button" class="nd-dd-trigger"><span class="nd-val">${esc(advInitCli || 'Aucun client')}</span>${advChev}</button>
          <div class="nd-dd-menu">
            ${advCliOpts.map((o) => `<button type="button" class="nd-dd-opt ${o.value === advInitCli ? 'selected' : ''}" data-dd-val="${esc(o.value)}"><span>${esc(o.label)}</span><span class="nd-chk">${o.value === advInitCli ? '✓' : ''}</span></button>`).join('')}
          </div>
        </div>
        <div class="nd-field">
          <label>Lieu</label>
          <input class="nd-in" id="adv-location" placeholder="Ville / Site" value="${esc(isEdit ? editAdvance.location : '')}" />
        </div>
      </div>

      <button type="button" class="nd-more-toggle" id="adv-more-toggle">
        <span>Mission, mode de réception &amp; notes</span>
        <span id="adv-more-lbl">${isEdit ? 'Masquer ▲' : 'Plus d’options ▼'}</span>
      </button>
      <div class="nd-more-box ${isEdit ? 'open' : ''}" id="adv-more-box">
        <div class="nd-grid2">
          <div class="nd-field">
            <label>Mission / Intitulé</label>
            <input class="nd-in" id="adv-mission" placeholder="Ex : Maintenance ligne A" value="${esc(isEdit ? editAdvance.mission : '')}" />
          </div>
          <div class="nd-field" data-nd-adv-dd="adv-mode">
            <label>Réception</label>
            <input type="hidden" id="adv-mode" value="${esc(advInitMode)}" />
            <button type="button" class="nd-dd-trigger"><span class="nd-val">${esc(advInitMode)}</span>${advChev}</button>
            <div class="nd-dd-menu">
              ${advModeOpts.map((o) => `<button type="button" class="nd-dd-opt ${o.value === advInitMode ? 'selected' : ''}" data-dd-val="${esc(o.value)}"><span>${esc(o.label)}</span><span class="nd-chk">${o.value === advInitMode ? '✓' : ''}</span></button>`).join('')}
            </div>
          </div>
        </div>
        <div class="nd-field">
          <label>Observations</label>
          <input class="nd-in" id="adv-notes" placeholder="Remarques éventuelles..." value="${esc(isEdit ? editAdvance.notes : '')}" />
        </div>
      </div>
    </form>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="adv-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:1.65" id="adv-save">${isEdit ? 'Enregistrer' : 'Créer l’avance'}</button>
  `);

  // Wire custom auto-flipping dropdowns for Nouvelle avance
  document.querySelectorAll('[data-nd-adv-dd]').forEach((field) => {
    const hid = document.getElementById(field.getAttribute('data-nd-adv-dd'));
    const trig = field.querySelector('.nd-dd-trigger');
    const valEl = trig.querySelector('.nd-val');
    const optsEls = field.querySelectorAll('.nd-dd-opt');
    trig.onclick = (e) => {
      e.stopPropagation();
      const wasOpen = field.classList.contains('nd-dd-open');
      document.querySelectorAll('[data-nd-adv-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
      if (!wasOpen) {
        const sheet = field.closest('.modal-sheet') || document.body;
        const fRect = field.getBoundingClientRect();
        const sRect = sheet.getBoundingClientRect();
        const spaceBelow = sRect.bottom - fRect.bottom - 16;
        const spaceAbove = fRect.top - sRect.top - 16;
        field.classList.toggle('nd-dd-up', spaceBelow < 185 && spaceAbove > spaceBelow);
        field.classList.add('nd-dd-open');
      }
    };
    optsEls.forEach((opt) => {
      opt.onclick = (e) => {
        e.stopPropagation();
        optsEls.forEach((o) => { o.classList.remove('selected'); o.querySelector('.nd-chk').textContent = ''; });
        opt.classList.add('selected');
        opt.querySelector('.nd-chk').textContent = '✓';
        const v = opt.getAttribute('data-dd-val');
        const lbl = opt.querySelector('span').textContent;
        if (hid) { hid.value = v; hid.dispatchEvent(new Event('change')); }
        valEl.textContent = lbl;
        field.classList.remove('nd-dd-open');
      };
    });
  });
  const advMoreToggle = document.getElementById('adv-more-toggle');
  if (advMoreToggle) {
    advMoreToggle.onclick = () => {
      document.querySelectorAll('[data-nd-adv-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
      const box = document.getElementById('adv-more-box');
      const open = box.classList.toggle('open');
      const lbl = document.getElementById('adv-more-lbl');
      if (lbl) lbl.textContent = open ? 'Masquer ▲' : 'Plus d’options ▼';
    };
  }
  const advModalSheet = document.querySelector('#modal-root .modal-sheet');
  if (advModalSheet) {
    advModalSheet.addEventListener('click', () => {
      document.querySelectorAll('[data-nd-adv-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
    });
  }

  const mbAdv = document.querySelector('#modal-root .modal-body');
  if (mbAdv) mbAdv.scrollTop = 0;

  const runAdvAutoOcr = async (targetDataUrl = null) => {
    const imgAtt = targetDataUrl ? { dataUrl: targetDataUrl } : advAttachments.find((a) => a.mimeType !== 'application/pdf');
    if (!imgAtt) return;
    const btn = document.getElementById('adv-ocr-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Lecture OCR du bon en cours...'; }
    toast('Lecture OCR du bon en cours...', 'info');
    try {
      const ocr = await runOcrOnImage(imgAtt.dataUrl, (st, pct) => {
        if (btn) {
          btn.textContent = st === 'recognizing text' ? `Lecture OCR... ${pct != null ? pct + '%' : ''}` : 'Chargement moteur OCR...';
        }
      });
      const proposals = [];
      const amtEl = document.getElementById('adv-amount');
      if (ocr.amount && amtEl && !amtEl.value.trim()) { amtEl.value = ocr.amount.replace('.', ','); proposals.push(`Montant : ${ocr.amount} MAD`); }
      if (ocr.date) {
        const de = document.getElementById('adv-date');
        if (de && !de.value) {
          de.value = ocr.date;
          const lbl = de.parentElement?.querySelector('.bm-date-label');
          if (lbl) lbl.textContent = formatDateFR(ocr.date);
          proposals.push(`Date : ${formatDateFR(ocr.date)}`);
        }
      }
      toast(
        proposals.length
          ? `OCR (à vérifier) : ${proposals.join(' • ')}`
          : 'Écriture manuscrite non reconnue par l’OCR local : saisissez le montant et la date manuellement.',
        proposals.length ? 'ok' : 'warn'
      );
    } catch (err) {
      toast(err.message, 'warn');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${icon('Sparkles', 16)} Relire le bon (OCR)`;
      }
    }
  };

  const renderAdvThumbs = () => {
    const wrap = document.getElementById('adv-thumbs');
    const ocrBar = document.getElementById('adv-ocr-bar');
    if (ocrBar) ocrBar.style.display = advAttachments.some((a) => a.mimeType !== 'application/pdf') ? 'block' : 'none';
    const asc = document.getElementById('adv-scan-chip'); const asl = document.getElementById('adv-scan-lbl'); if (asc && asl) { asc.classList.toggle('has-file', advAttachments.length > 0); asl.textContent = advAttachments.length > 0 ? 'Bon ✓' : 'Scanner'; }
    wrap.innerHTML = advAttachments.map((att, idx) => `
      <div class="thumb-item" data-adv-att="${idx}">
        ${att.mimeType === 'application/pdf' ? `<div style="text-align:center;font-size:11px;padding:4px;">${icon('ReceiptText', 22)}<div>PDF</div></div>` : `<img src="${esc(safeMediaSrc(att.dataUrl))}" alt="Bon d'avance" />`}
        <button type="button" class="icon-btn" data-del-adv-att="${idx}" style="position:absolute;top:2px;right:2px;min-width:24px;min-height:24px;width:24px;height:24px;border-radius:999px;background:rgba(16,24,32,0.85);color:#fff;border:none;">${icon('X', 12)}</button>
      </div>
    `).join('');
    wrap.querySelectorAll('[data-del-adv-att]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); advAttachments.splice(parseInt(b.getAttribute('data-del-adv-att'), 10), 1); renderAdvThumbs(); };
    });
    wrap.querySelectorAll('[data-adv-att]').forEach((el) => {
      el.onclick = () => {
        const i = parseInt(el.getAttribute('data-adv-att'), 10);
        const att = advAttachments[i];
        if (att && att.mimeType !== 'application/pdf') {
          openReceiptSimplePreview(att.dataUrl, {
            onRescan: () => { advAttachments.splice(i, 1); renderAdvThumbs(); triggerAdvNativeDocScan(); },
            onDelete: () => { advAttachments.splice(i, 1); renderAdvThumbs(); }
          });
        }
      };
    });
  };
  renderAdvThumbs();
  document.getElementById('adv-ocr-btn').onclick = () => runAdvAutoOcr();

  const handleAdvFiles = async (files) => {
    for (const f of files) {
      try {
        const comp = await compressImageFile(f);
        advAttachments.push({ id: uid('att'), ...comp, createdAt: nowIso(), updatedAt: nowIso() });
        renderAdvThumbs();
        if (comp.mimeType !== 'application/pdf') {
          runAdvAutoOcr(comp.dataUrl);
        }
      } catch (err) { toast(err.message, 'err'); }
    }
  };
  const triggerAdvNativeDocScan = async () => {
    if (typeof window !== 'undefined' && window.BMSpendSecure && typeof window.BMSpendSecure.scanDocument === 'function') {
      try {
        const res = await scanDocumentNative();
        if (res && res.dataUrl) {
          advAttachments.push({
            id: uid('att'),
            name: `bon_avance_${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
            size: Math.round(res.dataUrl.length * 0.75),
            dataUrl: res.dataUrl,
            createdAt: nowIso(),
            updatedAt: nowIso()
          });
          renderAdvThumbs();
          const parsed = res.text ? parseOcrText(res.text) : null;
          let filled = 0;
          if (parsed) {
            const amtEl = document.getElementById('adv-amount');
            if (parsed.amount && parsed.amount > 0 && amtEl && !amtEl.value.trim()) {
              amtEl.value = String(parsed.amount).replace('.', ',');
              filled++;
            }
            if (parsed.date && !isEdit) {
              const de = document.getElementById('adv-date');
              if (de) {
                de.value = parsed.date;
                const lbl = de.parentElement?.querySelector('.bm-date-label');
                if (lbl) lbl.textContent = formatDateFR(parsed.date);
                filled++;
              }
            }
          }
          if (filled > 0) {
            toast('Bon scanné et pré-rempli automatiquement !', 'ok');
          } else if (res.text) {
            toast('Bon scanné et joint. Écriture manuscrite non reconnue : saisissez le montant et la date manuellement.', 'warn');
          } else {
            runAdvAutoOcr(res.dataUrl);
          }
          return true;
        }
      } catch (err) {
        if (err && String(err.message || '').toLowerCase().includes('cancel')) return true;
        // Fallback vers caméra classique si ML Kit Document Scanner indisponible
      }
    }
    const cam = document.getElementById('adv-cam-top');
    if (cam) cam.click();
    return false;
  };
  const advScanChipEl = document.getElementById('adv-scan-chip');
  if (advScanChipEl) {
    advScanChipEl.addEventListener('click', (e) => {
      if (typeof window !== 'undefined' && window.BMSpendSecure && typeof window.BMSpendSecure.scanDocument === 'function') {
        e.preventDefault();
        e.stopPropagation();
        triggerAdvNativeDocScan();
      }
    }, true);
  }
  document.getElementById('adv-cam-top').onchange = (e) => handleAdvFiles(e.target.files);
  document.getElementById('adv-gal-input').onchange = (e) => handleAdvFiles(e.target.files);
  document.getElementById('adv-file-input').onchange = (e) => handleAdvFiles(e.target.files);

  const advCliEl = document.getElementById('adv-client');
  if (advCliEl) {
    advCliEl.addEventListener('change', () => {
      const cObj = state.clients.find((c) => c.name === advCliEl.value);
      const locEl = document.getElementById('adv-location');
      if (cObj && cObj.city && locEl && !locEl.value.trim()) locEl.value = cObj.city;
    });
  }
  const advRefInput = document.getElementById('adv-ref');
  const advDateInput = document.getElementById('adv-date');
  if (!isEdit && advRefInput && advDateInput) {
    let refTouched = false;
    advRefInput.addEventListener('input', () => { refTouched = advRefInput.value.trim() !== _suggestAdvRef(advDateInput.value); });
    advDateInput.addEventListener('change', () => {
      if (!refTouched) advRefInput.value = _suggestAdvRef(advDateInput.value);
    });
  }
  document.getElementById('adv-cancel').onclick = closeModal;
  const advSaveBtn = document.getElementById('adv-save');
  advSaveBtn.onclick = () => withButtonLock(advSaveBtn, () => WriteGuard.run('advance_save', async () => {
    const ref = document.getElementById('adv-ref').value.trim();
    const date = document.getElementById('adv-date').value;
    const amtRes = parseStrictCents(document.getElementById('adv-amount').value, { allowNegative: false, allowZero: false });
    const amountCents = amtRes.ok ? amtRes.cents : 0;
    if (!isValidISODate(date)) { toast('Date invalide.', 'err'); return; }
    const missionRaw = document.getElementById('adv-mission').value.trim();
    const clientName = document.getElementById('adv-client').value.trim();
    const location = document.getElementById('adv-location').value.trim();
    const mission = missionRaw || clientName || location || `Avance ${ref}`;
    const receptionMode = document.getElementById('adv-mode').value;
    const notes = document.getElementById('adv-notes').value.trim();

    if (!ref || !date || amountCents <= 0) {
      toast('Veuillez renseigner la référence, la date et un montant positif.', 'err');
      return;
    }
    const dupRef = state.advances.find((a) => a.reference.toLowerCase() === ref.toLowerCase() && (!isEdit || a.id !== editAdvance.id));
    if (dupRef) {
      toast(`La référence ${ref} existe déjà. Choisissez une référence unique.`, 'err');
      return;
    }

    const t = nowIso();
    const advObj = isEdit ? {
      ...editAdvance,
      reference: ref, date, initialAmountCents: amountCents, mission, clientName, location, receptionMode, notes, updatedAt: t
    } : {
      id: uid('adv'), reference: ref, date, initialAmountCents: amountCents, mission, clientName, location, receptionMode, notes,
      status: 'en_cours', createdAt: t, updatedAt: t
    };

    try {
      await BMDB.atomic(['advances', 'attachments', 'clients', 'locations', 'auditLogs', 'transactions'], (s) => {
        s.advances.put(advObj);
        if (isEdit) {
          state.attachments.filter((a) => a.advanceId === advObj.id && !a.expenseId).forEach((old) => s.attachments.delete(old.id));
        }
        advAttachments.forEach((att) => s.attachments.put({ ...att, advanceId: advObj.id, updatedAt: t }));
        if (!isEdit) {
          s.transactions.put({
            id: uid('tx'), advanceId: advObj.id, type: 'avance_initiale', date, amountCents,
            clientName, notes: `Avance initiale ${ref}`, createdAt: t, updatedAt: t
          });
        }
        if (clientName && !state.clients.some((c) => c.name.toLowerCase() === clientName.toLowerCase())) {
          s.clients.put({ id: uid('cli'), name: clientName, city: location, locations: location ? [location] : [], notes: '', status: 'actif', createdAt: t, updatedAt: t });
        }
        if (location && !state.locations.some((l) => l.name.toLowerCase() === location.toLowerCase())) {
          s.locations.put({ id: uid('loc'), name: location, createdAt: t, updatedAt: t });
        }
        s.auditLogs.put({
          id: uid('log'), entityType: 'advance', entityId: advObj.id,
          action: isEdit ? 'modification' : 'creation',
          details: `${isEdit ? 'Modification' : 'Création'} de l’avance ${ref} (${formatMAD(amountCents)})`,
          createdAt: t, updatedAt: t
        });
      });
      await loadState();
  setTimeout(() => maybeRunDailyDriveSync(), 1800);
      closeModal();
      toast(isEdit ? 'Avance mise à jour.' : 'Avance créée avec succès.', 'ok');
      render();
    } catch (err) {
      toast(err.message || 'Erreur lors de l’enregistrement.', 'err');
    }
  }));
}

function openExpenseModal(opts = {}) {
  const editExp = opts.expense || null;
  const dupExp = !editExp ? (opts.duplicateFrom || null) : null;
  const isEdit = !!editExp;
  const isAdvActive = (a) => !a.archived && a.status !== 'regularisee' && a.status !== 'archivee';
  const activeAdvances = state.advances.filter(isAdvActive);
  // Expenses can now be created even without an active advance ('Sans avance')

  const draft = (!isEdit && !dupExp) ? state.drafts.find((d) => d.id === 'draft_expense') : null;
  let tempAttachments = isEdit
    ? state.attachments.filter((a) => a.expenseId === editExp.id).map((a) => ({ ...a }))
    : (draft && draft.attachments ? [...draft.attachments] : []);

  const defaultAdvId = opts.advanceId !== undefined && opts.advanceId !== null
    ? opts.advanceId
    : (isEdit ? (editExp.advanceId || '') : (dupExp ? (dupExp.advanceId || '') : (draft && draft.advanceId !== undefined ? draft.advanceId : (activeAdvances[0] ? activeAdvances[0].id : ''))));

  let selectedCatId = isEdit ? editExp.categoryId : (dupExp ? dupExp.categoryId : (draft ? draft.categoryId : (state.settings.preferences.favoriteCategoryId || 'cat_carburant')));
  const initMarkedNoReceipt = isEdit ? (editExp.markedNoReceipt === true || editExp.docStatus === 'sans_justificatif') : (draft ? (draft.markedNoReceipt === true || draft.docStatus === 'sans_justificatif') : false);
  let docStatus = tempAttachments.length > 0 ? 'justifiee' : (initMarkedNoReceipt ? 'a_justifier' : 'enregistree');
  let noReceiptReason = isEdit ? (editExp.noReceiptReason || '') : (draft ? (draft.noReceiptReason || '') : '');

  const clientNames = [...new Set(state.clients.filter((c) => c.status !== 'archive').map((c) => c.name))];
  const locNames = [...new Set(state.locations.map((l) => l.name))];
  const paymentModes = state.settings.preferences.paymentModes || DEFAULT_PAYMENT_MODES;

  // Order categories: Carburant > Repas > Hôtel > Autre > Péage > ...
  const _catRank = (c) => {
    const n = String(c.name || '').toLowerCase();
    if (n.includes('carbur')) return 1;
    if (n.includes('repas')) return 2;
    if (n.includes('hotel') || n.includes('hôtel')) return 3;
    if (n.startsWith('autre')) return 4;
    if (n.includes('peage') || n.includes('péage')) return 5;
    return 10 + (c.order || 50);
  };
  const orderedCats = [...state.categories].sort((a, b) => _catRank(a) - _catRank(b));
  const editCurrentAdv = isEdit ? state.advances.find((a) => a.id === editExp.advanceId && !isAdvActive(a)) : null;
  const selectableAdvances = editCurrentAdv ? [editCurrentAdv, ...activeAdvances] : activeAdvances;
  const advOpts = [
    ...selectableAdvances.map((a) => ({ value: a.id, label: isAdvActive(a) ? `N° ${a.reference}` : `N° ${a.reference} (archivée)` })),
    { value: '', label: 'Sans avance (à affecter)' }
  ];
  const advInitObj = advOpts.find((o) => o.value === defaultAdvId) || { value: '', label: 'Sans avance (à affecter)' };
  const initClientVal = isEdit ? (editExp.clientName || '') : (dupExp ? (dupExp.clientName || '') : (draft ? draft.clientName || '' : ''));
  const clientOpts = [{ value: '', label: 'Aucun client' }, ...clientNames.map((n) => ({ value: n, label: n }))];
  const initPayVal = (isEdit ? editExp.paymentMode : (dupExp ? dupExp.paymentMode : (draft ? draft.paymentMode : ''))) || paymentModes[0];
  const payOpts = paymentModes.map((m) => ({ value: m, label: m }));
  const chevSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg>';

  showModal(isEdit ? 'Modifier la dépense' : 'Nouvelle dépense', `
    ${draft ? `<div class="badge badge-info" style="margin-bottom:8px;width:100%;justify-content:space-between;padding:6px 10px;"><span>Brouillon repris</span><button type="button" class="link-btn" style="padding:0;min-height:auto;" id="clear-draft-btn">Effacer</button></div>` : ''}
    <div class="nd-hero-row">
      <div class="nd-amt-wrap">
        <div class="nd-amt-label">Montant <span>(MAD)</span></div>
        <input class="nd-amt-input tabular" inputmode="decimal" id="exp-amount" placeholder="0,00" value="${isEdit ? fromCents(editExp.amountCents) : (dupExp ? fromCents(dupExp.amountCents) : (draft ? draft.amount || '' : ''))}" />
      </div>
      <div class="nd-scan-chip ${tempAttachments.length > 0 ? 'has-file' : ''}" id="nd-scan-chip">
        <input type="file" accept="image/*" capture="environment" id="exp-cam-top" class="file-overlay-input" aria-label="Scanner le justificatif" />
        ${icon('ScanTicket', 21)}
        <span id="nd-scan-lbl">${tempAttachments.length > 0 ? 'Ticket ✓' : 'Scanner'}</span>
      </div>
    </div>

    <div class="nd-sub-links">
      <label><input type="checkbox" id="exp-no-receipt-chk" ${docStatus === 'a_justifier' && tempAttachments.length === 0 ? 'checked' : ''} /> Sans justificatif</label>
      <span class="nd-file-links">
        <span class="nd-file-link"><input type="file" accept="image/*" multiple id="exp-gal-input" class="file-overlay-input" aria-label="Galerie" />Photo</span>
        <span class="nd-file-link"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf" multiple id="exp-file-input" class="file-overlay-input" aria-label="Fichier" />PDF / Fichier</span>
      </span>
    </div>
    <span class="badge ${docStatus === 'justifiee' ? 'badge-success' : (docStatus === 'a_justifier' ? 'badge-warning' : 'badge-muted')}" id="exp-doc-badge" style="display:none;">${DOC_STATUS_LABELS[docStatus] || 'Enregistrée'}</span>
    <div id="exp-no-receipt-wrap" style="display:${docStatus === 'a_justifier' && tempAttachments.length === 0 ? 'block' : 'none'};margin-bottom:8px;">
      <input class="input" id="exp-no-receipt-reason" placeholder="Motif (ex : ticket perdu, péage sans reçu)..." value="${esc(noReceiptReason)}" />
    </div>
    <div id="exp-ocr-bar" style="display:${tempAttachments.some((a) => a.mimeType !== 'application/pdf') ? 'flex' : 'none'};gap:6px;margin-bottom:8px;">
      <button type="button" class="btn btn-secondary btn-sm" id="exp-ocr-btn" style="flex:1.4;">${icon('Sparkles', 14)} Lire le ticket</button>
      <button type="button" class="btn btn-secondary btn-sm" id="exp-handwritten-btn" style="flex:1;">${icon('PenLine', 14)} Bon manuscrit</button>
    </div>
    <div class="thumb-grid" id="exp-thumbs" style="margin-bottom:${tempAttachments.length > 0 ? '8px' : '0'};"></div>

    <div class="nd-cat-scroll" id="exp-cats-grid">
      ${orderedCats.map((c) => `
        <button type="button" class="nd-cat-pill ${c.id === selectedCatId ? 'active' : ''}" data-cat-id="${esc(c.id)}">
          ${icon(c.icon || 'Ellipsis', 14)}
          <span>${esc(c.name)}</span>
        </button>
      `).join('')}
    </div>

    <div class="nd-grid2">
      <div class="nd-field" data-nd-dd="exp-adv">
        <label>Avance</label>
        <input type="hidden" id="exp-adv" value="${esc(advInitObj.value)}" />
        <button type="button" class="nd-dd-trigger"><span class="nd-val">${esc(advInitObj.label)}</span>${chevSvg}</button>
        <div class="nd-dd-menu">
          ${advOpts.map((o) => `<button type="button" class="nd-dd-opt ${o.value === advInitObj.value ? 'selected' : ''}" data-dd-val="${esc(o.value)}"><span>${esc(o.label)}</span><span class="nd-chk">${o.value === advInitObj.value ? '✓' : ''}</span></button>`).join('')}
        </div>
      </div>
      <div class="nd-field">
        <label>Date</label>
        ${renderCustomDateInput('exp-date', isEdit ? editExp.date : (draft ? draft.date || todayISO() : todayISO()))}
      </div>
    </div>

    <div class="nd-grid2">
      <div class="nd-field" data-nd-dd="exp-client">
        <label>Client</label>
        <input type="hidden" id="exp-client" value="${esc(initClientVal)}" />
        <button type="button" class="nd-dd-trigger"><span class="nd-val">${esc(initClientVal || 'Aucun client')}</span>${chevSvg}</button>
        <div class="nd-dd-menu">
          ${clientOpts.map((o) => `<button type="button" class="nd-dd-opt ${o.value === initClientVal ? 'selected' : ''}" data-dd-val="${esc(o.value)}"><span>${esc(o.label)}</span><span class="nd-chk">${o.value === initClientVal ? '✓' : ''}</span></button>`).join('')}
        </div>
      </div>
      <div class="nd-field">
        <label>N° Bon (BT)</label>
        <input class="nd-in" id="exp-bt" placeholder="Ex : BT-1042" value="${esc(isEdit ? (editExp.btNumber || '') : (dupExp ? (dupExp.btNumber || '') : (draft ? draft.btNumber || '' : '')))}" />
      </div>
    </div>

    <button type="button" class="nd-more-toggle" id="nd-more-toggle">
      <span>Lieu, paiement &amp; observations</span>
      <span id="nd-more-lbl">${isEdit || dupExp ? 'Masquer ▲' : 'Plus d’options ▼'}</span>
    </button>
    <div class="nd-more-box ${isEdit || dupExp ? 'open' : ''}" id="nd-more-box">
      <div class="nd-grid2">
        <div class="nd-field">
          <label>Lieu</label>
          <input class="nd-in" id="exp-location" placeholder="Ville / Site" value="${esc(isEdit ? (editExp.location || '') : (dupExp ? (dupExp.location || '') : (draft ? draft.location || '' : '')))}" />
        </div>
        <div class="nd-field" data-nd-dd="exp-paymode">
          <label>Paiement</label>
          <input type="hidden" id="exp-paymode" value="${esc(initPayVal)}" />
          <button type="button" class="nd-dd-trigger"><span class="nd-val">${esc(initPayVal)}</span>${chevSvg}</button>
          <div class="nd-dd-menu">
            ${payOpts.map((o) => `<button type="button" class="nd-dd-opt ${o.value === initPayVal ? 'selected' : ''}" data-dd-val="${esc(o.value)}"><span>${esc(o.label)}</span><span class="nd-chk">${o.value === initPayVal ? '✓' : ''}</span></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="nd-field">
        <label>Observations / Motif</label>
        <input class="nd-in" id="exp-notes" placeholder="Détails éventuels..." value="${esc(isEdit ? (editExp.notes || '') : (dupExp ? (dupExp.notes || '') : (draft ? draft.notes || '' : '')))}" />
      </div>
    </div>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="exp-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:1.7" id="exp-save">${isEdit ? 'Enregistrer' : 'Enregistrer'}</button>
  `);

  // Wire custom auto-flipping dropdowns (zero native Android popup)
  document.querySelectorAll('[data-nd-dd]').forEach((field) => {
    const hid = document.getElementById(field.getAttribute('data-nd-dd'));
    const trig = field.querySelector('.nd-dd-trigger');
    const valEl = trig.querySelector('.nd-val');
    const optsEls = field.querySelectorAll('.nd-dd-opt');
    trig.onclick = (e) => {
      e.stopPropagation();
      const wasOpen = field.classList.contains('nd-dd-open');
      document.querySelectorAll('[data-nd-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
      if (!wasOpen) {
        const sheet = field.closest('.modal-sheet') || document.body;
        const fRect = field.getBoundingClientRect();
        const sRect = sheet.getBoundingClientRect();
        const spaceBelow = sRect.bottom - fRect.bottom - 16;
        const spaceAbove = fRect.top - sRect.top - 16;
        field.classList.toggle('nd-dd-up', spaceBelow < 185 && spaceAbove > spaceBelow);
        field.classList.add('nd-dd-open');
      }
    };
    optsEls.forEach((opt) => {
      opt.onclick = (e) => {
        e.stopPropagation();
        optsEls.forEach((o) => { o.classList.remove('selected'); o.querySelector('.nd-chk').textContent = ''; });
        opt.classList.add('selected');
        opt.querySelector('.nd-chk').textContent = '✓';
        const v = opt.getAttribute('data-dd-val');
        const lbl = opt.querySelector('span').textContent;
        if (hid) { hid.value = v; hid.dispatchEvent(new Event('change')); }
        valEl.textContent = lbl;
        field.classList.remove('nd-dd-open');
      };
    });
  });
  const moreToggle = document.getElementById('nd-more-toggle');
  if (moreToggle) {
    moreToggle.onclick = () => {
      document.querySelectorAll('[data-nd-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
      const box = document.getElementById('nd-more-box');
      const open = box.classList.toggle('open');
      const lbl = document.getElementById('nd-more-lbl');
      if (lbl) lbl.textContent = open ? 'Masquer ▲' : 'Plus d’options ▼';
    };
  }
  const modalBodyClick = document.querySelector('#modal-root .modal-sheet');
  if (modalBodyClick) {
    modalBodyClick.addEventListener('click', () => {
      document.querySelectorAll('[data-nd-dd].nd-dd-open').forEach((f) => f.classList.remove('nd-dd-open'));
    });
  }
  const triggerNativeDocScan = async () => {
    if (typeof window !== 'undefined' && window.BMSpendSecure && typeof window.BMSpendSecure.scanDocument === 'function') {
      try {
        const res = await scanDocumentNative();
        if (res && res.dataUrl) {
          tempAttachments.push({
            id: uid('att'),
            name: `ticket_${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
            size: Math.round(res.dataUrl.length * 0.75),
            dataUrl: res.dataUrl,
            createdAt: nowIso(),
            updatedAt: nowIso()
          });
          if (typeof renderThumbs === 'function') renderThumbs();
          const parsed = res.text ? parseOcrText(res.text) : null;
          let filled = 0;
          if (parsed) {
            if (parsed.amount && parsed.amount > 0) {
              const amtEl = document.getElementById('exp-amount');
              if (amtEl) { amtEl.value = String(parsed.amount).replace('.', ','); filled++; }
            }
            if (parsed.date) {
              const de = document.getElementById('exp-date');
              if (de) {
                de.value = parsed.date;
                const lbl = de.parentElement?.querySelector('.bm-date-label');
                if (lbl) lbl.textContent = formatDateFR(parsed.date);
                filled++;
              }
            }
            if (parsed.categoryId) {
              selectedCatId = parsed.categoryId;
              document.getElementById('exp-cats-grid')?.querySelectorAll('.nd-cat-pill').forEach((b) => {
                b.classList.toggle('active', b.getAttribute('data-cat-id') === selectedCatId);
              });
              filled++;
            }
            if (parsed.location) {
              const locEl = document.getElementById('exp-location');
              if (locEl && !locEl.value.trim()) { locEl.value = parsed.location; filled++; }
            }
          }
          if (typeof saveDraft === 'function') saveDraft();
          toast(filled > 0 ? 'Ticket scanné et pré-rempli automatiquement !' : 'Ticket scanné et joint.', 'ok');
          return true;
        }
      } catch (err) {
        if (err && String(err.message || '').toLowerCase().includes('cancel')) return true;
        // Fallback vers caméra classique si ML Kit Document Scanner indisponible
      }
    }
    const cam = document.getElementById('exp-cam-top');
    if (cam) cam.click();
    return false;
  };
  const scanChipEl = document.getElementById('nd-scan-chip');
  if (scanChipEl) {
    scanChipEl.addEventListener('click', (e) => {
      if (typeof window !== 'undefined' && window.BMSpendSecure && typeof window.BMSpendSecure.scanDocument === 'function') {
        e.preventDefault();
        e.stopPropagation();
        triggerNativeDocScan();
      }
    }, true);
  }
  // If launched from "Scanner un ticket", launch Google ML Kit Document Scanner directly!
  if (opts.autoScan && !isEdit) {
    setTimeout(() => { triggerNativeDocScan(); }, 180);
  }

  const mb = document.querySelector('#modal-root .modal-body');
  if (mb) mb.scrollTop = 0;

  const renderThumbs = () => {
    const wrap = document.getElementById('exp-thumbs');
    const badge = document.getElementById('exp-doc-badge');
    const ocrBar = document.getElementById('exp-ocr-bar');
    const chk = document.getElementById('exp-no-receipt-chk');
    const reasonWrap = document.getElementById('exp-no-receipt-wrap');

    if (tempAttachments.length > 0) {
      docStatus = 'justifiee';
      chk.checked = false;
      reasonWrap.style.display = 'none';
    } else {
      docStatus = chk.checked ? 'a_justifier' : 'enregistree';
      reasonWrap.style.display = chk.checked ? 'block' : 'none';
    }
    badge.className = `badge ${docStatus === 'justifiee' ? 'badge-success' : (docStatus === 'a_justifier' ? 'badge-warning' : 'badge-muted')}`;
    badge.textContent = DOC_STATUS_LABELS[docStatus] || 'Enregistrée';
    const sc = document.getElementById('nd-scan-chip'); const sl = document.getElementById('nd-scan-lbl'); if (sc && sl) { sc.classList.toggle('has-file', tempAttachments.length > 0); sl.textContent = tempAttachments.length > 0 ? 'Ticket ✓' : 'Scanner'; }
    ocrBar.style.display = tempAttachments.some((a) => a.mimeType !== 'application/pdf') ? 'flex' : 'none';

    wrap.innerHTML = tempAttachments.map((att, idx) => `
      <div class="thumb-item" data-idx="${idx}">
        ${att.mimeType === 'application/pdf' ? `<div style="text-align:center;font-size:11px;padding:4px;">${icon('ReceiptText', 22)}<div>PDF</div></div>` : `<img src="${esc(safeMediaSrc(att.dataUrl))}" alt="Justificatif" />`}
        <button type="button" class="icon-btn" data-del-att="${idx}" style="position:absolute;top:2px;right:2px;min-width:24px;min-height:24px;width:24px;height:24px;border-radius:999px;background:rgba(16,24,32,0.85);color:#fff;border:none;" aria-label="Supprimer">${icon('X', 12)}</button>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-del-att]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const i = parseInt(btn.getAttribute('data-del-att'), 10);
        tempAttachments.splice(i, 1);
        renderThumbs();
      };
    });
    wrap.querySelectorAll('.thumb-item').forEach((item) => {
      item.onclick = () => {
        const i = parseInt(item.getAttribute('data-idx'), 10);
        const att = tempAttachments[i];
        if (att && att.mimeType !== 'application/pdf') {
          openReceiptSimplePreview(att.dataUrl, {
            onRescan: () => { tempAttachments.splice(i, 1); renderThumbs(); saveDraft(); triggerNativeDocScan(); },
            onDelete: () => { tempAttachments.splice(i, 1); renderThumbs(); saveDraft(); }
          });
        }
      };
    });
  };
  renderThumbs();

  // Auto-save draft on input for new expense
  const saveDraft = () => {
    if (isEdit) return;
    const d = {
      id: 'draft_expense',
      amount: document.getElementById('exp-amount')?.value || '',
      advanceId: document.getElementById('exp-adv')?.value || '',
      categoryId: selectedCatId,
      date: document.getElementById('exp-date')?.value || todayISO(),
      btNumber: document.getElementById('exp-bt')?.value || '',
      clientName: document.getElementById('exp-client')?.value || '',
      location: document.getElementById('exp-location')?.value || '',
      paymentMode: document.getElementById('exp-paymode')?.value || '',
      notes: document.getElementById('exp-notes')?.value || '',
      docStatus,
      markedNoReceipt: tempAttachments.length === 0 && docStatus === 'a_justifier',
      noReceiptReason: document.getElementById('exp-no-receipt-reason')?.value || '',
      attachments: tempAttachments,
      updatedAt: nowIso()
    };
    BMDB.put('drafts', d).then(() => {
      state.drafts = [d];
    }).catch(() => {});
  };

  if (document.getElementById('clear-draft-btn')) {
    document.getElementById('clear-draft-btn').onclick = async () => {
      await BMDB.atomic(['drafts'], (s) => s.drafts.delete('draft_expense'));
      state.drafts = [];
      closeModal();
      openExpenseModal({ advanceId: opts.advanceId });
    };
  }

  const catSheetBtn = document.getElementById('exp-cat-sheet-btn');
  if (catSheetBtn) {
    catSheetBtn.onclick = () => openCategoryPickerSheet(selectedCatId, (catId) => {
      selectedCatId = catId;
      document.getElementById('exp-cats-grid').querySelectorAll('.nd-cat-pill').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-cat-id') === catId);
      });
    });
  }
  document.getElementById('exp-cats-grid').querySelectorAll('[data-cat-id]').forEach((btn) => {
    btn.onclick = () => {
      selectedCatId = btn.getAttribute('data-cat-id');
      document.getElementById('exp-cats-grid').querySelectorAll('.nd-cat-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      saveDraft();
    };
  });

  document.getElementById('exp-no-receipt-chk').onchange = () => { renderThumbs(); saveDraft(); };

  const handleFiles = async (files, fromCam = false) => {
    for (const f of files) {
      try {
        const comp = await compressImageFile(f);
        tempAttachments.push({ id: uid('att'), ...comp, createdAt: nowIso(), updatedAt: nowIso() });
        renderThumbs();
        saveDraft();
        if (comp.mimeType !== 'application/pdf') {
          runAutoOcr(comp.dataUrl);
        }
      } catch (err) {
        toast(err.message, 'err');
      }
    }
  };
  document.getElementById('exp-cam-top').onchange = (e) => handleFiles(e.target.files, true);
  document.getElementById('exp-gal-input').onchange = (e) => handleFiles(e.target.files, false);
  document.getElementById('exp-file-input').onchange = (e) => handleFiles(e.target.files, false);

  const runAutoOcr = async (targetDataUrl = null) => {
    const imgAtt = targetDataUrl ? { dataUrl: targetDataUrl } : tempAttachments.find((a) => a.mimeType !== 'application/pdf');
    if (!imgAtt) return;
    const btn = document.getElementById('exp-ocr-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Lecture OCR du ticket en cours...'; }
    const epoch = state.lockEpoch || 0;
    toast('Lecture OCR du ticket en cours...', 'info');
    try {
      const ocr = await runOcrOnImage(imgAtt.dataUrl, (st, pct) => {
        if (btn) {
          btn.textContent = st === 'recognizing text' ? `Lecture OCR... ${pct != null ? pct + '%' : ''}` : 'Chargement moteur OCR...';
        }
      });
      if (state.locked || (state.lockEpoch || 0) !== epoch || !document.getElementById('exp-amount')) return;
      const curAmt = document.getElementById('exp-amount').value.trim();
      const curDate = document.getElementById('exp-date').value;
      const curLoc = document.getElementById('exp-location').value.trim();
      const hasAnyProposal = !!(ocr.amount || ocr.date || ocr.categoryId || ocr.location);
      if (!hasAnyProposal) {
        toast('Texte non reconnu (bon manuscrit ?) : saisissez le montant directement.', 'warn');
        const amtFocus = document.getElementById('exp-amount');
        if (amtFocus) { amtFocus.focus(); try { amtFocus.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }
      } else {
        const rows = [];
        if (ocr.amount) rows.push({ key: 'amount', label: 'Montant', cur: curAmt ? `${curAmt} MAD` : '—', det: `${ocr.amount.replace('.', ',')} MAD`, raw: ocr.amount.replace('.', ','), checked: !curAmt });
        if (ocr.date) rows.push({ key: 'date', label: 'Date', cur: curDate ? formatDateFR(curDate) : '—', det: formatDateFR(ocr.date), raw: ocr.date, checked: !curDate || curDate === todayISO() });
        if (ocr.categoryId) rows.push({ key: 'categoryId', label: 'Catégorie', cur: getCategory(selectedCatId).name, det: getCategory(ocr.categoryId).name, raw: ocr.categoryId, checked: true });
        if (ocr.location) rows.push({ key: 'location', label: 'Lieu', cur: curLoc || '—', det: ocr.location, raw: ocr.location, checked: !curLoc });

        const ocrOverlay = document.createElement('div');
        ocrOverlay.className = 'modal-backdrop';
        ocrOverlay.style.zIndex = '140';
        ocrOverlay.innerHTML = `
          <div class="modal-sheet" style="max-width:480px;">
            <div class="modal-header">
              <h2 style="font-size:16px;">Résultat de la lecture du ticket</h2>
              <button type="button" class="icon-btn" id="ocr-conf-close">${icon('X', 18)}</button>
            </div>
            <div class="modal-body">
              <p class="small muted" style="margin-top:0;">Sélectionnez les informations détectées à appliquer sans écraser vos saisies manuelles par erreur :</p>
              <div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;">
                <div style="display:grid;grid-template-columns:28px 1fr 1fr 1fr;gap:8px;padding:8px 10px;background:var(--bg-elev);font-size:11px;font-weight:700;color:var(--text-muted);">
                  <span></span><span>Champ</span><span>Valeur actuelle</span><span>Valeur détectée</span>
                </div>
                ${rows.map((r) => `
                  <label style="display:grid;grid-template-columns:28px 1fr 1fr 1fr;gap:8px;padding:9px 10px;border-top:1px solid var(--border);font-size:12px;align-items:center;cursor:pointer;">
                    <input type="checkbox" class="ocr-field-chk" data-key="${r.key}" ${r.checked ? 'checked' : ''} />
                    <strong>${esc(r.label)}</strong>
                    <span class="muted" style="overflow:hidden;text-overflow:ellipsis;">${esc(r.cur)}</span>
                    <span style="color:var(--accent);font-weight:600;overflow:hidden;text-overflow:ellipsis;">${esc(r.det)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" style="flex:1;" id="ocr-keep-btn">Conserver ma saisie</button>
              <button type="button" class="btn btn-primary" style="flex:1.4;" id="ocr-apply-btn">Appliquer les informations sélectionnées</button>
            </div>
          </div>
        `;
        document.body.appendChild(ocrOverlay);
        const closeOcrOverlay = () => ocrOverlay.remove();
        ocrOverlay.querySelector('#ocr-conf-close').onclick = closeOcrOverlay;
        ocrOverlay.querySelector('#ocr-keep-btn').onclick = closeOcrOverlay;
        ocrOverlay.querySelector('#ocr-apply-btn').onclick = () => {
          ocrOverlay.querySelectorAll('.ocr-field-chk:checked').forEach((chk) => {
            const k = chk.getAttribute('data-key');
            const row = rows.find((x) => x.key === k);
            if (!row) return;
            if (k === 'amount') document.getElementById('exp-amount').value = row.raw;
            if (k === 'date') {
              const de = document.getElementById('exp-date');
              de.value = row.raw;
              const lbl = de.parentElement?.querySelector('.bm-date-label');
              if (lbl) lbl.textContent = formatDateFR(row.raw);
            }
            if (k === 'categoryId') {
              selectedCatId = row.raw;
              document.getElementById('exp-cats-grid').querySelectorAll('.nd-cat-pill').forEach((b) => b.classList.toggle('active', b.getAttribute('data-cat-id') === selectedCatId));
            }
            if (k === 'location') document.getElementById('exp-location').value = row.raw;
          });
          saveDraft();
          closeOcrOverlay();
          toast('Informations OCR sélectionnées appliquées.', 'ok');
        };
      }
    } catch (err) {
      toast(err.message, 'warn');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${icon('Sparkles', 16)} Relire le ticket (OCR)`;
      }
    }
  };
  document.getElementById('exp-ocr-btn').onclick = () => runAutoOcr();
  const hwBtn = document.getElementById('exp-handwritten-btn');
  if (hwBtn) {
    hwBtn.onclick = () => {
      triggerHaptic('light');
      const amtEl = document.getElementById('exp-amount');
      if (amtEl) { amtEl.focus(); try { amtEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }
      toast('Mode bon manuscrit : saisissez le montant en regardant la photo.', 'info');
    };
  }

  const expCliEl = document.getElementById('exp-client');
  if (expCliEl) {
    expCliEl.addEventListener('change', () => {
      const cObj = state.clients.find((c) => c.name === expCliEl.value);
      const locEl = document.getElementById('exp-location');
      if (cObj && cObj.city && locEl && !locEl.value.trim()) locEl.value = cObj.city;
      saveDraft();
    });
  }
  ['exp-amount', 'exp-adv', 'exp-date', 'exp-bt', 'exp-client', 'exp-location', 'exp-paymode', 'exp-notes', 'exp-no-receipt-reason'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', saveDraft);
  });

  document.getElementById('exp-cancel').onclick = closeModal;

  const persistExpense = async () => {
    const amountCents = toCents(document.getElementById('exp-amount').value);
    const advanceId = document.getElementById('exp-adv').value;
    const date = document.getElementById('exp-date').value;
    const btNumber = document.getElementById('exp-bt').value.trim();
    const clientName = document.getElementById('exp-client').value.trim();
    const location = document.getElementById('exp-location').value.trim();
    const paymentMode = document.getElementById('exp-paymode').value;
    const notes = document.getElementById('exp-notes').value.trim();
    const reason = document.getElementById('exp-no-receipt-reason').value.trim();
    const adminStatus = 'acceptee';

    if (!isValidISODate(date) || amountCents <= 0) {
      toast('Veuillez saisir un montant positif valide et une date valide.', 'err');
      return;
    }


    const candidate = { date, amountCents, categoryId: selectedCatId, clientName };
    const dups = FinanceEngine.detectDuplicateExpense(candidate, state.expenses, isEdit ? editExp.id : null);

    const doSave = async () => {
      const t = nowIso();
      const expId = isEdit ? editExp.id : uid('exp');
      const expObj = {
        id: expId,
        advanceId,
        amountCents,
        categoryId: selectedCatId,
        date,
        clientName,
        location,
        btNumber,
        paymentMode,
        notes,
        docStatus,
        markedNoReceipt: tempAttachments.length === 0 && docStatus === 'a_justifier',
        noReceiptReason: docStatus === 'a_justifier' ? reason : '',
        adminStatus,
        createdAt: isEdit ? editExp.createdAt : t,
        updatedAt: t
      };

      try {
        await BMDB.atomic(['expenses', 'attachments', 'transactions', 'clients', 'locations', 'auditLogs', 'drafts'], (s) => {
          s.expenses.put(expObj);
          if (isEdit) {
            state.attachments.filter((a) => a.expenseId === expId).forEach((old) => s.attachments.delete(old.id));
          }
          tempAttachments.forEach((att) => {
            s.attachments.put({ ...att, expenseId: expId, advanceId, updatedAt: t });
          });

          const existingTx = isEdit ? state.transactions.find((tx) => tx.expenseId === expId) : null;
          s.transactions.put({
            id: existingTx ? existingTx.id : uid('tx'),
            advanceId,
            expenseId: expId,
            type: 'depense',
            date,
            amountCents,
            clientName,
            notes: `${getCategory(selectedCatId).name}${notes ? ' — ' + notes : ''}`,
            createdAt: existingTx ? existingTx.createdAt : t,
            updatedAt: t
          });

          if (clientName && !state.clients.some((c) => c.name.toLowerCase() === clientName.toLowerCase())) {
            s.clients.put({ id: uid('cli'), name: clientName, city: location, locations: location ? [location] : [], notes: '', status: 'actif', createdAt: t, updatedAt: t });
          }
          if (location && !state.locations.some((l) => l.name.toLowerCase() === location.toLowerCase())) {
            s.locations.put({ id: uid('loc'), name: location, createdAt: t, updatedAt: t });
          }
          if (!isEdit) s.drafts.delete('draft_expense');

          s.auditLogs.put({
            id: uid('log'), entityType: 'expense', entityId: expId,
            action: isEdit ? 'modification' : 'creation',
            details: `${isEdit ? 'Modification' : 'Ajout'} dépense ${getCategory(selectedCatId).name} : ${formatMAD(amountCents)}`,
            createdAt: t, updatedAt: t
          });
        });
        await loadState();
        closeModal();
        toast(isEdit ? 'Dépense mise à jour.' : 'Dépense enregistrée.', 'ok');
        render();
      } catch (err) {
        toast(err.message || 'Erreur lors de la sauvegarde.', 'err');
      }
    };

    const saveBtnEl = document.getElementById('exp-save');
    if (dups.length > 0) {
      confirmAction(
        'Doublon potentiel détecté',
        `Une dépense identique (${formatMAD(amountCents)}, ${getCategory(selectedCatId).name}, le ${formatDateFR(date)}) existe déjà. Enregistrer quand même ?`,
        doSave,
        false
      );
    } else {
      await withButtonLock(saveBtnEl, () => WriteGuard.run('expense_save', doSave));
    }
  };

  document.getElementById('exp-save').onclick = persistExpense;
}

function openAttachmentViewer(attId) {
  const att = state.attachments.find((a) => a.id === attId);
  if (!att) return;
  const exp = state.expenses.find((e) => e.id === att.expenseId);
  let zoom = 1;

  showModal('Justificatif', `
    ${exp ? `<div class="small muted" style="margin-bottom:8px;">${esc(getCategory(exp.categoryId).name)} • ${formatDateFR(exp.date)} • ${formatMAD(exp.amountCents)} ${exp.btNumber ? '• BT ' + esc(exp.btNumber) : ''}</div>` : ''}
    <div style="background:#000;border-radius:12px;overflow:auto;max-height:60vh;display:flex;align-items:center;justify-content:center;padding:8px;">
      ${att.mimeType === 'application/pdf'
        ? `<iframe src="${esc(safeMediaSrc(att.dataUrl))}" style="width:100%;height:55vh;border:none;background:#fff;"></iframe>`
        : `<img id="viewer-img" src="${esc(safeMediaSrc(att.dataUrl))}" style="max-width:100%;transform:scale(1);transition:transform 0.2s;" />`}
    </div>
  `, `
    ${att.mimeType !== 'application/pdf' ? `
      <button class="btn btn-secondary btn-sm" id="vw-zoom">Zoom +</button>
      <button class="btn btn-secondary btn-sm" id="vw-rot">${icon('RotateCw', 16)} Pivoter 90°</button>
    ` : ''}
    <a class="btn btn-primary btn-sm" href="${esc(safeMediaSrc(att.dataUrl))}" download="${esc(att.name || 'justificatif')}" style="flex:1;">${icon('Download', 16)} Télécharger</a>
  `);

  if (att.mimeType !== 'application/pdf') {
    document.getElementById('vw-zoom').onclick = () => {
      zoom = zoom >= 2 ? 1 : zoom + 0.5;
      document.getElementById('viewer-img').style.transform = `scale(${zoom})`;
    };
    document.getElementById('vw-rot').onclick = async () => {
      const rotated = await rotateDataUrl(att.dataUrl, 90);
      att.dataUrl = rotated;
      att.updatedAt = nowIso();
      await BMDB.put('attachments', att);
      document.getElementById('viewer-img').src = rotated;
      toast('Image pivotée et enregistrée.', 'ok');
    };
  }
}

