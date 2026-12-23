/* BM-SPEND v5.4 — Module: native-state.js (État global, navigation, notifications locales, biométrie, FLAG_SECURE & bottom sheets) */
/* =========================================================================
   8. APP STATE & NAVIGATION
   ========================================================================= */
const state = {
  route: 'home',
  routeParams: {},
  advances: [],
  expenses: [],
  transactions: [],
  attachments: [],
  clients: [],
  locations: [],
  categories: [],
  settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  auditLogs: [],
  drafts: [],
  trash: [],
  backupHistory: [],
  locked: false,
  pinInput: '',
  lastActivity: Date.now()
};


/* =========================================================================
   BM-SPEND v5.4 — Native Helpers (Haptics, Biometric, FLAG_SECURE, Sheets)
   ========================================================================= */

const NOTIF_ID_DRIVE = 1001;
const NOTIF_ID_TRASH = 1002;

async function syncLocalNotifications() {
  if (!isNativeCap()) return;
  const ln = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  if (!ln) return;
  const enabled = state?.settings?.preferences?.localNotifications !== false;
  try {
    await ln.cancel({ notifications: [{ id: NOTIF_ID_DRIVE }, { id: NOTIF_ID_TRASH }] });
  } catch (_) {}
  if (!enabled) return;

  try {
    const perm = await ln.checkPermissions();
    if (perm && perm.display !== 'granted') return;
    const list = [];

    // 1. Rappel discret si une sauvegarde Google Drive est en attente
    const cfg = getDriveConfig();
    if (cfg.pendingSync && isDriveConnected(cfg)) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(9, 30, 0, 0);
      list.push({
        id: NOTIF_ID_DRIVE,
        title: 'BM-Spend — Sauvegarde en attente',
        body: 'Vos dernières dépenses ne sont pas encore envoyées sur Google Drive.',
        smallIcon: 'ic_stat_bmspend',
        iconColor: '#34D399',
        schedule: { at: tomorrow }
      });
    }

    // 2. Alerte groupée J-2 avant le vidage automatique de la Corbeille (15 jours)
    const retDays = state?.settings?.preferences?.trashRetentionDays || 15;
    const trashItems = (state?.trash || []).filter((t) => t && t.deletedAt);
    if (trashItems.length > 0) {
      const oldestMs = Math.min(...trashItems.map((t) => new Date(t.deletedAt).getTime()).filter((x) => !isNaN(x)));
      if (isFinite(oldestMs)) {
        const alertMs = oldestMs + Math.max(1, retDays - 2) * 86400000;
        const when = new Date(Math.max(alertMs, Date.now() + 60000));
        when.setHours(10, 0, 0, 0);
        list.push({
          id: NOTIF_ID_TRASH,
          title: 'BM-Spend — Corbeille',
          body: `${trashItems.length} élément(s) sera supprimé définitivement dans 2 jours.`,
          smallIcon: 'ic_stat_bmspend',
          iconColor: '#34D399',
          schedule: { at: when }
        });
      }
    }

    if (list.length > 0) await ln.schedule({ notifications: list });
  } catch (_) {}
}

async function requestLocalNotificationsPermission() {
  if (!isNativeCap()) return true;
  const ln = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  if (!ln) return false;
  try {
    const res = await ln.requestPermissions();
    return !!(res && res.display === 'granted');
  } catch (_) {
    return false;
  }
}

function isNativeCap() {
  return !!(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

function triggerHaptic(kind = 'light') {
  try {
    if (state?.settings?.security?.hapticsEnabled === false) return;
    if (!isNativeCap()) return;
    const h = window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (!h) return;
    if (kind === 'light') h.impact({ style: 'LIGHT' }).catch(() => {});
    else if (kind === 'medium') h.impact({ style: 'MEDIUM' }).catch(() => {});
    else if (kind === 'success') h.notification({ type: 'SUCCESS' }).catch(() => {});
    else if (kind === 'error') h.notification({ type: 'ERROR' }).catch(() => {});
  } catch (_) {}
}

function applySecureScreenFlag(enable) {
  try {
    if (isNativeCap() && window.BMSpendSecure && typeof window.BMSpendSecure.setSecureScreen === 'function') {
      window.BMSpendSecure.setSecureScreen(!!enable);
    }
  } catch (_) {}
}

function applySystemBarsTheme(bgHex, isLight) {
  try {
    if (isNativeCap() && window.BMSpendSecure && typeof window.BMSpendSecure.setSystemBarsTheme === 'function') {
      window.BMSpendSecure.setSystemBarsTheme(bgHex, !!isLight);
    }
  } catch (_) {}
}

async function tryBiometricUnlock() {
  const sec = state?.settings?.security || {};
  if (!sec.pinEnabled || !sec.biometricEnabled || !isNativeCap()) return false;
  try {
    const bio = window.Capacitor.Plugins && window.Capacitor.Plugins.NativeBiometric;
    if (!bio) return false;
    const avail = await bio.isAvailable();
    if (!avail || !avail.isAvailable) return false;
    await bio.verifyIdentity({
      reason: 'Déverrouiller BM-Spend',
      title: 'BM-Spend',
      subtitle: 'Authentification biométrique',
      negativeButtonText: 'Utiliser le PIN'
    });
    triggerHaptic('success');
    state.locked = false;
    state.pinInput = '';
    render();
    return true;
  } catch (_) {
    return false;
  }
}

function openBottomSheet({ title, items, activeValue = null, onSelect }) {
  triggerHaptic('light');
  const existing = document.getElementById('bm-bs-root');
  if (existing) existing.remove();
  const root = document.createElement('div');
  root.id = 'bm-bs-root';
  root.className = 'bs-backdrop';
  root.innerHTML = `
    <div class="bs-sheet" role="dialog" aria-label="${esc(title)}">
      <div class="bs-handle" aria-hidden="true"></div>
      <h3 class="bs-title">${esc(title)}</h3>
      ${items.map((it, idx) => `
        <button type="button" class="bs-item ${activeValue !== null && it.value === activeValue ? 'active' : ''}" data-bs-idx="${idx}" style="${activeValue !== null && it.value === activeValue ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
          <span class="set-ico ${it.icoCls || 'set-ico-em'}">${icon(it.icon || 'Plus', 19)}</span>
          <span style="flex:1;text-align:left;">${esc(it.label)}</span>
          ${activeValue !== null && it.value === activeValue ? `<span style="color:var(--accent);font-weight:700;">✓</span>` : ''}
        </button>
      `).join('')}
      <button type="button" class="btn btn-secondary btn-block" id="bs-close" style="margin-top:6px;">Fermer</button>
    </div>
  `;
  document.body.appendChild(root);
  const sheet = root.querySelector('.bs-sheet');
  const closeBs = () => root.remove();
  root.addEventListener('click', (e) => { if (e.target === root) closeBs(); });
  document.getElementById('bs-close').onclick = closeBs;
  root.querySelectorAll('[data-bs-idx]').forEach((btn) => {
    btn.onclick = () => {
      const it = items[Number(btn.getAttribute('data-bs-idx'))];
      closeBs();
      if (it && typeof it.onSelect === 'function') it.onSelect(it);
      else if (typeof onSelect === 'function' && it) onSelect(it.value, it);
    };
  });
  let startY = 0;
  let deltaY = 0;
  let dragging = false;
  sheet.addEventListener('touchstart', (e) => {
    if (sheet.scrollTop > 0) return;
    startY = e.touches[0].clientY;
    deltaY = 0;
    dragging = true;
    sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    deltaY = Math.max(0, e.touches[0].clientY - startY);
    sheet.style.transform = `translateY(${deltaY}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = 'transform .2s ease';
    if (deltaY > 85) {
      sheet.style.transform = 'translateY(100%)';
      setTimeout(closeBs, 180);
    } else {
      sheet.style.transform = 'translateY(0)';
    }
  }, { passive: true });
}

function openQuickExpenseSheet() {
  openBottomSheet({
    title: 'Nouvelle dépense',
    items: [
      { value: 'camera', icon: 'Camera', icoCls: 'set-ico-em', label: 'Prendre une photo / justificatif', onSelect: () => openExpenseModal(null) },
      { value: 'manual', icon: 'Plus', icoCls: 'set-ico-am', label: 'Saisie manuelle rapide', onSelect: () => openExpenseModal(null) },
      { value: 'advance', icon: 'Wallet', icoCls: 'set-ico-bl', label: 'Nouvelle avance de mission', onSelect: () => openAdvanceModal(null) }
    ]
  });
}

function openPeriodFilterSheet(currentPeriod, onPick) {
  openBottomSheet({
    title: 'Filtrer la période',
    activeValue: currentPeriod,
    items: [
      { value: 'all', icon: 'Calendar', icoCls: 'set-ico-bl', label: 'Toutes les périodes' },
      { value: 'today', icon: 'Calendar', icoCls: 'set-ico-em', label: 'Aujourd’hui' },
      { value: 'month', icon: 'Calendar', icoCls: 'set-ico-am', label: 'Ce mois' },
      { value: 'year', icon: 'Calendar', icoCls: 'set-ico-bl', label: 'Cette année' }
    ],
    onSelect: (val) => { if (typeof onPick === 'function') onPick(val); }
  });
}

function openCategoryPickerSheet(currentCatId, onPick) {
  openBottomSheet({
    title: 'Choisir une catégorie',
    activeValue: currentCatId,
    items: state.categories.map((c) => ({
      value: c.id,
      icon: c.icon || 'Ellipsis',
      icoCls: 'set-ico-em',
      label: c.name
    })),
    onSelect: (val) => { if (typeof onPick === 'function') onPick(val); }
  });
}

function applyTheme() {
  const pref = state.settings.preferences.theme || 'dark';
  let effective = pref;
  if (pref === 'auto') {
    effective = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', effective);
  const bgHex = effective === 'light' ? '#F3F5F8' : '#101214';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bgHex);
  const isLight = effective === 'light';
  const cap = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;
  if (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.StatusBar) {
    cap.Plugins.StatusBar.setBackgroundColor({ color: bgHex }).catch(() => {});
    cap.Plugins.StatusBar.setStyle({ style: isLight ? 'LIGHT' : 'DARK' }).catch(() => {});
  }
  applySystemBarsTheme(bgHex, isLight);
}

async function loadState() {
  await BMDB.open();
  await BMDB.seedIfEmpty();
  const [
    advances, expenses, transactions, attachments,
    clients, locations, categories, settingsList,
    auditLogs, drafts, trash, backupHistory
  ] = await Promise.all(STORES.map((s) => BMDB.getAll(s)));

  state.advances = advances.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  state.expenses = expenses.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const curSchema = settingsList[0]?.schemaVersion || 1;
  if (curSchema < SCHEMA_VERSION) {
    try {
      const preSnap = {
        id: `pre_mig_v${curSchema}_${Date.now()}`,
        createdAt: nowIso(),
        schemaVersion: curSchema,
        data: { advances, expenses, transactions, attachments, settings: settingsList }
      };
      await BMDB.put('safetySnapshots', preSnap);
      const toUpdate = [];
      state.expenses.forEach((ex) => {
        const hasAtt = attachments.some((a) => a.expenseId === ex.id);
        if (!hasAtt && ex.docStatus === 'sans_justificatif') {
          ex.docStatus = 'a_justifier';
          ex.markedNoReceipt = true;
          toUpdate.push(ex);
        } else if (!hasAtt && ex.docStatus === 'a_justifier' && ex.markedNoReceipt !== true) {
          ex.docStatus = 'enregistree';
          ex.markedNoReceipt = false;
          toUpdate.push(ex);
        }
      });
      const nextSettings = { ...(settingsList[0] || DEFAULT_SETTINGS), schemaVersion: SCHEMA_VERSION, updatedAt: nowIso() };
      await BMDB.atomic(['expenses', 'settings', 'auditLogs'], (s) => {
        toUpdate.forEach((ex) => s.expenses.put(ex));
        s.settings.put(nextSettings);
        s.auditLogs.put({
          id: uid('log'), entityType: 'system', entityId: 'migration', action: 'migration_v2',
          details: `Migration contrôlée v${curSchema} -> v${SCHEMA_VERSION} (${toUpdate.length} dépense(s) normalisée(s))`,
          createdAt: nowIso(), updatedAt: nowIso()
        });
      });
      settingsList[0] = nextSettings;
    } catch (migErr) {
      console.error('Migration error:', migErr);
      toast('Erreur lors de la migration des données : sauvegarde pré-migration conservée.', 'err');
    }
  }
  state.transactions = transactions.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  state.attachments = attachments;
  state.clients = clients.sort((a, b) => a.name.localeCompare(b.name));
  state.locations = locations;
  state.categories = categories.sort((a, b) => (a.order || 99) - (b.order || 99));
  state.settings = settingsList[0] || JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  state.auditLogs = auditLogs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  state.drafts = drafts;
  state.trash = trash.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  state.backupHistory = backupHistory.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  // Migration v5.4 : aligner la rétention Corbeille à 15 jours
  if (state.settings && state.settings.preferences && state.settings.preferences.trashRetentionDays !== 15) {
    state.settings.preferences.trashRetentionDays = 15;
    try { await BMDB.put('settings', state.settings); } catch (_) {}
  }
  // Purge expired trash (> trashRetentionDays)
  const retMs = 15 * 86400000;
  const expired = state.trash.filter((t) => Date.now() - new Date(t.deletedAt).getTime() > retMs);
  if (expired.length > 0) {
    await BMDB.atomic(['trash'], (s) => expired.forEach((t) => s.trash.delete(t.id)));
    state.trash = state.trash.filter((t) => !expired.some((e) => e.id === t.id));
  }

  applyTheme();
}

let pendingSwipeAnim = '';
function navigate(route, params = {}, swipeDir = '') {
  pendingSwipeAnim = swipeDir;
  state.route = route;
  state.routeParams = params;
  window.scrollTo({ top: 0, behavior: 'instant' });
  render();
}

const SWIPE_TABS = ['home', 'advances', 'reports', 'settings'];
let swipeBound = false;
function initSwipeNavigation() {
  if (swipeBound) return;
  swipeBound = true;
  const appEl = document.getElementById('app');
  if (!appEl) return;
  let sx = 0, sy = 0, st = 0, tracking = false;

  const hasHorizontalScroll = (el) => {
    let cur = el;
    while (cur && cur !== appEl) {
      if (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA' || cur.tagName === 'SELECT' || cur.tagName === 'CANVAS') return true;
      if (cur.scrollWidth > cur.clientWidth + 4) {
        const ov = getComputedStyle(cur).overflowX;
        if (ov === 'auto' || ov === 'scroll') return true;
      }
      cur = cur.parentElement;
    }
    return false;
  };

  appEl.addEventListener('touchstart', (e) => {
    tracking = false;
    if (state.locked || e.touches.length !== 1) return;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && modalRoot.children.length > 0) return;
    if (!SWIPE_TABS.includes(state.route)) return;
    if (hasHorizontalScroll(e.target)) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = Date.now();
    tracking = true;
  }, { passive: true });

  appEl.addEventListener('touchend', (e) => {
    if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    const dt = Date.now() - st;
    if (Math.abs(dx) < 62 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (dt > 650 && Math.abs(dx) < 95) return;
    const idx = SWIPE_TABS.indexOf(state.route);
    if (idx === -1) return;
    if (dx < 0 && idx < SWIPE_TABS.length - 1) {
      navigate(SWIPE_TABS[idx + 1], {}, 'next');
    } else if (dx > 0 && idx > 0) {
      navigate(SWIPE_TABS[idx - 1], {}, 'prev');
    }
  }, { passive: true });
}

function getCategory(id) {
  return state.categories.find((c) => c.id === id) || { id: 'cat_autres', name: 'Autres', icon: 'Ellipsis', pdfColumn: 'autres' };
}

function generateAdvanceRef() {
  const yr = new Date().getFullYear();
  const existing = state.advances.filter((a) => (a.reference || '').startsWith(`BA-${yr}-`));
  let maxNum = existing.length;
  existing.forEach((a) => {
    const m = a.reference.match(/BA-\d{4}-(\d+)/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  return `BA-${yr}-${String(maxNum + 1).padStart(3, '0')}`;
}

