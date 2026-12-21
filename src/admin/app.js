// =========================================================================
// DIALSCENT BY AULY — SYSTEM ADMIN PORTAL
// =========================================================================

const sb = (window.supabase && window.DIALSCENT_SUPABASE_URL && window.DIALSCENT_SUPABASE_PUBLISHABLE_KEY)
  ? window.supabase.createClient(window.DIALSCENT_SUPABASE_URL, window.DIALSCENT_SUPABASE_PUBLISHABLE_KEY)
  : null;

const state = {
  adminProfile: null,
  currentScreen: 'login',
  profiles: [],
  appointments: [],
  services: [],
  therapists: [],
  absences: [],
  loyaltyCards: [],
  cardCodes: [],
  auditLogs: [],
  notifications: [],
  editingOwnerId: null,
  resetOwnerId: null,
  pendingDeleteProfile: null,
  sessionOwnerPasswords: new Map(),
  revealedOwnerIds: new Set()
};

const SCREEN_META = {
  overview: { title: 'System <span class="accent">Overview</span>', sub: 'Account provisioning &amp; platform health' },
  owners: { title: 'Owner <span class="accent">Accounts</span>', sub: 'Create and manage spa Owner logins' },
  clients: { title: 'Client <span class="accent">Accounts</span>', sub: 'Customer directory &amp; account lifecycle' },
  security: { title: 'Audit &amp; <span class="accent">Security</span>', sub: 'Admin password &amp; verification log' }
};

// =========================================================================
// HELPERS
// =========================================================================

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('adminToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 3200);
}

function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'
  });
}

function formatPhPhone(val) {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 4) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
}

function generateStrongPassword(len = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const nums = '23456789';
  const syms = '!@#$%^&*_-';
  const all = upper + lower + nums + syms;
  const pick = set => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(upper), pick(lower), pick(nums), pick(syms)];
  while (chars.length < len) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function fillGeneratedPassword(inputId) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  inp.value = generateStrongPassword(14);
  inp.type = 'text';
  showToast('Strong password generated — copy it before saving.');
}

function toggleInputVisibility(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const reveal = inp.type === 'password';
  inp.type = reveal ? 'text' : 'password';
  if (btn && btn.tagName === 'BUTTON' && btn.textContent.trim()) {
    btn.textContent = reveal ? 'Hide' : 'Show';
  }
}

function toggleSidebar() {
  const hidden = document.body.classList.toggle('sidebar-hidden');
  const openBtn = document.getElementById('sidebarOpenBtn');
  if (openBtn) openBtn.setAttribute('aria-expanded', String(!hidden));
}

// =========================================================================
// CLOUDFLARE TURNSTILE
// =========================================================================

const adminTurnstile = { id: null, token: '', retryTimer: null };

function ensureAdminTurnstile() {
  const sitekey = window.DIALSCENT_TURNSTILE_SITE_KEY;
  if (!sitekey || adminTurnstile.id !== null) return;
  const container = document.getElementById('cfTurnstileAdminLogin');
  if (!container) return;
  if (!window.turnstile || typeof window.turnstile.render !== 'function') {
    if (!adminTurnstile.retryTimer) {
      adminTurnstile.retryTimer = setTimeout(() => {
        adminTurnstile.retryTimer = null;
        ensureAdminTurnstile();
      }, 250);
    }
    return;
  }
  try {
    adminTurnstile.id = window.turnstile.render(container, {
      sitekey,
      action: 'admin_login',
      theme: 'light',
      size: 'flexible',
      callback: token => { adminTurnstile.token = token || ''; },
      'expired-callback': () => { adminTurnstile.token = ''; },
      'error-callback': () => { adminTurnstile.token = ''; }
    });
  } catch (err) {
    console.warn('Turnstile render skipped:', err);
  }
}

function resetAdminTurnstile() {
  adminTurnstile.token = '';
  if (adminTurnstile.id !== null && window.turnstile && typeof window.turnstile.reset === 'function') {
    try { window.turnstile.reset(adminTurnstile.id); } catch {}
  }
}

// =========================================================================
// NAVIGATION & AUTH
// =========================================================================

function switchScreen(screenId) {
  if (!state.adminProfile && screenId !== 'login') screenId = 'login';
  state.currentScreen = screenId;
  document.body.classList.toggle('login-mode', screenId === 'login');
  try { sessionStorage.setItem('ds_admin_last_screen', screenId); } catch {}
  if (screenId === 'login') ensureAdminTurnstile();

  document.querySelectorAll('.screen-view').forEach(el => {
    el.classList.toggle('active', el.id === `view-${screenId}`);
  });
  document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.screen === screenId);
  });

  const meta = SCREEN_META[screenId] || SCREEN_META.overview;
  const titleEl = document.getElementById('pageTitle');
  const subEl = document.getElementById('pageSubtitle');
  if (titleEl) titleEl.innerHTML = meta.title;
  if (subEl) subEl.innerHTML = meta.sub;
}

async function verifyAdminAndEnter(user, showWelcome = true) {
  const { data: profile, error } = await sb
    .from('profiles')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== 'admin') {
    await sb.auth.signOut();
    showToast('Access restricted: System Admin account required.');
    switchScreen('login');
    return false;
  }

  state.adminProfile = profile;
  const name = profile.full_name || 'System Admin';
  document.getElementById('sidebarAdminName').textContent = name;
  document.getElementById('sidebarAdminInitial').textContent = name.charAt(0).toUpperCase();
  document.getElementById('logoutSuccessBanner').classList.remove('show');

  await loadAdminData(false);

  const allowed = ['overview', 'owners', 'clients', 'security'];
  let saved = null;
  if (!showWelcome) {
    try { saved = sessionStorage.getItem('ds_admin_last_screen'); } catch {}
  }
  switchScreen(saved && allowed.includes(saved) ? saved : 'overview');
  if (showWelcome) showToast(`Welcome, ${name.split(/\s+/)[0]}!`);
  return true;
}

async function handleAdminSignIn(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase configuration missing.');
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const captchaToken = adminTurnstile.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureAdminTurnstile();
    return showToast('Please complete the security check first.');
  }

  const btn = document.getElementById('loginSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined
    });
    if (error) throw error;
    document.getElementById('loginPassword').value = '';
    await verifyAdminAndEnter(data.user, true);
  } catch (err) {
    showToast(err.message || 'Sign in failed.');
  } finally {
    resetAdminTurnstile();
    btn.disabled = false;
    btn.textContent = 'Log in';
  }
}

function openLogoutModal() {
  document.getElementById('logoutModal').classList.add('open');
}

function closeLogoutModal() {
  document.getElementById('logoutModal').classList.remove('open');
}

async function confirmAdminLogout() {
  closeLogoutModal();
  if (sb) await sb.auth.signOut();
  state.adminProfile = null;
  state.sessionOwnerPasswords.clear();
  state.revealedOwnerIds.clear();
  try { sessionStorage.setItem('ds_admin_last_screen', 'login'); } catch {}
  switchScreen('login');
  document.getElementById('logoutSuccessBanner').classList.add('show');
}

// =========================================================================
// DATA LOADING & RENDERING
// =========================================================================

async function loadAdminData(notify = false) {
  if (!sb) return;
  try {
    const [
      profRes, apptRes, svcRes, therRes, absRes, cardRes, codeRes, logRes, notifRes
    ] = await Promise.all([
      sb.from('profiles').select('*').order('created_at', { ascending: false }),
      sb.from('appointments').select('id, client_id, status, appointment_date'),
      sb.from('services').select('id, is_active'),
      sb.from('therapist_schedules').select('id, is_available'),
      sb.from('therapist_absences').select('id'),
      sb.from('loyalty_cards').select('id, client_id, card_status, stamp_count'),
      sb.from('card_codes').select('id, is_used'),
      sb.from('loyalty_transactions').select('*').order('created_at', { ascending: false }).limit(50),
      sb.from('notifications').select('id')
    ]);

    state.profiles = profRes.data || [];
    state.appointments = apptRes.data || [];
    state.services = svcRes.data || [];
    state.therapists = therRes.data || [];
    state.absences = absRes.data || [];
    state.loyaltyCards = cardRes.data || [];
    state.cardCodes = codeRes.data || [];
    state.auditLogs = logRes.data || [];
    state.notifications = notifRes.data || [];

    renderAll();
    if (notify) showToast('Live metrics refreshed.');
  } catch (err) {
    console.error('Admin load error:', err);
    showToast(err.message || 'Could not load admin data.');
  }
}

function renderAll() {
  renderOverview();
  renderOwnersTable();
  renderClientsTable();
  renderAuditTable();
}

function renderOverview() {
  const owners = state.profiles.filter(p => p.role === 'owner');
  const clients = state.profiles.filter(p => p.role === 'client');
  const pending = state.appointments.filter(a => a.status === 'pending').length;
  const confirmed = state.appointments.filter(a => a.status === 'confirmed').length;
  const activeSvcs = state.services.filter(s => s.is_active).length;
  const activeTher = state.therapists.filter(t => t.is_available).length;

  document.getElementById('kpiOwners').textContent = owners.length;
  document.getElementById('kpiClients').textContent = clients.length;
  document.getElementById('kpiBookings').textContent = state.appointments.length;
  document.getElementById('kpiBookingsMeta').textContent = `${pending} pending · ${confirmed} confirmed`;
  document.getElementById('kpiServices').textContent = activeSvcs;
  document.getElementById('kpiTherapistsMeta').textContent = `${activeTher} of ${state.therapists.length} therapists on duty`;

  const unusedCodes = state.cardCodes.filter(c => !c.is_used).length;
  const healthItems = [
    ['Profiles', state.profiles.length],
    ['Appointments', state.appointments.length],
    ['Services', state.services.length],
    ['Therapists', state.therapists.length],
    ['Absences', state.absences.length],
    ['Loyalty Cards', state.loyaltyCards.length],
    ['Unused Codes', unusedCodes],
    ['Audit Entries', state.auditLogs.length]
  ];
  document.getElementById('adminHealthGrid').innerHTML = healthItems.map(([label, val]) => `
    <div class="admin-health-item">
      <span class="admin-health-label">${escapeHtml(label)}</span>
      <span class="admin-health-val">${escapeHtml(val)}</span>
    </div>
  `).join('');
}

function toggleOwnerPwdReveal(profileId) {
  if (state.revealedOwnerIds.has(profileId)) {
    state.revealedOwnerIds.delete(profileId);
  } else {
    state.revealedOwnerIds.add(profileId);
    if (!state.sessionOwnerPasswords.has(profileId)) {
      showToast('Existing passwords are stored as one-way bcrypt hashes. Use Reset Password to set a new one.');
    }
  }
  renderOwnersTable();
}

function copyOwnerSessionPwd(profileId) {
  const pwd = state.sessionOwnerPasswords.get(profileId);
  if (!pwd) return;
  navigator.clipboard?.writeText(pwd);
  showToast('Password copied to clipboard.');
}

function renderOwnersTable() {
  const owners = state.profiles.filter(p => p.role === 'owner');
  const tbody = document.getElementById('ownersTableBody');
  if (!owners.length) {
    tbody.innerHTML = `
      <tr><td colspan="7">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No Owner accounts yet</div>
          <div class="dash-empty-sub">Click “+ Create Owner Account” to provision a spa Owner login.</div>
        </div>
      </td></tr>`;
    return;
  }

  const eyeSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOffSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-10-7-10-7a18.4 18.4 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  tbody.innerHTML = owners.map(o => {
    const isRevealed = state.revealedOwnerIds.has(o.id);
    const sessionPwd = state.sessionOwnerPasswords.get(o.id) || '';
    const pwdCell = isRevealed
      ? (sessionPwd
          ? `<div class="admin-pwd-cell">
               <code class="admin-pwd-plain">${escapeHtml(sessionPwd)}</code>
               <button type="button" class="admin-pwd-eye" onclick="copyOwnerSessionPwd('${o.id}')" title="Copy password" aria-label="Copy password">Copy</button>
               <button type="button" class="admin-pwd-eye" onclick="toggleOwnerPwdReveal('${o.id}')" title="Hide password" aria-label="Hide password">${eyeOffSvg}</button>
             </div>`
          : `<div class="admin-pwd-cell">
               <span class="pill pill-locked" title="Stored securely as a one-way bcrypt hash">Encrypted (bcrypt)</span>
               <button type="button" class="admin-pwd-eye" onclick="openResetPwdModal('${o.id}')" title="Set new password">Set new</button>
               <button type="button" class="admin-pwd-eye" onclick="toggleOwnerPwdReveal('${o.id}')" title="Hide" aria-label="Hide">${eyeOffSvg}</button>
             </div>`)
      : `<div class="admin-pwd-cell">
           <span class="admin-pwd-mask" aria-label="Password hidden">••••••••••</span>
           <button type="button" class="admin-pwd-eye" onclick="toggleOwnerPwdReveal('${o.id}')" title="Show password" aria-label="Show password">${eyeSvg}</button>
         </div>`;

    return `
      <tr>
        <td class="cell-main">${escapeHtml(o.full_name || '—')}</td>
        <td>${escapeHtml(o.email || '—')}</td>
        <td class="nowrap">${pwdCell}</td>
        <td class="nowrap">${escapeHtml(o.phone || '—')}</td>
        <td><span class="pill pill-sage">Owner</span></td>
        <td class="nowrap">${escapeHtml(formatDateShort(o.created_at))}</td>
        <td style="text-align:right;" class="nowrap">
          <div class="admin-row-actions">
            <button type="button" class="btn-secondary btn-sm" onclick="openOwnerModal('${o.id}')">Edit</button>
            <button type="button" class="btn-secondary btn-sm" onclick="openResetPwdModal('${o.id}')">Reset Password</button>
            <button type="button" class="btn-danger-soft btn-sm" onclick="openDeleteModal('${o.id}')">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderClientsTable() {
  const q = (document.getElementById('clientSearchInput')?.value || '').trim().toLowerCase();
  const clients = state.profiles
    .filter(p => p.role === 'client')
    .filter(p => {
      if (!q) return true;
      return (p.full_name || '').toLowerCase().includes(q)
        || (p.email || '').toLowerCase().includes(q)
        || (p.phone || '').toLowerCase().includes(q);
    });

  const tbody = document.getElementById('clientsTableBody');
  if (!clients.length) {
    tbody.innerHTML = `
      <tr><td colspan="7">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">${q ? 'No matching clients' : 'No client accounts yet'}</div>
          <div class="dash-empty-sub">${q ? 'Try a different name, email, or mobile number.' : 'Registered customers will appear here automatically.'}</div>
        </div>
      </td></tr>`;
    return;
  }

  const apptCounts = new Map();
  state.appointments.forEach(a => {
    if (a.client_id) apptCounts.set(a.client_id, (apptCounts.get(a.client_id) || 0) + 1);
  });
  const cardByClient = new Map();
  state.loyaltyCards.forEach(c => cardByClient.set(c.client_id, c));

  tbody.innerHTML = clients.map(c => {
    const visits = apptCounts.get(c.id) || 0;
    const card = cardByClient.get(c.id);
    const loyaltyLabel = !card || card.card_status === 'locked'
      ? 'Locked'
      : `${card.stamp_count || 0}/10 stamps`;
    const pillCls = !card || card.card_status === 'locked'
      ? 'pill-locked'
      : (card.stamp_count >= 10 ? 'pill-magenta' : 'pill-confirmed');

    return `
      <tr>
        <td class="cell-main">${escapeHtml(c.full_name || '—')}</td>
        <td>${escapeHtml(c.email || '—')}</td>
        <td class="nowrap">${escapeHtml(c.phone || '—')}</td>
        <td class="nowrap"><span class="visit-count-pill">${visits}</span></td>
        <td class="nowrap"><span class="pill ${pillCls}">${escapeHtml(loyaltyLabel)}</span></td>
        <td class="nowrap">${escapeHtml(formatDateShort(c.created_at))}</td>
        <td style="text-align:right;" class="nowrap">
          <button type="button" class="btn-danger-soft btn-sm" onclick="openDeleteModal('${c.id}')">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderAuditTable() {
  const tbody = document.getElementById('adminAuditBody');
  if (!state.auditLogs.length) {
    tbody.innerHTML = `
      <tr><td colspan="5">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No audit entries yet</div>
          <div class="dash-empty-sub">Loyalty unlocks, stamp credits, and reward redemptions are logged here.</div>
        </div>
      </td></tr>`;
    return;
  }

  const nameById = new Map(state.profiles.map(p => [p.id, p.full_name || p.email || 'Client']));
  tbody.innerHTML = state.auditLogs.map(log => `
    <tr>
      <td class="nowrap">${escapeHtml(formatDateTime(log.created_at))}</td>
      <td class="cell-main">${escapeHtml(nameById.get(log.client_id) || '—')}</td>
      <td><span class="pill pill-sage">${escapeHtml((log.action_type || '').replace(/_/g, ' '))}</span></td>
      <td class="nowrap">${escapeHtml(log.stamps_after ?? '—')}/10</td>
      <td>${escapeHtml(log.verified_by_name || '—')}</td>
    </tr>
  `).join('');
}

// =========================================================================
// OWNER ACCOUNT CRUD & ACCOUNT DELETION (RPCs)
// =========================================================================

function openOwnerModal(profileId = null) {
  state.editingOwnerId = profileId;
  const titleEl = document.getElementById('ownerModalTitle');
  const saveBtn = document.getElementById('ownerSaveBtn');
  const pwdLabel = document.getElementById('ownerPwdLabel');
  const pwdInp = document.getElementById('ownerPwdInput');
  const nameInp = document.getElementById('ownerNameInput');
  const emailInp = document.getElementById('ownerEmailInput');
  const phoneInp = document.getElementById('ownerPhoneInput');

  if (profileId) {
    const owner = state.profiles.find(p => p.id === profileId && p.role === 'owner');
    if (!owner) return;
    titleEl.textContent = 'Edit Owner Account';
    saveBtn.textContent = 'Save Changes';
    pwdLabel.textContent = 'New Password (optional — leave blank to keep current)';
    pwdInp.required = false;
    pwdInp.value = '';
    pwdInp.type = 'password';
    nameInp.value = owner.full_name || '';
    emailInp.value = owner.email || '';
    phoneInp.value = owner.phone || '';
  } else {
    titleEl.textContent = 'Create Owner Account';
    saveBtn.textContent = 'Create Owner';
    pwdLabel.textContent = 'Initial Password';
    pwdInp.required = true;
    pwdInp.value = '';
    pwdInp.type = 'password';
    nameInp.value = '';
    emailInp.value = '';
    phoneInp.value = '';
  }
  document.getElementById('ownerModal').classList.add('open');
}

function closeOwnerModal() {
  state.editingOwnerId = null;
  document.getElementById('ownerModal').classList.remove('open');
}

async function saveOwnerAccount(e) {
  e.preventDefault();
  if (!sb) return;
  const fullName = document.getElementById('ownerNameInput').value.trim();
  const email = document.getElementById('ownerEmailInput').value.trim();
  const phone = formatPhPhone(document.getElementById('ownerPhoneInput').value.trim()) || null;
  const password = document.getElementById('ownerPwdInput').value;

  if (!fullName || !email) return showToast('Name and email are required.');
  if (!state.editingOwnerId && password.length < 8) return showToast('Password must be at least 8 characters.');
  if (state.editingOwnerId && password && password.length < 8) return showToast('New password must be at least 8 characters.');

  const btn = document.getElementById('ownerSaveBtn');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    if (state.editingOwnerId) {
      const { error } = await sb.rpc('admin_update_owner', {
        p_profile_id: state.editingOwnerId,
        p_full_name: fullName,
        p_email: email,
        p_phone: phone,
        p_password: password || null
      });
      if (error) throw error;
      if (password) state.sessionOwnerPasswords.set(state.editingOwnerId, password);
      showToast(`Updated Owner account (${fullName}).`);
    } else {
      const { data, error } = await sb.rpc('admin_create_owner', {
        p_full_name: fullName,
        p_email: email,
        p_password: password,
        p_phone: phone
      });
      if (error) throw error;
      if (data?.profile_id) state.sessionOwnerPasswords.set(data.profile_id, password);
      showToast(`Created Owner account: ${email}`);
    }
    closeOwnerModal();
    await loadAdminData(false);
  } catch (err) {
    showToast(err.message || 'Could not save Owner account.');
  } finally {
    btn.disabled = false;
    btn.textContent = state.editingOwnerId ? 'Save Changes' : 'Create Owner';
  }
}

function openResetPwdModal(profileId) {
  const owner = state.profiles.find(p => p.id === profileId && p.role === 'owner');
  if (!owner) return;
  state.resetOwnerId = profileId;
  document.getElementById('resetPwdDesc').textContent = `Set a new login password for ${owner.full_name} (${owner.email}).`;
  const inp = document.getElementById('resetOwnerPwdInput');
  inp.value = '';
  inp.type = 'password';
  document.getElementById('resetPwdModal').classList.add('open');
}

function closeResetPwdModal() {
  state.resetOwnerId = null;
  document.getElementById('resetPwdModal').classList.remove('open');
}

async function submitResetOwnerPwd(e) {
  e.preventDefault();
  if (!sb || !state.resetOwnerId) return;
  const password = document.getElementById('resetOwnerPwdInput').value;
  if (password.length < 8) return showToast('Password must be at least 8 characters.');

  const btn = document.getElementById('resetOwnerPwdBtn');
  btn.disabled = true;
  btn.textContent = 'Updating...';
  try {
    const { error } = await sb.rpc('admin_reset_owner_password', {
      p_profile_id: state.resetOwnerId,
      p_password: password
    });
    if (error) throw error;
    state.sessionOwnerPasswords.set(state.resetOwnerId, password);
    closeResetPwdModal();
    renderOwnersTable();
    showToast('Owner password updated.');
  } catch (err) {
    showToast(err.message || 'Could not reset password.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Update Password';
  }
}

function openDeleteModal(profileId) {
  const target = state.profiles.find(p => p.id === profileId);
  if (!target) return;
  state.pendingDeleteProfile = target;
  document.getElementById('deleteModalTitle').textContent = `Delete ${target.role === 'owner' ? 'Owner' : 'Client'} account?`;
  document.getElementById('deleteModalDesc').textContent =
    `This permanently removes ${target.full_name} (${target.email}) from authentication and the database.`;
  document.getElementById('deleteModal').classList.add('open');
}

function closeDeleteModal() {
  state.pendingDeleteProfile = null;
  document.getElementById('deleteModal').classList.remove('open');
}

async function confirmDeleteAccount() {
  const target = state.pendingDeleteProfile;
  if (!sb || !target) return;
  const btn = document.getElementById('deleteConfirmBtn');
  btn.disabled = true;
  btn.textContent = 'Deleting...';
  try {
    const { error } = await sb.rpc('admin_delete_account', { p_profile_id: target.id });
    if (error) throw error;
    closeDeleteModal();
    await loadAdminData(false);
    showToast(`Deleted ${target.full_name}.`);
  } catch (err) {
    showToast(err.message || 'Could not delete account.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Delete';
  }
}

async function changeAdminPassword(e) {
  e.preventDefault();
  if (!sb) return;
  const p1 = document.getElementById('adminNewPwd').value;
  const p2 = document.getElementById('adminConfirmPwd').value;
  if (p1.length < 8) return showToast('Password must be at least 8 characters.');
  if (p1 !== p2) return showToast('Passwords do not match.');

  const btn = document.getElementById('adminPwdSaveBtn');
  btn.disabled = true;
  btn.textContent = 'Updating...';
  try {
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) throw error;
    document.getElementById('adminNewPwd').value = '';
    document.getElementById('adminConfirmPwd').value = '';
    showToast('Admin password updated successfully.');
  } catch (err) {
    showToast(err.message || 'Could not update password.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Update Password';
  }
}

// =========================================================================
// EVENT WIRING & BOOT
// =========================================================================

document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
  btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
});

function hideAdminBootSkeleton() {
  document.body.classList.remove('owner-booting');
  const el = document.getElementById('adminBootSkeleton');
  if (!el) return;
  el.classList.add('hidden');
  el.setAttribute('aria-busy', 'false');
  setTimeout(() => { el.style.display = 'none'; }, 220);
}

(async function boot() {
  const started = Date.now();
  try {
    const nowLabel = new Date().toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila'
    });
    const dateEl = document.getElementById('topbarDateText');
    if (dateEl) dateEl.textContent = nowLabel;
    if (!sb) {
      showToast('Supabase configuration missing.');
      return;
    }
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      const ok = await verifyAdminAndEnter(session.user, false);
      if (ok) return;
    }
    switchScreen('login');
  } finally {
    const wait = Math.max(0, 350 - (Date.now() - started));
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    hideAdminBootSkeleton();
  }
})();
