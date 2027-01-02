/* BM-SPEND v5.4 — Module: storage.js (IndexedDB (12 stores), moteur financier & sécurité Web Crypto) */
/* =========================================================================
   3. INDEXEDDB PERSISTENCE LAYER (Section 22 — 12 Stores, Atomic Tx)
   ========================================================================= */
const DB_NAME = 'bm_frais_db';
const DB_VERSION = 3;
const STORES = [
  'advances', 'expenses', 'transactions', 'attachments',
  'clients', 'locations', 'categories', 'settings',
  'auditLogs', 'drafts', 'trash', 'backupHistory',
  'safetySnapshots'
];

const DEFAULT_CATEGORIES = [
  { id: 'cat_carburant', name: 'Carburant', icon: 'Fuel', pdfColumn: 'carburant', builtin: true, order: 1 },
  { id: 'cat_repas', name: 'Repas', icon: 'Utensils', pdfColumn: 'repas', builtin: true, order: 2 },
  { id: 'cat_hotel', name: 'Hôtel', icon: 'BedDouble', pdfColumn: 'hotel', builtin: true, order: 3 },
  { id: 'cat_peage', name: 'Péage', icon: 'CarFront', pdfColumn: 'peage_parking', builtin: true, order: 4 },
  { id: 'cat_parking', name: 'Parking', icon: 'ParkingSquare', pdfColumn: 'peage_parking', builtin: true, order: 5 },
  { id: 'cat_pieces', name: 'Pièces détachées', icon: 'Wrench', pdfColumn: 'autres', builtin: true, order: 6 },
  { id: 'cat_consommables', name: 'Consommables', icon: 'Package', pdfColumn: 'autres', builtin: true, order: 7 },
  { id: 'cat_transport', name: 'Transport', icon: 'Truck', pdfColumn: 'autres', builtin: true, order: 8 },
  { id: 'cat_fournitures', name: 'Fournitures', icon: 'ShoppingBag', pdfColumn: 'autres', builtin: true, order: 9 },
  { id: 'cat_photocopies', name: 'Photocopies', icon: 'Printer', pdfColumn: 'autres', builtin: true, order: 10 },
  { id: 'cat_soustraitance', name: 'Sous-traitance', icon: 'Briefcase', pdfColumn: 'autres', builtin: true, order: 11 },
  { id: 'cat_autres', name: 'Autres', icon: 'Ellipsis', pdfColumn: 'autres', builtin: true, order: 12 }
];

const DEFAULT_PAYMENT_MODES = [
  'Espèces',
  'Carte bancaire personnelle',
  'Carte bancaire professionnelle',
  'Virement',
  'Autre'
];

const DEFAULT_SETTINGS = {
  id: 'app_settings',
  profile: {
    fullName: '',
    company: '',
    role: '',
    logoDataUrl: '',
    signatureDataUrl: ''
  },
  preferences: {
    currency: 'MAD',
    dateFormat: 'DD/MM/YYYY',
    theme: 'dark',
    defaultAdvanceId: '',
    favoriteCategoryId: 'cat_carburant',
    includeSansJustificatifInPdf: true,
    backupReminderDays: 7,
    trashRetentionDays: 15,
    paymentModes: DEFAULT_PAYMENT_MODES
  },
  security: {
    enabled: false,
    pinHash: '',
    recoveryQuestion: '',
    recoveryAnswerHash: '',
    autoLockMinutes: 5,
    flagSecure: false
  },
  aiOcr: {
    enabled: false,
    provider: 'gemini',
    apiKey: ''
  },
  drive: {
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
  },
  updatedAt: nowIso()
};

const BMDB = {
  db: null,
  async open() {
    if (this.db) return this.db;
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        const tx = e.target.transaction;
        STORES.forEach((s) => {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, { keyPath: 'id' });
          }
        });
        const ensureIdx = (storeName, idxName, keyPath) => {
          if (db.objectStoreNames.contains(storeName)) {
            const os = tx.objectStore(storeName);
            if (!os.indexNames.contains(idxName)) os.createIndex(idxName, keyPath, { unique: false });
          }
        };
        ensureIdx('expenses', 'by_advanceId', 'advanceId');
        ensureIdx('expenses', 'by_date', 'date');
        ensureIdx('transactions', 'by_advanceId', 'advanceId');
        ensureIdx('transactions', 'by_closureId', 'closureId');
        ensureIdx('attachments', 'by_expenseId', 'expenseId');
      };
      req.onsuccess = (e) => {
        this.db = e.target.result;
        resolve(this.db);
      };
      req.onerror = () => reject(req.error || new Error('Impossible d’ouvrir la base de données locale IndexedDB.'));
    });
  },
  async getAll(storeName) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
  async put(storeName, item) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => {
        if (typeof markDriveDirty === 'function' && ['advances', 'expenses', 'transactions', 'attachments', 'clients', 'locations', 'categories', 'trash'].includes(storeName)) {
          markDriveDirty();
        }
        resolve(item);
      };
      tx.onerror = () => reject(tx.error || new Error('Échec d’enregistrement dans la base locale.'));
    });
  },
  async atomic(storeNames, callback) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      const stores = {};
      storeNames.forEach((n) => { stores[n] = tx.objectStore(n); });
      try {
        const result = callback(stores);
        tx.oncomplete = () => {
          if (typeof markDriveDirty === 'function' && storeNames.some((n) => ['advances', 'expenses', 'transactions', 'attachments', 'clients', 'locations', 'categories', 'trash'].includes(n))) {
            markDriveDirty();
          }
          resolve(result);
        };
        tx.onerror = () => reject(tx.error || new Error('Transaction atomique échouée.'));
        tx.onabort = () => reject(tx.error || new Error('Transaction annulée.'));
      } catch (err) {
        try { tx.abort(); } catch (_) {}
        reject(err);
      }
    });
  },
  async seedIfEmpty() {
    const cats = await this.getAll('categories');
    if (cats.length === 0) {
      const t = nowIso();
      await this.atomic(['categories'], (s) => {
        DEFAULT_CATEGORIES.forEach((c) => s.categories.put({ ...c, createdAt: t, updatedAt: t }));
      });
    }
    const sets = await this.getAll('settings');
    if (sets.length === 0) {
      await this.put('settings', DEFAULT_SETTINGS);
    }
  }
};

/* =========================================================================
   4. FINANCIAL ENGINE (Section 11 — Exact Formulas in Centimes)
   ========================================================================= */
const FinanceEngine = {
  computeAdvanceSummary(advanceId, state) {
    const adv = state.advances.find((a) => a.id === advanceId);
    if (!adv) return null;
    const txs = state.transactions.filter((t) => t.advanceId === advanceId);
    const exps = state.expenses.filter((e) => e.advanceId === advanceId);

    let initialCents = adv.initialAmountCents || 0;
    let complementsCents = 0;
    let reimbursementsCents = 0;
    let restitutionsCents = 0;
    let transfersInCents = 0;
    let transfersOutCents = 0;
    let adjustmentsCents = 0;

    txs.forEach((t) => {
      if (t.type === 'complement') complementsCents += t.amountCents;
      else if (t.type === 'remboursement') reimbursementsCents += t.amountCents;
      else if (t.type === 'restitution') restitutionsCents += t.amountCents;
      else if (t.type === 'transfert_entrant') transfersInCents += t.amountCents;
      else if (t.type === 'transfert_sortant') transfersOutCents += t.amountCents;
      else if (t.type === 'regularisation') adjustmentsCents += t.amountCents;
    });

    const expensesCents = exps.reduce((sum, e) => sum + (e.amountCents || 0), 0);
    const totalReceivedCents = initialCents + complementsCents;
    const balanceCents = initialCents + complementsCents + reimbursementsCents + transfersInCents
      - expensesCents - restitutionsCents - transfersOutCents + adjustmentsCents;

    const basePool = Math.max(1, initialCents + complementsCents + transfersInCents);
    const spentRatio = Math.min(1.5, expensesCents / basePool);

    let missingReceiptsCount = 0;
    let sansJustifCount = 0;
    let refusedCount = 0;
    let pendingCount = 0;
    let acceptedCount = 0;

    exps.forEach((e) => {
      if (!isExpenseJustified(e, state.attachments)) missingReceiptsCount++;
      if (e.docStatus === 'sans_justificatif') sansJustifCount++;
      if (e.adminStatus === 'refusee') refusedCount++;
      else acceptedCount++;
    });

    return {
      initialCents,
      complementsCents,
      expensesCents,
      reimbursementsCents,
      restitutionsCents,
      transfersInCents,
      transfersOutCents,
      adjustmentsCents,
      totalReceivedCents,
      balanceCents,
      spentRatio,
      expensesCount: exps.length,
      missingReceiptsCount,
      sansJustifCount,
      refusedCount,
      pendingCount,
      acceptedCount
    };
  },

  computeGlobalSummary(state) {
    let totalReceivedCents = 0;
    let totalExpensesCents = 0;
    let totalBalanceCents = 0;
    let activeCount = 0;
    let activeReceivedCents = 0;
    let activeExpensesCents = 0;
    let activeBalanceCents = 0;
    let closedCount = 0;

    state.advances.forEach((adv) => {
      const s = this.computeAdvanceSummary(adv.id, state);
      if (!s) return;
      totalReceivedCents += s.totalReceivedCents;
      totalExpensesCents += s.expensesCents;
      totalBalanceCents += s.balanceCents;
      if (adv.status === 'regularisee' || adv.status === 'archivee') {
        closedCount++;
      } else {
        activeCount++;
        activeReceivedCents += s.totalReceivedCents;
        activeExpensesCents += s.expensesCents;
        activeBalanceCents += s.balanceCents;
      }
    });

    const missingDocs = state.expenses.filter((e) => isExpenseInOpenAdvance(e, state.advances) && !isExpenseJustified(e, state.attachments));
    const missingDocsCents = missingDocs.reduce((sum, e) => sum + (e.amountCents || 0), 0);

    return {
      totalReceivedCents,
      totalExpensesCents,
      totalBalanceCents,
      activeCount,
      activeReceivedCents,
      activeExpensesCents,
      activeBalanceCents,
      closedCount,
      missingDocsCount: missingDocs.length,
      missingDocsCents
    };
  },

  computePersonalPool(state) {
    const sources = state.advances
      .filter((a) => (a.status === 'regularisee' || a.status === 'archivee') && (a.closedPersonalAdvanceCents || 0) > 0)
      .map((a) => ({
        advanceId: a.id,
        reference: a.reference,
        mission: a.mission,
        date: a.closedAt || a.date,
        amountCents: a.closedPersonalAdvanceCents || 0
      }));
    const advancedByMeCents = sources.reduce((sum, s) => sum + s.amountCents, 0);
    const reimbursements = state.transactions
      .filter((t) => t.type === 'remboursement_societe')
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const reimbursedByCompanyCents = reimbursements.reduce((sum, t) => sum + (t.amountCents || 0), 0);
    const unassignedExpenses = (state.expenses || []).filter((e) => !e.advanceId);
    const unassignedCents = unassignedExpenses.reduce((sum, e) => sum + (e.amountCents || 0), 0);
    const remainingOwedCents = (advancedByMeCents - reimbursedByCompanyCents) + unassignedCents;
    return {
      advancedByMeCents,
      reimbursedByCompanyCents,
      unassignedCents,
      unassignedCount: unassignedExpenses.length,
      remainingOwedCents,
      sources,
      reimbursements
    };
  },

  analyzeReopenImpact(adv, state) {
    if (!adv) return { allowed: false, reason: 'Avance introuvable.', closureTxs: [], resetPersonalAdvanceCents: 0 };
    if (adv.status !== 'regularisee' && adv.status !== 'archivee') {
      return { allowed: false, reason: 'Cette avance n’est pas clôturée.', closureTxs: [], resetPersonalAdvanceCents: 0 };
    }
    const pool = this.computePersonalPool(state);
    const owedFromThisAdv = adv.closedPersonalAdvanceCents || 0;
    if (owedFromThisAdv > 0 && pool.remainingOwedCents < owedFromThisAdv) {
      return {
        allowed: false,
        reason: `Réouverture bloquée : ${formatMAD(owedFromThisAdv - pool.remainingOwedCents)} sur les ${formatMAD(owedFromThisAdv)} reportés de cette avance ont déjà été remboursés ou compensés.`,
        closureTxs: [],
        resetPersonalAdvanceCents: 0
      };
    }
    let closureTxs = [];
    if (adv.lastClosureId) {
      closureTxs = state.transactions.filter((tx) => tx.closureId === adv.lastClosureId);
    } else if (adv.closedSurplusAction) {
      // Compatibilité anciennes clôtures (sans closureId)
      const closedDate = adv.closedAt || '';
      closureTxs = state.transactions.filter((tx) => {
        if (adv.closedSurplusAction === 'restitue') {
          return tx.advanceId === adv.id && tx.type === 'restitution' && tx.date === closedDate && (tx.notes || '').includes('clôture');
        }
        if (adv.closedSurplusAction === 'deduit') {
          return (
            (tx.advanceId === '__personal_pool__' && tx.type === 'remboursement_societe' && tx.date === closedDate && (tx.notes || '').includes(adv.reference)) ||
            (tx.advanceId === adv.id && tx.type === 'restitution' && tx.date === closedDate && (tx.notes || '').includes('Compensation'))
          );
        }
        return false;
      });
      if (closureTxs.length === 0) {
        return {
          allowed: false,
          reason: 'Réouverture bloquée : impossible d’identifier avec certitude les écritures financières de cette ancienne clôture.',
          closureTxs: [],
          resetPersonalAdvanceCents: 0
        };
      }
    }
    return { allowed: true, reason: '', closureTxs, resetPersonalAdvanceCents: owedFromThisAdv };
  },

  computeReportDataset(expenses, advance, state, options = {}) {
    const includeUnreceipted = options.includeUnreceipted !== undefined
      ? options.includeUnreceipted
      : (state.settings?.preferences?.includeSansJustificatifInPdf !== false);
    const hasRealAttachment = (expId) => (state.attachments || []).some((a) => a.expenseId === expId);
    const receiptFiltered = includeUnreceipted ? expenses : expenses.filter((e) => hasRealAttachment(e.id));
    const acceptedExpenses = receiptFiltered.filter((e) => e.adminStatus !== 'refusee');
    const refusedExpenses = receiptFiltered.filter((e) => e.adminStatus === 'refusee');
    const selectedAcceptedCents = acceptedExpenses.reduce((s, e) => s + (e.amountCents || 0), 0);
    const selectedRefusedCents = refusedExpenses.reduce((s, e) => s + (e.amountCents || 0), 0);
    const advSum = advance ? this.computeAdvanceSummary(advance.id, state) : null;
    const pool = this.computePersonalPool(state);
    return {
      acceptedExpenses,
      refusedExpenses,
      selectedAcceptedCents,
      selectedRefusedCents,
      advSum,
      pool,
      isFilteredSubset: receiptFiltered.length !== expenses.length || refusedExpenses.length > 0
    };
  },

  detectDuplicateExpense(candidate, expenses, excludeId = null) {
    return expenses.filter((e) =>
      e.id !== excludeId &&
      e.date === candidate.date &&
      e.amountCents === candidate.amountCents &&
      e.categoryId === candidate.categoryId &&
      (e.clientName || '').trim().toLowerCase() === (candidate.clientName || '').trim().toLowerCase()
    );
  },

  computeSmartAlerts(state) {
    const alerts = [];
    state.advances.forEach((adv) => {
      if (adv.status === 'regularisee' || adv.status === 'archivee') return;
      const s = this.computeAdvanceSummary(adv.id, state);
      if (!s) return;
      if (s.balanceCents < 0) {
        alerts.push({
          type: 'error',
          title: `Dépassement sur ${adv.reference}`,
          text: `Solde négatif de ${formatMAD(s.balanceCents)} à régulariser.`,
          action: () => navigate('advance-detail', { advanceId: adv.id })
        });
      } else if (s.totalReceivedCents > 0 && s.balanceCents / s.totalReceivedCents <= 0.2) {
        alerts.push({
          type: 'warning',
          title: `Avance presque épuisée (${adv.reference})`,
          text: `Il reste ${formatMAD(s.balanceCents)} sur ${formatMAD(s.totalReceivedCents)}.`,
          action: () => navigate('advance-detail', { advanceId: adv.id })
        });
      }
      if (adv.status === 'a_regulariser' || adv.status === 'releve_transmis') {
        alerts.push({
          type: 'info',
          title: `Régularisation en attente (${adv.reference})`,
          text: `Statut : ${ADVANCE_STATUS_LABELS[adv.status]} — Solde : ${formatMAD(s.balanceCents)}.`,
          action: () => navigate('advance-detail', { advanceId: adv.id })
        });
      }
    });

    const toJustify = state.expenses.filter((e) => isExpenseInOpenAdvance(e, state.advances) && !isExpenseJustified(e, state.attachments));
    if (toJustify.length > 0) {
      alerts.push({
        type: 'warning',
        title: `${toJustify.length} justificatif${toJustify.length > 1 ? 's' : ''} manquant${toJustify.length > 1 ? 's' : ''}`,
        text: `Montant total à justifier : ${formatMAD(toJustify.reduce((a, b) => a + b.amountCents, 0))}.`,
        action: () => navigate('receipts', { filter: 'a_justifier' })
      });
    }

    // Duplicate check across expenses
    const seen = new Map();
    let dupCount = 0;
    state.expenses.forEach((e) => {
      const k = `${e.date}|${e.amountCents}|${e.categoryId}|${(e.clientName || '').toLowerCase()}`;
      if (seen.has(k)) dupCount++;
      else seen.set(k, true);
    });
    if (dupCount > 0) {
      alerts.push({
        type: 'warning',
        title: `${dupCount} doublon${dupCount > 1 ? 's' : ''} potentiel${dupCount > 1 ? 's' : ''} détecté${dupCount > 1 ? 's' : ''}`,
        text: `Vérifiez vos dépenses ayant la même date, le même montant et la même catégorie.`,
        action: () => navigate('reports')
      });
    }

    // Backup reminder (considers both local backups and Google Drive sync)
    const lastLocalTs = (state.backupHistory && state.backupHistory[0] && state.backupHistory[0].createdAt)
      ? new Date(state.backupHistory[0].createdAt).getTime() : 0;
    const lastDriveRaw = state.settings && state.settings.drive && state.settings.drive.lastSyncAt;
    const lastDriveTs = lastDriveRaw ? new Date(lastDriveRaw).getTime() : 0;
    const latestBackupTs = Math.max(
      Number.isFinite(lastLocalTs) ? lastLocalTs : 0,
      Number.isFinite(lastDriveTs) ? lastDriveTs : 0
    );
    const reminderDays = state.settings.preferences.backupReminderDays || 7;
    if (state.advances.length > 0 || state.expenses.length > 0) {
      if (!latestBackupTs) {
        alerts.push({
          type: 'info',
          title: 'Aucune sauvegarde effectuée',
          text: 'Pensez à sauvegarder vos données sur Google Drive ou en local.',
          action: () => openBackupModal()
        });
      } else {
        const ageDays = (Date.now() - latestBackupTs) / 86400000;
        if (ageDays > reminderDays) {
          alerts.push({
            type: 'warning',
            title: 'Sauvegarde ancienne',
            text: `Dernière sauvegarde il y a ${Math.floor(ageDays)} jours.`,
            action: () => openBackupModal()
          });
        }
      }
    }
    return alerts;
  }
};

const ADVANCE_STATUS_LABELS = {
  recue: 'Avance reçue',
  en_cours: 'En cours',
  releve_transmis: 'Relevé transmis',
  a_regulariser: 'À régulariser',
  regularisee: 'Régularisée',
  archivee: 'Archivée'
};

function isExpenseJustified(e, attachments = []) {
  return Boolean(e && e.docStatus === 'justifiee' && (attachments || []).some((a) => a.expenseId === e.id));
}
function isExpenseInOpenAdvance(e, advances = []) {
  if (!e || !e.advanceId) return false;
  const adv = (advances || []).find((a) => a.id === e.advanceId);
  return Boolean(adv && adv.status !== 'regularisee' && adv.status !== 'archivee');
}

const DOC_STATUS_LABELS = {
  justifiee: 'Justifiée',
  a_justifier: 'Sans justificatif',
  enregistree: 'Sans justificatif',
  sans_justificatif: 'Sans justificatif'
};

const ADMIN_STATUS_LABELS = {
  en_attente: 'En attente',
  acceptee: 'Acceptée',
  refusee: 'Refusée'
};

/* =========================================================================
   5. SECURITY & ENCRYPTION (Section 17 & 18 — Web Crypto PBKDF2 + AES-GCM)
   ========================================================================= */
const RECOVERY_QUESTIONS = [
  'Quelle est votre ville de naissance ?',
  'Quel est le nom de votre première école ?',
  'Quel est le prénom de votre meilleur ami ?',
  'Quel est le modèle de votre premier téléphone ?',
  'Quel est le nom de votre rue d’enfance ?'
];

const SecurityEngine = {
  bufToHex(buf) {
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  },
  normalizeRecoveryAnswer(ans) {
    return String(ans || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  },
  async sha256Hex(input) {
    const data = new TextEncoder().encode(String(input || ''));
    const digest = await crypto.subtle.digest('SHA-256', data);
    return this.bufToHex(digest);
  },
  async sha256PinHex(pin) {
    return this.sha256Hex('BM_SPEND_PIN_2026_' + String(pin || ''));
  },
  async sha256RecoveryHex(ans) {
    return this.sha256Hex('BM_SPEND_REC_2026_' + this.normalizeRecoveryAnswer(ans));
  },
  hexToBuf(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    return bytes;
  },
  async encryptString(plainText, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
    return JSON.stringify({
      format: 'BMFRAIS_ENC_V1',
      salt: this.bufToHex(salt),
      iv: this.bufToHex(iv),
      data: this.bufToHex(cipher)
    });
  },
  async decryptString(encryptedJson, password) {
    const pkg = JSON.parse(encryptedJson);
    if (pkg.format !== 'BMFRAIS_ENC_V1') throw new Error('Format chiffré non reconnu.');
    const salt = this.hexToBuf(pkg.salt);
    const iv = this.hexToBuf(pkg.iv);
    const data = this.hexToBuf(pkg.data);
    const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(plain);
  }
};

