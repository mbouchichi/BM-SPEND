/* BM-SPEND v5.4 — Module: drive.js (Opérations sur avances, rapports PDF & Google Drive OAuth natif) */
/* =========================================================================
   12. FINANCIAL OPERATIONS ON AN ADVANCE (Section 11)
   ========================================================================= */
function openMovementModal(advanceId, type) {
  const adv = state.advances.find((a) => a.id === advanceId);
  if (!adv) return;
  const titles = {
    complement: 'Ajouter un complément d’avance',
    remboursement: 'Enregistrer un remboursement reçu',
    restitution: 'Enregistrer une restitution à l’entreprise',
    transfert: 'Transférer vers une autre avance',
    regularisation: 'Régularisation manuelle motivée'
  };
  const otherAdvances = state.advances.filter((a) => a.id !== advanceId && a.status !== 'regularisee' && a.status !== 'archivee');
  if (type === 'transfert' && otherAdvances.length === 0) {
    toast('Aucune autre avance active disponible pour le transfert.', 'warn');
    return;
  }

  showModal(titles[type] || 'Opération financière', `
    <div class="small muted" style="margin-bottom:10px;">Avance : <strong>${esc(adv.reference)}</strong> — ${esc(adv.mission)}</div>
    <div class="field">
      <label>Montant (MAD) * ${type === 'regularisation' ? '(positif ou négatif avec signe -)' : ''}</label>
      <input class="input amount-input-hero tabular" inputmode="decimal" id="mv-amount" placeholder="0,00" autofocus />
    </div>
    <div class="field">
      <label>Date *</label>
      ${renderCustomDateInput('mv-date', todayISO())}
    </div>
    ${type === 'transfert' ? `
      <div class="field">
        <label>Avance destinataire *</label>
        ${renderCustomSelect('mv-target', otherAdvances.map((a) => ({ value: a.id, label: `${a.reference} — ${a.mission}` })), otherAdvances[0] ? otherAdvances[0].id : '')}
      </div>
    ` : ''}
    <div class="field">
      <label>Observations / Motif ${type === 'regularisation' ? '*' : ''}</label>
      <textarea class="textarea" id="mv-notes" placeholder="Détails de l’opération..."></textarea>
    </div>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="mv-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:2" id="mv-save">Valider</button>
  `);

  document.getElementById('mv-cancel').onclick = closeModal;
  const mvSaveBtn = document.getElementById('mv-save');
  mvSaveBtn.onclick = () => withButtonLock(mvSaveBtn, async () => {
    const amountCents = toCents(document.getElementById('mv-amount').value);
    const date = document.getElementById('mv-date').value;
    const notes = document.getElementById('mv-notes').value.trim();

    if (!isValidISODate(date) || (type !== 'regularisation' && amountCents <= 0) || (type === 'regularisation' && amountCents === 0)) {
      toast('Montant ou date invalide.', 'err');
      return;
    }
    if (type === 'transfert') {
      const advSum = FinanceEngine.computeAdvanceSummary(advanceId, state);
      if (!advSum || advSum.balanceCents <= 0 || amountCents > advSum.balanceCents) {
        toast(`Solde insuffisant pour ce transfert (disponible : ${formatMAD(advSum ? advSum.balanceCents : 0)}).`, 'err');
        return;
      }
    }
    if (type === 'regularisation' && !notes) {
      toast('Un motif est obligatoire pour une régularisation manuelle.', 'err');
      return;
    }

    const t = nowIso();
    try {
      await BMDB.atomic(['advances', 'expenses', 'transactions', 'auditLogs'], (s) => {
        if (type === 'restitution' || type === 'transfert_sortant') {
          const reqA = s.advances.getAll();
          reqA.onsuccess = () => {
            const reqE = s.expenses.getAll();
            reqE.onsuccess = () => {
              const reqT = s.transactions.getAll();
              reqT.onsuccess = () => {
                const freshState = { advances: reqA.result || [], expenses: reqE.result || [], transactions: reqT.result || [] };
                const freshBal = FinanceEngine.computeAdvanceSummary(adv.id, freshState).balanceCents;
                if (amountCents > freshBal) {
                  try { s.transactions.transaction.abort(); } catch (_) {}
                  return;
                }
              };
            };
          };
        }
        if (type === 'transfert') {
          const targetId = document.getElementById('mv-target').value;
          const targetAdv = state.advances.find((a) => a.id === targetId);
          s.transactions.put({
            id: uid('tx'), advanceId, relatedAdvanceId: targetId, type: 'transfert_sortant',
            date, amountCents, clientName: adv.clientName,
            notes: `Transfert vers ${targetAdv.reference}${notes ? ' — ' + notes : ''}`,
            createdAt: t, updatedAt: t
          });
          s.transactions.put({
            id: uid('tx'), advanceId: targetId, relatedAdvanceId: advanceId, type: 'transfert_entrant',
            date, amountCents, clientName: targetAdv.clientName,
            notes: `Transfert depuis ${adv.reference}${notes ? ' — ' + notes : ''}`,
            createdAt: t, updatedAt: t
          });
          s.auditLogs.put({
            id: uid('log'), entityType: 'advance', entityId: advanceId, action: 'transfert',
            details: `Transfert de ${formatMAD(amountCents)} de ${adv.reference} vers ${targetAdv.reference}`,
            createdAt: t, updatedAt: t
          });
        } else {
          s.transactions.put({
            id: uid('tx'), advanceId, type, date, amountCents, clientName: adv.clientName,
            notes: notes || titles[type], createdAt: t, updatedAt: t
          });
          s.auditLogs.put({
            id: uid('log'), entityType: 'advance', entityId: advanceId, action: type,
            details: `${titles[type]} : ${formatMAD(amountCents)} (${adv.reference})`,
            createdAt: t, updatedAt: t
          });
        }
      });
      await loadState();
      closeModal();
      toast('Opération enregistrée.', 'ok');
      render();
    } catch (err) {
      toast(err.message || 'Erreur lors de l’opération.', 'err');
    }
  });
}

function openClosureModal(advanceId) {
  const adv = state.advances.find((a) => a.id === advanceId);
  const sum = FinanceEngine.computeAdvanceSummary(advanceId, state);
  if (!adv || !sum) return;

  const isNegative = sum.balanceCents < 0;
  const isPositive = sum.balanceCents > 0;
  const owedCents = isNegative ? Math.abs(sum.balanceCents) : 0;
  const surplusCents = isPositive ? sum.balanceCents : 0;
  const hasBlockingRefused = sum.refusedCount > 0;
  const hasAnomalies = sum.missingReceiptsCount > 0;
  const canClose = !hasBlockingRefused;
  const poolOwedCents = FinanceEngine.computePersonalPool(state).remainingOwedCents;
  const canDeductFromPool = poolOwedCents > 0;
  const deductCents = canDeductFromPool ? Math.min(surplusCents, poolOwedCents) : 0;
  const remainderRestitueCents = Math.max(0, surplusCents - deductCents);
  const balCls = sum.balanceCents > 0 ? 'balance-pos' : sum.balanceCents < 0 ? 'balance-neg' : 'balance-zero';
  let surplusMode = 'restitue';

  showModal(`Clôture — ${adv.reference}`, `
    <div class="card card-compact">
      <div class="list-row"><span class="muted">Total reçu (initial + compléments)</span><strong class="tabular">${formatMAD(sum.totalReceivedCents)}</strong></div>
      <div class="list-row"><span class="muted">Total dépensé</span><strong class="tabular">${formatMAD(sum.expensesCents)}</strong></div>
      <div class="list-row"><span class="muted">Remboursements / Restitutions</span><strong class="tabular">${formatMAD(sum.reimbursementsCents)} / ${formatMAD(sum.restitutionsCents)}</strong></div>
      <div class="list-row"><span class="muted">Justificatifs manquants</span><strong class="tabular">${sum.missingReceiptsCount}</strong></div>
      <div class="list-row"><span class="muted">Dépenses refusées</span><strong class="tabular">${sum.refusedCount}</strong></div>
      <div class="list-row"><span class="muted">Solde actuel</span><strong class="tabular ${balCls}">${formatMAD(sum.balanceCents)}</strong></div>
    </div>
    ${!canClose ? `
      <div class="badge badge-warning" style="width:100%;padding:10px 12px;white-space:normal;border-radius:12px;">
        ${icon('TriangleAlert', 16)} Clôture impossible : régularisez d’abord les ${sum.refusedCount} dépense(s) refusée(s).
      </div>
    ` : `
      ${hasAnomalies ? `
        <div class="card card-compact" style="border-color:var(--warning);margin-top:8px;">
          <div style="font-weight:700;font-size:13px;color:var(--warning);margin-bottom:6px;">Points à vérifier avant clôture</div>
          <div class="small muted">${sum.missingReceiptsCount} justificatif(s) à justifier avant clôture définitive.</div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-top:8px;cursor:pointer;">
            <input type="checkbox" id="cl-force-exc" />
            Forcer la clôture exceptionnelle
          </label>
          <div id="cl-exc-wrap" style="display:none;margin-top:8px;">
            <input class="input" id="cl-exception-reason" placeholder="Motif obligatoire de clôture exceptionnelle..." />
          </div>
        </div>
      ` : ''}
      ${isPositive ? `
      <div class="field" style="margin-top:8px;">
        <label>Que faire de l’excédent de ${formatMAD(surplusCents)} ?</label>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" class="cat-btn active" id="cl-opt-restitue" style="flex-direction:row;justify-content:flex-start;text-align:left;padding:10px 12px;min-height:auto;gap:10px;">
            ${icon('CircleCheck', 18)}
            <div>
              <div style="font-weight:700;font-size:13px;">Argent rendu à l’entreprise</div>
              <div class="small muted">Enregistre la restitution de ${formatMAD(surplusCents)} et clôture l’avance.</div>
            </div>
          </button>
          ${canDeductFromPool ? `
            <button type="button" class="cat-btn" id="cl-opt-deduit" style="flex-direction:row;justify-content:flex-start;text-align:left;padding:10px 12px;min-height:auto;gap:10px;">
              ${icon('Wallet', 18)}
              <div>
                <div style="font-weight:700;font-size:13px;">Déduire de « À récupérer de la société »</div>
                <div class="small muted">${remainderRestitueCents > 0
                  ? `${formatMAD(deductCents)} déduits de « À récupérer » (soldé) + ${formatMAD(remainderRestitueCents)} à rendre à l’entreprise.`
                  : `Vous conservez ces ${formatMAD(deductCents)} : ils seront déduits de ce que la société vous doit.`}</div>
              </div>
            </button>
          ` : `
            <div class="small muted" style="padding:4px 2px;">Compteur « À récupérer de la société » à 0,00 MAD : l’excédent doit être restitué à l’entreprise.</div>
          `}
        </div>
      </div>
    ` : isNegative ? `
      <div class="badge badge-info" style="width:100%;padding:10px 12px;white-space:normal;border-radius:12px;">
        ${icon('Info', 16)} En clôturant cette avance, les ${formatMAD(owedCents)} avancés de votre poche seront ajoutés à votre compteur « À récupérer de la société ».
      </div>
    ` : `<p class="small muted">Le solde est nul et aucun litige administratif n’est ouvert. L’avance passera en lecture seule.</p>`}
    `}
  `, `
    <button class="btn btn-secondary" style="flex:1" id="cl-cancel">Fermer</button>
    ${canClose ? `<button class="btn btn-primary" style="flex:2" id="cl-confirm">${isNegative ? `Clôturer et reporter ${formatMAD(owedCents)}` : isPositive ? 'Clôturer l’avance' : 'Déclarer régularisée'}</button>` : ''}
  `);
  document.getElementById('cl-cancel').onclick = closeModal;
  if (isPositive && canClose) {
    const b1 = document.getElementById('cl-opt-restitue');
    const b2 = document.getElementById('cl-opt-deduit');
    if (b1 && b2) {
      b1.onclick = () => { surplusMode = 'restitue'; b1.classList.add('active'); b2.classList.remove('active'); };
      b2.onclick = () => { surplusMode = 'deduit'; b2.classList.add('active'); b1.classList.remove('active'); };
    }
  }
  if (canClose) {
    const forceChk = document.getElementById('cl-force-exc');
    const excWrap = document.getElementById('cl-exc-wrap');
    if (forceChk && excWrap) {
      forceChk.onchange = () => { excWrap.style.display = forceChk.checked ? 'block' : 'none'; };
    }
    const clBtn = document.getElementById('cl-confirm');
    clBtn.onclick = () => withButtonLock(clBtn, () => WriteGuard.run(`close_${advanceId}`, async () => {
      let excReason = '';
      if (hasAnomalies) {
        if (!forceChk || !forceChk.checked) {
          toast('Cochez « Forcer la clôture exceptionnelle » ou régularisez les anomalies.', 'warn');
          return;
        }
        excReason = (document.getElementById('cl-exception-reason')?.value || '').trim();
        if (!excReason) {
          toast('Un motif est obligatoire pour une clôture exceptionnelle.', 'err');
          return;
        }
      }
      const t = nowIso();
      const closureId = uid('clo');
      await BMDB.atomic(['advances', 'transactions', 'auditLogs'], (s) => {
        if (isPositive && surplusMode === 'restitue') {
          s.transactions.put({
            id: uid('tx'),
            advanceId: adv.id,
            closureId,
            type: 'restitution',
            amountCents: surplusCents,
            date: todayISO(),
            mode: 'Espèces',
            notes: 'Argent rendu à l’entreprise (clôture)',
            createdAt: t,
            updatedAt: t
          });
        } else if (isPositive && surplusMode === 'deduit' && deductCents > 0) {
          s.transactions.put({
            id: uid('tx'),
            advanceId: '__personal_pool__',
            closureId,
            type: 'remboursement_societe',
            amountCents: deductCents,
            date: todayISO(),
            mode: 'Compensation excédent',
            notes: `Excédent conservé sur avance ${adv.reference}`,
            createdAt: t,
            updatedAt: t
          });
          s.transactions.put({
            id: uid('tx'),
            advanceId: adv.id,
            closureId,
            type: 'restitution',
            amountCents: deductCents,
            date: todayISO(),
            mode: 'Compensation',
            notes: 'Compensation déduite de « À récupérer de la société »',
            createdAt: t,
            updatedAt: t
          });
          if (remainderRestitueCents > 0) {
            s.transactions.put({
              id: uid('tx'),
              advanceId: adv.id,
              closureId,
              type: 'restitution',
              amountCents: remainderRestitueCents,
              date: todayISO(),
              mode: 'Espèces',
              notes: 'Reliquat d’argent rendu à l’entreprise (clôture)',
              createdAt: t,
              updatedAt: t
            });
          }
        }
        s.advances.put({
          ...adv,
          status: 'regularisee',
          closedPersonalAdvanceCents: owedCents,
          closedSurplusAction: isPositive ? surplusMode : null,
          lastClosureId: closureId,
          closureExceptionReason: excReason || null,
          closedAt: todayISO(),
          updatedAt: t
        });
        s.auditLogs.put({
          id: uid('log'), entityType: 'advance', entityId: adv.id, action: 'cloture',
          details: isNegative
            ? `Avance ${adv.reference} clôturée avec report personnel de ${formatMAD(owedCents)}`
            : isPositive
              ? (surplusMode === 'restitue'
                  ? `Avance ${adv.reference} clôturée (excédent de ${formatMAD(surplusCents)} rendu à l'entreprise)`
                  : `Avance ${adv.reference} clôturée (excédent de ${formatMAD(surplusCents)} déduit de À récupérer)`)
              : `Avance ${adv.reference} déclarée régularisée (solde nul)`,
          createdAt: t, updatedAt: t
        });
      });
      await loadState();
      closeModal();
      toast(
        isNegative
          ? `Avance clôturée. ${formatMAD(owedCents)} ajoutés à « À récupérer ».`
          : isPositive
            ? (surplusMode === 'restitue'
                ? `Avance clôturée (${formatMAD(surplusCents)} restitués à l'entreprise).`
                : `Avance clôturée (${formatMAD(surplusCents)} déduits de « À récupérer »).`)
            : 'Avance régularisée et verrouillée en lecture seule.',
        'ok'
      );
      render();
    }));
  }
}

function openPersonalReimbursementModal() {
  const p = FinanceEngine.computePersonalPool(state);
  showModal('Remboursement de la société', `
    <div class="card card-compact" style="margin-bottom:12px;">
      <div class="list-row"><span class="muted">Reste à récupérer</span><strong class="tabular ${p.remainingOwedCents > 0 ? 'balance-neg' : 'balance-pos'}">${formatMAD(p.remainingOwedCents)}</strong></div>
    </div>
    <div class="field">
      <label>Montant remboursé par la société (MAD) *</label>
      <input class="input amount-input-hero tabular" inputmode="decimal" id="pr-amount" placeholder="0,00" />
      ${p.remainingOwedCents > 0 ? `<button type="button" class="btn btn-secondary btn-sm" id="pr-fill-all" style="margin-top:8px;">Tout solder (${formatMAD(p.remainingOwedCents)})</button>` : ''}
    </div>
    <div class="grid-2">
      <div class="field">
        <label>Date *</label>
        ${renderCustomDateInput('pr-date', todayISO())}
      </div>
      <div class="field">
        <label>Mode</label>
        ${renderCustomSelect('pr-mode', ['Virement', 'Espèces', 'Chèque', 'Autre'].map((m) => ({ value: m, label: m })), 'Virement')}
      </div>
    </div>
    <div class="field">
      <label>Observations / Référence</label>
      <input class="input" id="pr-notes" placeholder="Ex : Virement remboursement frais..." />
    </div>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="pr-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:2" id="pr-save">Enregistrer le remboursement</button>
  `);
  const fillBtn = document.getElementById('pr-fill-all');
  if (fillBtn) fillBtn.onclick = () => { document.getElementById('pr-amount').value = fromCents(p.remainingOwedCents); };
  document.getElementById('pr-cancel').onclick = closeModal;
  const prSaveBtn = document.getElementById('pr-save');
  prSaveBtn.onclick = () => withButtonLock(prSaveBtn, async () => {
    const amountCents = toCents(document.getElementById('pr-amount').value);
    const date = document.getElementById('pr-date').value;
    const mode = document.getElementById('pr-mode').value;
    const notes = document.getElementById('pr-notes').value.trim();
    const curPool = FinanceEngine.computePersonalPool(state);
    if (amountCents <= 0 || !isValidISODate(date)) {
      toast('Saisissez un montant positif et une date valide.', 'err');
      return;
    }
    if (curPool.remainingOwedCents <= 0) {
      toast('Aucun montant restant à récupérer actuellement.', 'warn');
      return;
    }
    if (amountCents > curPool.remainingOwedCents) {
      toast(`Le remboursement (${formatMAD(amountCents)}) dépasse le montant restant à récupérer (${formatMAD(curPool.remainingOwedCents)}).`, 'err');
      return;
    }
    const t = nowIso();
    await BMDB.atomic(['transactions', 'auditLogs'], (s) => {
      s.transactions.put({
        id: uid('tx'),
        advanceId: '__personal_pool__',
        type: 'remboursement_societe',
        amountCents,
        date,
        mode,
        notes,
        createdAt: t,
        updatedAt: t
      });
      s.auditLogs.put({
        id: uid('log'),
        entityType: 'personal_pool',
        entityId: '__personal_pool__',
        action: 'remboursement_societe',
        details: `Remboursement société reçu : ${formatMAD(amountCents)} (${mode})`,
        createdAt: t,
        updatedAt: t
      });
    });
    await loadState();
    closeModal();
    toast(`Remboursement de ${formatMAD(amountCents)} déduit de votre compteur.`, 'ok');
    render();
  });
}

function openPersonalPoolHistoryModal() {
  const p = FinanceEngine.computePersonalPool(state);
  showModal('Argent avancé — Détail', `
    <div class="card card-compact">
      <div class="list-row"><span class="muted">Cumul avancé (avances clôturées)</span><strong class="tabular">${formatMAD(p.advancedByMeCents)}</strong></div>
      <div class="list-row"><span class="muted">Remboursé par la société</span><strong class="tabular balance-pos">${formatMAD(p.reimbursedByCompanyCents)}</strong></div>
      <div class="list-row"><span class="muted">Reste à me rembourser</span><strong class="tabular ${p.remainingOwedCents > 0 ? 'balance-neg' : 'balance-zero'}">${formatMAD(p.remainingOwedCents)}</strong></div>
    </div>
    <div class="small muted" style="font-weight:700;margin:10px 0 6px;">Dépassements reportés (${p.sources.length})</div>
    ${p.sources.length === 0 ? '<p class="small muted">Aucun dépassement clôturé.</p>' : p.sources.map((s) => `
      <div class="card card-compact" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <strong>${esc(s.reference)}</strong>
          <div class="small muted">${formatDateFR(s.date)}</div>
        </div>
        <strong class="tabular" style="color:var(--warning);">+${formatMAD(s.amountCents)}</strong>
      </div>
    `).join('')}
    <div class="small muted" style="font-weight:700;margin:12px 0 6px;">Remboursements société (${p.reimbursements.length})</div>
    ${p.reimbursements.length === 0 ? '<p class="small muted">Aucun remboursement enregistré.</p>' : p.reimbursements.map((r) => `
      <div class="card card-compact" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="min-width:0;flex:1;">
          <strong>${formatDateFR(r.date)} • ${esc(r.mode || 'Virement')}</strong>
          ${r.notes ? `<div class="small muted">${esc(r.notes)}</div>` : ''}
        </div>
        <strong class="tabular balance-pos">-${formatMAD(r.amountCents)}</strong>
        <button type="button" class="icon-btn" data-del-pr="${esc(r.id)}" style="color:var(--error);">${icon('Trash2', 15)}</button>
      </div>
    `).join('')}
  `, `
    <button class="btn btn-secondary" style="flex:1" id="ph-close">Fermer</button>
    <button class="btn btn-primary" style="flex:2" id="ph-add">${icon('Plus', 16)} Remboursement</button>
  `);
  document.getElementById('ph-close').onclick = closeModal;
  document.getElementById('ph-add').onclick = () => { closeModal(); openPersonalReimbursementModal(); };
  document.querySelectorAll('[data-del-pr]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-del-pr');
      await BMDB.atomic(['transactions', 'auditLogs'], (s) => {
        s.transactions.delete(id);
        s.auditLogs.put({ id: uid('log'), entityType: 'personal_pool', entityId: id, action: 'delete_remboursement', details: 'Suppression remboursement société', createdAt: nowIso(), updatedAt: nowIso() });
      });
      await loadState();
      closeModal();
      toast('Remboursement supprimé.', 'ok');
      openPersonalPoolHistoryModal();
      render();
    };
  });
}

/* =========================================================================
   13. PDF & REPORT GENERATION (Section 14 & 15)
   ========================================================================= */
function buildOfficialExpensePdf(expenses, titleLabel = 'RELEVE DE FRAIS', advance = null) {
  const doc = PdfBuilder.createDoc(false); // Portrait A4 (595 x 842)
  const prof = state.settings.profile || {};
  const rep = FinanceEngine.computeReportDataset(expenses, advance, state);
  const rows = [...rep.acceptedExpenses].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const refusedRows = [...rep.refusedExpenses].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const totals = { hotel: 0, repas: 0, peage_parking: 0, carburant: 0, autres: 0 };

  const fmtNum = (cents) => {
    const val = (cents || 0) / 100;
    const parts = val.toFixed(2).split('.');
    const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${intPart},${parts[1]}`;
  };
  const fmtDh = (cents) => `${fmtNum(cents)} DH`;
  const fmtAdvanceDh = (cents) => {
    if ((cents || 0) % 100 === 0) return `${Math.round(cents / 100)} DH`;
    return fmtDh(cents);
  };

  const advSum = advance ? FinanceEngine.computeAdvanceSummary(advance.id, state) : null;
  const totalExpAll = rows.reduce((s, e) => s + (e.amountCents || 0), 0);

  // Margins & Columns: total width = 555 (x = 20..575)
  const leftX = 20;
  const cols = [
    { label: 'DATE', w: 58, align: 'center' },
    { label: 'CLIENT', w: 78, align: 'left' },
    { label: 'HOTEL', w: 52, align: 'center' },
    { label: 'REPAS', w: 52, align: 'center' },
    { label: 'PEAGE/PARC', w: 65, align: 'center' },
    { label: 'CARBU.', w: 55, align: 'center' },
    { label: 'AUTRES', w: 52, align: 'center' },
    { label: 'MOTIF', w: 143, align: 'left' }
  ];
  const tableW = cols.reduce((s, c) => s + c.w, 0); // 555

  const drawPageHeader = () => {
    if (prof.logoDataUrl && prof.logoDataUrl.startsWith('data:image/jpeg')) {
      doc.addJpeg(prof.logoDataUrl, 24, 26, 120, 76);
    } else if (prof.company) {
      doc.setColor(16, 24, 32);
      doc.text(prof.company, 24, 52, 14, true);
    }

    doc.setColor(0, 0, 0);
    doc.text('RELEVE DE FRAIS', 370, 62, 17, true, 'center');

    // Info box: NOM / AVANCE N° / MONTANT
    const bx = 274;
    const by = 112;
    const bw1 = 68;
    const bw2 = 124;
    const bh = 16;
    const infoRows = [
      ['NOM', (prof.fullName || prof.role || 'COLLABORATEUR').toUpperCase()],
      ['AVANCE N°', advance ? advance.reference : 'GLOBAL'],
      ['MONTANT', advSum ? fmtAdvanceDh(advSum.totalReceivedCents) : fmtAdvanceDh(totalExpAll)]
    ];
    infoRows.forEach((ir, i) => {
      const ry = by + i * bh;
      doc.setColor(110, 110, 110);
      doc.rect(bx, ry, bw1, bh, false, true);
      doc.rect(bx + bw1, ry, bw2, bh, false, true);
      doc.setColor(0, 0, 0);
      doc.text(ir[0], bx + 4, ry + 11, 8, false);
      doc.text(ir[1].slice(0, 26), bx + bw1 + bw2 / 2, ry + 11, 8, false, 'center');
    });

    return 178;
  };

  const drawTableHeader = (y) => {
    const hh = 16;
    doc.setColor(178, 178, 178);
    doc.rect(leftX, y, tableW, hh, true, false);
    doc.setColor(100, 100, 100);
    doc.rect(leftX, y, tableW, hh, false, true);
    let x = leftX;
    cols.forEach((c) => {
      doc.setColor(100, 100, 100);
      doc.line(x, y, x, y + hh, 0.5);
      doc.setColor(0, 0, 0);
      doc.text(c.label, x + c.w / 2, y + 11, 7.5, true, 'center');
      x += c.w;
    });
    doc.setColor(100, 100, 100);
    doc.line(leftX + tableW, y, leftX + tableW, y + hh, 0.5);
    return y + hh;
  };

  const drawVerticalGrid = (yStart, yEnd) => {
    if (yEnd <= yStart) return;
    doc.setColor(100, 100, 100);
    let x = leftX;
    cols.forEach((c) => {
      doc.line(x, yStart, x, yEnd, 0.5);
      x += c.w;
    });
    doc.line(leftX + tableW, yStart, leftX + tableW, yEnd, 0.5);
    doc.line(leftX, yEnd, leftX + tableW, yEnd, 0.5);
  };

  let y = drawPageHeader();
  let gridStartY = drawTableHeader(y);
  y = gridStartY;
  const formBottomY = 636;

  rows.forEach((e) => {
    const cat = getCategory(e.categoryId);
    const colKey = cat.pdfColumn || 'autres';
    totals[colKey] = (totals[colKey] || 0) + e.amountCents;

    const motifText = [e.btNumber ? `BT ${e.btNumber}` : '', e.notes || ''].filter(Boolean).join(' - ');
    const motifLines = motifText ? doc.wrapText(motifText, 30) : [''];
    const rowH = Math.max(15, motifLines.length * 10 + 5);

    if (y + rowH > 740) {
      drawVerticalGrid(gridStartY, y);
      doc.newPage();
      y = drawPageHeader();
      gridStartY = drawTableHeader(y);
      y = gridStartY;
    }

    doc.setColor(130, 130, 130);
    doc.line(leftX, y + rowH, leftX + tableW, y + rowH, 0.4);

    doc.setColor(0, 0, 0);
    let x = leftX;
    doc.text(formatDateFR(e.date), x + cols[0].w / 2, y + 11, 8, false, 'center');
    x += cols[0].w;

    const cl = e.clientName || '';
    if (cl) doc.text(cl.slice(0, 16), x + 3, y + 11, 7.5, false, 'left');
    x += cols[1].w;

    ['hotel', 'repas', 'peage_parking', 'carburant', 'autres'].forEach((k, i) => {
      const w = cols[2 + i].w;
      if (colKey === k) doc.text(fmtNum(e.amountCents), x + w / 2, y + 11, 8, false, 'center');
      x += w;
    });

    motifLines.forEach((ln, li) => {
      if (ln) doc.text(ln, x + 4, y + 11 + li * 10, 7.5, false, 'left');
    });
    y += rowH;
  });

  const restTxs = advance ? state.transactions.filter((t) => t.advanceId === advance.id && t.type === 'restitution' && t.amountCents > 0) : [];
  restTxs.forEach((tx) => {
    totals.autres = (totals.autres || 0) + tx.amountCents;
    const rowH = 15;
    if (y + rowH > 740) {
      drawVerticalGrid(gridStartY, y);
      doc.newPage();
      y = drawPageHeader();
      gridStartY = drawTableHeader(y);
      y = gridStartY;
    }
    doc.setColor(130, 130, 130);
    doc.line(leftX, y + rowH, leftX + tableW, y + rowH, 0.4);
    doc.setColor(0, 0, 0);
    let x = leftX;
    doc.text(formatDateFR(tx.date), x + cols[0].w / 2, y + 11, 8, false, 'center');
    x += cols[0].w;
    const cl = advance.clientName || '';
    if (cl) doc.text(cl.slice(0, 16), x + 3, y + 11, 7.5, false, 'left');
    x += cols[1].w;
    ['hotel', 'repas', 'peage_parking', 'carburant', 'autres'].forEach((k, i) => {
      const w = cols[2 + i].w;
      if (k === 'autres') doc.text(fmtNum(tx.amountCents), x + w / 2, y + 11, 8, false, 'center');
      x += w;
    });
    doc.text('Rendu en Espèces', x + 4, y + 11, 7.5, false, 'left');
    y += rowH;
  });

  const tableEndY = y < formBottomY ? formBottomY : y;
  drawVerticalGrid(gridStartY, tableEndY);
  y = tableEndY;

  if (y + 120 > 815) {
    doc.newPage();
    y = drawPageHeader();
  }

  // Row: Sous- Total
  const labelSpanW = cols[0].w + cols[1].w; // 136
  const amtSpanW = cols[2].w + cols[3].w + cols[4].w + cols[5].w + cols[6].w; // 273
  const subH = 16;
  doc.setColor(100, 100, 100);
  doc.rect(leftX, y, labelSpanW, subH, false, true);
  doc.setColor(0, 0, 0);
  doc.text('Sous- Total', leftX + labelSpanW / 2, y + 11, 8, true, 'center');

  let sx = leftX + labelSpanW;
  ['hotel', 'repas', 'peage_parking', 'carburant', 'autres'].forEach((k, i) => {
    const w = cols[2 + i].w;
    doc.setColor(100, 100, 100);
    doc.rect(sx, y, w, subH, false, true);
    doc.setColor(0, 0, 0);
    doc.text(fmtDh(totals[k]), sx + w / 2, y + 11, 7.5, true, 'center');
    sx += w;
  });
  y += subH;

  // Row: TOTAL
  const totH = 20;
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  doc.setColor(100, 100, 100);
  doc.rect(leftX, y, labelSpanW, totH, false, true);
  doc.rect(leftX + labelSpanW, y, amtSpanW, totH, false, true);
  doc.setColor(0, 0, 0);
  doc.text('TOTAL', leftX + labelSpanW / 2, y + 13.5, 10, true, 'center');
  doc.text(fmtDh(grandTotal), leftX + labelSpanW + amtSpanW / 2, y + 13.5, 10, true, 'center');



  // Signature zone
  y += 46;
  doc.setColor(0, 0, 0);
  doc.text('Signature', 162, y, 9, false, 'center');
  doc.text('Signature du Responsable', 410, y, 9, false, 'center');

  if (prof.signatureDataUrl && prof.signatureDataUrl.startsWith('data:image/jpeg')) {
    doc.addJpeg(prof.signatureDataUrl, 102, y + 8, 120, 56);
  }

  return doc.build();
}

function buildReceiptsDossierPdf(expenses) {
  const doc = PdfBuilder.createDoc(false); // Portrait A4 (595 x 842)
  let first = true;
  expenses.forEach((exp) => {
    const atts = state.attachments.filter((a) => a.expenseId === exp.id && a.mimeType !== 'application/pdf');
    atts.forEach((att) => {
      if (!first) doc.newPage();
      first = false;
      doc.setColor(16, 24, 32);
      doc.text('DOSSIER DES JUSTIFICATIFS — BM-Spend', 32, 36, 13, true);
      doc.setColor(241, 245, 249);
      doc.rect(32, 48, 531, 46, true, false);
      doc.setColor(15, 23, 42);
      doc.text(`Catégorie : ${getCategory(exp.categoryId).name}   |   Montant : ${formatMAD(exp.amountCents)}`, 42, 66, 10, true);
      doc.text(`Date : ${formatDateFR(exp.date)}   |   Client : ${exp.clientName || '—'}   |   BT : ${exp.btNumber || '—'}`, 42, 82, 9, false);
      doc.addJpeg(att.dataUrl, 32, 106, 531, 680);
    });
  });
  if (first) {
    doc.setColor(15, 23, 42);
    doc.text('Aucun justificatif photographique disponible pour cette sélection.', 32, 80, 11, true);
  }
  return doc.build();
}

function buildRegularizationPdf(advance) {
  const doc = PdfBuilder.createDoc(false);
  const sum = FinanceEngine.computeAdvanceSummary(advance.id, state);
  doc.setColor(16, 24, 32);
  doc.text('BILAN DE RÉGULARISATION D’AVANCE', 32, 40, 15, true);
  doc.setColor(71, 85, 105);
  doc.text(`Référence : ${advance.reference} — Mission : ${advance.mission}`, 32, 60, 10, false);
  doc.text(`Client : ${advance.clientName || '—'} | Lieu : ${advance.location || '—'} | Statut : ${ADVANCE_STATUS_LABELS[advance.status]}`, 32, 76, 9.5, false);

  const lines = [
    ['Avance initiale reçue', formatMAD(sum.initialCents)],
    ['Compléments d’avance', formatMAD(sum.complementsCents)],
    ['Transferts entrants', formatMAD(sum.transfersInCents)],
    ['Total des dépenses déclarées', formatMAD(sum.expensesCents)],
    ['Remboursements reçus de l’entreprise', formatMAD(sum.reimbursementsCents)],
    ['Restitutions effectuées à l’entreprise', formatMAD(sum.restitutionsCents)],
    ['Transferts sortants', formatMAD(sum.transfersOutCents)],
    ['Régularisations manuelles', formatMAD(sum.adjustmentsCents)],
    ['SOLDE FINAL', formatMAD(sum.balanceCents)]
  ];
  let y = 104;
  lines.forEach(([lbl, val], idx) => {
    const isLast = idx === lines.length - 1;
    doc.setColor(isLast ? 226 : (idx % 2 === 0 ? 248 : 255), isLast ? 232 : (idx % 2 === 0 ? 250 : 255), isLast ? 240 : (idx % 2 === 0 ? 252 : 255));
    doc.rect(32, y, 531, 26, true, false);
    doc.setColor(15, 23, 42);
    doc.text(lbl, 42, y + 17, isLast ? 10.5 : 9.5, isLast);
    doc.text(val, 550, y + 17, isLast ? 10.5 : 9.5, isLast, 'right');
    y += 28;
  });
  y += 20;
  doc.setColor(71, 85, 105);
  doc.text(`Justificatifs : ${Math.max(0, sum.expensesCount - sum.missingReceiptsCount)} justifiée(s), ${sum.missingReceiptsCount} à justifier.`, 32, y, 9, false);
  return doc.build();
}

async function deliverBlob(blob, filename, shareTitle = 'BM-Spend') {
  const cap = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;
  if (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.Filesystem && cap.Plugins.Share) {
    try {
      const base64Data = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
        r.onerror = () => reject(new Error('Lecture du fichier impossible.'));
        r.readAsDataURL(blob);
      });
      const written = await cap.Plugins.Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: 'CACHE'
      });
      await cap.Plugins.Share.share({
        title: shareTitle,
        text: filename,
        url: written.uri,
        dialogTitle: shareTitle
      });
      return { status: 'shared', method: 'capacitor_share' };
    } catch (err) {
      if (err && /cancel/i.test(String(err.message || err))) {
        toast('Partage annulé.', 'warn');
        return { status: 'cancelled', method: 'capacitor_share' };
      }
    }
  }

  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ title: shareTitle, files: [file] });
      return { status: 'shared', method: 'share' };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        toast('Partage annulé.', 'warn');
        return { status: 'cancelled', method: 'share' };
      }
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast(`Téléchargement déclenché : ${filename}`, 'ok');
    return { status: 'downloaded', method: 'download' };
  } catch (err) {
    toast('Échec de génération du fichier.', 'err');
    return { status: 'error', method: 'download' };
  }
}

function buildOfficialExpensePreviewHtml(expenses, advance = null) {
  const prof = state.settings.profile || {};
  const rep = FinanceEngine.computeReportDataset(expenses, advance, state);
  const rows = [...rep.acceptedExpenses].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const totals = { hotel: 0, repas: 0, peage_parking: 0, carburant: 0, autres: 0 };
  const fmtNum = (cents) => {
    const val = (cents || 0) / 100;
    const parts = val.toFixed(2).split('.');
    return `${parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${parts[1]}`;
  };
  const fmtDh = (cents) => `${fmtNum(cents)} DH`;
  const advSum = advance ? FinanceEngine.computeAdvanceSummary(advance.id, state) : null;
  const totalExpAll = rows.reduce((s, e) => s + (e.amountCents || 0), 0);
  const advAmtStr = advSum
    ? (advSum.totalReceivedCents % 100 === 0 ? `${Math.round(advSum.totalReceivedCents / 100)} DH` : fmtDh(advSum.totalReceivedCents))
    : (totalExpAll % 100 === 0 ? `${Math.round(totalExpAll / 100)} DH` : fmtDh(totalExpAll));

  const rowsHtml = rows.map((e) => {
    const cat = getCategory(e.categoryId);
    const colKey = cat.pdfColumn || 'autres';
    totals[colKey] = (totals[colKey] || 0) + e.amountCents;
    const cl = e.clientName || '';
    const motif = [e.btNumber ? `BT ${e.btNumber}` : '', e.notes || ''].filter(Boolean).join(' - ');
    return `
      <tr>
        <td style="text-align:center;">${formatDateFR(e.date)}</td>
        <td>${esc(cl)}</td>
        <td style="text-align:center;">${colKey === 'hotel' ? fmtNum(e.amountCents) : ''}</td>
        <td style="text-align:center;">${colKey === 'repas' ? fmtNum(e.amountCents) : ''}</td>
        <td style="text-align:center;">${colKey === 'peage_parking' ? fmtNum(e.amountCents) : ''}</td>
        <td style="text-align:center;">${colKey === 'carburant' ? fmtNum(e.amountCents) : ''}</td>
        <td style="text-align:center;">${colKey === 'autres' ? fmtNum(e.amountCents) : ''}</td>
        <td>${esc(motif)}</td>
      </tr>
    `;
  }).join('');
  const restTxsPrev = advance ? state.transactions.filter((t) => t.advanceId === advance.id && t.type === 'restitution' && t.amountCents > 0) : [];
  const restRowsHtml = restTxsPrev.map((tx) => {
    totals.autres = (totals.autres || 0) + tx.amountCents;
    const cl = advance.clientName || '';
    return `
      <tr>
        <td style="text-align:center;">${formatDateFR(tx.date)}</td>
        <td>${esc(cl)}</td>
        <td style="text-align:center;"></td>
        <td style="text-align:center;"></td>
        <td style="text-align:center;"></td>
        <td style="text-align:center;"></td>
        <td style="text-align:center;">${fmtNum(tx.amountCents)}</td>
        <td>Rendu en Espèces</td>
      </tr>
    `;
  }).join('');
  const allRowsHtml = rowsHtml + restRowsHtml;
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);

  return `
    <div id="pdf-visual-sheet" style="background:#fff;color:#000;padding:12px;border-radius:8px;font-family:Arial,sans-serif;font-size:10px;line-height:1.3;min-width:520px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="width:120px;">
          ${prof.logoDataUrl ? `<img src="${esc(safeMediaSrc(prof.logoDataUrl))}" alt="Logo" style="max-height:56px;max-width:110px;object-fit:contain;" />` : `<strong style="font-size:13px;">${esc(prof.company || 'BM-FRAIS')}</strong>`}
        </div>
        <div style="flex:1;text-align:center;">
          <div style="font-size:15px;font-weight:700;letter-spacing:0.5px;">RELEVE DE FRAIS</div>
        </div>
      </div>
      <div style="display:flex;justify-content:center;margin-bottom:10px;">
        <table style="border-collapse:collapse;width:230px;font-size:9.5px;">
          <tr><td style="border:1px solid #666;padding:2px 6px;width:78px;">NOM</td><td style="border:1px solid #666;padding:2px 6px;text-align:center;">${esc((prof.fullName || prof.role || 'COLLABORATEUR').toUpperCase())}</td></tr>
          <tr><td style="border:1px solid #666;padding:2px 6px;">AVANCE N°</td><td style="border:1px solid #666;padding:2px 6px;text-align:center;">${esc(advance ? advance.reference : 'GLOBAL')}</td></tr>
          <tr><td style="border:1px solid #666;padding:2px 6px;">MONTANT</td><td style="border:1px solid #666;padding:2px 6px;text-align:center;">${esc(advAmtStr)}</td></tr>
        </table>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:9px;">
        <thead>
          <tr style="background:#b2b2b2;font-weight:700;text-align:center;">
            <th style="border:1px solid #666;padding:3px;">DATE</th>
            <th style="border:1px solid #666;padding:3px;">CLIENT</th>
            <th style="border:1px solid #666;padding:3px;">HOTEL</th>
            <th style="border:1px solid #666;padding:3px;">REPAS</th>
            <th style="border:1px solid #666;padding:3px;">PEAGE/PARC</th>
            <th style="border:1px solid #666;padding:3px;">CARBU.</th>
            <th style="border:1px solid #666;padding:3px;">AUTRES</th>
            <th style="border:1px solid #666;padding:3px;">MOTIF</th>
          </tr>
        </thead>
        <tbody>
          ${allRowsHtml || '<tr><td colspan="8" style="border:1px solid #666;padding:12px;text-align:center;color:#666;">Aucune dépense enregistrée.</td></tr>'}
          <tr style="font-weight:700;">
            <td colspan="2" style="border:1px solid #666;padding:3px;text-align:center;">Sous- Total</td>
            <td style="border:1px solid #666;padding:3px;text-align:center;">${fmtDh(totals.hotel)}</td>
            <td style="border:1px solid #666;padding:3px;text-align:center;">${fmtDh(totals.repas)}</td>
            <td style="border:1px solid #666;padding:3px;text-align:center;">${fmtDh(totals.peage_parking)}</td>
            <td style="border:1px solid #666;padding:3px;text-align:center;">${fmtDh(totals.carburant)}</td>
            <td style="border:1px solid #666;padding:3px;text-align:center;">${fmtDh(totals.autres)}</td>
            <td></td>
          </tr>
          <tr style="font-weight:700;font-size:10.5px;">
            <td colspan="2" style="border:1px solid #666;padding:4px;text-align:center;">TOTAL</td>
            <td colspan="5" style="border:1px solid #666;padding:4px;text-align:center;">${fmtDh(grandTotal)}</td>
            <td></td>
          </tr>

        </tbody>
      </table>
      <div style="display:flex;justify-content:space-around;margin-top:22px;font-size:9.5px;">
        <div style="text-align:center;">
          <div>Signature</div>
          ${prof.signatureDataUrl ? `<img src="${esc(safeMediaSrc(prof.signatureDataUrl))}" alt="Signature" style="max-height:46px;max-width:120px;margin-top:4px;object-fit:contain;" />` : ''}
        </div>
        <div style="text-align:center;">Signature du Responsable</div>
      </div>
    </div>
  `;
}

function buildReceiptsPreviewHtml(expenses) {
  const imgs = expenses.flatMap((e) => state.attachments.filter((a) => a.expenseId === e.id && a.mimeType !== 'application/pdf').map((a) => ({ e, a })));
  if (imgs.length === 0) return '<div style="padding:20px;text-align:center;color:#94a3b8;">Aucune image justificative à afficher.</div>';
  return `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:6px;">
    ${imgs.map(({ e, a }) => `
      <div style="background:#fff;color:#000;border-radius:8px;padding:6px;font-size:11px;">
        <img src="${esc(safeMediaSrc(a.dataUrl))}" style="width:100%;max-height:140px;object-fit:contain;border-radius:4px;" />
        <div style="margin-top:4px;font-weight:700;">${formatDateFR(e.date)} • ${formatMAD(e.amountCents)}</div>
      </div>
    `).join('')}
  </div>`;
}

function openPdfPreviewModal(blob, filename, previewHtml = null) {
  const url = URL.createObjectURL(blob);
  const bodyHtml = previewHtml
    ? `<div style="width:100%;max-height:62vh;overflow:auto;border:1px solid var(--border);border-radius:10px;background:#fff;">${previewHtml}</div>`
    : `<iframe src="${url}" style="width:100%;height:62vh;border:1px solid var(--border);border-radius:10px;background:#fff;"></iframe>`;
  showModal(`Aperçu — ${filename}`, bodyHtml, `
    <button class="btn btn-secondary" id="pdf-open-btn" style="flex:1;">${icon('Printer', 16)} Ouvrir</button>
    <button class="btn btn-primary" id="pdf-dl-btn" style="flex:2;">${icon('Download', 16)} Télécharger / Partager</button>
  `);
  document.getElementById('pdf-open-btn').onclick = () => {
    const cap = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;
    if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
      deliverBlob(blob, filename, `Ouvrir / Imprimer — ${filename}`);
    } else {
      window.open(url, '_blank');
    }
  };
  document.getElementById('pdf-dl-btn').onclick = () => deliverBlob(blob, filename, filename);
}

/* =========================================================================
   14. BACKUP, RESTORE & MIGRATION (Sections 17 & 23)
   ========================================================================= */
const DRIVE_DIRTY_KEY = 'bm_spend_drive_dirty';
const DRIVE_DATA_FILE = 'BM-SPEND_Data.json';
const DRIVE_RECEIPTS_FOLDER = 'BM-SPEND_Justificatifs';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
let driveSyncInProgress = false;
let driveAccessToken = '';
let googleAuthInitialized = false;

function getDriveConfig() {
  const base = {
    accountEmail: '',
    accountName: '',
    oauthClientId: '',
    folderId: '',
    dataFileId: '',
    autoSync: true,
    lastSyncAt: null,
    lastSyncDate: '',
    pendingSync: false,
    uploadedIds: {}
  };
  const cur = (state && state.settings && state.settings.drive) || {};
  const lsDirty = (() => { try { return localStorage.getItem(DRIVE_DIRTY_KEY) === '1'; } catch (_) { return false; } })();
  return { ...base, ...cur, uploadedIds: { ...(cur.uploadedIds || {}) }, pendingSync: !!(cur.pendingSync || lsDirty) };
}

function isDriveConnected(cfg = null) {
  const c = cfg || getDriveConfig();
  return !!(c.accountEmail);
}

function markDriveDirty() {
  try { localStorage.setItem(DRIVE_DIRTY_KEY, '1'); } catch (_) {}
  if (state && state.settings) {
    state.settings.drive = { ...(state.settings.drive || {}), pendingSync: true };
  }
  try { syncLocalNotifications(); } catch (_) {}
}

function clearDriveDirty() {
  try { localStorage.removeItem(DRIVE_DIRTY_KEY); } catch (_) {}
  try { syncLocalNotifications(); } catch (_) {}
}

async function saveDriveConfig(partial) {
  state.settings.drive = { ...getDriveConfig(), ...partial };
  await BMDB.put('settings', state.settings);
}

async function ensureDriveAccessToken({ interactive = false } = {}) {
  if (driveAccessToken) return driveAccessToken;
  if (!isNativeCap()) {
    return null;
  }
  const ga = window.Capacitor.Plugins && window.Capacitor.Plugins.GoogleAuth;
  if (!ga) {
    if (interactive) toast('Plugin GoogleAuth non disponible dans cette compilation.', 'warn');
    return null;
  }
  try {
    if (!googleAuthInitialized && typeof ga.initialize === 'function') {
      await ga.initialize({
        scopes: ['profile', 'email', 'https://www.googleapis.com/auth/drive.file'],
        grantOfflineAccess: true
      });
      googleAuthInitialized = true;
    }
    const user = interactive ? await ga.signIn() : await ga.refresh();
    const token = (user && (user.authentication?.accessToken || user.accessToken)) || '';
    if (token) {
      driveAccessToken = token;
      if (user.email) {
        await saveDriveConfig({ accountEmail: user.email, accountName: user.name || user.givenName || '' });
      }
      return token;
    }
  } catch (err) {
    if (interactive) {
      const msg = String(err?.message || err?.error || err?.code || '').trim();
      if (/10\b|DEVELOPER_ERROR|12500|SIGN_IN_FAILED/i.test(msg)) {
        toast('Connexion Google indisponible pour le moment. Réessayez plus tard ou utilisez la sauvegarde sur téléphone.', 'err', 5000);
      } else {
        toast('Connexion Google annulée.', 'warn', 3500);
      }
    }
  }
  return null;
}

async function signInGoogleDrive() {
  if (!isNativeCap()) {
    // Aperçu web / Canvas : simulation propre sans erreur console
    await saveDriveConfig({ accountEmail: 'apercu.local@gmail.com', accountName: 'Aperçu Canvas' });
    triggerHaptic('success');
    toast('Mode aperçu : compte Google simulé connecté.', 'ok');
    return true;
  }
  const token = await ensureDriveAccessToken({ interactive: true });
  if (token) {
    triggerHaptic('success');
    toast('Compte Google Drive connecté.', 'ok');
    return true;
  }
  return false;
}

async function signOutGoogleDrive() {
  driveAccessToken = '';
  try {
    if (isNativeCap() && window.Capacitor.Plugins && window.Capacitor.Plugins.GoogleAuth) {
      await window.Capacitor.Plugins.GoogleAuth.signOut();
    }
  } catch (_) {}
  await saveDriveConfig({ accountEmail: '', accountName: '', folderId: '', dataFileId: '' });
  triggerHaptic('light');
  toast('Compte Google Drive déconnecté.', 'info');
}

async function driveFetch(url, opts = {}, token = '') {
  const headers = { ...(opts.headers || {}), Authorization: `Bearer ${token}` };
  const resp = await fetch(url, { ...opts, headers });
  if (resp.status === 401) {
    driveAccessToken = '';
    throw new Error('Session Google expirée. Reconnectez-vous.');
  }
  return resp;
}

async function driveFindOrCreateFolder(name, token) {
  const q = encodeURIComponent(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const listResp = await driveFetch(`${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)&spaces=drive`, {}, token);
  const listJson = await listResp.json();
  if (listJson.files && listJson.files.length > 0) return listJson.files[0].id;
  const createResp = await driveFetch(`${DRIVE_API_BASE}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' })
  }, token);
  const created = await createResp.json();
  return created.id;
}

async function driveFindFileByName(name, parentId, token) {
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(`name='${name}' and trashed=false${parentClause}`);
  const resp = await driveFetch(`${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name,modifiedTime)&spaces=drive`, {}, token);
  const json = await resp.json();
  return (json.files && json.files[0]) || null;
}

async function driveUploadMultipart({ name, mimeType, dataBlob, parentId = null, fileId = null, token }) {
  const meta = fileId ? { name } : { name, ...(parentId ? { parents: [parentId] } : {}) };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', dataBlob);
  const url = fileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,name`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name`;
  const resp = await driveFetch(url, { method: fileId ? 'PATCH' : 'POST', body: form }, token);
  if (!resp.ok) throw new Error(`Échec envoi Drive (${resp.status})`);
  return resp.json();
}

function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || '').split(',');
  const mimeMatch = (parts[0] || '').match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bin = atob(parts[1] || '');
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function maybeRunDailyDriveSync() {
  const cfg = getDriveConfig();
  if (!cfg.autoSync || !isDriveConnected(cfg)) return;
  if (!navigator.onLine) return;
  if (!cfg.pendingSync) return;
  if (cfg.lastSyncDate === todayISO()) return;
  await syncToGoogleDrive({ force: false });
}

async function syncToGoogleDrive({ force = false, onProgress = null } = {}) {
  if (driveSyncInProgress) return { ok: false, error: 'Synchronisation déjà en cours.' };
  const cfg = getDriveConfig();
  if (!isDriveConnected(cfg)) {
    if (force) toast('Connectez d’abord votre compte Google Drive.', 'warn');
    return { ok: false, error: 'Non connecté' };
  }
  if (!isNativeCap()) {
    // Simulation propre dans l'aperçu Canvas
    const nowIso = new Date().toISOString();
    clearDriveDirty();
    await saveDriveConfig({ lastSyncAt: nowIso, lastSyncDate: todayISO(), pendingSync: false });
    triggerHaptic('success');
    if (typeof render === 'function') render();
    toast('Aperçu Canvas : sauvegarde Google Drive simulée.', 'ok');
    return { ok: true, kb: 12, uploadedCount: 0, simulated: true };
  }
  if (!navigator.onLine) {
    if (force) toast('Hors ligne : la sauvegarde se lancera au retour d’Internet.', 'warn');
    return { ok: false, error: 'Hors ligne' };
  }
  if (!force && (!cfg.pendingSync || cfg.lastSyncDate === todayISO())) {
    return { ok: true, skipped: true };
  }

  driveSyncInProgress = true;
  try {
    const token = await ensureDriveAccessToken({ interactive: force });
    if (!token) return { ok: false, error: 'Authentification requise' };

    if (onProgress) onProgress('Préparation du dossier BM-SPEND_Justificatifs...');
    const folderId = cfg.folderId || await driveFindOrCreateFolder(DRIVE_RECEIPTS_FOLDER, token);
    const uploadedIds = { ...(cfg.uploadedIds || {}) };
    const toUpload = state.attachments.filter((a) => a && a.id && a.dataUrl && !uploadedIds[a.id]);
    let uploadedCount = 0;

    for (let i = 0; i < toUpload.length; i++) {
      const att = toUpload[i];
      if (onProgress) onProgress(`Envoi ticket ${i + 1}/${toUpload.length}...`);
      const blob = dataUrlToBlob(att.dataUrl);
      const uploaded = await driveUploadMultipart({
        name: `${att.id}.jpg`,
        mimeType: att.mimeType || 'image/jpeg',
        dataBlob: blob,
        parentId: folderId,
        token
      });
      if (uploaded && uploaded.id) {
        uploadedIds[att.id] = uploaded.id;
        uploadedCount++;
      }
    }

    if (onProgress) onProgress('Envoi de vos données en cours...');
    const lightAttachments = state.attachments.map(({ dataUrl, ...meta }) => ({
      ...meta,
      driveFileId: uploadedIds[meta.id] || meta.driveFileId || null
    }));
    const payload = {
      app: 'BM-SPEND',
      appVersion: APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      separateAttachments: true,
      exportedAt: new Date().toISOString(),
      data: {
        advances: state.advances,
        expenses: state.expenses,
        transactions: state.transactions,
        attachments: lightAttachments,
        clients: state.clients,
        locations: state.locations,
        categories: state.categories,
        settings: [{ ...state.settings, aiOcr: { enabled: !!(state.settings?.aiOcr?.enabled), provider: state.settings?.aiOcr?.provider || 'gemini', apiKey: '' } }],
        auditLogs: state.auditLogs,
        drafts: state.drafts,
        trash: state.trash,
        backupHistory: state.backupHistory
      }
    };
    const jsonStr = JSON.stringify(payload);
    const kb = Math.max(1, Math.round(jsonStr.length / 1024));
    const existingData = cfg.dataFileId
      ? { id: cfg.dataFileId }
      : await driveFindFileByName(DRIVE_DATA_FILE, null, token);
    const saved = await driveUploadMultipart({
      name: DRIVE_DATA_FILE,
      mimeType: 'application/json',
      dataBlob: new Blob([jsonStr], { type: 'application/json' }),
      fileId: existingData ? existingData.id : null,
      token
    });

    clearDriveDirty();
    await saveDriveConfig({
      folderId,
      dataFileId: saved.id,
      uploadedIds,
      lastSyncAt: new Date().toISOString(),
      lastSyncDate: todayISO(),
      pendingSync: false
    });
    triggerHaptic('success');
    if (typeof render === 'function') render();
    if (force) toast(`Sauvegarde Drive réussie (${kb} Ko + ${uploadedCount} ticket(s)).`, 'ok');
    return { ok: true, kb, uploadedCount };
  } catch (err) {
    triggerHaptic('error');
    if (force) toast(`Erreur Drive : ${err.message}`, 'error');
    return { ok: false, error: err.message };
  } finally {
    driveSyncInProgress = false;
  }
}

async function restoreFromGoogleDrive(onProgress = null) {
  const cfg = getDriveConfig();
  if (!isDriveConnected(cfg)) {
    toast('Connectez d’abord votre compte Google Drive.', 'warn');
    return;
  }
  if (!isNativeCap()) {
    toast('Aperçu Canvas : restauration Google Drive disponible dans l’APK Android.', 'info');
    return;
  }
  if (!navigator.onLine) {
    toast('Connexion Internet requise pour restaurer depuis Google Drive.', 'warn');
    return;
  }
  try {
    const token = await ensureDriveAccessToken({ interactive: true });
    if (!token) return;
    if (onProgress) onProgress(`Recherche de ${DRIVE_DATA_FILE}...`);
    const dataFile = await driveFindFileByName(DRIVE_DATA_FILE, null, token);
    if (!dataFile || !dataFile.id) {
      if (onProgress) onProgress('');
      toast(`Aucune sauvegarde ${DRIVE_DATA_FILE} trouvée sur Drive.`, 'warn');
      return;
    }
    if (onProgress) onProgress('Téléchargement des données...');
    const resp = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(dataFile.id)}?alt=media`, {}, token);
    const pkg = await resp.json();
    const check = ValidationEngine.validateImportPackage(pkg);
    if (!check.valid) {
      if (onProgress) onProgress('');
      toast(`Sauvegarde invalide : ${check.errors[0]}`, 'error');
      return;
    }
    if (onProgress) onProgress('Restauration de la base locale...');
    await restorePackageToDB(pkg, { keepDriveConfig: cfg });
    const count = await downloadDriveAttachments(pkg.data.attachments || [], token, onProgress);
    clearDriveDirty();
    await loadState();
    render();
    triggerHaptic('success');
    toast(`Restauration terminée (+${count} justificatif(s)).`, 'ok');
  } catch (err) {
    triggerHaptic('error');
    if (onProgress) onProgress('');
    toast(`Erreur restauration : ${err.message}`, 'error');
  }
}

async function downloadDriveAttachments(lightList, token, onProgress = null) {
  const list = (lightList || []).filter((a) => a && a.id && a.driveFileId);
  let downloaded = 0;
  for (let i = 0; i < list.length; i++) {
    const meta = list[i];
    if (onProgress) onProgress(`Récupération ticket ${i + 1}/${list.length}...`);
    try {
      const resp = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(meta.driveFileId)}?alt=media`, {}, token);
      if (resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await blobToDataUrl(blob);
        await BMDB.put('attachments', { ...meta, dataUrl, mimeType: blob.type || meta.mimeType || 'image/jpeg' });
        downloaded++;
      }
    } catch (_) {}
  }
  if (onProgress) onProgress('');
  return downloaded;
}

function openLocalBackupModal() {
  const approxBytes = state.attachments.reduce((acc, a) => acc + (a && a.dataUrl ? Math.round(a.dataUrl.length * 0.75) : (a?.size || 0)), 0);
  const mbStr = (approxBytes / 1048576).toFixed(1);
  showModal('Sauvegarde sur téléphone', `
    <div class="card card-compact" style="margin-bottom:14px;">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.advances.length}</div>
          <div class="small muted" style="font-size:11px;">Avances</div>
        </div>
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.expenses.length}</div>
          <div class="small muted" style="font-size:11px;">Dépenses</div>
        </div>
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.attachments.length}</div>
          <div class="small muted" style="font-size:11px;">Justificatifs</div>
        </div>
      </div>
      <div class="small muted" style="display:flex;align-items:center;justify-content:space-between;">
        <span>Copie complète avec toutes les photos</span>
        <span>~${mbStr} Mo</span>
      </div>
    </div>

    <div class="set-group">
      <button type="button" class="set-row" id="bk-export-local-btn">
        <span class="set-ico set-ico-em">${icon('Download', 17)}</span>
        <span class="set-row-text">
          <span class="set-row-title" style="display:block;">Exporter une sauvegarde locale</span>
          <span class="set-row-sub" style="display:block;">Copie complète avec toutes les photos</span>
        </span>
        ${icon('ChevronRight', 16, 'muted')}
      </button>
      <label class="set-row" style="cursor:pointer;">
        <span class="set-ico set-ico-bl">${icon('RotateCcw', 17)}</span>
        <span class="set-row-text">
          <span class="set-row-title" style="display:block;">Importer une sauvegarde</span>
          <span class="set-row-sub" style="display:block;">Depuis une sauvegarde enregistrée</span>
        </span>
        ${icon('ChevronRight', 16, 'muted')}
        <input type="file" accept=".json,.bmfrais,.txt,application/json,text/plain" id="bk-restore-input" hidden />
      </label>
    </div>
  `, `
    <button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>
  `);

  const expLocalBtn = document.getElementById('bk-export-local-btn');
  if (expLocalBtn) {
    expLocalBtn.onclick = async () => {
      expLocalBtn.disabled = true;
      try {
        const pkg = {
          app: 'BM-SPEND',
          version: APP_VERSION,
          exportedAt: nowIso(),
          data: {
            advances: state.advances,
            expenses: state.expenses,
            transactions: state.transactions,
            attachments: state.attachments,
            clients: state.clients,
            locations: state.locations,
            categories: state.categories,
            settings: [{ ...state.settings, aiOcr: { enabled: !!(state.settings?.aiOcr?.enabled), provider: state.settings?.aiOcr?.provider || 'gemini', apiKey: '' } }],
            auditLogs: state.auditLogs,
            drafts: state.drafts,
            trash: state.trash,
            backupHistory: state.backupHistory
          }
        };
        const filename = `BM-SPEND-Sauvegarde-${todayISO()}.json`;
        const blob = new Blob([JSON.stringify(pkg)], { type: 'application/json' });
        await deliverBlob(blob, filename, filename);
        toast(`Sauvegarde sur téléphone prête (${state.attachments.length} justificatif(s) inclus).`, 'ok');
      } catch (err) {
        toast(`Erreur lors de l'export local : ${err?.message || 'inconnue'}`, 'err');
      } finally {
        expLocalBtn.disabled = false;
      }
    };
  }

  document.getElementById('bk-restore-input').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.format === 'BMFRAIS_ENC_V1') {
        promptForPasswordInModal(async (pwd) => {
          const dec = await SecurityEngine.decryptString(text, pwd);
          previewAndConfirmRestore(JSON.parse(dec));
        });
        return;
      }
      previewAndConfirmRestore(parsed);
    } catch (_) {
      toast('Fichier de sauvegarde invalide ou corrompu. Vos données actuelles sont intactes.', 'err');
    }
  };
}

function openBackupModal() {
  const cfg = getDriveConfig();
  const connected = isDriveConnected(cfg);
  const approxBytes = state.attachments.reduce((acc, a) => acc + (a && a.dataUrl ? Math.round(a.dataUrl.length * 0.75) : (a?.size || 0)), 0);
  const mbStr = (approxBytes / 1048576).toFixed(1);
  const statusBadge = !connected
    ? `<span class="set-badge set-b-muted" style="flex-shrink:0;">Non connecté</span>`
    : cfg.pendingSync
      ? `<span class="set-badge set-b-warn" style="flex-shrink:0;">En attente</span>`
      : `<span class="set-badge set-b-ok" style="flex-shrink:0;">À jour</span>`;
  const pendingReceipts = state.attachments.filter((a) => a && a.id && a.dataUrl && !(cfg.uploadedIds || {})[a.id]).length;

  showModal('Sauvegarde Google Drive', `
    <div class="card card-compact" style="margin-bottom:14px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <span class="set-ico set-ico-em" style="flex-shrink:0;">${icon('Cloud', 18)}</span>
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${connected ? esc(cfg.accountEmail) : 'Google Drive'}</div>
            <div class="small muted">${connected ? 'Compte connecté' : 'Sauvegarde en ligne privée'}</div>
          </div>
        </div>
        ${statusBadge}
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.advances.length}</div>
          <div class="small muted" style="font-size:11px;">Avances</div>
        </div>
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.expenses.length}</div>
          <div class="small muted" style="font-size:11px;">Dépenses</div>
        </div>
        <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:7px 8px;text-align:center;">
          <div style="font-weight:750;font-size:14px;">${state.attachments.length}</div>
          <div class="small muted" style="font-size:11px;">Justificatifs</div>
        </div>
      </div>

      <div class="small muted" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <span>Dernière sauvegarde : ${cfg.lastSyncAt ? `<strong>${formatDateFR(cfg.lastSyncAt)}</strong>` : 'Aucune'}${connected && pendingReceipts > 0 ? ` • <span style="color:var(--warning);">${pendingReceipts} en attente</span>` : ''}</span>
        <span>~${mbStr} Mo</span>
      </div>
    </div>

    ${!connected ? `
      <button type="button" class="btn btn-primary btn-block" id="gd-connect-btn" style="margin-bottom:10px;">
        ${icon('Cloud', 17)} Continuer avec Google
      </button>
      <div class="small muted" style="display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:14px;">
        ${icon('ShieldCheck', 14)}
        <span>Accès limité au dossier <strong>BM-Spend</strong> uniquement.</span>
      </div>
    ` : `
      <div style="display:flex;gap:10px;margin-bottom:10px;">
        <button type="button" class="btn btn-primary" id="gd-sync-btn" style="flex:1;">${icon('Upload', 16)} Sauvegarder</button>
        <button type="button" class="btn btn-secondary" id="gd-restore-btn" style="flex:1;">${icon('Download', 16)} Restaurer</button>
      </div>
      <div id="gd-progress" class="small" style="color:var(--accent);min-height:16px;text-align:center;margin-bottom:6px;"></div>

      <div class="set-group" style="margin-bottom:12px;">
        <label class="set-row" style="cursor:pointer;">
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;">Sauvegarde automatique</span>
            <span class="set-row-sub" style="display:block;">1 fois par jour si des données ont changé</span>
          </span>
          <input type="checkbox" id="gd-auto-toggle" ${cfg.autoSync !== false ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn-primary);" />
        </label>
        <button type="button" class="set-row" id="gd-disconnect-btn">
          <span class="set-row-text">
            <span class="set-row-title" style="display:block;color:var(--danger);">Déconnecter le compte Google</span>
            <span class="set-row-sub" style="display:block;">Vos données locales restent intactes</span>
          </span>
        </button>
      </div>
    `}


  `, `
    <button type="button" class="btn btn-secondary btn-block" data-close-modal="1">Fermer</button>
  `);

  const progEl = document.getElementById('gd-progress');
  const setProg = (msg) => { if (progEl) progEl.textContent = msg || ''; };

  const connectBtn = document.getElementById('gd-connect-btn');
  if (connectBtn) {
    connectBtn.onclick = async () => {
      connectBtn.disabled = true;
      const ok = await signInGoogleDrive();
      connectBtn.disabled = false;
      if (ok) openBackupModal();
    };
  }

  const autoTog = document.getElementById('gd-auto-toggle');
  if (autoTog) {
    autoTog.onchange = async (e) => {
      await saveDriveConfig({ autoSync: !!e.target.checked });
      toast(e.target.checked ? 'Sauvegarde automatique activée.' : 'Synchro auto désactivée.', 'ok');
    };
  }

  const syncBtn = document.getElementById('gd-sync-btn');
  if (syncBtn) {
    syncBtn.onclick = async () => {
      syncBtn.disabled = true;
      const res = await syncToGoogleDrive({ force: true, onProgress: setProg });
      syncBtn.disabled = false;
      if (res.ok) {
        setProg(`Terminé : ${res.kb} Ko base + ${res.uploadedCount || 0} ticket(s).`);
        openBackupModal();
      }
    };
  }

  const restBtn = document.getElementById('gd-restore-btn');
  if (restBtn) {
    restBtn.onclick = async () => {
      await restoreFromGoogleDrive(setProg);
    };
  }

  const discBtn = document.getElementById('gd-disconnect-btn');
  if (discBtn) {
    discBtn.onclick = async () => {
      await signOutGoogleDrive();
      openBackupModal();
    };
  }

}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('online', () => { setTimeout(() => maybeRunDailyDriveSync(), 1500); });
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') setTimeout(() => maybeRunDailyDriveSync(), 2000);
  });
}

function promptForPasswordInModal(onPassword) {
  showModal('Sauvegarde chiffrée', `
    <div class="field">
      <label>Mot de passe de déchiffrement *</label>
      <input class="input" type="password" id="dec-pass" autofocus />
    </div>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="dec-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:2" id="dec-ok">Déchiffrer</button>
  `);
  document.getElementById('dec-cancel').onclick = closeModal;
  document.getElementById('dec-ok').onclick = async () => {
    try {
      await onPassword(document.getElementById('dec-pass').value);
    } catch (err) {
      toast('Mot de passe incorrect ou fichier corrompu.', 'err');
    }
  };
}

const VALID_TX_TYPES = new Set([
  'avance_initiale', 'complement', 'depense', 'remboursement',
  'restitution', 'transfert_entrant', 'transfert_sortant',
  'regularisation', 'remboursement_societe'
]);
const ValidationEngine = {
  validateImportPackage(pkg) {
    const errors = [];
    if (!pkg || (pkg.app !== 'BM-SPEND' && pkg.app !== 'BM-FRAIS') || !pkg.data || !Array.isArray(pkg.data.advances) || !Array.isArray(pkg.data.expenses)) {
      return { valid: false, errors: ['Structure de sauvegarde BM-SPEND / BM-FRAIS invalide.'] };
    }
    const d = pkg.data;
    const advIds = new Set();
    d.advances.forEach((a, idx) => {
      if (!a || typeof a.id !== 'string' || !a.id) errors.push(`Avance #${idx + 1} : identifiant manquant.`);
      else if (advIds.has(a.id)) errors.push(`Avance dupliquée : ${a.id}`);
      else advIds.add(a.id);
      if (!a || !a.reference) errors.push(`Avance ${a?.id || idx + 1} : référence manquante.`);
      if (!a || !Number.isInteger(a.initialAmountCents) || a.initialAmountCents < 0) errors.push(`Avance ${a?.reference || idx + 1} : montant initial invalide.`);
      if (!a || !a.date || !isValidISODate(String(a.date).slice(0, 10))) errors.push(`Avance ${a?.reference || idx + 1} : date manquante ou invalide.`);
    });
    const expIds = new Set();
    d.expenses.forEach((e, idx) => {
      if (!e || typeof e.id !== 'string' || !e.id) errors.push(`Dépense #${idx + 1} : identifiant manquant.`);
      else if (expIds.has(e.id)) errors.push(`Dépense dupliquée : ${e.id}`);
      else expIds.add(e.id);
      if (!e || !e.advanceId || !advIds.has(e.advanceId)) errors.push(`Dépense ${e?.id || idx + 1} : avance associée introuvable.`);
      if (!e || !Number.isInteger(e.amountCents) || e.amountCents <= 0) errors.push(`Dépense ${e?.id || idx + 1} : montant invalide.`);
      if (!e || !e.date || !isValidISODate(String(e.date).slice(0, 10))) errors.push(`Dépense ${e?.id || idx + 1} : date manquante ou invalide.`);
    });
    const txIds = new Set();
    (d.transactions || []).forEach((t, idx) => {
      if (!t || typeof t.id !== 'string' || !t.id) errors.push(`Transaction #${idx + 1} : identifiant manquant.`);
      else if (txIds.has(t.id)) errors.push(`Transaction dupliquée : ${t.id}`);
      else txIds.add(t.id);
      if (!t || !VALID_TX_TYPES.has(t.type)) errors.push(`Transaction ${t?.id || idx + 1} : type inconnu (${t?.type || 'vide'}).`);
      if (t && t.advanceId !== '__personal_pool__' && !advIds.has(t.advanceId)) errors.push(`Transaction ${t.id} : avance introuvable.`);
      if (!t || !Number.isInteger(t.amountCents) || t.amountCents <= 0) errors.push(`Transaction ${t?.id || idx + 1} : montant invalide.`);
      if (!t || !t.date || !isValidISODate(String(t.date).slice(0, 10))) errors.push(`Transaction ${t?.id || idx + 1} : date manquante ou invalide.`);
    });
    const attIds = new Set();
    (d.attachments || []).forEach((att, idx) => {
      if (!att || typeof att.id !== 'string' || !att.id) errors.push(`Justificatif #${idx + 1} : identifiant manquant.`);
      else if (attIds.has(att.id)) errors.push(`Justificatif dupliqué : ${att.id}`);
      else attIds.add(att.id);
      if (att && att.expenseId && !expIds.has(att.expenseId)) errors.push(`Justificatif ${att.id} : dépense associée introuvable.`);
      if (att && att.advanceId && !advIds.has(att.advanceId)) errors.push(`Justificatif ${att.id} : avance associée introuvable.`);
      const hasDriveRef = !!(pkg.separateAttachments && att && typeof att.driveFileId === 'string' && att.driveFileId.length > 5 && !att.dataUrl);
      if (!att || (!hasDriveRef && !isSafeMediaDataUrl(att.dataUrl))) errors.push(`Justificatif ${att?.id || idx + 1} : contenu média manquant ou non autorisé.`);
    });
    return { valid: errors.length === 0, errors };
  }
};

function previewAndConfirmRestore(pkg, opts = {}) {
  const check = ValidationEngine.validateImportPackage(pkg);
  if (!check.valid) {
    showModal('Importation refusée', `
      <p class="small muted">La sauvegarde contient des anomalies et n’a pas été importée. Vos données actuelles sont intactes.</p>
      <div class="card card-compact" style="max-height:240px;overflow:auto;">
        ${check.errors.slice(0, 15).map((err) => `<div class="small" style="color:var(--error);margin-bottom:4px;">• ${esc(err)}</div>`).join('')}
        ${check.errors.length > 15 ? `<div class="small muted">... et ${check.errors.length - 15} autre(s) anomalie(s).</div>` : ''}
      </div>
    `, `<button class="btn btn-primary btn-block" data-close-modal="1">Fermer</button>`);
    return;
  }
  const d = pkg.data;
  const atts = d.attachments || [];
  showModal('Confirmer la restauration', `
    <div class="card card-compact">
      <div><strong>Version :</strong> ${esc(pkg.version || '2.0')}</div>
      <div><strong>Date d’export :</strong> ${formatDateFR(pkg.exportedAt)}</div>
      <div style="margin-top:6px;">Avances : <strong>${d.advances.length}</strong> • Dépenses : <strong>${d.expenses.length}</strong> • Justificatifs : <strong>${atts.length}</strong></div>
    </div>
    <p class="small muted">Une sauvegarde de sécurité complète (incluant vos justificatifs) sera d’abord enregistrée dans la base locale avant la restauration atomique.</p>
  `, `
    <button class="btn btn-secondary" style="flex:1" id="rst-cancel">Annuler</button>
    <button class="btn btn-primary" style="flex:2" id="rst-ok">Restaurer maintenant</button>
  `);
  document.getElementById('rst-cancel').onclick = closeModal;
  const rstBtn = document.getElementById('rst-ok');
  rstBtn.onclick = () => withButtonLock(rstBtn, () => WriteGuard.run('restore_backup', async () => {
    try {
      const snapId = `pre_restore_${Date.now()}`;
      const snap = {
        id: snapId,
        createdAt: nowIso(),
        counts: { advances: state.advances.length, expenses: state.expenses.length, attachments: state.attachments.length },
        data: {
          advances: state.advances, expenses: state.expenses, transactions: state.transactions,
          attachments: state.attachments, clients: state.clients, locations: state.locations,
          categories: state.categories, settings: [{ ...state.settings, aiOcr: { enabled: !!(state.settings?.aiOcr?.enabled), provider: state.settings?.aiOcr?.provider || 'gemini', apiKey: '' } }], auditLogs: state.auditLogs,
          drafts: state.drafts, trash: state.trash, backupHistory: state.backupHistory
        }
      };
      await BMDB.put('safetySnapshots', snap);
      const allSnaps = await BMDB.getAll('safetySnapshots');
      const verified = allSnaps.find((s) => s.id === snapId);
      if (!verified || !verified.data || verified.counts.advances !== state.advances.length || verified.counts.expenses !== state.expenses.length || verified.counts.attachments !== state.attachments.length) {
        throw new Error('Échec de vérification de la sauvegarde de sécurité préalable.');
      }

      const storesToClear = ['advances', 'expenses', 'transactions', 'attachments', 'clients', 'locations', 'categories', 'settings', 'auditLogs', 'drafts', 'trash', 'backupHistory'];
      try {
        await BMDB.atomic(storesToClear, (s) => {
          storesToClear.forEach((n) => s[n].clear());
          d.advances.forEach((x) => s.advances.put(x));
          d.expenses.forEach((x) => s.expenses.put(x));
          (d.transactions || []).forEach((x) => s.transactions.put(x));
          atts.forEach((x) => s.attachments.put(x));
          (d.clients || []).forEach((x) => s.clients.put(x));
          (d.locations || []).forEach((x) => s.locations.put(x));
          (d.categories && d.categories.length ? d.categories : DEFAULT_CATEGORIES).forEach((x) => s.categories.put(x));
          const preservedSec = state?.settings?.security ? JSON.parse(JSON.stringify(state.settings.security)) : null;
          const preservedAi = state?.settings?.aiOcr ? JSON.parse(JSON.stringify(state.settings.aiOcr)) : null;
          (d.settings && d.settings.length ? d.settings : [DEFAULT_SETTINGS]).forEach((x) => {
            let nextSet = opts.keepDriveConfig ? { ...x, drive: { ...(x.drive || {}), accountEmail: opts.keepDriveConfig.accountEmail, accountName: opts.keepDriveConfig.accountName, folderId: opts.keepDriveConfig.folderId, dataFileId: opts.keepDriveConfig.dataFileId, autoSync: opts.keepDriveConfig.autoSync, pendingSync: false } } : x;
            if (preservedSec) nextSet = { ...nextSet, security: { ...(nextSet.security || {}), ...preservedSec } };
            if (preservedAi) nextSet = { ...nextSet, aiOcr: { ...(nextSet.aiOcr || {}), ...preservedAi } };
            s.settings.put(nextSet);
          });
          (d.auditLogs || []).forEach((x) => s.auditLogs.put(x));
          (d.drafts || []).forEach((x) => s.drafts.put(x));
          (d.trash || []).forEach((x) => s.trash.put(x));
          (d.backupHistory || []).forEach((x) => s.backupHistory.put(x));
        });
      } catch (atomicErr) {
        // Rollback from verified safety snapshot
        await BMDB.atomic(storesToClear, (s) => {
          storesToClear.forEach((n) => s[n].clear());
          Object.entries(verified.data).forEach(([k, arr]) => {
            if (s[k] && Array.isArray(arr)) arr.forEach((x) => s[k].put(x));
          });
        });
        throw new Error('Restauration interrompue : retour automatique à la copie de sécurité effectué.');
      }
      await loadState();
      closeModal();
      toast('Restauration complète vérifiée et réussie.', 'ok');
      render();
    } catch (err) {
      toast(err.message || 'Échec de la restauration : données actuelles préservées.', 'err');
    }
  }));
}

