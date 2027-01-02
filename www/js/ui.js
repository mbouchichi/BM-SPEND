/* BM-SPEND v5.4 — Module: ui.js (Graphiques SVG, pages, câblage événements, initialisation) */
/* =========================================================================
   15. SVG CHARTS (Section 14.3 — Zero external dependencies, real data)
   ========================================================================= */
function renderPieChartSvg(slices) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return '<div class="small muted" style="text-align:center;padding:24px;">Aucune dépense sur cette période</div>';
  const colors = ['#34D399', '#60A5FA', '#A78BFA', '#38BDF8', '#22C55E', '#F472B6', '#94A3B8'];
  let cum = 0;
  const paths = slices.map((s, i) => {
    const pct = s.value / total;
    const startAngle = cum * 2 * Math.PI - Math.PI / 2;
    cum += pct;
    const endAngle = cum * 2 * Math.PI - Math.PI / 2;
    const large = pct > 0.5 ? 1 : 0;
    const x1 = 70 + 55 * Math.cos(startAngle), y1 = 70 + 55 * Math.sin(startAngle);
    const x2 = 70 + 55 * Math.cos(endAngle), y2 = 70 + 55 * Math.sin(endAngle);
    if (pct >= 0.999) {
      return `<circle cx="70" cy="70" r="55" fill="${colors[i % colors.length]}" />`;
    }
    return `<path d="M 70 70 L ${x1.toFixed(1)} ${y1.toFixed(1)} A 55 55 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${colors[i % colors.length]}" />`;
  }).join('');

  const legend = slices.map((s, i) => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:4px;">
      <span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:${colors[i % colors.length]};display:inline-block;"></span>${esc(s.label)}</span>
      <strong class="tabular">${formatMAD(s.value)}</strong>
    </div>
  `).join('');

  return `
    <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
      <svg width="140" height="140" viewBox="0 0 140 140" style="flex-shrink:0;">
        ${paths}
        <circle cx="70" cy="70" r="30" fill="var(--bg-card)" />
      </svg>
      <div style="flex:1;min-width:160px;">${legend}</div>
    </div>
  `;
}

function renderBarChartSvg(bars) {
  if (bars.length === 0) return '<div class="small muted" style="text-align:center;padding:24px;">Aucune donnée mensuelle</div>';
  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  const w = 320, h = 130, barW = Math.min(34, Math.floor((w - 20) / bars.length) - 8);
  const svgBars = bars.map((b, i) => {
    const bh = Math.max(4, Math.round((b.value / maxVal) * 86));
    const x = 14 + i * ((w - 28) / bars.length);
    const y = 98 - bh;
    return `
      <rect x="${x.toFixed(1)}" y="${y}" width="${barW}" height="${bh}" rx="4" fill="var(--btn-primary)" />
      <text x="${(x + barW / 2).toFixed(1)}" y="116" font-size="9" fill="var(--text-secondary)" text-anchor="middle">${esc(b.label)}</text>
    `;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:140px;display:block;">${svgBars}</svg>`;
}

/* =========================================================================
   16. PAGE RENDERERS
   ========================================================================= */
function renderHeader() {
  const alerts = FinanceEngine.computeSmartAlerts(state);
  return `
    <header class="top-header">
      <div class="top-header-inner">
      <div class="brand">
        <div class="brand-logo">
          <img src="icons/icon-192.png" alt="BM-Spend" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />
        </div>
        <div style="min-width:0;">
          <div class="brand-title">BM-Spend</div>
          <div class="brand-sub">Gestion des frais professionnels</div>
        </div>
      </div>
      <div class="header-actions">
        <button class="icon-btn" id="hdr-bell-btn" aria-label="Notifications" style="border:none;background:transparent;">
          ${icon('Bell', 20)}
          ${alerts.length > 0 ? `<span class="badge-dot">${alerts.length}</span>` : ''}
        </button>
      </div>
      </div>
    </header>
  `;
}

function renderHome() {
  const activeAdvs = state.advances.filter((a) => a.status === 'en_cours');
  if (typeof state.homeCardIdx !== 'number' || state.homeCardIdx >= activeAdvs.length) state.homeCardIdx = 0;
  if (state.homeCardIdx < 0) state.homeCardIdx = 0;
  const mainAdv = activeAdvs[state.homeCardIdx] || null;
  const globalSum = FinanceEngine.computeGlobalSummary(state);
  const recentExps = (mainAdv ? state.expenses.filter((e) => e.advanceId === mainAdv.id) : state.expenses).slice(0, 4);

  const chipSvg = `<svg class="bm-chip-svg" viewBox="0 0 40 28" fill="none">
    <defs><linearGradient id="bmChipG" x1="0" y1="0" x2="40" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#D7DCE5"/><stop offset="1" stop-color="#8B95A5"/></linearGradient></defs>
    <rect x="0.5" y="0.5" width="39" height="27" rx="5.5" fill="url(#bmChipG)" stroke="rgba(255,255,255,0.35)"/>
    <path d="M13 0.5V27.5M27 0.5V27.5M0.5 10H13M0.5 18H13M27 10H39.5M27 18H39.5M13 14H27" stroke="rgba(15,23,42,0.35)" stroke-width="1"/>
  </svg>`;

  const cardsHtml = activeAdvs.map((adv, idx) => {
    const s = FinanceEngine.computeAdvanceSummary(adv.id, state);
    if (!s) return '';
    const advExps = state.expenses.filter((e) => e.advanceId === adv.id);
    const expCount = advExps.length;
    const missing = advExps.filter((e) => !isExpenseJustified(e, state.attachments)).length;
    const isOver = s.balanceCents < 0;
    const isReady = expCount > 0 && s.balanceCents === 0 && missing === 0;
    const cls = isOver ? 'is-over' : (isReady ? 'is-ready' : (idx === 1 ? 'is-purple' : ''));
    const pillBg = isOver
      ? 'rgba(248,113,113,0.18)'
      : expCount === 0
        ? 'rgba(255,255,255,0.08)'
        : (missing === 0 ? 'rgba(34,197,94,0.16)' : 'rgba(245,158,11,0.16)');
    const pillColor = isOver
      ? '#FCA5A5'
      : expCount === 0
        ? '#CBD5E1'
        : (missing === 0 ? '#4ADE80' : '#FBBF24');
    const pillTxt = isOver
      ? `⚠ Dépassement : ${formatMAD(Math.abs(s.balanceCents))}`
      : expCount === 0
        ? 'Aucune dépense'
        : isReady
          ? '✓ Prête à solder'
          : (missing === 0 ? '✓ Tous les tickets prêts' : `${missing} ticket(s) manquant(s)`);

    return `
      <div class="bm-bank-card ${cls}" data-open-adv="${esc(adv.id)}" data-card-idx="${idx}">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <span class="small muted" style="letter-spacing:0.6px;font-weight:700;font-size:11px;">AVANCE EN COURS</span>
          <span class="small" style="font-weight:700;color:#E2E8F0;font-size:12px;">N° ${esc(adv.reference)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
          ${chipSvg}
          <span class="muted" style="font-size:14px;opacity:0.7;">)))</span>
        </div>
        <div class="small muted" style="font-size:11.5px;">Solde disponible • Reçue le ${formatDateFR(adv.date)}</div>
        <div class="tabular" style="font-size:26px;font-weight:800;margin:2px 0 3px;letter-spacing:-0.4px;color:${isOver ? '#FCA5A5' : '#FFFFFF'};">${formatMAD(s.balanceCents)}</div>
        <div class="small muted tabular" style="margin-bottom:9px;font-size:12px;">Avance reçue : <strong style="color:#E2E8F0;">${formatMAD(s.totalReceivedCents)}</strong></div>
        <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:650;background:${pillBg};color:${pillColor};">
          ${pillTxt}
        </div>
      </div>
    `;
  }).join('');

  return `
    ${renderHeader()}
    ${activeAdvs.length > 0 ? `
      <div class="bm-card-track" id="bm-card-track">
        ${cardsHtml}
      </div>
      ${activeAdvs.length > 1 ? `
        <div class="bm-carousel-dots" id="bm-car-dots">
          ${activeAdvs.map((_, idx) => `<span class="bm-dot ${idx === state.homeCardIdx ? 'active' : ''}" data-car-dot="${idx}"></span>`).join('')}
        </div>
      ` : ''}
    ` : `
      <div class="card" style="text-align:center;border:1px dashed rgba(255,255,255,0.18) !important;margin-bottom:12px;padding:18px 14px;">
        <div style="font-size:15.5px;font-weight:750;margin-bottom:4px;">Bienvenue sur BM-Spend</div>
        <div class="small muted" style="margin-bottom:14px;line-height:1.45;">Commence par renseigner ton identité ou crée ta première avance pour suivre tes dépenses et générer tes relevés.</div>
        <div style="display:flex;gap:8px;justify-content:center;">
          <button type="button" class="btn btn-secondary btn-sm" id="home-setup-profile-btn" style="flex:1;">${icon('User', 15)} Mon identité</button>
          <button type="button" class="btn btn-primary btn-sm" id="home-new-adv-btn" style="flex:1.25;">${icon('Plus', 15)} Première avance</button>
        </div>
      </div>
    `}

    <div class="bm-tile-grid">
      <button type="button" class="bm-action-tile" id="home-quick-exp">
        <span class="bm-tile-ico" style="background:rgba(94,114,235,0.18);color:#6C8CFF;">${icon('Plus', 19)}</span>
        <span>Nouvelle dépense</span>
      </button>
      <button type="button" class="bm-action-tile" id="home-quick-scan">
        <span class="bm-tile-ico" style="background:rgba(56,189,248,0.16);color:#38BDF8;">${icon('ScanTicket', 20)}</span>
        <span>Scanner un ticket</span>
      </button>
    </div>

    <div class="set-sec-label">Soldes</div>
    <div class="bm-soldes-card">
      <div class="bm-soldes-cell" data-nav="advances">
        <div class="small muted">À restituer</div>
        <div class="tabular" style="font-size:16px;font-weight:750;color:#60A5FA;margin-top:3px;">${formatMAD(state.advances.filter((a) => a.status !== 'regularisee' && a.status !== 'archivee').reduce((sum, a) => { const sm = FinanceEngine.computeAdvanceSummary(a.id, state); return sum + (sm && sm.balanceCents > 0 ? sm.balanceCents : 0); }, 0))}</div>
      </div>
      <div class="bm-soldes-cell" data-nav="receivables">
        <div class="small muted">À récupérer</div>
        <div class="tabular" style="font-size:16px;font-weight:750;color:#F87171;margin-top:3px;">${formatMAD(Math.max(0, FinanceEngine.computePersonalPool(state).remainingOwedCents || 0))}</div>
      </div>
    </div>
    ${(() => {
      const uaList = (state.expenses || []).filter((e) => !e.advanceId);
      if (uaList.length === 0) return '';
      const uaSum = uaList.reduce((s, e) => s + (e.amountCents || 0), 0);
      return `
      <button type="button" class="bm-pending-btn" id="home-pending-btn">
        <span class="bm-pending-ico">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          <span class="bm-pending-cnt">${uaList.length}</span>
        </span>
        <span class="bm-pending-mid">
          <div class="bm-pending-title">Dépenses sans avance</div>
          <div class="bm-pending-sub">${uaList.length} dépense${uaList.length > 1 ? 's' : ''} à affecter</div>
        </span>
        <span class="bm-pending-right">
          <span class="bm-pending-amt tabular">${formatMAD(uaSum)}</span>
          <span class="bm-pending-chev">›</span>
        </span>
      </button>`;
    })()}

    <div style="display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px;">
      <span class="set-sec-label" id="bm-recent-title" style="margin:0;">Dernières dépenses${mainAdv ? ` • N° ${esc(mainAdv.reference)}` : ''}</span>
      ${mainAdv ? `<button type="button" class="link-btn small" id="bm-recent-open" data-open-adv="${esc(mainAdv.id)}">Ouvrir ›</button>` : ''}
    </div>
    <div class="card card-compact" id="bm-recent-exps">
      ${recentExps.length === 0 ? '<div class="small muted" style="text-align:center;padding:6px 0;">Aucune dépense sur cette avance.</div>' : recentExps.map((e) => {
        const hasAtt = state.attachments.some((a) => a.expenseId === e.id);
        const isJust = e.docStatus === 'justifiee' && hasAtt;
        return `
        <div class="list-row" data-open-exp="${esc(e.id)}" style="cursor:pointer;">
          <div style="min-width:0;">
            <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(getCategory(e.categoryId).name)}${e.clientName ? ` · ${esc(e.clientName)}` : ''}</div>
            <div class="small muted">${formatDateFR(e.date)}${e.btNumber ? ` · ${esc(e.btNumber)}` : ''}${!e.advanceId ? '<span class="bm-unassigned-tag">Sans avance</span>' : ''}</div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div class="tabular" style="font-weight:700;">${formatMAD(e.amountCents)}</div>
            <div style="font-size:10.5px;font-weight:600;margin-top:2px;color:${isJust ? '#34D399' : '#FBBF24'};">${isJust ? 'Justifiée' : 'Non justifiée'}</div>
          </div>
        </div>`;
      }).join('')}
    </div>
  `;
}

function renderAdvances() {
  const filter = state.routeParams.filter || 'en_cours';
  const q = (state.routeParams.q || '').toLowerCase();
  const filtered = state.advances.filter((a) => {
    if (filter === 'archives') {
      if (a.status !== 'regularisee' && a.status !== 'archivee') return false;
    } else if (filter !== 'all' && a.status !== filter) return false;
    if (q && !`${a.reference} ${a.mission} ${a.clientName} ${a.location}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const cntEnCours = state.advances.filter((a) => a.status === 'en_cours').length;
  const cntRegul = state.advances.filter((a) => a.status === 'a_regulariser' || a.status === 'releve_transmis').length;
  const cntArch = state.advances.filter((a) => a.status === 'regularisee' || a.status === 'archivee').length;

  const filters = [
    ['en_cours', `En cours (${cntEnCours})`],
    ['a_regulariser', `À régulariser (${cntRegul})`],
    ['archives', `Archives (${cntArch})`],
    ['all', `Toutes (${state.advances.length})`]
  ];

  return `
    ${renderHeader()}
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <h1 class="page-title" style="margin:0;">Mes avances</h1>
      <button class="btn btn-primary btn-sm" id="adv-new-btn">${icon('Plus', 16)} Nouvelle avance</button>
    </div>

    <div class="pills-row">
      ${filters.map(([k, lbl]) => `<button class="pill ${filter === k ? 'active' : ''}" data-adv-filter="${k}">${lbl}</button>`).join('')}
    </div>

    <div class="search-box">
      ${icon('Search', 18)}
      <input class="input" id="adv-search" placeholder="Rechercher référence, client, lieu..." value="${esc(state.routeParams.q || '')}" />
    </div>

    ${filtered.length === 0 ? `
      <div class="card" style="text-align:center;">
        <div class="muted" style="margin-bottom:10px;">Aucune avance dans cette catégorie.</div>
        <button class="btn btn-primary btn-sm" id="adv-empty-new">${icon('Plus', 16)} Créer une avance</button>
      </div>
    ` : filtered.map((adv) => {
      const s = FinanceEngine.computeAdvanceSummary(adv.id, state);
      const isLocked = adv.status === 'regularisee' || adv.status === 'archivee';
      return `
        <div class="card" data-open-adv="${esc(adv.id)}" style="cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:17px;">${esc(adv.reference)}</strong>
            <span class="badge ${adv.status === 'regularisee' ? 'badge-success' : (adv.status === 'a_regulariser' ? 'badge-warning' : 'badge-info')}">${ADVANCE_STATUS_LABELS[adv.status]}</span>
          </div>
          <div class="small muted" style="margin-top:2px;">${esc(adv.location || adv.clientName || adv.mission)}</div>
          <div class="balance-hero tabular ${s.balanceCents < 0 ? 'balance-neg' : 'balance-pos'}" style="font-size:28px;margin:10px 0 4px;">${formatMAD(s.balanceCents)}</div>
          <div class="small muted tabular" style="margin-bottom:12px;">Dépensé : ${formatMAD(s.expensesCents)} / ${formatMAD(s.totalReceivedCents)}</div>
          ${!isLocked ? `<button class="btn btn-secondary btn-sm btn-block" data-quick-add-exp="${esc(adv.id)}" style="border-radius:999px;">Ajouter une dépense</button>` : ''}
        </div>
      `;
    }).join('')}
  `;
}

function renderAdvanceDetail() {
  const advId = state.routeParams.advanceId;
  const adv = state.advances.find((a) => a.id === advId);
  if (!adv) return `<div class="card">Avance introuvable. <button class="link-btn" data-nav="advances">Retour</button></div>`;
  const s = FinanceEngine.computeAdvanceSummary(advId, state);
  const tab = state.routeParams.tab || 'expenses';
  const isReadOnly = adv.status === 'regularisee' || adv.status === 'archivee';

  const exps = state.expenses.filter((e) => e.advanceId === advId);
  const txs = state.transactions.filter((t) => t.advanceId === advId).sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
  const atts = state.attachments.filter((a) => a.advanceId === advId);
  const logs = state.auditLogs.filter((l) => l.entityId === advId);

  return `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
      <button class="icon-btn" id="adv-det-back" aria-label="Retour">${icon('ChevronLeft', 20)}</button>
      <div style="min-width:0;flex:1;">
        <div style="display:flex;align-items:center;gap:8px;">
          <strong style="font-size:18px;">${esc(adv.reference)}</strong>
          <span class="badge ${adv.status === 'regularisee' ? 'badge-success' : 'badge-info'}">${ADVANCE_STATUS_LABELS[adv.status]}</span>
        </div>
        <div class="small muted">${esc(adv.mission)} • ${formatDateFR(adv.date)}</div>
      </div>
      ${!isReadOnly ? `<button class="icon-btn" id="det-edit" aria-label="Modifier">${icon('Pencil', 18)}</button>` : ''}
      ${!isReadOnly && exps.length === 0 ? `<button class="icon-btn" id="det-delete" aria-label="Supprimer l'avance" style="color:var(--error);">${icon('Trash2', 18)}</button>` : ''}
    </div>

    <div class="card">
      <div class="small muted">Solde actuel</div>
      <div class="balance-hero tabular ${s.balanceCents < 0 ? 'balance-neg' : (s.balanceCents === 0 ? 'balance-zero' : 'balance-pos')}" style="margin:4px 0 8px;">${formatMAD(s.balanceCents)}</div>
      <div class="progress-track"><div class="progress-fill ${s.balanceCents < 0 ? 'fill-err' : (s.totalReceivedCents > 0 && s.balanceCents / s.totalReceivedCents <= 0.2 ? 'fill-warn' : 'fill-teal')}" style="width:${Math.min(100, Math.round(s.spentRatio * 100))}%;"></div></div>
      <div class="grid-2" style="margin-top:10px;">
        <div>
          <div class="small muted">Initial</div>
          <div class="amount-sec tabular">${formatMAD(s.initialCents)}</div>
        </div>
        <div>
          <div class="small muted">Dépenses</div>
          <div class="amount-sec tabular">${formatMAD(s.expensesCents)}</div>
        </div>
      </div>
      ${(s.complementsCents || s.reimbursementsCents || s.restitutionsCents || s.transfersInCents || s.transfersOutCents) ? `
        <div class="small muted tabular" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px;">
          ${s.complementsCents ? `<span>Compléments : +${formatMAD(s.complementsCents)}</span>` : ''}
          ${s.reimbursementsCents ? `<span>Remboursements : +${formatMAD(s.reimbursementsCents)}</span>` : ''}
          ${s.restitutionsCents ? `<span>Restitutions : -${formatMAD(s.restitutionsCents)}</span>` : ''}
          ${(s.transfersInCents - s.transfersOutCents) !== 0 ? `<span>Transferts : ${formatMAD(s.transfersInCents - s.transfersOutCents)}</span>` : ''}
        </div>
      ` : ''}
    </div>

    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
      <div class="grid-2">
        ${!isReadOnly
          ? `<button class="btn btn-primary btn-sm" id="det-add-exp">${icon('Plus', 16)} Dépense</button>`
          : `<button class="btn btn-danger btn-sm" id="det-reopen">${icon('RotateCcw', 16)} Réouvrir</button>`}
        <button class="btn btn-secondary btn-sm" id="det-pdf">${icon('Download', 16)} Relevé PDF</button>
      </div>
      ${!isReadOnly ? `
        <button class="btn btn-secondary btn-sm btn-block" id="det-close" style="border-color:var(--btn-primary);color:var(--accent);">${icon('CircleCheck', 16)} Clôturer</button>
        <button class="btn btn-secondary btn-sm btn-block" id="det-comp">${icon('Plus', 16)} Complément d’avance</button>
      ` : ''}
    </div>

    <div class="pills-row">
      <button class="pill ${tab === 'expenses' ? 'active' : ''}" data-det-tab="expenses">Dépenses (${exps.length})</button>
      <button class="pill ${tab === 'movements' ? 'active' : ''}" data-det-tab="movements">Mouvements (${txs.length})</button>
      <button class="pill ${tab === 'receipts' ? 'active' : ''}" data-det-tab="receipts">Justificatifs (${atts.length})</button>
      <button class="pill ${tab === 'history' ? 'active' : ''}" data-det-tab="history">Historique (${logs.length})</button>
    </div>

    <div class="card card-compact">
      ${tab === 'expenses' ? (exps.length === 0 ? '<div class="small muted">Aucune dépense.</div>' : exps.map((e) => {
        const cat = getCategory(e.categoryId);
        return `
          <div class="list-row" data-open-exp="${esc(e.id)}" style="cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div class="row-icon">${icon(cat.icon || 'Ellipsis', 18)}</div>
              <div style="min-width:0;">
                <div style="font-weight:600;">${esc(cat.name)} ${e.btNumber ? '• BT ' + esc(e.btNumber) : ''}</div>
                <div class="small muted">${formatDateFR(e.date)} ${e.clientName ? '• ' + esc(e.clientName) : ''}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div class="tabular" style="font-weight:700;">${formatMAD(e.amountCents)}</div>
              <span class="badge ${e.docStatus === 'justifiee' && atts.some((a) => a.expenseId === e.id) ? 'badge-success' : 'badge-warning'}">${e.docStatus === 'justifiee' && atts.some((a) => a.expenseId === e.id) ? 'Justifiée' : (DOC_STATUS_LABELS[e.docStatus] || 'Sans justificatif')}</span>
            </div>
          </div>
        `;
      }).join('')) : ''}

      ${tab === 'movements' ? (txs.length === 0 ? '<div class="small muted">Aucun mouvement.</div>' : txs.map((tx) => {
        const isOut = tx.type === 'depense' || tx.type === 'restitution' || tx.type === 'transfert_sortant';
        return `
        <div class="list-row">
          <div>
            <div style="font-weight:600;">${esc(tx.notes || (tx.type === 'restitution' ? 'Argent rendu à l’entreprise' : tx.type))}</div>
            <div class="small muted">${formatDateFR(tx.date)}${tx.mode ? ` • ${esc(tx.mode)}` : ''}</div>
          </div>
          <strong class="tabular ${isOut ? 'balance-neg' : 'balance-pos'}">${isOut ? '-' : '+'}${formatMAD(tx.amountCents)}</strong>
        </div>
      `; }).join('')) : ''}

      ${tab === 'receipts' ? (atts.length === 0 ? '<div class="small muted">Aucun justificatif.</div>' : `<div class="thumb-grid">${atts.map((a) => `
        <div class="thumb-item" data-view-att="${esc(a.id)}">${a.mimeType === 'application/pdf' ? 'PDF' : `<img src="${esc(safeMediaSrc(a.dataUrl))}" />`}</div>
      `).join('')}</div>`) : ''}

      ${tab === 'history' ? (logs.length === 0 ? '<div class="small muted">Aucun historique.</div>' : logs.map((l) => `
        <div class="list-row">
          <div>
            <div style="font-weight:600;">${esc(l.details)}</div>
            <div class="small muted">${formatDateFR(l.createdAt)}</div>
          </div>
        </div>
      `).join('')) : ''}
    </div>
  `;
}

function getClosedReportsBalance() {
  const pool = FinanceEngine.computePersonalPool(state);
  const recoverCents = Math.max(0, (pool.advancedByMeCents || 0) - (pool.reimbursedByCompanyCents || 0));
  const recoverSources = (pool.sources || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const returnItems = (state.advances || [])
    .filter((a) => a.status === 'regularisee' || a.status === 'archivee')
    .map((a) => ({ adv: a, sum: FinanceEngine.computeAdvanceSummary(a.id, state) }))
    .filter((x) => x.sum && x.sum.balanceCents > 0)
    .sort((a, b) => (b.adv.closedAt || b.adv.date || '').localeCompare(a.adv.closedAt || a.adv.date || ''));
  const returnCents = returnItems.reduce((sum, x) => sum + x.sum.balanceCents, 0);

  const restitutionsList = (state.transactions || [])
    .filter((t) => t.type === 'restitution')
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

  return {
    pool,
    recoverCents,
    recoverSources,
    reimbursements: pool.reimbursements || [],
    returnCents,
    returnItems,
    restitutionsList,
    netCents: recoverCents - returnCents
  };
}

function openReportsRecoverModal() {
  const b = getClosedReportsBalance();
  showModal('À récupérer', `
    <div style="background:var(--bg-card-2,rgba(255,255,255,0.03));border:1px solid var(--border);border-radius:15px;padding:14px;text-align:center;margin-bottom:12px;">
      <div class="small muted" style="font-weight:700;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:5px;">Dépassements avances clôturées</div>
      <div class="tabular" style="font-size:28px;font-weight:800;color:#34D399;">${formatMAD(b.recoverCents)}</div>
    </div>
    <button type="button" class="btn btn-primary btn-block" id="rep-modal-rec-pdf" style="margin-bottom:12px;min-height:42px;">
      ${icon('ReceiptText', 17)} Générer le relevé PDF
    </button>
    <div class="bl-sec-title" style="margin-top:4px;">Avances concernées (${b.recoverSources.length})</div>
    <div class="bl-list-card">
      ${b.recoverSources.length === 0
        ? '<div class="bl-empty">Aucun dépassement clôturé à récupérer.</div>'
        : b.recoverSources.map((s) => `
          <div class="bl-item" data-rep-modal-adv="${esc(s.advanceId)}">
            <div class="bl-item-ico green">${icon('Wallet', 16)}</div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:750;font-size:13px;">Avance #${esc(s.reference)}</div>
              <div class="small muted">Clôturée · ${formatDateFR(s.date)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              <span class="tabular" style="font-weight:800;font-size:13px;color:#34D399;white-space:nowrap;">${formatMAD(s.amountCents)}</span>
              <button type="button" class="bl-item-btn" data-rep-modal-reimb="1">Rembourser</button>
            </div>
          </div>
        `).join('')}
    </div>
    <div class="bl-sec-title">Remboursements reçus (${b.reimbursements.length})</div>
    <div class="bl-list-card">
      ${b.reimbursements.length === 0
        ? '<div class="bl-empty">Aucun remboursement enregistré.</div>'
        : b.reimbursements.map((r) => `
          <div class="bl-item" style="cursor:default;">
            <div class="bl-item-ico green">${icon('CheckCircle2', 16)}</div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:700;font-size:13px;">${formatDateFR(r.date)} · ${esc(r.mode || 'Virement')}</div>
              ${r.notes ? `<div class="small muted">${esc(r.notes)}</div>` : ''}
            </div>
            <span class="tabular" style="font-weight:800;font-size:13px;color:#34D399;white-space:nowrap;">-${formatMAD(r.amountCents)}</span>
          </div>
        `).join('')}
    </div>
  `, `<button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>`);
  document.getElementById('rep-modal-rec-pdf')?.addEventListener('click', () => {
    closeModal();
    document.getElementById('rep-pdf-official')?.click();
  });
  document.querySelectorAll('[data-rep-modal-adv]').forEach((el) => {
    el.onclick = () => {
      const aid = el.getAttribute('data-rep-modal-adv');
      closeModal();
      if (aid) navigate('advance-detail', { advanceId: aid });
    };
  });
  document.querySelectorAll('[data-rep-modal-reimb]').forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      closeModal();
      if (typeof openPersonalReimbursementModal === 'function') openPersonalReimbursementModal();
    };
  });
}

function openReportsReturnModal() {
  const b = getClosedReportsBalance();
  showModal('À restituer', `
    <div style="background:var(--bg-card-2,rgba(255,255,255,0.03));border:1px solid var(--border);border-radius:15px;padding:14px;text-align:center;margin-bottom:12px;">
      <div class="small muted" style="font-weight:700;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:5px;">Reliquats avances clôturées</div>
      <div class="tabular" style="font-size:28px;font-weight:800;color:#F87171;">${formatMAD(b.returnCents)}</div>
    </div>
    <button type="button" class="btn btn-primary btn-block" id="rep-modal-ret-pdf" style="margin-bottom:12px;min-height:42px;">
      ${icon('ReceiptText', 17)} Générer le relevé PDF
    </button>
    <div class="bl-sec-title" style="margin-top:4px;">Reliquats à rendre (${b.returnItems.length})</div>
    <div class="bl-list-card">
      ${b.returnItems.length === 0
        ? '<div class="bl-empty">Aucun reliquat clôturé à restituer.</div>'
        : b.returnItems.map(({ adv, sum }) => `
          <div class="bl-item" data-rep-modal-ret-adv="${esc(adv.id)}">
            <div class="bl-item-ico">${icon('Wallet', 16)}</div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:750;font-size:13px;">Avance #${esc(adv.reference)}</div>
              <div class="small muted">Clôturée · ${formatDateFR(adv.closedAt || adv.date)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              <span class="tabular" style="font-weight:800;font-size:13px;color:#F87171;white-space:nowrap;">${formatMAD(sum.balanceCents)}</span>
              <span class="bl-item-btn">Voir</span>
            </div>
          </div>
        `).join('')}
    </div>
    <div class="bl-sec-title">Restitutions enregistrées (${b.restitutionsList.length})</div>
    <div class="bl-list-card">
      ${b.restitutionsList.length === 0
        ? '<div class="bl-empty">Aucune restitution enregistrée.</div>'
        : b.restitutionsList.slice(0, 12).map((t) => {
          const adv = state.advances.find((a) => a.id === t.advanceId);
          return `
            <div class="bl-item" style="cursor:default;">
              <div class="bl-item-ico green">${icon('CheckCircle2', 16)}</div>
              <div style="flex:1;min-width:0;">
                <div style="font-weight:700;font-size:13px;">${adv ? `Avance #${esc(adv.reference)}` : 'Restitution'}</div>
                <div class="small muted">${formatDateFR(t.date)}${t.mode ? ` · ${esc(t.mode)}` : ''}</div>
              </div>
              <span class="tabular" style="font-weight:800;font-size:13px;color:#34D399;white-space:nowrap;">${formatMAD(t.amountCents)}</span>
            </div>
          `;
        }).join('')}
    </div>
  `, `<button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>`);
  document.getElementById('rep-modal-ret-pdf')?.addEventListener('click', () => {
    closeModal();
    document.getElementById('rep-pdf-official')?.click();
  });
  document.querySelectorAll('[data-rep-modal-ret-adv]').forEach((el) => {
    el.onclick = () => {
      const aid = el.getAttribute('data-rep-modal-ret-adv');
      closeModal();
      if (aid) navigate('advance-detail', { advanceId: aid });
    };
  });
}

function renderReports() {
  const period = state.routeParams.period || 'all';
  const selAdvId = (state.routeParams.advanceId || '').trim();
  const selAdv = selAdvId ? (state.advances.find((a) => a.id === selAdvId) || null) : null;
  const now = new Date();
  const todayStr = todayISO();
  const curMonth = todayStr.slice(0, 7);
  const d3m = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const start3m = `${d3m.getFullYear()}-${String(d3m.getMonth() + 1).padStart(2, '0')}-01`;
  const rangeFrom = state.routeParams.dateFrom || start3m;
  const rangeTo = state.routeParams.dateTo || todayStr;

  // Closed-advances-only balance (independent of period filter pills)
  const bal = getClosedReportsBalance();
  const net = bal.netCents;
  const netColor = net > 0 ? '#34D399' : (net < 0 ? '#F87171' : 'var(--text)');
  const netBadge = net > 0
    ? '<span class="rep-net-pill recover">À récupérer</span>'
    : (net < 0 ? '<span class="rep-net-pill return">À restituer</span>' : '');
  const netSign = net > 0 ? '+' : (net < 0 ? '-' : '');
  const netIco = net > 0
    ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.4"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`
    : (net < 0
      ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2.4"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`
      : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2.4"><path d="M5 12h14"/></svg>`);

  // Period-filtered expenses for analytics below ONLY
  const filtered = state.expenses.filter((e) => {
    const dt = e.date || '';
    if (period === 'adv' && selAdv) return e.advanceId === selAdv.id;
    if (period === 'month') return dt.slice(0, 7) === curMonth;
    if (period === '3m') return dt >= start3m && dt <= todayStr;
    if (period === 'range') return dt >= rangeFrom && dt <= rangeTo;
    if (selAdv) return e.advanceId === selAdv.id;
    return true;
  });

  const totalExp = filtered.reduce((s, e) => s + (e.amountCents || 0), 0);

  // Category aggregation for BM-Spend donut
  const byCat = {};
  filtered.forEach((e) => {
    const c = getCategory(e.categoryId);
    byCat[c.name] = (byCat[c.name] || 0) + (e.amountCents || 0);
  });
  const slices = Object.entries(byCat).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const donutColors = ['#34D399', '#60A5FA', '#A78BFA', '#38BDF8', '#94A3B8', '#22C55E', '#F472B6'];
  const circ = 2 * Math.PI * 14;
  let offset = 0;
  const donutCircles = slices.map((s, idx) => {
    const frac = totalExp > 0 ? (s.value / totalExp) : 0;
    const dash = frac * circ;
    const curOff = offset;
    offset += dash;
    return `<circle cx="18" cy="18" r="14" fill="none" stroke="${donutColors[idx % donutColors.length]}" stroke-width="5.2" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-curOff).toFixed(2)}" transform="rotate(-90 18 18)" />`;
  }).join('');
  const shortAmt = (cents) => Math.round(cents / 100).toLocaleString('fr-FR');
  const compactK = (cents) => {
    const v = cents / 100;
    if (v >= 1000) return `${(v / 1000).toFixed(1).replace('.', ',')}k`;
    return `${Math.round(v)}`;
  };

  // Monthly aggregation
  const frMonths = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const frMonthsLong = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const byMonth = {};
  filtered.forEach((e) => {
    const m = (e.date || '').slice(0, 7);
    if (!m || m.length < 7) return;
    if (!byMonth[m]) byMonth[m] = { key: m, value: 0, count: 0, cats: {} };
    byMonth[m].value += (e.amountCents || 0);
    byMonth[m].count += 1;
    const cn = getCategory(e.categoryId).name;
    byMonth[m].cats[cn] = (byMonth[m].cats[cn] || 0) + (e.amountCents || 0);
  });
  const monthBars = Object.values(byMonth).sort((a, b) => a.key.localeCompare(b.key)).slice(-6);
  const maxBar = monthBars.reduce((mx, b) => Math.max(mx, b.value), 1);
  const selMonthKey = (state.routeParams.selMonth && byMonth[state.routeParams.selMonth])
    ? state.routeParams.selMonth
    : (monthBars.length > 0 ? monthBars[monthBars.length - 1].key : '');
  const selMonthObj = selMonthKey ? byMonth[selMonthKey] : null;
  const selTopCat = selMonthObj ? Object.entries(selMonthObj.cats).sort((a, b) => b[1] - a[1])[0] : null;

  // Client aggregation
  const byCli = {};
  filtered.forEach((e) => {
    const nm = (e.clientName || '').trim() || 'Sans client';
    if (!byCli[nm]) byCli[nm] = { name: nm, value: 0, count: 0, lastDate: e.date || '' };
    byCli[nm].value += (e.amountCents || 0);
    byCli[nm].count += 1;
    if ((e.date || '') > byCli[nm].lastDate) byCli[nm].lastDate = e.date || '';
  });
  const topClients = Object.values(byCli).sort((a, b) => {
    if (a.name === 'Sans client') return 1;
    if (b.name === 'Sans client') return -1;
    return b.value - a.value;
  }).slice(0, 6);

  return `
    ${renderHeader()}
    <h1 class="page-title" style="margin-bottom:2px;">Rapports</h1>
    <div class="small muted" style="margin-bottom:2px;">Avances clôturées, analyses et exports</div>

    <div class="rep-net-card">
      <div style="min-width:0;">
        <div class="rep-net-head">
          <span class="rep-net-title">Balance nette</span>
          ${netBadge}
        </div>
        <div class="rep-net-val" style="color:${netColor};">${netSign}${formatMAD(Math.abs(net))}</div>
        <div class="rep-net-sub">Avances clôturées uniquement</div>
      </div>
      <div class="rep-net-ico">${netIco}</div>
    </div>

    <div class="rep-kpi-grid">
      <button type="button" class="rep-kpi-card" id="rep-open-recover">
        <div class="rep-kpi-top"><span class="rep-kpi-k">À récupérer</span><span class="rep-kpi-chev">›</span></div>
        <div class="rep-kpi-v" style="color:#34D399;">${formatMAD(bal.recoverCents)}</div>
        <div class="rep-kpi-sub">Clôturées · ${bal.recoverSources.length} avance${bal.recoverSources.length > 1 ? 's' : ''}</div>
      </button>
      <button type="button" class="rep-kpi-card" id="rep-open-return">
        <div class="rep-kpi-top"><span class="rep-kpi-k">À restituer</span><span class="rep-kpi-chev">›</span></div>
        <div class="rep-kpi-v" style="color:#F87171;">${formatMAD(bal.returnCents)}</div>
        <div class="rep-kpi-sub">Clôturées · ${bal.returnItems.length} avance${bal.returnItems.length > 1 ? 's' : ''}</div>
      </button>
    </div>

    <div class="card card-compact" style="margin-bottom:12px;">
      <div class="section-title" style="margin:0 0 10px;font-size:14.5px;">Exporter un relevé</div>
      <button type="button" class="settings-row" id="rep-advance-filter" style="margin-bottom:9px;">
        <span class="settings-row-left" style="flex:1;min-width:0;">${icon('Hash', 18)}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Avance sélectionnée</span></span>
        <span style="display:flex;align-items:center;gap:6px;white-space:nowrap;flex-shrink:0;">
          ${selAdv ? `<span class="badge badge-info">N° ${esc(selAdv.reference)}</span>` : `<span class="small muted">Toutes (période)</span>`}
          ${icon('ChevronRight', 16)}
        </span>
      </button>
      <button type="button" class="btn btn-primary btn-block" id="rep-pdf-official" style="margin-bottom:8px;min-height:42px;">
        ${icon('ReceiptText', 17)} Relevé de frais (PDF)
      </button>
      <div class="grid-3">
        <button type="button" class="btn btn-secondary btn-sm" id="rep-pdf-receipts" style="min-height:40px;white-space:nowrap;">${icon('Images', 15)} Justificatifs</button>
        <button type="button" class="btn btn-secondary btn-sm" id="rep-xlsx" style="min-height:40px;white-space:nowrap;">${icon('FileSpreadsheet', 15)} Excel</button>
        <button type="button" class="btn btn-secondary btn-sm" id="rep-csv" style="min-height:40px;white-space:nowrap;">${icon('Download', 15)} CSV</button>
      </div>
    </div>

    <div class="rep-filter-label">Filtre des analyses ci-dessous</div>
    <div class="rep-seg" style="margin-top:4px;">
      ${[['all', 'Tout'], ['month', 'Ce mois'], ['3m', '3 mois'], ['range', 'Période'], ['adv', 'Avance']].map(([k, l]) => `
        <button type="button" class="${period === k ? 'active' : ''}" data-rep-period="${k}">${l}</button>
      `).join('')}
    </div>

    ${period === 'range' ? `
      <div class="rep-range-bar" id="rep-range-bar">
        <div>
          <label>Du</label>
          ${renderCustomDateInput('rep-date-from', rangeFrom)}
        </div>
        <div>
          <label>Au</label>
          ${renderCustomDateInput('rep-date-to', rangeTo)}
        </div>
      </div>
    ` : ''}

    <div class="card card-compact" style="margin-bottom:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <h3 class="section-title" style="margin:0;font-size:14.5px;">Par client</h3>
        <span class="small muted">Top période</span>
      </div>
      ${topClients.length === 0 ? '<div class="small muted" style="text-align:center;padding:8px 0;">Aucune dépense sur cette période.</div>' : topClients.map((cl) => `
        <div class="rep-cli-row">
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(cl.name)}</div>
            <div class="small muted">${cl.count} dépense${cl.count > 1 ? 's' : ''}${cl.lastDate ? ` · ${formatDateFR(cl.lastDate).slice(0, 5)} dernier` : ''}</div>
          </div>
          <div class="tabular" style="font-weight:800;font-size:13px;white-space:nowrap;">${formatMAD(cl.value)}</div>
        </div>
      `).join('')}
    </div>

    <div class="card card-compact" style="margin-bottom:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <h3 class="section-title" style="margin:0;font-size:14.5px;">Répartition par catégorie</h3>
        <span class="small muted">100 %</span>
      </div>
      ${slices.length === 0 ? '<div class="small muted" style="text-align:center;padding:12px 0;">Aucune dépense sur cette période.</div>' : `
        <div class="rep-donut-wrap">
          <div class="rep-donut-box">
            <svg viewBox="0 0 36 36" width="108" height="108">
              <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="5.2" />
              ${donutCircles}
            </svg>
            <div class="rep-donut-center">
              <strong>${shortAmt(totalExp)}</strong>
              <span>${filtered.length} ticket${filtered.length > 1 ? 's' : ''}</span>
            </div>
          </div>
          <div class="rep-legend">
            ${slices.slice(0, 6).map((s, idx) => {
              const pct = totalExp > 0 ? ((s.value / totalExp) * 100).toFixed(1).replace('.', ',') : '0,0';
              return `
                <div class="rep-leg-row">
                  <span class="rep-leg-dot" style="background:${donutColors[idx % donutColors.length]};"></span>
                  <span class="rep-leg-name">${esc(s.label)}</span>
                  <span class="rep-leg-pct">${pct}%</span>
                  <span class="rep-leg-amt">${shortAmt(s.value)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `}
    </div>

    <div class="card card-compact" style="margin-bottom:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
        <h3 class="section-title" style="margin:0;font-size:14.5px;">Dépenses mensuelles</h3>
        <span class="small muted">Cliquez un mois</span>
      </div>
      ${monthBars.length === 0 ? '<div class="small muted" style="text-align:center;padding:12px 0;">Aucune donnée mensuelle.</div>' : `
        <div class="rep-bars">
          ${monthBars.map((b) => {
            const h = Math.max(12, Math.round((b.value / maxBar) * 84));
            const mi = parseInt(b.key.slice(5, 7), 10) - 1;
            const lbl = frMonths[mi] || b.key.slice(5);
            return `
              <div class="rep-bar-col ${b.key === selMonthKey ? 'selected' : ''}" data-rep-month="${esc(b.key)}">
                <span class="rep-bar-val">${compactK(b.value)}</span>
                <div class="rep-bar-fill" style="height:${h}px;"></div>
                <span class="rep-bar-lbl">${lbl}</span>
              </div>
            `;
          }).join('')}
        </div>
        ${selMonthObj ? (() => {
          const mi = parseInt(selMonthObj.key.slice(5, 7), 10) - 1;
          const topPct = selTopCat && selMonthObj.value > 0 ? Math.round((selTopCat[1] / selMonthObj.value) * 100) : 0;
          return `
            <div class="rep-month-detail">
              <span><strong>${frMonthsLong[mi] || selMonthObj.key} ${selMonthObj.key.slice(0, 4)}</strong> · ${selMonthObj.count} dépense${selMonthObj.count > 1 ? 's' : ''}</span>
              <span><strong>${formatMAD(selMonthObj.value)}</strong>${selTopCat ? ` (${esc(selTopCat[0])} ${topPct}%)` : ''}</span>
            </div>
          `;
        })() : ''}
      `}
    </div>
  `;
}

function renderReceiptsCenter() {
  const filter = state.routeParams.filter || 'all';
  const exps = state.expenses.filter((e) => {
    if (!isExpenseInOpenAdvance(e, state.advances)) return false;
    if (filter === 'all') return true;
    const isJust = isExpenseJustified(e, state.attachments);
    if (filter === 'justifiee') return isJust;
    if (filter === 'a_justifier' || filter === 'enregistree') return !isJust;
    return e.docStatus === filter;
  });
  return `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
      <button class="icon-btn" data-nav="home">${icon('ChevronLeft', 20)}</button>
      <h1 class="page-title" style="margin:0;">Centre des justificatifs</h1>
    </div>
    <div class="pills-row">
      ${[['all', 'Toutes'], ['a_justifier', 'Sans justificatif'], ['enregistree', 'Non justifiées'], ['justifiee', 'Justifiées']].map(([k, l]) => `
        <button class="pill ${filter === k ? 'active' : ''}" data-rec-filter="${k}">${l}</button>
      `).join('')}
    </div>
    <div class="card card-compact">
      ${exps.length === 0 ? '<div class="small muted">Aucune dépense dans cette catégorie.</div>' : exps.map((e) => {
        const atts = state.attachments.filter((a) => a.expenseId === e.id);
        return `
          <div class="list-row" data-open-exp="${esc(e.id)}" style="cursor:pointer;">
            <div>
              <div style="font-weight:600;">${esc(getCategory(e.categoryId).name)} — ${formatMAD(e.amountCents)}</div>
              <div class="small muted">${formatDateFR(e.date)} • ${atts.length} pièce(s)</div>
            </div>
            <span class="badge ${e.docStatus === 'justifiee' && atts.length > 0 ? 'badge-success' : 'badge-warning'}">${e.docStatus === 'justifiee' && atts.length > 0 ? 'Justifiée' : 'Sans justificatif'}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderLedger() {
  return `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
      <button class="icon-btn" data-nav="home">${icon('ChevronLeft', 20)}</button>
      <h1 class="page-title" style="margin:0;">Journal des mouvements</h1>
    </div>
    <div class="card card-compact">
      ${state.transactions.length === 0 ? '<div class="small muted">Aucun mouvement financier.</div>' : state.transactions.map((tx) => {
        const isOut = tx.type === 'depense' || tx.type === 'restitution' || tx.type === 'transfert_sortant';
        const isTransfer = tx.type.startsWith('transfert');
        return `
          <div class="list-row">
            <div>
              <div style="font-weight:600;">${esc(tx.notes || tx.type)}</div>
              <div class="small muted">${formatDateFR(tx.date)}</div>
            </div>
            <strong class="tabular" style="color:var(--${isTransfer ? 'info' : (isOut ? 'error' : 'success')});">${isOut ? '-' : '+'}${formatMAD(tx.amountCents)}</strong>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderReceivablesPage() {
  const p = FinanceEngine.computePersonalPool(state);
  const pct = p.advancedByMeCents > 0 ? Math.min(100, Math.round((p.reimbursedByCompanyCents / p.advancedByMeCents) * 100)) : 100;
  return `
    <div style="position:sticky;top:0;z-index:30;background:var(--bg-main);padding:6px 0 12px;margin:-4px 0 10px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;">
      <button type="button" class="icon-btn" id="rec-back" aria-label="Retour">${icon('ChevronLeft', 20)}</button>
      <h1 class="section-title" style="flex:1;margin:0;font-size:19px;">À récupérer de la société</h1>
      <span class="badge ${p.remainingOwedCents > 0 ? 'badge-warning' : 'badge-success'}">${p.remainingOwedCents > 0 ? 'En attente' : 'Soldé'}</span>
    </div>

    <div class="card">
      <div class="small muted">Reste à me rembourser</div>
      <div class="balance-hero tabular ${p.remainingOwedCents > 0 ? 'balance-neg' : 'balance-pos'}" style="margin:6px 0 2px;">${formatMAD(p.remainingOwedCents, false)}</div>
      <div class="small muted" style="font-weight:600;margin-bottom:8px;">MAD</div>
      <div class="progress-track"><div class="progress-fill ${p.remainingOwedCents > 0 ? 'fill-warn' : 'fill-teal'}" style="width:${pct}%;"></div></div>
      <div class="grid-2" style="margin-top:12px;">
        <div><div class="small muted">Cumul avancé</div><div class="amount-sec tabular">${formatMAD(p.advancedByMeCents)}</div></div>
        <div><div class="small muted">Remboursé par la société</div><div class="amount-sec tabular balance-pos">${formatMAD(p.reimbursedByCompanyCents)}</div></div>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="rec-add-reimb" style="margin-top:14px;">${icon('Plus', 18)} Enregistrer un remboursement</button>
    </div>

    <div class="section-header" style="margin-top:14px;">
      <h2 class="section-title">Avances clôturées en dépassement (${p.sources.length})</h2>
    </div>
    ${p.sources.length === 0 ? '<div class="card card-compact small muted">Aucune avance clôturée avec solde négatif.</div>' : p.sources.map((s) => `
      <div class="card card-compact" data-open-adv="${esc(s.advanceId)}" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="min-width:0;">
          <strong>${esc(s.reference)}</strong>
          <div class="small muted">${esc(s.mission || '')} • ${formatDateFR(s.date)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <strong class="tabular" style="color:var(--warning);">+${formatMAD(s.amountCents)}</strong>
          <span style="color:var(--text-secondary);">${icon('ChevronRight', 15)}</span>
        </div>
      </div>
    `).join('')}

    <div class="section-header" style="margin-top:14px;">
      <h2 class="section-title">Remboursements reçus (${p.reimbursements.length})</h2>
    </div>
    ${p.reimbursements.length === 0 ? '<div class="card card-compact small muted">Aucun remboursement enregistré pour le moment.</div>' : p.reimbursements.map((r) => `
      <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="min-width:0;flex:1;">
          <strong>${formatDateFR(r.date)} • ${esc(r.mode || 'Virement')}</strong>
          ${r.notes ? `<div class="small muted">${esc(r.notes)}</div>` : ''}
        </div>
        <strong class="tabular balance-pos">-${formatMAD(r.amountCents)}</strong>
        <button type="button" class="icon-btn" data-del-rec-reimb="${esc(r.id)}" style="color:var(--error);">${icon('Trash2', 15)}</button>
      </div>
    `).join('')}
  `;
}


function openClientsModal(searchQuery = '') {
  const q = (searchQuery || '').toLowerCase();
  const filtered = state.clients.filter((c) => !q || `${c.name} ${c.city || ''}`.toLowerCase().includes(q));
  showModal(`Clients et sites (${state.clients.length})`, `
    <div class="search-box" style="margin-bottom:12px;">
      ${icon('Search', 18)}
      <input class="input" id="cm-search" placeholder="Rechercher un client ou une ville..." value="${esc(searchQuery || '')}" />
    </div>
    ${filtered.length === 0 ? `
      <div class="card card-compact" style="text-align:center;">
        <div class="small muted">${state.clients.length === 0 ? 'Aucun client enregistré pour le moment.' : 'Aucun client ne correspond à cette recherche.'}</div>
      </div>
    ` : `<div class="set-group">
      ${filtered.map((c) => `
        <div class="set-row" style="cursor:default;">
          <span class="set-ico set-ico-em">${icon('Building2', 17)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</span>
            <span class="set-row-sub" style="display:block;">${esc(c.city || 'Ville non renseignée')} • ${state.expenses.filter((e) => (e.clientName || '').toLowerCase() === c.name.toLowerCase()).length} dépense(s)</span>
          </span>
          <span style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-secondary btn-sm" data-cm-edit="${esc(c.id)}" aria-label="Modifier">${icon('Pencil', 14)}</button>
            <button type="button" class="btn btn-danger btn-sm" data-cm-del="${esc(c.id)}" aria-label="Supprimer">${icon('Trash2', 14)}</button>
          </span>
        </div>
      `).join('')}
    </div>`}
  `, `
    <button type="button" class="btn btn-secondary" style="flex:1;" data-close-modal="1">Fermer</button>
    <button type="button" class="btn btn-primary" style="flex:2;" id="cm-add-btn">${icon('Plus', 16)} Ajouter un client</button>
  `);

  const srch = document.getElementById('cm-search');
  if (srch) srch.oninput = (e) => {
    const val = e.target.value;
    openClientsModal(val);
    const inp = document.getElementById('cm-search');
    if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
  };
  const addBtn = document.getElementById('cm-add-btn');
  if (addBtn) addBtn.onclick = () => openClientFormModal(null);
  document.querySelectorAll('[data-cm-edit]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-cm-edit'));
      if (c) openClientFormModal(c);
    };
  });
  document.querySelectorAll('[data-cm-del]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-cm-del'));
      if (!c) return;
      confirmAction('Supprimer le client', `Supprimer « ${c.name} » de la liste des clients ?`, async () => {
        await BMDB.atomic(['clients'], (s) => s.clients.delete(c.id));
        await loadState();
        toast('Client supprimé.', 'ok');
        openClientsModal(searchQuery);
      });
    };
  });
}

function renderSettings() {
  const prof = state.settings.profile || {};
  const pref = state.settings.preferences || {};
  const drive = getDriveConfig();
  const driveConfigured = isDriveConnected(drive);
  const idSub = (prof.logoDataUrl && prof.signatureDataUrl)
    ? 'Logo + signature ✓'
    : (prof.fullName ? prof.fullName.trim() : 'Logo & signature PDF');
  const driveBadge = !driveConfigured
    ? '<span class="set-badge set-b-muted">Non connecté</span>'
    : drive.pendingSync
      ? '<span class="set-badge set-b-warn">En attente</span>'
      : '<span class="set-badge set-b-ok">À jour</span>';
  const driveSub = drive.lastSyncAt
    ? `Synchro · ${formatDateFR(drive.lastSyncAt)}`
    : (driveConfigured ? 'Connecté' : 'Sauvegarde auto 1 fois par jour');
  const trashDays = pref.trashRetentionDays || 15;
  return `
    ${renderHeader()}
    <div class="mn-title-row">
      <h1 class="page-title" style="margin:0;">Menu</h1>
      <button type="button" class="mn-gear-btn" id="menu-params-btn" aria-label="Paramètres">
        ${icon('Settings', 20)}
      </button>
    </div>

    <div class="mn-quick-grid">
      <button type="button" class="mn-quick-card" id="set-profile">
        <span class="mn-quick-ico">${icon('User', 20)}</span>
        <span class="mn-quick-lbl">Identité &amp; signature</span>
        <span class="mn-quick-sub">${esc(idSub)}</span>
      </button>
      <button type="button" class="mn-quick-card" id="set-clients">
        <span class="mn-quick-ico">${icon('Building2', 20)}</span>
        <span class="mn-quick-lbl">Clients (${state.clients.length})</span>
        <span class="mn-quick-sub">Sites &amp; villes</span>
      </button>
    </div>

    <div class="set-sec-label">Sauvegarde &amp; données</div>
    <div class="set-group">
      <button class="set-row" id="set-backup" type="button">
        <span class="set-ico set-ico-bl">${icon('Cloud', 18)}</span>
        <span class="set-row-text">
          <span class="set-row-title" style="display:block;">Google Drive</span>
          <span class="set-row-sub" style="display:block;">${esc(driveSub)}</span>
        </span>
        ${driveBadge}
        ${icon('ChevronRight', 16, 'muted')}
      </button>
      <button class="set-row" id="set-local-backup" type="button">
        <span class="set-ico set-ico-em">${icon('Download', 18)}</span>
        <span class="set-row-text">
          <span class="set-row-title" style="display:block;">Sauvegarde sur téléphone</span>
          <span class="set-row-sub" style="display:block;">Enregistrer ou restaurer une copie</span>
        </span>
        ${icon('ChevronRight', 16, 'muted')}
      </button>
      <button class="set-row" id="set-trash" type="button">
        <span class="set-ico set-ico-rd">${icon('Trash2', 18)}</span>
        <span class="set-row-text">
          <span class="set-row-title" style="display:block;">Corbeille</span>
          <span class="set-row-sub" style="display:block;">${state.trash.length} élément${state.trash.length > 1 ? 's' : ''} • vidage auto ${trashDays} j</span>
        </span>
        ${icon('ChevronRight', 16, 'muted')}
      </button>
    </div>

    <div class="small muted" style="text-align:center;margin-top:16px;line-height:1.5;">
      BM-Spend v${APP_VERSION}<br />
      Développeur : <strong>BOUCHICHI Mohamed</strong>
    </div>
  `;
}

function renderClientsPage() {
  const q = (state.clientSearch || '').toLowerCase();
  const filtered = state.clients.filter((c) => !q || `${c.name} ${c.city || ''}`.toLowerCase().includes(q));
  return `
    <div class="header-bar">
      <button class="btn btn-secondary btn-sm" id="clients-back-btn" type="button">${icon('ArrowLeft', 16)} Menu</button>
      <button class="btn btn-primary btn-sm" id="cp-add-btn" type="button">${icon('Plus', 16)} Client</button>
    </div>
    <h1 class="page-title" style="margin:8px 0 12px;">Clients et sites (${state.clients.length})</h1>
    <div class="search-box" style="margin-bottom:12px;">
      ${icon('Search', 18)}
      <input class="input" id="cp-search" placeholder="Rechercher un client ou une ville..." value="${esc(state.clientSearch || '')}" />
    </div>
    ${filtered.length === 0 ? `
      <div class="card card-compact" style="text-align:center;">
        <div class="small muted">${state.clients.length === 0 ? 'Aucun client enregistré pour le moment.' : 'Aucun client ne correspond à cette recherche.'}</div>
      </div>
    ` : `<div class="set-group">
      ${filtered.map((c) => `
        <div class="set-row" style="cursor:default;">
          <span class="set-ico set-ico-em">${icon('Building2', 17)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</span>
            <span class="set-row-sub" style="display:block;">${esc(c.city || 'Ville non renseignée')} • ${state.expenses.filter((e) => (e.clientName || '').toLowerCase() === c.name.toLowerCase()).length} dépense(s)</span>
          </span>
          <span style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-secondary btn-sm" data-cp-edit="${esc(c.id)}" aria-label="Modifier">${icon('Pencil', 14)}</button>
            <button type="button" class="btn btn-danger btn-sm" data-cp-del="${esc(c.id)}" aria-label="Supprimer">${icon('Trash2', 14)}</button>
          </span>
        </div>
      `).join('')}
    </div>`}
  `;
}

function renderBottomNav() {
  const r = state.route;
  return `
    <nav class="bottom-nav" aria-label="Navigation principale">
      <div class="bottom-nav-inner">
        <button class="nav-item ${r === 'home' ? 'active' : ''}" data-nav="home">${icon('House', 20)}<span>Accueil</span></button>
        <button class="nav-item ${r === 'advances' || r === 'advance-detail' ? 'active' : ''}" data-nav="advances">${icon('Wallet', 20)}<span>Avances</span></button>
        <button class="nav-add-wrap" id="nav-add-expense" type="button" aria-label="Ajouter une dépense">
          <span class="nav-add-circle">${icon('Plus', 24)}</span>
          <span>Ajouter</span>
        </button>
        <button class="nav-item ${r === 'reports' ? 'active' : ''}" data-nav="reports">${icon('ChartNoAxesColumnIncreasing', 20)}<span>Rapports</span></button>
        <button class="nav-item ${r === 'settings' || r === 'clients' ? 'active' : ''}" data-nav="settings">${icon('Settings', 20)}<span>Menu</span></button>
      </div>
    </nav>
  `;
}


/* =========================================================================
   16B. CODE PIN LOCAL (4 chiffres, SHA-256 + Question de récupération)
   ========================================================================= */
window._bmAppUnlocked = true;
window._bmPinBuffer = '';
window._bmPinErr = false;
window._bmForgotMode = false;

function getPinSec() {
  return state.settings?.security || {};
}
function hasPin() {
  const sec = getPinSec();
  return Boolean(sec.enabled && sec.pinHash);
}
function lockPinApp() {
  if (!hasPin()) return;
  window._bmAppUnlocked = false;
  window._bmPinBuffer = '';
  window._bmPinErr = false;
  window._bmForgotMode = false;
  closeModal();
  render();
}
function getAutoLockLabel(mins) {
  const m = Number(mins);
  if (m === 0) return 'Immédiat';
  if (m === 1) return '1 min';
  if (m === 15) return '15 min';
  return '5 min';
}

function renderPinLockScreen() {
  const sec = getPinSec();
  if (window._bmForgotMode) {
    const hasRec = Boolean(sec.recoveryQuestion && sec.recoveryAnswerHash);
    return `
      <div class="pin-screen">
        <div class="brand-logo" style="width:52px;height:52px;border-radius:14px;margin-bottom:14px;">
          <img src="icons/icon-192.png" alt="BM-Spend" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />
        </div>
        <h2 style="margin:0 0 6px;font-size:19px;">Code PIN oublié ?</h2>
        ${hasRec ? `
          <div class="small muted" style="text-align:center;max-width:300px;margin-bottom:16px;">Réponds à ta question de récupération pour définir un nouveau code PIN.</div>
          <div class="card" style="width:100%;max-width:320px;margin-bottom:12px;">
            <div class="small muted" style="margin-bottom:4px;">Question</div>
            <div style="font-weight:700;margin-bottom:12px;">${esc(sec.recoveryQuestion)}</div>
            <input class="input" type="text" id="pin-rec-ans-input" placeholder="Ta réponse" autocomplete="off" />
            <div id="pin-rec-err" class="small" style="color:var(--error);margin-top:8px;min-height:16px;"></div>
            <button type="button" class="btn btn-primary btn-block" id="pin-rec-verify-btn" style="margin-top:6px;">Vérifier</button>
          </div>
        ` : `
          <div class="card" style="width:100%;max-width:320px;text-align:center;margin-bottom:12px;">
            <div class="small muted" style="line-height:1.5;">
              Aucune question de récupération n’est configurée. Tu peux restaurer une sauvegarde existante ou réinitialiser l’application depuis les paramètres Android :
              <br /><br /><strong style="color:var(--text-primary);">Paramètres → Applications → BM-Spend → Stockage → Effacer les données</strong>
            </div>
          </div>
        `}
        <button type="button" class="link-btn small" id="pin-back-to-pad" style="margin-top:8px;">← Retour au clavier</button>
      </div>
    `;
  }

  const len = (window._bmPinBuffer || '').length;
  const dots = [0, 1, 2, 3].map((i) => `<div class="pin-dot ${i < len ? 'filled' : ''} ${window._bmPinErr ? 'error' : ''}"></div>`).join('');
  return `
    <div class="pin-screen">
      <div class="brand-logo" style="width:52px;height:52px;border-radius:14px;margin-bottom:14px;">
        <img src="icons/icon-192.png" alt="BM-Spend" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />
      </div>
      <h2 style="margin:0 0 4px;font-size:19px;">BM-Spend verrouillé</h2>
      <div class="small muted">${window._bmPinErr ? 'Code incorrect, réessaie.' : 'Saisis ton code PIN à 4 chiffres'}</div>
      <div class="pin-dots ${window._bmPinErr ? 'shake' : ''}">${dots}</div>
      <div class="pin-pad">
        ${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '←'].map((k) => `
          <button type="button" class="pin-key ${k === 'C' || k === '←' ? 'pin-key-muted' : ''}" data-pin-key="${k}">${k}</button>
        `).join('')}
      </div>
      <button type="button" class="link-btn small" id="pin-forgot-btn" style="margin-top:20px;">Code PIN oublié ?</button>
    </div>
  `;
}

function bindPinLockEvents(app) {
  if (window._bmForgotMode) {
    document.getElementById('pin-back-to-pad')?.addEventListener('click', () => {
      window._bmForgotMode = false;
      window._bmPinErr = false;
      render();
    });
    const verifyBtn = document.getElementById('pin-rec-verify-btn');
    const ansInp = document.getElementById('pin-rec-ans-input');
    if (verifyBtn && ansInp) {
      const doVerify = async () => {
        const ans = ansInp.value;
        if (SecurityEngine.normalizeRecoveryAnswer(ans).length < 2) {
          document.getElementById('pin-rec-err').textContent = 'Saisis au moins 2 caractères.';
          return;
        }
        const h = await SecurityEngine.sha256RecoveryHex(ans);
        if (h === getPinSec().recoveryAnswerHash) {
          window._bmAppUnlocked = true;
          window._bmForgotMode = false;
          window._bmPinBuffer = '';
          window._bmPinErr = false;
          render();
          toast('Identité confirmée. Définis un nouveau code PIN.', 'ok');
          setTimeout(() => openPinModal('setup', false), 60);
        } else {
          document.getElementById('pin-rec-err').textContent = 'Réponse incorrecte.';
        }
      };
      verifyBtn.onclick = doVerify;
      ansInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doVerify(); });
      setTimeout(() => ansInp.focus(), 100);
    }
    return;
  }

  document.getElementById('pin-forgot-btn')?.addEventListener('click', () => {
    window._bmForgotMode = true;
    window._bmPinErr = false;
    render();
  });

  app.querySelectorAll('[data-pin-key]').forEach((btn) => {
    btn.onclick = async () => {
      const k = btn.getAttribute('data-pin-key');
      if (k === 'C') { window._bmPinBuffer = ''; window._bmPinErr = false; render(); return; }
      if (k === '←') { window._bmPinBuffer = (window._bmPinBuffer || '').slice(0, -1); window._bmPinErr = false; render(); return; }
      if ((window._bmPinBuffer || '').length >= 4) return;
      window._bmPinErr = false;
      window._bmPinBuffer = (window._bmPinBuffer || '') + k;
      render();
      if (window._bmPinBuffer.length === 4) {
        const h = await SecurityEngine.sha256PinHex(window._bmPinBuffer);
        if (h === getPinSec().pinHash) {
          window._bmAppUnlocked = true;
          window._bmPinBuffer = '';
          window._bmPinErr = false;
          render();
        } else {
          window._bmPinErr = true;
          window._bmPinBuffer = '';
          render();
        }
      }
    };
  });
}

function openPinModal(mode = 'setup', returnToParams = true) {
  const goBack = () => {
    if (returnToParams) openPinSettingsModal(true);
    else closeModal();
  };

  if (mode === 'recovery') {
    const curQ = getPinSec().recoveryQuestion || RECOVERY_QUESTIONS[0];
    showModal('Question de récupération', `
      <div class="small muted" style="margin-bottom:12px;">Si tu oublies ton code PIN, cette question te permettra de le réinitialiser sans perdre tes données.</div>
      <div class="field">
        <label>Choisir une question</label>
        ${renderCustomSelect('pin-rec-q', RECOVERY_QUESTIONS.map((q) => ({ value: q, label: q })), curQ)}
      </div>
      <div class="field">
        <label>Ta réponse (au moins 2 caractères)</label>
        <input class="input" id="pin-rec-a" placeholder="Ex : Agadir" autocomplete="off" />
      </div>
    `, `
      <button type="button" class="btn btn-secondary" style="flex:1;" id="pin-m-cancel">Retour</button>
      <button type="button" class="btn btn-primary" style="flex:2;" id="pin-m-save">Enregistrer</button>
    `);
    document.getElementById('pin-m-cancel').onclick = goBack;
    const xBtn = document.getElementById('modal-close-btn');
    if (xBtn) xBtn.onclick = goBack;
    document.getElementById('pin-m-save').onclick = async () => {
      const q = document.getElementById('pin-rec-q').value;
      const a = document.getElementById('pin-rec-a').value;
      if (SecurityEngine.normalizeRecoveryAnswer(a).length < 2) {
        toast('Saisis une réponse d’au moins 2 caractères.', 'err');
        return;
      }
      const ah = await SecurityEngine.sha256RecoveryHex(a);
      state.settings.security = { ...(state.settings.security || {}), recoveryQuestion: q, recoveryAnswerHash: ah };
      await BMDB.put('settings', state.settings);
      toast('Question de récupération enregistrée.', 'ok');
      goBack();
    };
    return;
  }

  if (mode === 'disable') {
    showModal('Désactiver le code PIN', `
      <div class="small muted" style="margin-bottom:12px;">Saisis ton code PIN actuel pour désactiver le verrouillage de l’application.</div>
      <div class="field">
        <label>Code PIN actuel (4 chiffres)</label>
        <input class="input" type="password" inputmode="numeric" maxlength="4" id="pin-old-inp" placeholder="••••" autofocus />
      </div>
    `, `
      <button type="button" class="btn btn-secondary" style="flex:1;" id="pin-m-cancel">Retour</button>
      <button type="button" class="btn btn-danger" style="flex:2;" id="pin-m-save">Désactiver</button>
    `);
    document.getElementById('pin-m-cancel').onclick = goBack;
    const xBtn = document.getElementById('modal-close-btn');
    if (xBtn) xBtn.onclick = goBack;
    document.getElementById('pin-m-save').onclick = async () => {
      const old = (document.getElementById('pin-old-inp').value || '').trim();
      if (!/^\d{4}$/.test(old)) { toast('Saisis 4 chiffres.', 'err'); return; }
      const h = await SecurityEngine.sha256PinHex(old);
      if (h !== getPinSec().pinHash) { toast('Code PIN actuel incorrect.', 'err'); return; }
      state.settings.security = { ...(state.settings.security || {}), enabled: false, pinHash: '' };
      window._bmAppUnlocked = true;
      await BMDB.put('settings', state.settings);
      toast('Code PIN désactivé.', 'ok');
      goBack();
    };
    return;
  }

  const isChange = mode === 'change';
  showModal(isChange ? 'Changer le code PIN' : 'Activer le code PIN', `
    <div class="small muted" style="margin-bottom:12px;">${isChange ? 'Vérifie ton code actuel puis choisis un nouveau code à 4 chiffres.' : 'Choisis un code PIN à 4 chiffres pour protéger l’ouverture de BM-Spend.'}</div>
    ${isChange ? `
      <div class="field">
        <label>Code PIN actuel (4 chiffres)</label>
        <input class="input" type="password" inputmode="numeric" maxlength="4" id="pin-old-inp" placeholder="••••" />
      </div>
    ` : ''}
    <div class="field">
      <label>${isChange ? 'Nouveau code PIN (4 chiffres)' : 'Code PIN (4 chiffres)'}</label>
      <input class="input" type="password" inputmode="numeric" maxlength="4" id="pin-new-inp" placeholder="••••" />
    </div>
    <div class="field" style="margin-bottom:0;">
      <label>Confirmer le code PIN</label>
      <input class="input" type="password" inputmode="numeric" maxlength="4" id="pin-conf-inp" placeholder="••••" />
    </div>
  `, `
    <button type="button" class="btn btn-secondary" style="flex:1;" id="pin-m-cancel">${returnToParams ? 'Retour' : 'Annuler'}</button>
    <button type="button" class="btn btn-primary" style="flex:2;" id="pin-m-save">${isChange ? 'Enregistrer' : 'Activer'}</button>
  `);
  document.getElementById('pin-m-cancel').onclick = goBack;
  const xBtn = document.getElementById('modal-close-btn');
  if (xBtn) xBtn.onclick = goBack;
  document.getElementById('pin-m-save').onclick = async () => {
    if (isChange) {
      const old = (document.getElementById('pin-old-inp').value || '').trim();
      if (!/^\d{4}$/.test(old)) { toast('Saisis ton code PIN actuel (4 chiffres).', 'err'); return; }
      const oh = await SecurityEngine.sha256PinHex(old);
      if (oh !== getPinSec().pinHash) { toast('Code PIN actuel incorrect.', 'err'); return; }
    }
    const p1 = (document.getElementById('pin-new-inp').value || '').trim();
    const p2 = (document.getElementById('pin-conf-inp').value || '').trim();
    if (!/^\d{4}$/.test(p1)) { toast('Le code PIN doit contenir exactement 4 chiffres.', 'err'); return; }
    if (p1 !== p2) { toast('Les deux codes PIN ne correspondent pas.', 'err'); return; }
    const h = await SecurityEngine.sha256PinHex(p1);
    const prevSec = state.settings.security || {};
    state.settings.security = {
      ...prevSec,
      enabled: true,
      pinHash: h,
      autoLockMinutes: prevSec.autoLockMinutes !== undefined ? prevSec.autoLockMinutes : 5
    };
    window._bmAppUnlocked = true;
    await BMDB.put('settings', state.settings);
    toast(isChange ? 'Code PIN mis à jour.' : 'Code PIN activé.', 'ok');
    if (!isChange && !state.settings.security.recoveryAnswerHash) {
      openPinModal('recovery', returnToParams);
    } else {
      goBack();
    }
  };
}

function openPinSettingsModal(returnToParams = true) {
  const sec = getPinSec();
  const active = hasPin();
  const hasRec = Boolean(sec.recoveryQuestion && sec.recoveryAnswerHash);
  const curDelay = sec.autoLockMinutes !== undefined ? String(sec.autoLockMinutes) : '5';
  const backToParams = () => {
    if (returnToParams && typeof window.__openMenuParamsModal === 'function') window.__openMenuParamsModal();
    else closeModal();
  };

  showModal('Code PIN', `
    <div class="card card-compact" style="margin-bottom:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-weight:700;">Verrouillage de l’application</span>
        <span class="set-badge ${active ? 'set-b-ok' : 'set-b-muted'}">${active ? 'Actif' : 'Désactivé'}</span>
      </div>
      <div class="small muted" style="margin-top:4px;line-height:1.4;">
        ${active ? 'BM-Spend demande un code à 4 chiffres à l’ouverture.' : 'Protège l’accès à tes frais avec un code PIN local à 4 chiffres.'}
      </div>
    </div>

    ${active ? `
      <div class="set-group" style="margin-bottom:12px;">
        <button type="button" class="set-row" id="ps-change">
          <span class="set-ico set-ico-bl">${icon('LockKeyhole', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Changer le code PIN</span>
            <span class="set-row-sub" style="display:block;">Définir un nouveau code à 4 chiffres</span>
          </span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
        <button type="button" class="set-row" id="ps-recovery">
          <span class="set-ico set-ico-em">${icon('ShieldCheck', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Question de récupération</span>
            <span class="set-row-sub" style="display:block;">${hasRec ? esc(sec.recoveryQuestion) : 'Recommandé en cas d’oubli'}</span>
          </span>
          <span class="set-badge ${hasRec ? 'set-b-ok' : 'set-b-muted'}">${hasRec ? 'OK' : 'À faire'}</span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
      </div>
      <div class="field">
        <label>Verrouillage automatique</label>
        ${renderCustomSelect('ps-delay', [
          { value: '0', label: 'Immédiat' },
          { value: '1', label: 'Après 1 minute' },
          { value: '5', label: 'Après 5 minutes' },
          { value: '15', label: 'Après 15 minutes' }
        ], curDelay)}
      </div>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button type="button" class="btn btn-secondary" id="ps-lock-now" style="flex:1;">Verrouiller</button>
        <button type="button" class="btn btn-danger" id="ps-disable" style="flex:1;">Désactiver</button>
      </div>
    ` : `
      <button type="button" class="btn btn-primary btn-block" id="ps-enable">Activer le code PIN</button>
    `}
  `, `<button type="button" class="btn btn-secondary btn-block" id="ps-close-btn">${returnToParams ? 'Retour' : 'Fermer'}</button>`);

  document.getElementById('ps-close-btn').onclick = backToParams;
  const xBtn = document.getElementById('modal-close-btn');
  if (xBtn) xBtn.onclick = backToParams;

  if (!active) {
    document.getElementById('ps-enable').onclick = () => openPinModal('setup', returnToParams);
  } else {
    document.getElementById('ps-change').onclick = () => openPinModal('change', returnToParams);
    document.getElementById('ps-recovery').onclick = () => openPinModal('recovery', returnToParams);
    document.getElementById('ps-lock-now').onclick = () => lockPinApp();
    document.getElementById('ps-disable').onclick = () => openPinModal('disable', returnToParams);
    const delayEl = document.getElementById('ps-delay');
    if (delayEl) {
      delayEl.addEventListener('change', async () => {
        const mins = parseInt(delayEl.value, 10);
        state.settings.security = { ...(state.settings.security || {}), autoLockMinutes: isNaN(mins) ? 5 : mins };
        await BMDB.put('settings', state.settings);
        toast(`Verrouillage : ${getAutoLockLabel(mins)}.`, 'ok');
      });
    }
  }
}

/* =========================================================================
   17. MAIN RENDER & EVENT WIRING
   ========================================================================= */
function render() {
  const app = document.getElementById('app');
  if (hasPin() && !window._bmAppUnlocked) {
    app.innerHTML = renderPinLockScreen();
    bindPinLockEvents(app);
    return;
  }
  let pageHtml = '';
  if (state.route === 'home') pageHtml = renderHome();
  else if (state.route === 'advances') pageHtml = renderAdvances();
  else if (state.route === 'advance-detail') pageHtml = renderAdvanceDetail();
  else if (state.route === 'reports') pageHtml = renderReports();
  else if (state.route === 'receipts') pageHtml = renderReceiptsCenter();
  else if (state.route === 'ledger') pageHtml = renderLedger();
  else if (state.route === 'receivables') pageHtml = renderReceivablesPage();
  else if (state.route === 'settings') pageHtml = renderSettings();
  else if (state.route === 'clients') pageHtml = renderClientsPage();

  const animCls = pendingSwipeAnim === 'next' ? ' swipe-next' : (pendingSwipeAnim === 'prev' ? ' swipe-prev' : '');
  pendingSwipeAnim = '';
  const hdrCls = SWIPE_TABS.includes(state.route) ? ' has-fixed-header' : '';
  app.innerHTML = `<main class="app-shell${hdrCls}${animCls}">${pageHtml}</main>${renderBottomNav()}`;
  initSwipeNavigation();
  bindEvents();
}

function bindEvents() {
  // Bottom Nav
  document.querySelectorAll('[data-nav]').forEach((b) => {
    b.onclick = () => navigate(b.getAttribute('data-nav'));
  });
  const addBtn = document.getElementById('nav-add-expense');
  // Quick-add sheet wired below in bindEvents

  // Header
  const bell = document.getElementById('hdr-bell-btn');
  if (bell) bell.onclick = () => {
    const alerts = FinanceEngine.computeSmartAlerts(state);
    showModal('Notifications', alerts.length === 0
      ? '<p class="small muted">Aucune alerte active. Tout est en ordre.</p>'
      : alerts.map((al, i) => `<div class="card card-compact" data-bell-alert="${i}" style="cursor:pointer;border-left:4px solid var(--${al.type === 'error' ? 'error' : al.type === 'warning' ? 'warning' : 'info'});"><strong>${esc(al.title)}</strong><div class="small muted">${esc(al.text)}</div></div>`).join('')
    );
    document.querySelectorAll('[data-bell-alert]').forEach((el) => {
      el.onclick = () => {
        const al = alerts[parseInt(el.getAttribute('data-bell-alert'), 10)];
        closeModal();
        if (al && al.action) al.action();
      };
    });
  };

  // Home bindings
  const bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  bindClick('kpi-active-adv', () => navigate('advances', { filter: 'en_cours' }));
  const getDisplayedHomeAdv = () => {
    const activeAdvs = state.advances.filter((a) => a.status === 'en_cours');
    if (activeAdvs.length === 0) return null;
    const clamped = Math.max(0, Math.min(Number(state.homeCardIdx) || 0, activeAdvs.length - 1));
    return activeAdvs[clamped];
  };
  const fabAddBtn = document.getElementById('nav-add-expense');
  if (fabAddBtn) {
    fabAddBtn.setAttribute('aria-label', 'Ajouter');
    fabAddBtn.onclick = () => {
      const activeAdvs = state.advances.filter((a) => a.status === 'en_cours');
      const clamped = Math.max(0, Math.min(Number(state.homeCardIdx) || 0, activeAdvs.length - 1));
      const currentAdv = state.route === 'home' ? activeAdvs[clamped] : null;
      showModal('Ajouter', `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <button type="button" class="set-row" id="qa-new-adv" style="width:100%;text-align:left;background:var(--bg-elevated);border:1px solid var(--border);border-radius:20px;padding:14px 16px;">
            <span class="set-ico" style="background:rgba(94,114,235,0.18);color:#6C8CFF;border-radius:12px;">${icon('Plus', 20)}</span>
            <span class="set-txt"><span class="set-title" style="font-size:15px;font-weight:700;">Nouvelle avance</span></span>
          </button>
          <div style="background:var(--bg-elevated);border:1px solid var(--border);border-radius:20px;overflow:hidden;">
            <button type="button" class="set-row" id="qa-new-exp" style="width:100%;text-align:left;padding:14px 16px;">
              <span class="set-ico" style="background:rgba(94,114,235,0.18);color:#6C8CFF;border-radius:12px;">${icon('Wallet', 19)}</span>
              <span class="set-txt"><span class="set-title" style="font-size:15px;font-weight:700;">Nouvelle dépense</span></span>
            </button>
            <div style="height:1px;background:var(--border);margin:0 16px;"></div>
            <button type="button" class="set-row" id="qa-scan-exp" style="width:100%;text-align:left;padding:14px 16px;">
              <span class="set-ico" style="background:rgba(56,189,248,0.16);color:#38BDF8;border-radius:12px;">${icon('ScanTicket', 20)}</span>
              <span class="set-txt"><span class="set-title" style="font-size:15px;font-weight:700;">Scanner un ticket</span></span>
            </button>
          </div>
        </div>
      `);
      bindClick('qa-new-adv', () => { closeModal(); openAdvanceModal(); });
      bindClick('qa-new-exp', () => { closeModal(); openExpenseModal(currentAdv ? { advanceId: currentAdv.id } : {}); });
      bindClick('qa-scan-exp', () => { closeModal(); openExpenseModal({ ...(currentAdv ? { advanceId: currentAdv.id } : {}), autoScan: true }); });
    };
  }
  bindClick('home-quick-exp', () => {
    const adv = getDisplayedHomeAdv();
    openExpenseModal(adv ? { advanceId: adv.id } : {});
  });
  bindClick('home-quick-scan', () => {
    const adv = getDisplayedHomeAdv();
    openExpenseModal({ ...(adv ? { advanceId: adv.id } : {}), autoScan: true });
  });
  bindClick('home-new-adv-btn', () => openAdvanceModal());
  bindClick('home-pending-btn', () => openUnassignedExpensesModal());
  const track = document.getElementById('bm-card-track');
  if (track) {
    // Keep current card scrolled when re-rendering
    if (state.homeCardIdx > 0) {
      requestAnimationFrame(() => { track.scrollTo({ left: state.homeCardIdx * track.clientWidth, behavior: 'instant' }); });
    }
    let scrollTimer = null;
    track.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    track.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    track.addEventListener('touchend', (e) => e.stopPropagation(), { passive: true });
    track.addEventListener('scroll', () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const w = track.clientWidth || 1;
        const idx = Math.round(track.scrollLeft / w);
        const activeAdvs = state.advances.filter((a) => a.status === 'en_cours');
        const clamped = Math.max(0, Math.min(idx, activeAdvs.length - 1));
        if (clamped !== state.homeCardIdx) {
          state.homeCardIdx = clamped;
          document.querySelectorAll('[data-car-dot]').forEach((d, i) => d.classList.toggle('active', i === clamped));
          const adv = activeAdvs[clamped];
          const recTitle = document.getElementById('bm-recent-title');
          if (recTitle && adv) recTitle.textContent = `Dernières dépenses • N° ${adv.reference}`;
          const recOpen = document.getElementById('bm-recent-open');
          if (recOpen && adv) recOpen.setAttribute('data-open-adv', adv.id);
          const recBox = document.getElementById('bm-recent-exps');
          if (adv && recBox) {
            const list = state.expenses.filter((e) => e.advanceId === adv.id).slice(0, 4);
            recBox.innerHTML = list.length === 0
              ? '<div class="small muted" style="text-align:center;padding:6px 0;">Aucune dépense sur cette avance.</div>'
              : list.map((e) => { const hasAtt = state.attachments.some((a) => a.expenseId === e.id); const isJust = e.docStatus === 'justifiee' && hasAtt; return `<div class="list-row" data-open-exp="${esc(e.id)}" style="cursor:pointer;"><div style="min-width:0;"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(getCategory(e.categoryId).name)}${e.clientName ? ` · ${esc(e.clientName)}` : ''}</div><div class="small muted">${formatDateFR(e.date)}${e.btNumber ? ` · ${esc(e.btNumber)}` : ''}</div></div><div style="text-align:right;flex-shrink:0;"><div class="tabular" style="font-weight:700;">${formatMAD(e.amountCents)}</div><div style="font-size:10.5px;font-weight:600;margin-top:2px;color:${isJust ? '#34D399' : '#FBBF24'};">${isJust ? 'Justifiée' : 'Non justifiée'}</div></div></div>`; }).join('');
            recBox.querySelectorAll('[data-open-exp]').forEach((row) => {
              row.onclick = () => {
                const exp = state.expenses.find((x) => x.id === row.getAttribute('data-open-exp'));
                if (exp) openExpenseModal({ expense: exp });
              };
            });
          }
        }
      }, 60);
    }, { passive: true });
    document.querySelectorAll('[data-car-dot]').forEach((d) => {
      d.onclick = () => {
        const i = Number(d.getAttribute('data-car-dot')) || 0;
        track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
      };
    });
  }
  bindClick('kpi-missing', () => navigate('receipts', { filter: 'a_justifier' }));
  bindClick('qa-missing', () => navigate('receipts', { filter: 'a_justifier' }));
  bindClick('home-see-advs', () => navigate('advances'));
  bindClick('home-see-ledger', () => navigate('ledger'));
  bindClick('empty-new-adv', () => openAdvanceModal());
  bindClick('home-open-receivables', () => navigate('receivables'));
  bindClick('home-open-return', () => navigate('advances'));
  bindClick('rec-back', () => navigate(state.routeParams.from === 'reports' ? 'reports' : 'home'));
  bindClick('rec-add-reimb', () => openPersonalReimbursementModal());
  document.querySelectorAll('[data-del-rec-reimb]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-del-rec-reimb');
      await BMDB.atomic(['transactions', 'auditLogs'], (s) => {
        s.transactions.delete(id);
        s.auditLogs.put({ id: uid('log'), entityType: 'personal_pool', entityId: id, action: 'delete_remboursement', details: 'Suppression remboursement société', createdAt: nowIso(), updatedAt: nowIso() });
      });
      await loadState();
      toast('Remboursement supprimé.', 'ok');
      render();
    };
  });

  document.querySelectorAll('[data-quick-add-exp]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openExpenseModal({ advanceId: b.getAttribute('data-quick-add-exp') }); };
  });
  document.querySelectorAll('[data-open-adv]').forEach((el) => {
    el.onclick = () => navigate('advance-detail', { advanceId: el.getAttribute('data-open-adv') });
  });
  document.querySelectorAll('[data-open-exp]').forEach((el) => {
    el.onclick = () => {
      const exp = state.expenses.find((x) => x.id === el.getAttribute('data-open-exp'));
      if (exp) openExpenseActionSheet(exp);
    };
  });

  // Advances
  bindClick('adv-new-btn', () => openAdvanceModal());
  bindClick('adv-empty-new', () => openAdvanceModal());
  const advSearch = document.getElementById('adv-search');
  if (advSearch) advSearch.oninput = (e) => {
    state.routeParams.q = e.target.value;
    render();
    const inp = document.getElementById('adv-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  };
  document.querySelectorAll('[data-adv-filter]').forEach((b) => {
    b.onclick = () => navigate('advances', { filter: b.getAttribute('data-adv-filter'), q: state.routeParams.q || '' });
  });

  // Advance detail
  bindClick('adv-det-back', () => navigate('advances'));
  const advId = state.routeParams.advanceId;
  bindClick('det-add-exp', () => openExpenseModal({ advanceId: advId }));
  bindClick('det-edit', () => openAdvanceModal(state.advances.find((a) => a.id === advId)));
  bindClick('det-delete', () => {
    const a = state.advances.find((x) => x.id === advId);
    if (!a) return;
    const isLocked = a.status === 'regularisee' || a.status === 'archivee';
    const hasExp = state.expenses.some((e) => e.advanceId === advId);
    if (isLocked || hasExp) {
      toast('Seules les avances non clôturées avec 0 dépense peuvent être supprimées.', 'err');
      return;
    }
    const retDays = state.settings.preferences?.trashRetentionDays || 15;
    showModal(`Supprimer ${a.reference}`, `
      <p>Déplacer l’avance <strong>${esc(a.reference)}</strong> (${formatMAD(a.initialAmountCents)}) vers la corbeille ?</p>
      <p class="small muted">Vous pourrez la restaurer pendant ${retDays} jours depuis Menu → Corbeille.</p>
    `, `
      <button class="btn btn-secondary" style="flex:1" id="del-adv-cancel">Annuler</button>
      <button class="btn btn-danger" style="flex:2" id="del-adv-confirm">${icon('Trash2', 16)} Mettre à la corbeille</button>
    `);
    document.getElementById('del-adv-cancel').onclick = closeModal;
    document.getElementById('del-adv-confirm').onclick = async () => {
      const t = nowIso();
      const relTxs = state.transactions.filter((tx) => tx.advanceId === a.id);
      const relAtts = state.attachments.filter((at) => at.advanceId === a.id);
      await BMDB.atomic(['advances', 'transactions', 'attachments', 'trash', 'auditLogs'], (s) => {
        s.advances.delete(a.id);
        relTxs.forEach((tx) => s.transactions.delete(tx.id));
        relAtts.forEach((at) => s.attachments.delete(at.id));
        s.trash.put({
          id: uid('tr'),
          kind: 'advance',
          label: `Avance ${a.reference} (${formatMAD(a.initialAmountCents)})`,
          advance: a,
          transactions: relTxs,
          attachments: relAtts,
          deletedAt: t
        });
        s.auditLogs.put({
          id: uid('log'),
          entityType: 'advance',
          entityId: a.id,
          action: 'trash',
          details: `Mise à la corbeille de l’avance ${a.reference} (conservée ${retDays} jours)`,
          createdAt: t,
          updatedAt: t
        });
      });
      await loadState();
      closeModal();
      toast(`Avance ${a.reference} déplacée vers la corbeille.`, 'ok');
      navigate('advances');
    };
  });
  bindClick('det-close', () => openClosureModal(advId));
  bindClick('det-comp', () => openMovementModal(advId, 'complement'));
  bindClick('det-reopen', () => {
    showModal('Réouverture exceptionnelle', `
      <div class="field"><label>Motif obligatoire *</label><input class="input" id="reopen-reason" placeholder="Motif de réouverture..." /></div>
    `, `<button class="btn btn-secondary" style="flex:1" data-close-modal="1">Annuler</button><button class="btn btn-danger" style="flex:2" id="reopen-ok">Réouvrir</button>`);
    document.getElementById('reopen-ok').onclick = async () => {
      const r = document.getElementById('reopen-reason').value.trim();
      if (!r) { toast('Motif obligatoire.', 'err'); return; }
      const adv = state.advances.find((a) => a.id === advId);
      const impact = FinanceEngine.analyzeReopenImpact(adv, state);
      if (!impact.allowed) {
        toast(impact.reason, 'err');
        return;
      }
      const t = nowIso();
      await WriteGuard.run(`reopen_${advId}`, () => BMDB.atomic(['advances', 'transactions', 'auditLogs'], (s) => {
        impact.closureTxs.forEach((tx) => s.transactions.delete(tx.id));
        s.advances.put({
          ...adv,
          status: 'a_regulariser',
          closedPersonalAdvanceCents: 0,
          closedSurplusAction: null,
          closureExceptionReason: null,
          lastClosureId: null,
          closedAt: null,
          updatedAt: t
        });
        s.auditLogs.put({ id: uid('log'), entityType: 'advance', entityId: advId, action: 'reouverture', details: `Réouverture : ${r}`, createdAt: t, updatedAt: t });
      }));
      await loadState(); closeModal(); toast('Avance réouverte.', 'ok'); render();
    };
  });
  bindClick('det-pdf', () => {
    const adv = state.advances.find((a) => a.id === advId);
    const exps = state.expenses.filter((e) => e.advanceId === advId);
    openPdfPreviewModal(buildOfficialExpensePdf(exps, `Relevé — ${adv.reference}`, adv), `Releve-${adv.reference}.pdf`, buildOfficialExpensePreviewHtml(exps, adv));
  });
  document.querySelectorAll('[data-det-tab]').forEach((b) => {
    b.onclick = () => navigate('advance-detail', { advanceId: advId, tab: b.getAttribute('data-det-tab') });
  });
  document.querySelectorAll('[data-view-att]').forEach((el) => {
    el.onclick = () => openAttachmentViewer(el.getAttribute('data-view-att'));
  });

  // Reports (3 tabs: return / recover / net)
  document.querySelectorAll('[data-rep-tab]').forEach((b) => {
    b.onclick = () => {
      const nextTab = b.getAttribute('data-rep-tab') || 'net';
      navigate('reports', { ...state.routeParams, repTab: nextTab });
    };
  });
  document.querySelectorAll('[data-rep-open-adv]').forEach((el) => {
    el.onclick = () => {
      const aid = el.getAttribute('data-rep-open-adv');
      if (aid) navigate('advance-detail', { advanceId: aid });
    };
  });
  document.querySelectorAll('[data-rep-open-unassigned], [data-rep-assign-btn]').forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      if (typeof openUnassignedExpensesModal === 'function') openUnassignedExpensesModal();
    };
  });
  document.querySelectorAll('[data-rep-reimb-btn]').forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      if (typeof openPersonalReimbursementModal === 'function') openPersonalReimbursementModal();
    };
  });
  bindClick('rep-open-recover', () => openReportsRecoverModal());
  bindClick('rep-open-return', () => openReportsReturnModal());
  bindClick('rep-advance-filter', () => {
    const curId = state.routeParams.advanceId || '';
    const sortedAdvs = [...state.advances].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    showModal('Choisir un numéro d’avance', `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button type="button" class="settings-row" data-pick-rep-adv="" style="${!curId ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
          <span class="settings-row-left" style="flex:1;min-width:0;">
            ${icon('Layers', 18)}
            <span style="font-weight:600;">Toutes les avances (selon période)</span>
          </span>
          ${!curId ? `<span style="color:var(--accent);">${icon('CircleCheck', 18)}</span>` : ''}
        </button>
        ${sortedAdvs.map((a) => {
          const s = FinanceEngine.computeAdvanceSummary(a.id, state);
          const active = curId === a.id;
          const stLabel = ADVANCE_STATUS_LABELS[a.status] || a.status;
          const badgeCls = a.status === 'regularisee' ? 'badge-success' : (a.status === 'a_regulariser' ? 'badge-warning' : 'badge-info');
          return `
            <button type="button" class="settings-row" data-pick-rep-adv="${esc(a.id)}" style="${active ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
              <span style="display:flex;flex-direction:column;align-items:flex-start;gap:2px;flex:1;min-width:0;text-align:left;">
                <span style="font-weight:700;">Avance N° ${esc(a.reference)}</span>
                <span class="small muted tabular">${formatMAD(s ? s.totalReceivedCents : 0)} • ${esc(a.mission || a.clientName || 'Mission')}</span>
              </span>
              <span style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="badge ${badgeCls}">${esc(stLabel)}</span>
                ${active ? `<span style="color:var(--accent);">${icon('CircleCheck', 18)}</span>` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `, `<button type="button" class="btn btn-secondary" data-close-modal="1">Fermer</button>`);
    document.querySelectorAll('[data-pick-rep-adv]').forEach((btn) => {
      btn.onclick = () => {
        state.routeParams.advanceId = btn.getAttribute('data-pick-rep-adv') || '';
        closeModal();
        render();
      };
    });
  });
  document.querySelectorAll('[data-rep-period]').forEach((b) => {
    b.onclick = () => {
      const p = b.getAttribute('data-rep-period');
      if (p === 'adv') {
        const advBtn = document.getElementById('rep-advance-filter');
        if (advBtn) advBtn.click();
        return;
      }
      navigate('reports', {
        period: p,
        advanceId: p === 'adv' ? (state.routeParams.advanceId || '') : '',
        dateFrom: state.routeParams.dateFrom || '',
        dateTo: state.routeParams.dateTo || ''
      });
    };
  });
  const repRangeBar = document.getElementById('rep-range-bar');
  if (repRangeBar && typeof initCustomDates === 'function') {
    initCustomDates(repRangeBar);
    ['rep-date-from', 'rep-date-to'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => {
          navigate('reports', {
            period: 'range',
            dateFrom: document.getElementById('rep-date-from')?.value || '',
            dateTo: document.getElementById('rep-date-to')?.value || ''
          });
        });
      }
    });
  }
  document.querySelectorAll('[data-rep-month]').forEach((col) => {
    col.onclick = () => navigate('reports', { ...state.routeParams, selMonth: col.getAttribute('data-rep-month') });
  });
  const getSelectedReportAdvance = () => {
    const advId = (state.routeParams.advanceId || '').trim();
    return advId ? (state.advances.find((a) => a.id === advId) || null) : null;
  };
  const getReportFilteredExpenses = () => {
    const adv = getSelectedReportAdvance();
    if (adv) return state.expenses.filter((e) => e.advanceId === adv.id);
    const period = state.routeParams.period || 'all';
    const now = new Date();
    return state.expenses.filter((e) => {
      if (period === 'today') return e.date === todayISO();
      if (period === 'month') return (e.date || '').slice(0, 7) === todayISO().slice(0, 7);
      if (period === '3m') {
        const d = new Date(); d.setMonth(d.getMonth() - 2); d.setDate(1);
        const s3 = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
        return (e.date || '') >= s3 && (e.date || '') <= todayISO();
      }
      if (period === 'range') {
        const f = state.routeParams.dateFrom || '';
        const t = state.routeParams.dateTo || todayISO();
        return (!f || (e.date || '') >= f) && (!t || (e.date || '') <= t);
      }
      if (period === 'year') return (e.date || '').slice(0, 4) === String(now.getFullYear());
      return true;
    });
  };
  bindClick('rep-pdf-official', () => {
    const adv = getSelectedReportAdvance();
    const list = getReportFilteredExpenses();
    const title = adv ? `Relevé — ${adv.reference}` : 'RELEVE DE FRAIS';
    const fname = adv ? `Releve-${adv.reference}.pdf` : `BM-Spend-Releve-${todayISO()}.pdf`;
    openPdfPreviewModal(buildOfficialExpensePdf(list, title, adv), fname, buildOfficialExpensePreviewHtml(list, adv));
  });
  bindClick('rep-pdf-receipts', () => {
    const adv = getSelectedReportAdvance();
    const list = getReportFilteredExpenses();
    const fname = adv ? `Justificatifs-${adv.reference}.pdf` : `BM-Spend-Justificatifs-${todayISO()}.pdf`;
    openPdfPreviewModal(buildReceiptsDossierPdf(list), fname, buildReceiptsPreviewHtml(list));
  });
  bindClick('rep-xlsx', () => {
    const adv = getSelectedReportAdvance();
    const rows = [['Date', 'Avance', 'Catégorie', 'Client', 'Lieu', 'N° BT', 'Montant (MAD)', 'Justificatif', 'Statut Admin', 'Observations']];
    getReportFilteredExpenses().forEach((e) => {
      const a = state.advances.find((x) => x.id === e.advanceId);
      rows.push([formatDateFR(e.date), a ? a.reference : '', getCategory(e.categoryId).name, e.clientName || '', e.location || '', e.btNumber || '', e.amountCents / 100, DOC_STATUS_LABELS[e.docStatus] || 'Sans justificatif', ADMIN_STATUS_LABELS[e.adminStatus] || 'En attente', e.notes || '']);
    });
    const blob = SpreadsheetExporter.exportXlsx([{ name: 'Dépenses', rows }]);
    deliverBlob(blob, adv ? `BM-Spend-${adv.reference}.xlsx` : `BM-Spend-Export-${todayISO()}.xlsx`);
  });
  bindClick('rep-csv', () => {
    const adv = getSelectedReportAdvance();
    const rows = [['Date', 'Avance', 'Catégorie', 'Client', 'Lieu', 'N° BT', 'Montant (MAD)', 'Justificatif', 'Observations']];
    getReportFilteredExpenses().forEach((e) => {
      const a = state.advances.find((x) => x.id === e.advanceId);
      rows.push([formatDateFR(e.date), a ? a.reference : '', getCategory(e.categoryId).name, e.clientName || '', e.location || '', e.btNumber || '', (e.amountCents / 100).toFixed(2).replace('.', ','), DOC_STATUS_LABELS[e.docStatus] || 'Sans justificatif', e.notes || '']);
    });
    deliverBlob(SpreadsheetExporter.exportCsv(rows), adv ? `BM-Spend-${adv.reference}.csv` : `BM-Spend-Export-${todayISO()}.csv`);
  });

  // Receipts center
  document.querySelectorAll('[data-rec-filter]').forEach((b) => {
    b.onclick = () => navigate('receipts', { filter: b.getAttribute('data-rec-filter') });
  });

  // Settings
  const openProfileModal = () => {
    const p = state.settings.profile;
    let logoUrl = p.logoDataUrl || '';
    let sigUrl = p.signatureDataUrl || '';
    let sigPadDirty = false;
    showModal('Identité & signature', `
      <div class="field"><label>Nom et prénom</label><input class="input" id="pr-name" value="${esc(p.fullName)}" /></div>
      <div class="field"><label>Entreprise</label><input class="input" id="pr-comp" value="${esc(p.company)}" /></div>
      <div class="field"><label>Fonction</label><input class="input" id="pr-role" value="${esc(p.role)}" /></div>
      <div class="field">
        <label>Logo de l’entreprise (affiché sur le relevé)</label>
        <div style="display:flex;gap:8px;align-items:center;">
          <div class="btn btn-secondary btn-sm file-overlay-btn" style="flex:1;">
            <input type="file" accept="image/png,image/jpeg,image/*" id="pr-logo" class="file-overlay-input" />
            ${icon('Images', 16)} Choisir un logo
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="pr-logo-del" style="color:var(--error);display:${logoUrl ? 'inline-flex' : 'none'};">${icon('Trash2', 15)}</button>
        </div>
        <div id="pr-logo-prev" style="margin-top:8px;display:${logoUrl ? 'flex' : 'none'};background:#fff;border-radius:10px;padding:8px;justify-content:center;">
          <img id="pr-logo-img" src="${esc(logoUrl)}" alt="Logo" style="max-height:56px;max-width:100%;object-fit:contain;" />
        </div>
      </div>
      <div class="field">
        <label>Signature (affichée sur le relevé)</label>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
          <div class="btn btn-secondary btn-sm file-overlay-btn" style="flex:1;">
            <input type="file" accept="image/png,image/jpeg,image/*" id="pr-sig" class="file-overlay-input" />
            ${icon('Images', 15)} Image galerie
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="pr-sig-draw-toggle" style="flex:1;">
            ${icon('Pencil', 15)} Signer au doigt
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="pr-sig-del" style="color:var(--error);display:${sigUrl ? 'inline-flex' : 'none'};">${icon('Trash2', 15)}</button>
        </div>
        <div id="pr-sig-pad-wrap" style="display:none;background:#fff;border:1px solid var(--border);border-radius:12px;padding:8px;">
          <div style="font-size:11px;color:#64748B;text-align:center;margin-bottom:6px;">Dessinez votre signature ci-dessous</div>
          <canvas id="pr-sig-canvas" width="520" height="180" style="width:100%;height:120px;touch-action:none;border:1px dashed #CBD5E1;border-radius:8px;background:#F8FAFC;display:block;cursor:crosshair;"></canvas>
          <div style="display:flex;gap:8px;margin-top:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="pr-sig-clear" style="flex:1;">Effacer</button>
            <button type="button" class="btn btn-primary btn-sm" id="pr-sig-apply" style="flex:2;">Valider la signature</button>
          </div>
        </div>
        <div id="pr-sig-prev" style="margin-top:8px;display:${sigUrl ? 'flex' : 'none'};background:#fff;border-radius:10px;padding:8px;justify-content:center;">
          <img id="pr-sig-img" src="${esc(sigUrl)}" alt="Signature" style="max-height:56px;max-width:100%;object-fit:contain;" />
        </div>
      </div>
    `, `<button class="btn btn-secondary" style="flex:1" data-close-modal="1">Fermer</button><button class="btn btn-primary" style="flex:2" id="pr-save">Enregistrer</button>`);

    const refreshPrev = (type, url) => {
      const prev = document.getElementById(`pr-${type}-prev`);
      const img = document.getElementById(`pr-${type}-img`);
      const del = document.getElementById(`pr-${type}-del`);
      if (url) { img.src = url; prev.style.display = 'flex'; del.style.display = 'inline-flex'; }
      else { img.src = ''; prev.style.display = 'none'; del.style.display = 'none'; }
    };
    document.getElementById('pr-logo').onchange = async (e) => {
      if (e.target.files[0]) { logoUrl = (await compressImageFile(e.target.files[0], 0.92)).dataUrl; refreshPrev('logo', logoUrl); }
    };
    document.getElementById('pr-logo-del').onclick = () => { logoUrl = ''; refreshPrev('logo', ''); };
    document.getElementById('pr-sig').onchange = async (e) => {
      if (e.target.files[0]) {
        sigUrl = (await compressImageFile(e.target.files[0], 0.92)).dataUrl;
        sigPadDirty = false;
        refreshPrev('sig', sigUrl);
        document.getElementById('pr-sig-pad-wrap').style.display = 'none';
      }
    };
    document.getElementById('pr-sig-del').onclick = () => { sigUrl = ''; sigPadDirty = false; refreshPrev('sig', ''); };

    // Finger-drawing signature pad
    const padWrap = document.getElementById('pr-sig-pad-wrap');
    const canvas = document.getElementById('pr-sig-canvas');
    const ctx = canvas.getContext('2d');
    let drawing = false;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const getCanvasPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
      return {
        x: (src.clientX - rect.left) * (canvas.width / rect.width),
        y: (src.clientY - rect.top) * (canvas.height / rect.height)
      };
    };
    const startDraw = (ev) => {
      ev.preventDefault();
      drawing = true;
      const pos = getCanvasPos(ev);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };
    const moveDraw = (ev) => {
      if (!drawing) return;
      ev.preventDefault();
      const pos = getCanvasPos(ev);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      sigPadDirty = true;
    };
    const endDraw = () => { drawing = false; };
    canvas.addEventListener('pointerdown', startDraw);
    canvas.addEventListener('pointermove', moveDraw);
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
    canvas.addEventListener('pointerleave', endDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', moveDraw, { passive: false });
    canvas.addEventListener('touchend', endDraw);

    document.getElementById('pr-sig-draw-toggle').onclick = () => {
      const show = padWrap.style.display === 'none';
      padWrap.style.display = show ? 'block' : 'none';
      if (show) padWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    document.getElementById('pr-sig-clear').onclick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      sigPadDirty = false;
    };
    document.getElementById('pr-sig-apply').onclick = () => {
      if (!sigPadDirty) { toast('Dessinez votre signature avant de valider.', 'warn'); return; }
      sigUrl = canvas.toDataURL('image/png');
      refreshPrev('sig', sigUrl);
      padWrap.style.display = 'none';
      toast('Signature prête.', 'ok');
    };

    document.getElementById('pr-save').onclick = async () => {
      state.settings.profile = {
        fullName: document.getElementById('pr-name').value.trim(),
        company: document.getElementById('pr-comp').value.trim(),
        role: document.getElementById('pr-role').value.trim(),
        logoDataUrl: logoUrl,
        signatureDataUrl: sigUrl
      };
      await BMDB.put('settings', state.settings);
      closeModal(); toast('Identité et signature enregistrées.', 'ok'); render();
    };
  };
  bindClick('set-profile', openProfileModal);
  bindClick('home-setup-profile-btn', openProfileModal);

  window.__openThemeModal = async () => {
    const order = ['dark', 'light', 'auto'];
    const next = order[(order.indexOf(state.settings.preferences.theme || 'dark') + 1) % order.length];
    state.settings.preferences.theme = next;
    await BMDB.put('settings', state.settings);
    applyTheme();
    render();
  };

  function openClientFormModal(editClient = null) {
    showModal(editClient ? 'Modifier le client' : 'Ajouter un client', `
      <div class="field">
        <label>Nom du client *</label>
        <input class="input" id="cli-name" placeholder="Ex : OCP Safi" value="${esc(editClient ? editClient.name : '')}" autofocus />
      </div>
      <div class="field">
        <label>Ville / Site</label>
        <input class="input" id="cli-city" placeholder="Ex : Safi" value="${esc(editClient ? (editClient.city || '') : '')}" />
      </div>
    `, `
      <button type="button" class="btn btn-secondary" style="flex:1;" id="cli-modal-cancel">Annuler</button>
      <button type="button" class="btn btn-primary" style="flex:2;" id="cli-save-btn">${icon(editClient ? 'CircleCheck' : 'Plus', 18)} ${editClient ? 'Enregistrer' : 'Ajouter à la liste'}</button>
    `);
    document.getElementById('cli-modal-cancel').onclick = closeModal;
    document.getElementById('cli-save-btn').onclick = async () => {
      const name = document.getElementById('cli-name').value.trim();
      const city = document.getElementById('cli-city').value.trim();
      if (!name) { toast('Veuillez saisir le nom du client.', 'err'); return; }
      const dup = state.clients.find((c) => c.name.toLowerCase() === name.toLowerCase() && (!editClient || c.id !== editClient.id));
      if (dup) { toast('Ce client existe déjà.', 'err'); return; }
      const t = nowIso();
      const cliObj = editClient
        ? { ...editClient, name, city, locations: city ? [city] : [], updatedAt: t }
        : { id: uid('cli'), name, city, locations: city ? [city] : [], notes: '', status: 'actif', createdAt: t, updatedAt: t };
      await BMDB.put('clients', cliObj);
      await loadState();
      closeModal();
      toast(editClient ? 'Client modifié.' : 'Client ajouté à la liste.', 'ok');
      render();
    };
  }

  bindClick('set-clients', () => navigate('clients'));
  bindClick('clients-back-btn', () => navigate('settings'));
  bindClick('cp-add-btn', () => openClientFormModal(null));
  const cpSearch = document.getElementById('cp-search');
  if (cpSearch) cpSearch.oninput = (e) => {
    const val = e.target.value;
    state.clientSearch = val;
    render();
    const inp = document.getElementById('cp-search');
    if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
  };
  document.querySelectorAll('[data-cp-edit]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-cp-edit'));
      if (c) openClientFormModal(c);
    };
  });
  document.querySelectorAll('[data-cp-del]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-cp-del'));
      if (!c) return;
      confirmAction('Supprimer le client', `Supprimer « ${c.name} » de la liste des clients ?`, async () => {
        await BMDB.atomic(['clients'], (s) => s.clients.delete(c.id));
        await loadState();
        toast('Client supprimé.', 'ok');
        render();
      });
    };
  });
  bindClick('cli-back-btn', () => navigate('settings'));
  bindClick('cli-new-btn', () => openClientFormModal(null));
  const cliSearch = document.getElementById('cli-search');
  if (cliSearch) cliSearch.oninput = (e) => {
    state.routeParams.q = e.target.value;
    render();
    const inp = document.getElementById('cli-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  };
  document.querySelectorAll('[data-edit-cli]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-edit-cli'));
      if (c) openClientFormModal(c);
    };
  });
  document.querySelectorAll('[data-del-cli]').forEach((b) => {
    b.onclick = () => {
      const c = state.clients.find((x) => x.id === b.getAttribute('data-del-cli'));
      if (!c) return;
      confirmAction('Supprimer le client', `Supprimer « ${c.name} » de la liste des clients ?`, async () => {
        await BMDB.atomic(['clients'], (s) => s.clients.delete(c.id));
        await loadState();
        toast('Client supprimé.', 'ok');
        render();
      });
    };
  });

  const PDF_COL_LABELS = {
    autres: 'Autres',
    carburant: 'Carburant',
    hotel: 'Hôtel',
    repas: 'Repas',
    peage_parking: 'Péage / Parking'
  };

  function openCategoriesModal(returnToParams = false) {
    const closeBack = () => {
      if (returnToParams && typeof window.__openMenuParamsModal === 'function') {
        window.__openMenuParamsModal();
      } else {
        closeModal();
      }
    };
    showModal('Catégories de dépenses', `
      ${state.categories.map((c) => `
        <div class="list-row">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span style="color:var(--accent);">${icon(c.icon || 'Ellipsis', 18)}</span>
            <div>
              <div style="font-weight:600;">${esc(c.name)}</div>
              <div class="small muted">Relevé : ${esc(PDF_COL_LABELS[c.pdfColumn] || c.pdfColumn)}</div>
            </div>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-del-cat="${esc(c.id)}" aria-label="Supprimer ${esc(c.name)}" ${state.categories.length <= 1 ? 'disabled' : ''}>
            ${icon('Trash2', 15)}
          </button>
        </div>
      `).join('')}
      <hr style="border:none;border-top:1px solid var(--border);margin:12px 0;" />
      <div class="field"><label>Nouvelle catégorie</label><input class="input" id="nc-name" placeholder="Ex : Outillage" /></div>
      <div class="field"><label>Colonne du relevé</label>
        ${renderCustomSelect('nc-col', [{ value: 'autres', label: 'Autres' }, { value: 'carburant', label: 'Carburant' }, { value: 'hotel', label: 'Hôtel' }, { value: 'repas', label: 'Repas' }, { value: 'peage_parking', label: 'Péage / Parking' }], 'autres')}
      </div>
      <button class="btn btn-primary btn-block" id="nc-add">Ajouter la catégorie</button>
    `, `<button type="button" class="btn btn-secondary btn-block" id="cats-close-btn">${returnToParams ? 'Retour' : 'Fermer'}</button>`);
    document.getElementById('cats-close-btn').onclick = closeBack;
    const xBtn = document.getElementById('modal-close-btn');
    if (xBtn && returnToParams) xBtn.onclick = closeBack;
    document.getElementById('nc-add').onclick = async () => {
      const name = document.getElementById('nc-name').value.trim();
      const pdfColumn = document.getElementById('nc-col').value;
      if (!name) { toast('Veuillez saisir un nom de catégorie.', 'err'); return; }
      const t = nowIso();
      await BMDB.put('categories', { id: uid('cat'), name, icon: 'Ellipsis', pdfColumn, builtin: false, order: state.categories.length + 1, createdAt: t, updatedAt: t });
      await loadState(); toast('Catégorie ajoutée.', 'ok'); render(); openCategoriesModal(returnToParams);
    };
    document.querySelectorAll('[data-del-cat]').forEach((b) => {
      b.onclick = () => {
        if (state.categories.length <= 1) { toast('Au moins une catégorie doit être conservée.', 'warn'); return; }
        const catId = b.getAttribute('data-del-cat');
        const cat = state.categories.find((x) => x.id === catId);
        const usedExps = state.expenses.filter((e) => e.categoryId === catId);
        const fallback = state.categories.find((x) => x.id === 'cat_autres' && x.id !== catId) || state.categories.find((x) => x.id !== catId);
        const msg = usedExps.length > 0
          ? `Supprimer « ${cat.name} » ? Les ${usedExps.length} dépense(s) associée(s) seront transférées vers « ${fallback.name} ».`
          : `Supprimer définitivement la catégorie « ${cat.name} » ?`;
        confirmAction('Supprimer la catégorie', msg, async () => {
          const t = nowIso();
          await BMDB.atomic(['categories', 'expenses', 'auditLogs'], (s) => {
            s.categories.delete(catId);
            usedExps.forEach((e) => s.expenses.put({ ...e, categoryId: fallback.id, updatedAt: t }));
            if (state.settings.preferences.favoriteCategoryId === catId) {
              state.settings.preferences.favoriteCategoryId = fallback.id;
            }
            s.auditLogs.put({ id: uid('log'), entityType: 'category', entityId: catId, action: 'suppression', details: `Suppression catégorie ${cat.name}`, createdAt: t, updatedAt: t });
          });
          await BMDB.put('settings', state.settings);
          await loadState(); toast('Catégorie supprimée.', 'ok'); render(); openCategoriesModal();
        });
      };
    });
  }
  bindClick('set-cats', openCategoriesModal);

  bindClick('set-local-backup', openLocalBackupModal);
  bindClick('set-backup', openBackupModal);

  bindClick('set-trash', () => {
    const tDays = state.settings.preferences?.trashRetentionDays || 15;
    showModal(`Corbeille (${state.trash.length})`, `
      <div class="small muted" style="margin-bottom:10px;">Vidage automatique après <strong>${tDays} jours</strong>.</div>
      ${state.trash.length === 0
        ? '<div class="card card-compact" style="text-align:center;"><span class="small muted">La corbeille est vide.</span></div>'
        : `<div class="set-group">${state.trash.map((tr) => `
          <div class="set-row" style="cursor:default;">
            <span class="set-row-text">
              <span class="set-row-title" style="display:block;">${esc(tr.label)}</span>
              <span class="set-row-sub" style="display:block;">Supprimé le ${formatDateFR(tr.deletedAt)}</span>
            </span>
            <span style="display:flex;gap:6px;flex-shrink:0;">
              <button class="btn btn-secondary btn-sm" data-restore-tr="${esc(tr.id)}">Restaurer</button>
              <button class="btn btn-danger btn-sm" data-purge-tr="${esc(tr.id)}">${icon('Trash2', 14)}</button>
            </span>
          </div>
        `).join('')}</div>`}
    `, state.trash.length === 0
      ? `<button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>`
      : `<button type="button" class="btn btn-secondary" style="flex:1;" data-close-modal="1">Fermer</button><button type="button" class="btn btn-danger" style="flex:1;" id="tr-empty-all">Vider</button>`);
    const emptyBtn = document.getElementById('tr-empty-all');
    if (emptyBtn) emptyBtn.onclick = () => confirmAction('Vider la corbeille', 'Supprimer définitivement tous les éléments de la corbeille ?', async () => {
      await BMDB.atomic(['trash'], (s) => state.trash.forEach((x) => s.trash.delete(x.id)));
      await loadState(); closeModal(); toast('Corbeille vidée.', 'ok'); render();
    });
    document.querySelectorAll('[data-restore-tr]').forEach((b) => {
      b.onclick = async () => {
        const tr = state.trash.find((x) => x.id === b.getAttribute('data-restore-tr'));
        if (!tr) return;
        if (tr.advance) {
          await BMDB.atomic(['advances', 'transactions', 'attachments', 'trash', 'auditLogs'], (s) => {
            s.advances.put(tr.advance);
            (tr.transactions || []).forEach((tx) => s.transactions.put(tx));
            (tr.attachments || []).forEach((at) => s.attachments.put(at));
            s.trash.delete(tr.id);
            s.auditLogs.put({
              id: uid('log'), entityType: 'advance', entityId: tr.advance.id,
              action: 'restore', details: `Restauration de l’avance ${tr.advance.reference}`,
              createdAt: nowIso(), updatedAt: nowIso()
            });
          });
          await loadState(); closeModal(); toast(`Avance ${tr.advance.reference} restaurée.`, 'ok'); render();
          return;
        }
        if (tr.expense) {
          const parentAdv = state.advances.find((a) => a.id === tr.expense.advanceId);
          if (!parentAdv) {
            toast('Impossible de restaurer : l’avance d’origine n’existe plus.', 'err');
            return;
          }
          if (parentAdv.status === 'regularisee' || parentAdv.status === 'archivee') {
            toast(`Impossible de restaurer : l’avance ${parentAdv.reference} est clôturée.`, 'err');
            return;
          }
        }
        await BMDB.atomic(['expenses', 'transactions', 'attachments', 'trash'], (s) => {
          if (tr.expense) s.expenses.put(tr.expense);
          if (tr.transaction) s.transactions.put(tr.transaction);
          (tr.attachments || []).forEach((a) => s.attachments.put(a));
          s.trash.delete(tr.id);
        });
        await loadState(); closeModal(); toast('Élément restauré.', 'ok'); render();
      };
    });
    document.querySelectorAll('[data-purge-tr]').forEach((b) => {
      b.onclick = () => confirmAction('Suppression définitive', 'Supprimer définitivement cet élément ?', async () => {
        await BMDB.atomic(['trash'], (s) => s.trash.delete(b.getAttribute('data-purge-tr')));
        await loadState(); toast('Supprimé définitivement.', 'ok'); render();
      });
    });
  });

  const openAboutModal = (returnToParams = false) => {
    const closeBackAbout = () => {
      if (returnToParams && typeof window.__openMenuParamsModal === 'function') {
        window.__openMenuParamsModal();
      } else {
        closeModal();
      }
    };
    const attBytes = state.attachments.reduce((s, a) => s + (a.size || (a.dataUrl ? Math.round(a.dataUrl.length * 0.75) : 0)), 0);
    showModal('À propos de BM-Spend', `
      <div style="text-align:center;margin-bottom:12px;">
        <div class="brand-logo" style="width:48px;height:48px;border-radius:14px;margin:0 auto 8px;">
          <img src="icons/icon-192.png" alt="BM-Spend" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />
        </div>
        <div style="font-size:18px;font-weight:800;">BM-Spend</div>
        <div class="small muted" style="margin-top:2px;">Version ${APP_VERSION} · <strong style="color:var(--accent);">100 % hors ligne</strong></div>
      </div>
      <div class="card card-compact" style="margin-bottom:8px;">
        <div class="list-row"><span class="muted">Auteur</span><strong>BOUCHICHI Mohamed</strong></div>
        <div class="list-row"><span class="muted">Devise</span><strong>MAD / DH</strong></div>
        <div class="list-row"><span class="muted">Langue</span><strong>Français</strong></div>
        <div class="list-row"><span class="muted">Stockage</span><strong>Sur téléphone (${(attBytes / 1048576).toFixed(2)} Mo)</strong></div>
        <div class="list-row" style="border-bottom:none;"><span class="muted">Confidentialité</span><strong style="color:#34D399;">Zéro pub · Zéro suivi</strong></div>
      </div>
      <div class="mn-about-chips">
        <div class="mn-about-chip">Avances uniques</div>
        <div class="mn-about-chip">Scan &amp; Bons</div>
        <div class="mn-about-chip">PDF A4</div>
      </div>
    `, `<button type="button" class="btn btn-secondary btn-block" id="about-close-btn">${returnToParams ? 'Retour' : 'Fermer'}</button>`);
    document.getElementById('about-close-btn').onclick = closeBackAbout;
    const aboutX = document.getElementById('modal-close-btn');
    if (aboutX && returnToParams) aboutX.onclick = closeBackAbout;
  };
  bindClick('set-about', () => openAboutModal(false));

  const openAiOcrModal = (returnToParams = false) => {
    const cfg = state.settings.aiOcr || { enabled: false, provider: 'gemini', apiKey: '' };
    const closeBackAi = () => {
      if (returnToParams && typeof window.__openMenuParamsModal === 'function') window.__openMenuParamsModal();
      else closeModal();
    };
    showModal('Lecture IA des bons', `
      <div class="small muted" style="margin-bottom:12px;line-height:1.45;">
        Option facultative pour mieux lire les bons manuscrits ou bilingues. Ta clé reste <strong>uniquement sur ce téléphone</strong> et n’est jamais incluse dans les sauvegardes.
      </div>
      <div class="set-group" style="margin-bottom:12px;">
        <label class="set-row" style="cursor:pointer;">
          <span class="set-ico set-ico-bl">${icon('Sparkles', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Activer la lecture IA</span>
            <span class="set-row-sub" style="display:block;">Repli automatique hors ligne si indisponible</span>
          </span>
          <input type="checkbox" id="ai-ocr-enabled" ${cfg.enabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn-primary);" />
        </label>
      </div>
      <div class="field">
        <label>Service IA</label>
        ${renderCustomSelect('ai-ocr-provider', [
          { value: 'gemini', label: 'Gemini (recommandé)' },
          { value: 'openai', label: 'OpenAI (ChatGPT)' },
          { value: 'claude', label: 'Claude' }
        ], cfg.provider || 'gemini')}
      </div>
      <div class="field">
        <label>Clé API personnelle</label>
        <div style="display:flex;gap:8px;align-items:center;">
          <input class="input" type="password" id="ai-ocr-key" value="${esc(cfg.apiKey || '')}" placeholder="Coller votre clé ici" autocomplete="off" style="flex:1;" />
          <button type="button" class="btn btn-secondary btn-sm" id="ai-ocr-eye" style="min-height:42px;">Voir</button>
        </div>
      </div>
      <div class="small muted" style="margin-bottom:10px;line-height:1.4;">
        Pour tester gratuitement : <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-weight:600;">Obtenir une clé Gemini sur Google AI Studio</a>.
      </div>
      ${cfg.apiKey ? `<button type="button" class="btn btn-danger btn-sm btn-block" id="ai-ocr-clear">Supprimer la clé enregistrée</button>` : ''}
    `, `
      <button type="button" class="btn btn-secondary" style="flex:1;" id="ai-ocr-cancel">${returnToParams ? 'Retour' : 'Fermer'}</button>
      <button type="button" class="btn btn-primary" style="flex:2;" id="ai-ocr-save">Enregistrer</button>
    `);
    document.getElementById('ai-ocr-cancel').onclick = closeBackAi;
    const xBtn = document.getElementById('modal-close-btn');
    if (xBtn && returnToParams) xBtn.onclick = closeBackAi;
    const eyeBtn = document.getElementById('ai-ocr-eye');
    const keyInp = document.getElementById('ai-ocr-key');
    eyeBtn.onclick = () => {
      const show = keyInp.type === 'password';
      keyInp.type = show ? 'text' : 'password';
      eyeBtn.textContent = show ? 'Masquer' : 'Voir';
    };
    document.getElementById('ai-ocr-clear')?.addEventListener('click', async () => {
      state.settings.aiOcr = { enabled: false, provider: document.getElementById('ai-ocr-provider').value || 'gemini', apiKey: '' };
      await BMDB.put('settings', state.settings);
      toast('Clé API supprimée.', 'ok');
      closeBackAi();
    });
    document.getElementById('ai-ocr-save').onclick = async () => {
      const enabled = !!document.getElementById('ai-ocr-enabled').checked;
      const provider = document.getElementById('ai-ocr-provider').value || 'gemini';
      const apiKey = (keyInp.value || '').trim();
      if (enabled && !apiKey) { toast('Saisis une clé API avant d’activer la lecture IA.', 'warn'); return; }
      state.settings.aiOcr = { enabled, provider, apiKey };
      await BMDB.put('settings', state.settings);
      toast(enabled ? 'Lecture IA enregistrée.' : 'Lecture IA désactivée.', 'ok');
      closeBackAi();
    };
  };

  window.__openMenuParamsModal = () => {
    const pref = state.settings.preferences || {};
    const sec = state.settings.security || {};
    const themeLbl = pref.theme === 'light' ? 'Clair' : pref.theme === 'auto' ? 'Auto' : 'Sombre';
    showModal('Paramètres', `
      <div class="set-sec-label" style="margin-top:2px;">Sécurité &amp; confidentialité</div>
      <div class="set-group" style="margin-bottom:12px;">
        <button class="set-row" id="mp-pin" type="button">
          <span class="set-ico set-ico-bl">${icon('LockKeyhole', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Code PIN</span>
            <span class="set-row-sub" style="display:block;">${sec.enabled && sec.pinHash ? `Verrouillage 4 chiffres · ${getAutoLockLabel(sec.autoLockMinutes)}` : 'Protection à l’ouverture'}</span>
          </span>
          <span class="set-badge ${sec.enabled && sec.pinHash ? 'set-b-ok' : 'set-b-muted'}">${sec.enabled && sec.pinHash ? 'ON' : 'OFF'}</span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
        <label class="set-row" style="cursor:pointer;">
          <span class="set-ico set-ico-am">${icon('ShieldCheck', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Bloquer les captures d’écran</span>
            <span class="set-row-sub" style="display:block;">Masque l’écran dans le multitâche</span>
          </span>
          <input type="checkbox" id="mp-flag-toggle" ${sec.flagSecure ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn-primary);" />
        </label>
      </div>
      <div class="set-sec-label">Notifications</div>
      <div class="set-group" style="margin-bottom:12px;">
        <label class="set-row" style="cursor:pointer;">
          <span class="set-ico set-ico-em">${icon('Bell', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Rappels de sauvegarde</span>
            <span class="set-row-sub" style="display:block;">Alerte avant le vidage de la corbeille ou si des données ne sont pas sauvegardées</span>
          </span>
          <input type="checkbox" id="mp-notif-toggle" ${pref.localNotifications !== false ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn-primary);" />
        </label>
      </div>
      <div class="set-sec-label">Personnalisation</div>
      <div class="set-group" style="margin-bottom:12px;">
        <button class="set-row" id="mp-cats" type="button">
          <span class="set-ico set-ico-bl">${icon('ClipboardList', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Catégories</span>
            <span class="set-row-sub" style="display:block;">${state.categories.length} catégorie(s) actives</span>
          </span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
        <button class="set-row" id="mp-theme" type="button">
          <span class="set-ico set-ico-am">${icon(pref.theme === 'light' ? 'Sun' : 'Moon', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Apparence</span>
            <span class="set-row-sub" style="display:block;">Thème de l’application</span>
          </span>
          <span class="set-badge set-b-muted">${themeLbl}</span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
        <button class="set-row" id="mp-ai-ocr" type="button">
          <span class="set-ico set-ico-bl">${icon('Sparkles', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Lecture IA des bons</span>
            <span class="set-row-sub" style="display:block;">Option test (bons manuscrits)</span>
          </span>
          <span class="set-badge ${state.settings.aiOcr?.enabled && state.settings.aiOcr?.apiKey ? 'set-b-ok' : 'set-b-muted'}">${state.settings.aiOcr?.enabled && state.settings.aiOcr?.apiKey ? (state.settings.aiOcr.provider === 'openai' ? 'OpenAI' : state.settings.aiOcr.provider === 'claude' ? 'Claude' : 'Gemini') : 'OFF'}</span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
      </div>
      <div class="set-sec-label">Application</div>
      <div class="set-group" style="margin-bottom:0;">
        <button class="set-row" id="mp-about" type="button">
          <span class="set-ico set-ico-em">${icon('ShieldCheck', 18)}</span>
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">À propos de BM-Spend</span>
            <span class="set-row-sub" style="display:block;">Version ${APP_VERSION}</span>
          </span>
          ${icon('ChevronRight', 16, 'muted')}
        </button>
      </div>
    `, `<button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>`);

    const mpFlag = document.getElementById('mp-flag-toggle');
    if (mpFlag) mpFlag.onchange = async (e) => {
      state.settings.security = { ...(state.settings.security || {}), flagSecure: !!e.target.checked };
      await BMDB.put('settings', state.settings);
      applySecureScreenFlag(!!e.target.checked);
      toast(e.target.checked ? 'Captures d’écran bloquées.' : 'Captures d’écran autorisées.', 'ok');
    };
    const mpNotif = document.getElementById('mp-notif-toggle');
    if (mpNotif) mpNotif.onchange = async (e) => {
      const wantOn = !!e.target.checked;
      if (wantOn) await requestLocalNotificationsPermission();
      state.settings.preferences = { ...(state.settings.preferences || {}), localNotifications: wantOn };
      await BMDB.put('settings', state.settings);
      await syncLocalNotifications();
      toast(wantOn ? 'Rappels de sauvegarde activés.' : 'Rappels de sauvegarde désactivés.', 'ok');
    };
    const openTarget = (fn) => fn();
    document.getElementById('mp-pin')?.addEventListener('click', () => openTarget(() => openPinSettingsModal(true)));
    document.getElementById('mp-cats')?.addEventListener('click', () => openTarget(() => openCategoriesModal(true)));
    document.getElementById('mp-theme')?.addEventListener('click', async () => {
      if (typeof window.__openThemeModal === 'function') {
        await window.__openThemeModal();
        window.__openMenuParamsModal();
      }
    });
    document.getElementById('mp-ai-ocr')?.addEventListener('click', () => openTarget(() => openAiOcrModal(true)));
    document.getElementById('mp-about')?.addEventListener('click', () => openTarget(() => openAboutModal(true)));
  };
  bindClick('menu-params-btn', () => window.__openMenuParamsModal());
}

function openExpenseActionSheet(exp) {
  const cat = getCategory(exp.categoryId);
  const adv = state.advances.find((a) => a.id === exp.advanceId);
  const isLocked = adv && (adv.status === 'regularisee' || adv.status === 'archivee');
  const atts = state.attachments.filter((a) => a.expenseId === exp.id);

  showModal(`${cat.name} — ${formatMAD(exp.amountCents)}`, `
    <div class="card card-compact">
      <div class="small muted">Avance : <strong>${adv ? esc(adv.reference) : '—'}</strong> • Date : ${formatDateFR(exp.date)}</div>
      <div class="small muted">Client : ${esc(exp.clientName || '—')} • Lieu : ${esc(exp.location || '—')} • BT : ${esc(exp.btNumber || '—')}</div>
      <div class="small muted">Paiement : ${esc(exp.paymentMode || '—')} • Justificatif : ${DOC_STATUS_LABELS[exp.docStatus] || 'Enregistrée'}</div>
      ${exp.notes ? `<div style="margin-top:6px;">${esc(exp.notes)}</div>` : ''}
      ${atts.length > 0 ? `<div class="thumb-grid">${atts.map((a) => `<div class="thumb-item" data-open-att="${esc(a.id)}">${a.mimeType === 'application/pdf' ? 'PDF' : `<img src="${esc(safeMediaSrc(a.dataUrl))}" />`}</div>`).join('')}</div>` : ''}
    </div>
    ${!isLocked ? `
      <div class="grid-2">
        <button class="btn btn-secondary btn-sm" id="exp-act-edit">${icon('Pencil', 16)} Modifier</button>
        <button class="btn btn-secondary btn-sm" id="exp-act-dup">${icon('Copy', 16)} Dupliquer</button>
        <button class="btn btn-danger btn-sm" id="exp-act-del" style="grid-column:span 2;">${icon('Trash2', 16)} Mettre à la corbeille</button>
      </div>
    ` : `<div class="badge badge-muted">Avance régularisée : lecture seule</div>`}
  `);

  if (!isLocked) {
    document.getElementById('exp-act-edit').onclick = () => { closeModal(); openExpenseModal({ expense: exp }); };
    document.getElementById('exp-act-dup').onclick = () => {
      closeModal();
      openExpenseModal({ expense: null, advanceId: exp.advanceId, duplicateFrom: exp });
    };
    document.getElementById('exp-act-del').onclick = () => confirmAction('Supprimer la dépense', 'La dépense sera déplacée vers la corbeille pendant 30 jours.', async () => {
      const tx = state.transactions.find((t) => t.expenseId === exp.id);
      const t = nowIso();
      await BMDB.atomic(['expenses', 'transactions', 'attachments', 'trash', 'auditLogs'], (s) => {
        s.expenses.delete(exp.id);
        if (tx) s.transactions.delete(tx.id);
        atts.forEach((a) => s.attachments.delete(a.id));
        s.trash.put({ id: uid('tr'), label: `${cat.name} (${formatMAD(exp.amountCents)})`, expense: exp, transaction: tx, attachments: atts, deletedAt: t });
        s.auditLogs.put({ id: uid('log'), entityType: 'expense', entityId: exp.id, action: 'suppression', details: `Mise à la corbeille : ${cat.name} ${formatMAD(exp.amountCents)}`, createdAt: t, updatedAt: t });
      });
      await loadState();
      toast('Dépense déplacée dans la corbeille.', 'ok');
      render();
    });
  }
}

/* =========================================================================
   18. PWA SERVICE WORKER & INIT
   ========================================================================= */
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
if (WriteGuard.channel) {
  WriteGuard.channel.onmessage = async (ev) => {
    if (ev.data && ev.data.type === 'data_changed') {
      await loadState();
      render();
    }
  };
}
window.addEventListener('storage', async (ev) => {
  if (ev.key === 'bm_frais_sync_ts') {
    await loadState();
    render();
  }
});


// Initialisation native Android (barre de statut #101214 + bouton Retour matériel)
(function initNativeAndroid() {
  const cap = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  try {
    if (cap.Plugins && cap.Plugins.StatusBar) {
      cap.Plugins.StatusBar.setBackgroundColor({ color: '#101214' }).catch(() => {});
      cap.Plugins.StatusBar.setStyle({ style: 'DARK' }).catch(() => {});
    }
  } catch (_) {}
  try {
    if (cap.Plugins && cap.Plugins.App && cap.Plugins.App.addListener) {
      let lastBackPress = 0;
      cap.Plugins.App.addListener('backButton', () => {
        const modalRoot = document.getElementById('modal-root');
        if (modalRoot && modalRoot.children.length > 0) {
          const xBtn = document.getElementById('modal-close-btn');
          if (xBtn && typeof xBtn.onclick === 'function') xBtn.click();
          else closeModal();
          return;
        }
        if (state.route && state.route !== 'home') {
          const parentMap = {
            'advance-detail': 'advances',
            'clients': 'settings',
            'receipts': 'settings',
            'ledger': 'reports',
            'receivables': 'reports'
          };
          navigate(parentMap[state.route] || 'home', {}, 'prev');
          return;
        }
        const now = Date.now();
        if (now - lastBackPress < 1800) {
          cap.Plugins.App.exitApp();
        } else {
          lastBackPress = now;
          toast('Appuyez encore une fois sur Retour pour quitter.', 'info');
        }
      });
    }
  } catch (_) {}
})();

const __splashSafetyTimer = setTimeout(() => {
  if (isNativeCap() && window.Capacitor.Plugins && window.Capacitor.Plugins.SplashScreen) {
    window.Capacitor.Plugins.SplashScreen.hide().catch(() => {});
  }
}, 2500);
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!t || !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
    if (t.closest('.modal-sheet')) {
      setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }, 260);
    }
  });
}
let __bmHiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!hasPin()) return;
  if (document.hidden) {
    __bmHiddenAt = Date.now();
  } else if (__bmHiddenAt) {
    const mins = getPinSec().autoLockMinutes !== undefined ? Number(getPinSec().autoLockMinutes) : 5;
    if (mins === 0 || (Date.now() - __bmHiddenAt) >= mins * 60000) {
      lockPinApp();
    }
    __bmHiddenAt = 0;
  }
});

loadState().then(() => {
  applySecureScreenFlag(!!state.settings.security?.flagSecure);
  if (hasPin()) window._bmAppUnlocked = false;
  if (state.settings.preferences?.localNotifications !== false) {
    requestLocalNotificationsPermission().then(() => syncLocalNotifications()).catch(() => {});
  } else {
    syncLocalNotifications();
  }
  render();
  clearTimeout(__splashSafetyTimer);
  if (isNativeCap() && window.Capacitor.Plugins && window.Capacitor.Plugins.SplashScreen) {
    window.Capacitor.Plugins.SplashScreen.hide().catch(() => {});
  }
}).catch((err) => {
  document.getElementById('app').innerHTML = `<div class="app-shell"><div class="card"><h2>Erreur de base de données</h2><p>${esc(err.message)}</p></div></div>`;
});

/* === v5.5 Dépenses sans avance modal & reassignment === */
async function assignExpensesToAdvance(expIds, targetAdvId) {
  const adv = state.advances.find((a) => a.id === targetAdvId);
  if (!adv || !expIds || expIds.length === 0) return;
  const t = nowIso();
  const idSet = new Set(expIds);
  const targetExps = state.expenses.filter((e) => idSet.has(e.id));
  if (targetExps.length === 0) return;

  await BMDB.atomic(['expenses', 'attachments', 'transactions', 'auditLogs'], (s) => {
    targetExps.forEach((exp) => {
      const updated = { ...exp, advanceId: adv.id, updatedAt: t };
      s.expenses.put(updated);
      state.attachments.filter((att) => att.expenseId === exp.id).forEach((att) => {
        s.attachments.put({ ...att, advanceId: adv.id, updatedAt: t });
      });
      state.transactions.filter((tx) => tx.expenseId === exp.id).forEach((tx) => {
        s.transactions.put({ ...tx, advanceId: adv.id, updatedAt: t });
      });
    });
    s.auditLogs.put({
      id: uid('log'), entityType: 'advance', entityId: adv.id,
      action: 'assign_unassigned', summary: `${targetExps.length} dépense(s) affectée(s) à N° ${adv.reference}`,
      createdAt: t
    });
  });
  await loadState();
  if (typeof markDriveDirty === 'function') markDriveDirty();
  toast(`${targetExps.length} dépense${targetExps.length > 1 ? 's' : ''} affectée${targetExps.length > 1 ? 's' : ''} à N° ${adv.reference}.`, 'ok');
  closeModal();
  render();
}

function promptAssignUnassigned(expIds) {
  const activeAdvs = state.advances.filter((a) => !a.archived && a.status !== 'regularisee' && a.status !== 'archivee');
  if (activeAdvs.length === 0) {
    confirmAction(
      'Aucune avance en cours',
      'Créez d’abord une avance en cours pour y affecter ces dépenses. Voulez-vous en créer une maintenant ?',
      () => openAdvanceModal(),
      false
    );
    return;
  }
  if (activeAdvs.length === 1) {
    const a = activeAdvs[0];
    confirmAction(
      `Affecter à N° ${a.reference}`,
      `Transférer ${expIds.length} dépense${expIds.length > 1 ? 's' : ''} vers l’avance N° ${a.reference} ?`,
      () => assignExpensesToAdvance(expIds, a.id),
      false
    );
    return;
  }
  showModal('Choisir une avance', `
    <p class="small muted" style="margin:0 0 10px;">Sélectionnez l’avance en cours qui recevra ${expIds.length} dépense${expIds.length > 1 ? 's' : ''} :</p>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${activeAdvs.map((a) => {
        const sm = FinanceEngine.computeAdvanceSummary(a.id, state);
        return `<button type="button" class="bm-ua-row" data-pick-adv="${esc(a.id)}" style="width:100%;cursor:pointer;text-align:left;margin:0;">
          <div>
            <div style="font-weight:700;font-size:14px;">N° ${esc(a.reference)}</div>
            <div class="small muted">${esc(a.mission || a.clientName || 'Avance en cours')}</div>
          </div>
          <div class="tabular" style="font-weight:700;color:#60A5FA;">${formatMAD(sm ? sm.balanceCents : 0)}</div>
        </button>`;
      }).join('')}
    </div>
  `, `<button type="button" class="btn btn-secondary btn-block" id="ua-pick-back">Retour</button>`);
  document.getElementById('ua-pick-back').onclick = () => openUnassignedExpensesModal();
  document.querySelectorAll('[data-pick-adv]').forEach((btn) => {
    btn.onclick = () => assignExpensesToAdvance(expIds, btn.getAttribute('data-pick-adv'));
  });
}

function openUnassignedExpensesModal() {
  const uaList = (state.expenses || [])
    .filter((e) => !e.advanceId)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (uaList.length === 0) {
    toast('Aucune dépense sans avance en attente.', 'ok');
    return;
  }
  const totalCents = uaList.reduce((s, e) => s + (e.amountCents || 0), 0);
  showModal('Dépenses sans avance', `
    <div class="bm-ua-sum">
      <div>
        <div class="small muted">${uaList.length} dépense${uaList.length > 1 ? 's' : ''} en attente</div>
        <div class="tabular" style="font-size:17px;font-weight:800;margin-top:2px;">${formatMAD(totalCents)}</div>
      </div>
      <span class="bm-ua-pill">Dans « À récupérer »</span>
    </div>
    <div style="max-height:50vh;overflow-y:auto;">
      ${uaList.map((e) => `
        <div class="bm-ua-row">
          <div style="min-width:0;cursor:pointer;" data-ua-edit="${esc(e.id)}">
            <div style="font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(getCategory(e.categoryId).name)}${e.clientName ? ` · ${esc(e.clientName)}` : ''}</div>
            <div class="small muted">${formatDateFR(e.date)}${e.location ? ` · ${esc(e.location)}` : ''}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <span class="tabular" style="font-weight:800;font-size:13px;">${formatMAD(e.amountCents)}</span>
            <button type="button" class="bm-ua-assign" data-ua-assign="${esc(e.id)}">Affecter</button>
          </div>
        </div>
      `).join('')}
    </div>
  `, `
    <button type="button" class="btn btn-secondary" style="flex:1;" data-close-modal="1">Fermer</button>
    <button type="button" class="btn btn-primary" style="flex:1.6;" id="ua-assign-all">Tout affecter</button>
  `);
  document.querySelectorAll('[data-ua-assign]').forEach((btn) => {
    btn.onclick = () => promptAssignUnassigned([btn.getAttribute('data-ua-assign')]);
  });
  document.querySelectorAll('[data-ua-edit]').forEach((el) => {
    el.onclick = () => {
      const exp = state.expenses.find((x) => x.id === el.getAttribute('data-ua-edit'));
      if (exp) openExpenseModal({ expense: exp });
    };
  });
  const allBtn = document.getElementById('ua-assign-all');
  if (allBtn) allBtn.onclick = () => promptAssignUnassigned(uaList.map((e) => e.id));
  document.querySelectorAll('[data-close-modal]').forEach((b) => { b.onclick = closeModal; });
}
