// DialScent by Auly — Production Owner Portal
// Live Supabase Integration (2-Role SRS Schema: Client & Owner)

const sb = (window.supabase && window.DIALSCENT_SUPABASE_URL && window.DIALSCENT_SUPABASE_PUBLISHABLE_KEY)
  ? window.supabase.createClient(window.DIALSCENT_SUPABASE_URL, window.DIALSCENT_SUPABASE_PUBLISHABLE_KEY)
  : null;

function getManilaNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const map = {};
  parts.forEach(p => { map[p.type] = p.value; });
  return {
    year: Number(map.year),
    month: Number(map.month), // 1..12
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    isoDate: `${map.year}-${map.month}-${map.day}`
  };
}

const initNow = getManilaNow();

const ALL_TIME_SLOTS = [
  '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM',
  '3:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM'
];

const SCREEN_META = {
  login: { title: 'Welcome <span class="accent">back</span>', subtitle: 'Sign in to manage DialScent by Auly.', ctaLabel: 'Log in' },
  dashboard: { title: '', subtitle: 'Breathe in the calm today.', ctaLabel: '+ Issue Card Code' },
  appointments: { title: 'Appointments', subtitle: 'Manage daily bookings, therapist assignments, and stamps.', ctaLabel: '+ New Booking' },
  services: { title: 'Services &amp; <span class="accent">Schedules</span>', subtitle: 'Manage official spa treatments, rates, and therapist hours.', ctaLabel: '+ Add Service' },
  loyalty: { title: 'Loyalty &amp; <span class="accent">Card Codes</span>', subtitle: 'Create card codes, credit stamps, and redeem rewards.', ctaLabel: '+ New Card Code' },
  reports: { title: 'Clients &amp; <span class="accent">Reports</span>', subtitle: 'Visit history, popular services, and repeat guests.', ctaLabel: 'Export CSV' },
  settings: { title: 'Spa Settings', subtitle: 'Update spa hours, address, contact info, and password.', ctaLabel: '' }
};

const state = {
  currentScreen: 'login',
  ownerProfile: null,
  apptStatusFilter: 'all',
  selectedDate: initNow.isoDate,
  calYear: initNow.year,
  calMonth: initNow.month - 1, // 0..11
  selectedApptId: null,
  serviceCategoryFilter: 'Massage Menu',
  editingServiceId: null,
  deletingServiceId: null,
  editingTherapistId: null,
  deletingTherapistId: null,
  absenceTherapistId: null,
  deletingCardCode: null,
  selectedLoyaltyClientId: null,
  profiles: [],
  loyaltyCards: [],
  appointments: [],
  services: [],
  therapists: [],
  therapistAbsences: [],
  cardCodes: [],
  auditLog: [],
  alerts: [],
  notifFilter: 'all',
  settings: null,
  realtimeChannel: null
};

// =========================================================================
// HELPERS
// =========================================================================

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPhPhoneValue(raw) {
  const d = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 4) return d;
  if (d.length <= 7) return `${d.slice(0, 4)} ${d.slice(4)}`;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}

function formatPhoneInput(el) {
  if (!el) return;
  el.value = formatPhPhoneValue(el.value);
}

function formatPhp(num) {
  return '₱' + Number(num || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function pgToTime(t) {
  if (!t) return '';
  const [hhStr, mmStr] = String(t).split(':');
  let h = Number(hhStr);
  const m = mmStr || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function timeToPg(label) {
  const m = String(label || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return '14:00:00';
  let h = Number(m[1]);
  const min = m[2];
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${min}:00`;
}

function buildShiftLabel(startHHMM, endHHMM) {
  return `${pgToTime(startHHMM + ':00')} – ${pgToTime(endHHMM + ':00')}`;
}

function formatPrettyDate(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatShortDate(ts) {
  if (!ts) return '—';
  const [y, m, d] = String(ts).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestamp(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  });
}

function getGreetingPrefix() {
  const hr = getManilaNow().hour;
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

function iconSvg(name) {
  if (name === 'leaf') return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';
  if (name === 'droplet') return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>';
  return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1-1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>';
}

function showToast(msg) {
  const el = document.getElementById('toastEl');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function pillClass(status) {
  if (status === 'pending') return 'pill-pending';
  if (status === 'confirmed') return 'pill-confirmed';
  if (status === 'completed') return 'pill-completed';
  return 'pill-canceled';
}

// =========================================================================
// AUTH & NAVIGATION
// =========================================================================

function toggleSidebar() {
  const collapsed = document.body.classList.toggle('sidebar-hidden');
  const hideBtn = document.getElementById('sidebarHideBtn');
  const openBtn = document.getElementById('sidebarOpenBtn');
  if (hideBtn) hideBtn.setAttribute('aria-expanded', String(!collapsed));
  if (openBtn) openBtn.setAttribute('aria-expanded', String(!collapsed));
}

function toggleLoginPassword() {
  const inp = document.getElementById('loginPassword');
  if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
}

function switchScreen(screenId) {
  if (!state.ownerProfile && screenId !== 'login') {
    screenId = 'login';
  }
  state.currentScreen = screenId;
  document.body.classList.toggle('login-mode', screenId === 'login');
  try { sessionStorage.setItem('ds_owner_last_screen', screenId); } catch {}
  if (screenId === 'login') ensureOwnerTurnstile();

  document.querySelectorAll('.screen-view').forEach(el => {
    el.classList.toggle('active', el.id === `view-${screenId}`);
  });
  document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.screen === screenId);
  });

  const meta = SCREEN_META[screenId] || SCREEN_META.dashboard;
  const titleEl = document.getElementById('pageTitle');
  if (titleEl) {
    if (screenId === 'dashboard') {
      const name = (state.ownerProfile?.full_name || 'Owner').split(/\s+/)[0];
      titleEl.innerHTML = `${getGreetingPrefix()}, <span class="accent">${escapeHtml(name)}</span>`;
    } else {
      titleEl.innerHTML = meta.title;
    }
  }
  document.getElementById('pageSubtitle').textContent = meta.subtitle;
  const cta = document.getElementById('topPrimaryCta');
  if (cta) {
    cta.textContent = meta.ctaLabel;
    cta.style.display = meta.ctaLabel ? 'inline-flex' : 'none';
  }
  document.getElementById('topbarDateText').textContent = formatPrettyDate(getManilaNow().isoDate);
}

function handleTopCta() {
  if (state.currentScreen === 'dashboard' || state.currentScreen === 'loyalty') {
    generateNewCardCode(state.currentScreen === 'dashboard');
  } else if (state.currentScreen === 'appointments') {
    openBookingModal();
  } else if (state.currentScreen === 'services') {
    openServiceModal();
  } else if (state.currentScreen === 'reports') {
    exportReportsCsv();
  }
}

async function verifyOwnerProfileAndEnter(user, showWelcome = true) {
  const { data: profile, error } = await sb
    .from('profiles')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== 'owner') {
    await sb.auth.signOut();
    showToast('Access restricted: Owner account required.');
    switchScreen('login');
    return false;
  }

  state.ownerProfile = profile;
  const name = profile.full_name || 'Owner';
  document.getElementById('sidebarOwnerName').textContent = name;
  document.getElementById('ownerAvatarInitial').textContent = name.charAt(0).toUpperCase();
  document.getElementById('logoutSuccessBanner').classList.remove('show');

  await loadAllFromSupabase();
  subscribeOwnerRealtime();
  const allowedScreens = ['dashboard', 'appointments', 'services', 'loyalty', 'reports', 'settings'];
  let savedScreen = null;
  if (!showWelcome) {
    try { savedScreen = sessionStorage.getItem('ds_owner_last_screen'); } catch {}
  }
  switchScreen(savedScreen && allowedScreens.includes(savedScreen) ? savedScreen : 'dashboard');
  if (showWelcome) showToast(`Welcome back, ${name.split(/\s+/)[0]}!`);
  return true;
}

// =========================================================================
// CLOUDFLARE TURNSTILE (OWNER PORTAL EXPLICIT RENDER)
// =========================================================================
const ownerTurnstile = { id: null, token: '', retryTimer: null };

function ensureOwnerTurnstile() {
  const sitekey = window.DIALSCENT_TURNSTILE_SITE_KEY;
  if (!sitekey || ownerTurnstile.id !== null) return;
  const container = document.getElementById('cfTurnstileOwnerLogin');
  if (!container) return;
  if (!window.turnstile || typeof window.turnstile.render !== 'function') {
    if (!ownerTurnstile.retryTimer) {
      ownerTurnstile.retryTimer = setTimeout(() => {
        ownerTurnstile.retryTimer = null;
        ensureOwnerTurnstile();
      }, 250);
    }
    return;
  }
  try {
    ownerTurnstile.id = window.turnstile.render(container, {
      sitekey,
      action: 'owner_login',
      theme: 'light',
      size: 'flexible',
      callback: token => { ownerTurnstile.token = token || ''; },
      'expired-callback': () => { ownerTurnstile.token = ''; },
      'error-callback': () => { ownerTurnstile.token = ''; }
    });
  } catch (err) {
    console.warn('Turnstile render skipped:', err);
  }
}

function resetOwnerTurnstile() {
  ownerTurnstile.token = '';
  if (ownerTurnstile.id !== null && window.turnstile && typeof window.turnstile.reset === 'function') {
    try { window.turnstile.reset(ownerTurnstile.id); } catch {}
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase configuration missing.');
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const captchaToken = ownerTurnstile.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureOwnerTurnstile();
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
    await verifyOwnerProfileAndEnter(data.user, true);
  } catch (err) {
    showToast(err.message || 'Sign in failed.');
  } finally {
    resetOwnerTurnstile();
    btn.disabled = false;
    btn.textContent = 'Log in';
  }
}

async function handleForgotPassword() {
  if (!sb) return;
  const email = document.getElementById('loginEmail').value.trim();
  if (!email) return showToast('Enter your Owner email first.');
  const captchaToken = ownerTurnstile.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureOwnerTurnstile();
    return showToast('Please complete the security check above first.');
  }
  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin.startsWith('http')
        ? `${window.location.origin}${window.location.pathname}`
        : undefined,
      ...(captchaToken ? { captchaToken } : {})
    });
    if (error) return showToast(error.message);
    showToast('Password reset link sent to your email.');
  } finally {
    resetOwnerTurnstile();
  }
}

async function changeOwnerPassword(e) {
  e.preventDefault();
  const p1 = document.getElementById('ownerNewPwd').value;
  const p2 = document.getElementById('ownerConfirmPwd').value;
  if (p1.length < 8) return showToast('Password must be at least 8 characters.');
  if (p1 !== p2) return showToast('Passwords do not match.');

  const btn = document.getElementById('ownerSavePwdBtn');
  btn.disabled = true;
  btn.textContent = 'Updating...';
  try {
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) throw error;
    document.getElementById('ownerNewPwd').value = '';
    document.getElementById('ownerConfirmPwd').value = '';
    showToast('Owner password updated successfully.');
  } catch (err) {
    showToast(err.message || 'Could not update password.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Update Password';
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
  if (state.realtimeChannel && sb) {
    sb.removeChannel(state.realtimeChannel);
    state.realtimeChannel = null;
  }
  if (sb) await sb.auth.signOut();
  state.ownerProfile = null;
  try { sessionStorage.setItem('ds_owner_last_screen', 'login'); } catch {}
  switchScreen('login');
  document.getElementById('logoutSuccessBanner').classList.add('show');
}

// =========================================================================
// SUPABASE DATA LOADING & REALTIME
// =========================================================================

async function loadAllFromSupabase() {
  const [
    profRes, svcRes, therRes, absRes, apptRes, cardRes, codeRes, txRes, notifRes, setRes
  ] = await Promise.all([
    sb.from('profiles').select('*').order('full_name'),
    sb.from('services').select('*').order('category').order('name'),
    sb.from('therapist_schedules').select('id, therapist_name, shift_label, work_start, work_end, is_available').order('therapist_name'),
    sb.from('therapist_absences').select('id, therapist_id, absent_date, reason').gte('absent_date', getManilaNow().isoDate).order('absent_date'),
    sb.from('appointments').select('*').order('appointment_date', { ascending: true }).order('start_time', { ascending: true }),
    sb.from('loyalty_cards').select('*'),
    sb.from('card_codes').select('*').order('issued_at', { ascending: false }),
    sb.from('loyalty_transactions').select('*').order('created_at', { ascending: false }),
    sb.from('notifications').select('*').eq('user_id', state.ownerProfile.id).order('created_at', { ascending: false }).limit(20),
    sb.from('spa_settings').select('*').eq('id', 1).maybeSingle()
  ]);

  const firstErr = [profRes, svcRes, therRes, absRes, apptRes, cardRes, codeRes, txRes, notifRes, setRes].find(r => r.error)?.error;
  if (firstErr) {
    console.error('Load error:', firstErr);
    showToast('Error loading data: ' + firstErr.message);
    return false;
  }

  state.profiles = profRes.data || [];
  const profileById = new Map(state.profiles.map(p => [p.id, p]));

  state.loyaltyCards = (cardRes.data || []).map(lc => ({
    ...lc,
    client_name: profileById.get(lc.client_id)?.full_name || 'Client'
  }));
  const cardByClientId = new Map(state.loyaltyCards.map(lc => [lc.client_id, lc]));

  state.services = (svcRes.data || []).map(s => ({
    id: s.id,
    code: s.code,
    name: s.name,
    category: s.category,
    rateText: s.rate_text,
    durationMins: s.duration_mins,
    pricePhp: Number(s.price_php || 0),
    active: s.is_active,
    tint: s.tint || 'tint-sage',
    icon: s.icon || 'leaf'
  }));

  state.therapists = (therRes.data || []).map(t => ({
    id: t.id,
    name: t.therapist_name,
    shiftLabel: t.shift_label,
    workStart: String(t.work_start || '10:00:00').slice(0, 5),
    workEnd: String(t.work_end || '22:00:00').slice(0, 5),
    available: Boolean(t.is_available)
  }));

  state.therapistAbsences = absRes.data || [];

  state.appointments = (apptRes.data || []).map(a => {
    const card = a.client_id ? cardByClientId.get(a.client_id) : null;
    return {
      id: a.id,
      bookingCode: a.booking_code,
      groupCode: a.group_code || null,
      clientId: a.client_id,
      accountName: a.client_id ? (profileById.get(a.client_id)?.full_name || null) : null,
      client: a.client_name,
      phone: a.client_phone || '—',
      serviceId: a.service_id,
      service: a.service_name,
      duration: a.duration_label || '1 hr',
      pricePhp: Number(a.price_php || 0),
      therapistId: a.therapist_id || null,
      therapist: a.therapist_name || 'Assigned at Spa',
      date: a.appointment_date,
      startTimeHHMM: String(a.start_time || '').slice(0, 5),
      time: pgToTime(a.start_time),
      status: a.status,
      stamped: Boolean(a.stamp_credited),
      clientStamps: card ? `${card.stamp_count}/10` : '—'
    };
  });

  state.cardCodes = (codeRes.data || []).map(c => ({
    id: c.id,
    code: c.code,
    state: c.is_used ? 'used' : 'unused',
    client: c.redeemed_by ? (profileById.get(c.redeemed_by)?.full_name || 'Client') : '—'
  }));

  state.auditLog = (txRes.data || []).map(tx => ({
    id: tx.id,
    ts: formatTimestamp(tx.created_at),
    client: profileById.get(tx.client_id)?.full_name || 'Client',
    action: tx.action_type === 'reward_redeemed' ? 'Reward redeemed' : 'Stamp earned',
    delta: tx.action_type === 'reward_redeemed'
      ? `-10 Stamps (${tx.stamps_after}/10)`
      : `+1 Stamp (${tx.stamps_after}/10)`,
    owner: tx.verified_by_name || 'Owner'
  }));

  state.alerts = (notifRes.data || []).map(n => ({
    id: n.id,
    title: n.title,
    detail: n.detail,
    color: n.accent_color || '#3f6b47',
    isRead: Boolean(n.is_read),
    time: formatTimestamp(n.created_at)
  }));

  state.settings = setRes.data || null;
  if (state.settings) {
    document.getElementById('setSpaName').value = state.settings.spa_name || '';
    document.getElementById('setHours').value = state.settings.operating_hours || '';
    document.getElementById('setAddress').value = state.settings.address || '';
    document.getElementById('setPhone').value = state.settings.phone || '';
    document.getElementById('setFacebook').value = state.settings.facebook_page || '';
    document.getElementById('setRewardRule').value = state.settings.reward_rule || '';
    document.getElementById('setGuide').value = state.settings.loyalty_guide || '';
    document.getElementById('settingsUpdatedAt').textContent = state.settings.updated_at
      ? `Last saved ${formatTimestamp(state.settings.updated_at)}`
      : 'Synced with Supabase';
  }

  if (!state.selectedLoyaltyClientId && state.loyaltyCards.length) {
    state.selectedLoyaltyClientId = state.loyaltyCards[0].client_id;
  }

  ensureBookingTimeOptions();
  syncTherapistDropdowns();
  renderAll();
  return true;
}

function subscribeOwnerRealtime() {
  if (!sb || !state.ownerProfile) return;
  if (state.realtimeChannel) sb.removeChannel(state.realtimeChannel);

  const reload = () => { loadAllFromSupabase(); };
  state.realtimeChannel = sb
    .channel('owner-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_cards' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'card_codes' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_transactions' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'therapist_schedules' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'therapist_absences' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'spa_settings' }, reload)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'notifications',
      filter: `user_id=eq.${state.ownerProfile.id}`
    }, (payload) => {
      loadAllFromSupabase();
      if (payload?.new?.title) showToast(payload.new.title);
    })
    .subscribe();
}

function syncTherapistDropdowns() {
  const filterEl = document.getElementById('apptTherapistFilter');
  if (filterEl) {
    const prev = filterEl.value || 'all';
    filterEl.innerHTML = `<option value="all">All Therapists</option>` +
      state.therapists.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
    filterEl.value = (prev === 'all' || state.therapists.some(t => t.id === prev)) ? prev : 'all';
  }
  const bookSel = document.getElementById('newBookTherapist');
  if (bookSel) {
    const prev = bookSel.value || '';
    const avail = state.therapists.filter(t => t.available);
    bookSel.innerHTML = `<option value="">Assigned at Spa</option>` +
      avail.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} (${escapeHtml(t.shiftLabel)})</option>`).join('');
    bookSel.value = avail.some(t => t.id === prev) ? prev : '';
  }
}

function ensureBookingTimeOptions() {
  const timeEl = document.getElementById('newBookTime');
  if (timeEl && !timeEl.options.length) {
    timeEl.innerHTML = ALL_TIME_SLOTS.map(s => `<option>${s}</option>`).join('');
  }
}

// =========================================================================
// CALENDAR
// =========================================================================

function buildCalendarCells(year, month0) {
  const todayIso = getManilaNow().isoDate;
  const firstDow = new Date(year, month0, 1).getDay();
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const countMap = {};
  state.appointments.forEach(a => {
    if (a.status !== 'canceled') {
      countMap[a.date] = (countMap[a.date] || 0) + 1;
    }
  });

  let html = '<div class="cal-day-empty"></div>'.repeat(firstDow);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isSelected = iso === state.selectedDate;
    const isToday = iso === todayIso;
    const cnt = countMap[iso] || 0;
    html += `
      <button type="button" class="cal-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" onclick="selectDate('${iso}')">
        ${d}
        ${cnt ? '<span class="cal-dot"></span>' : ''}
      </button>
    `;
  }
  return html;
}

function renderCalendars() {
  const label = new Date(state.calYear, state.calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const dayCount = state.appointments.filter(a => a.date === state.selectedDate && a.status !== 'canceled').length;
  const summary = `${dayCount} booking${dayCount === 1 ? '' : 's'} on selected day`;
  const gridHtml = buildCalendarCells(state.calYear, state.calMonth);

  ['dashCalMonthLabel', 'calMonthLabel'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = label; });
  ['dashCalDaysGrid', 'calDaysGrid'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = gridHtml; });
  ['dashCalSummary', 'calDaySummary'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = summary; });
}

function selectDate(iso) {
  state.selectedDate = iso;
  renderDashboard();
  renderAppointments();
  renderServices();
}

function changeCalMonth(delta) {
  state.calMonth += delta;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
  renderCalendars();
}

function jumpToToday() {
  const now = getManilaNow();
  state.calYear = now.year;
  state.calMonth = now.month - 1;
  selectDate(now.isoDate);
}

// =========================================================================
// DASHBOARD & NOTIFICATIONS
// =========================================================================

function renderDashboard() {
  const dayAppts = state.appointments.filter(a => a.date === state.selectedDate);
  const activeDay = dayAppts.filter(a => a.status !== 'canceled');
  const pendingDay = dayAppts.filter(a => a.status === 'pending').length;
  const confirmedDay = dayAppts.filter(a => a.status === 'confirmed').length;
  const completedDay = dayAppts.filter(a => a.status === 'completed').length;
  const allPending = state.appointments.filter(a => a.status === 'pending').length;

  const badge = document.getElementById('pendingNavBadge');
  if (badge) {
    badge.textContent = allPending;
    badge.style.display = allPending > 0 ? 'inline-flex' : 'none';
  }

  const activeCards = state.loyaltyCards.filter(c => c.card_status === 'active').length;
  const lockedCards = state.loyaltyCards.filter(c => c.card_status === 'locked').length;
  const rewardReady = state.loyaltyCards.filter(c => c.card_status === 'active' && c.stamp_count >= 10).length;
  const unusedCodes = state.cardCodes.filter(c => c.state === 'unused').length;
  const activeServices = state.services.filter(s => s.active).length;
  const availTherapists = state.therapists.filter(t =>
    t.available && !state.therapistAbsences.some(ab => ab.therapist_id === t.id && ab.absent_date === state.selectedDate)
  ).length;

  const apptsParts = [];
  if (pendingDay > 0) apptsParts.push(`${pendingDay} pending`);
  if (confirmedDay > 0) apptsParts.push(`${confirmedDay} confirmed`);
  if (completedDay > 0) apptsParts.push(`${completedDay} completed`);

  document.getElementById('kpiTotalAppts').textContent = activeDay.length;
  document.getElementById('kpiApptsFoot').textContent = apptsParts.length
    ? apptsParts.join(' · ')
    : 'No active yet';
  document.getElementById('kpiActiveCards').textContent = activeCards;
  document.getElementById('kpiActiveCardsFoot').textContent = `${rewardReady} free sauna ready`;
  document.getElementById('kpiActiveServices').textContent = activeServices;
  document.getElementById('kpiTherapistsFoot').textContent = `${availTherapists} therapist${availTherapists === 1 ? '' : 's'} on duty`;

  document.getElementById('dashActiveCardCount').textContent = activeCards;
  document.getElementById('dashLockedCardCount').textContent = lockedCards;
  document.getElementById('dashRewardReadyCount').textContent = rewardReady;
  document.getElementById('dashUnusedCodesFoot').textContent = `${unusedCodes} unused code${unusedCodes === 1 ? '' : 's'}`;

  const isToday = state.selectedDate === getManilaNow().isoDate;
  document.getElementById('dashBookingsTitle').textContent = isToday ? "Today's Bookings" : `Bookings · ${formatPrettyDate(state.selectedDate)}`;
  document.getElementById('dashBookingsSub').textContent = dayAppts.length
    ? `Showing ${Math.min(4, dayAppts.length)} of ${dayAppts.length} · Confirm bookings or credit stamps`
    : 'No bookings scheduled for this date yet';

  document.getElementById('dashboardQueueBody').innerHTML = dayAppts.length ? dayAppts.slice(0, 4).map(a => `
    <tr class="clickable" onclick="openApptInSchedule('${a.id}')">
      <td class="nowrap">
        <strong>${escapeHtml(a.time)}</strong>
        ${a.duration ? `<div class="dash-sub-meta">${escapeHtml(a.duration)}</div>` : ''}
      </td>
      <td class="nowrap">
        <div class="cell-main">${escapeHtml(a.client)}${a.groupCode ? `<span class="pill pill-locked" style="margin-left:6px; font-size:10px; padding:2px 6px;">Group</span>` : ''}</div>
        ${a.therapist ? `<div class="dash-sub-meta">${escapeHtml(a.therapist)}</div>` : ''}
      </td>
      <td>
        <div class="dash-svc-name">${escapeHtml(a.service)}</div>
        ${a.bookingCode ? `<div class="dash-sub-meta">${escapeHtml(a.bookingCode)}</div>` : ''}
      </td>
      <td class="nowrap"><span class="pill ${pillClass(a.status)}">${escapeHtml(a.status)}</span></td>
      <td class="nowrap" style="text-align:right;" onclick="event.stopPropagation();">${renderQuickActionBtn(a)}</td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="5">
        <div class="dash-empty-state">
          <div class="dash-empty-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <div class="dash-empty-title">No bookings on this day yet</div>
          <div class="dash-empty-sub">New client appointments will appear here in real time, or add a walk-in booking.</div>
          <button type="button" class="btn-secondary btn-sm" style="margin-top:6px;" onclick="openBookingModal()">+ Add Booking</button>
        </div>
      </td>
    </tr>`;

  document.getElementById('dashboardAlertList').innerHTML = state.alerts.length
    ? `<div class="notif-list-feed">${state.alerts.slice(0, 5).map(renderNotifCardHtml).join('')}</div>`
    : `
    <div class="dash-empty-state compact">
      <div class="dash-empty-title">All caught up</div>
      <div class="dash-empty-sub">New client bookings and loyalty card activations will appear here.</div>
    </div>`;

  // Notification popover
  const unread = state.alerts.filter(a => !a.isRead).length;
  document.getElementById('notifUnreadDot').style.display = unread > 0 ? 'block' : 'none';
  document.getElementById('notifCountPill').textContent = `${unread} new`;
  document.getElementById('notifMarkAllBtn').style.display = unread > 0 ? 'inline-flex' : 'none';
  const dashMarkBtn = document.getElementById('dashMarkAllReadBtn');
  if (dashMarkBtn) dashMarkBtn.style.display = unread > 0 ? 'inline-flex' : 'none';
  renderOwnerNotifPopover();

  renderCalendars();
}

function getNotifCategory(al) {
  const txt = `${al.title || ''} ${al.detail || ''}`;
  if (/stamp|card|reward|loyalty/i.test(txt)) return 'loyalty';
  if (/book|appoint|resched|cancel|confirm|complete/i.test(txt)) return 'booking';
  return 'general';
}

function renderNotifIconSvg(cat) {
  if (cat === 'booking') {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  }
  if (cat === 'loyalty') {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';
  }
  return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
}

function renderNotifDetailHtml(detail) {
  const parts = String(detail || '')
    .split(/\s*[·•]\s*/)
    .map(p => p.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return `<span class="notif-card-detail">${escapeHtml(detail || '')}</span>`;
  }

  let serviceText = parts[0];
  let durText = '';
  const durMatch = serviceText.match(/\s*\(([^)]*(?:hr|hrs|min|mins)[^)]*)\)\s*$/i);
  if (durMatch) {
    durText = durMatch[1].trim();
    serviceText = serviceText.slice(0, durMatch.index).trim();
  }

  const chips = [];
  if (durText) {
    chips.push(`<span class="notif-chip dur">${escapeHtml(durText)}</span>`);
  }
  parts.slice(1).forEach(part => {
    const cleanPart = part.replace(/\s+at\s+/i, ' · ');
    chips.push(`<span class="notif-chip">${escapeHtml(cleanPart)}</span>`);
  });

  return `
    <span class="notif-card-service">${escapeHtml(serviceText)}</span>
    ${chips.length ? `<span class="notif-chip-row">${chips.join('')}</span>` : ''}
  `;
}

function renderNotifCardHtml(al) {
  const cat = getNotifCategory(al);
  return `
    <button type="button" class="notif-card ${al.isRead ? '' : 'unread'}" onclick="handleOwnerNotifClick('${escapeHtml(al.id)}')">
      <span class="notif-ico ${cat}" aria-hidden="true">${renderNotifIconSvg(cat)}</span>
      <span class="notif-body">
        <span class="notif-card-top">
          <span class="notif-card-title">${escapeHtml(al.title)}</span>
          <span class="notif-card-right">
            <span class="notif-card-time">${escapeHtml(al.time)}</span>
            ${al.isRead ? '' : '<span class="notif-unread-pill" aria-label="Unread"></span>'}
          </span>
        </span>
        ${renderNotifDetailHtml(al.detail)}
      </span>
    </button>
  `;
}

function setOwnerNotifFilter(filter) {
  state.notifFilter = filter === 'unread' ? 'unread' : 'all';
  document.querySelectorAll('[data-notif-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.notifFilter === state.notifFilter);
  });
  renderOwnerNotifPopover();
}

function renderOwnerNotifPopover() {
  const listEl = document.getElementById('notifPopoverList');
  if (!listEl) return;
  const isUnreadOnly = state.notifFilter === 'unread';
  const filtered = isUnreadOnly
    ? state.alerts.filter(a => !a.isRead)
    : state.alerts;

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="dash-empty-state compact">
        <div class="dash-empty-title">${isUnreadOnly ? 'No unread notifications' : 'No notifications yet'}</div>
        <div class="dash-empty-sub">${isUnreadOnly ? 'You are all caught up on new updates.' : 'New bookings and loyalty updates will appear here.'}</div>
      </div>
    `;
    return;
  }

  if (isUnreadOnly) {
    listEl.innerHTML = filtered.slice(0, 15).map(renderNotifCardHtml).join('');
    return;
  }

  const newItems = filtered.filter(a => !a.isRead);
  const earlierItems = filtered.filter(a => a.isRead);
  let html = '';
  if (newItems.length && earlierItems.length) {
    html += `<div class="notif-group-label">New</div>`;
    html += newItems.slice(0, 10).map(renderNotifCardHtml).join('');
    html += `<div class="notif-group-label">Earlier</div>`;
    html += earlierItems.slice(0, 10).map(renderNotifCardHtml).join('');
  } else {
    html = filtered.slice(0, 15).map(renderNotifCardHtml).join('');
  }
  listEl.innerHTML = html;
}

async function handleOwnerNotifClick(id) {
  const al = state.alerts.find(x => String(x.id) === String(id));
  if (!al) return;
  const cat = getNotifCategory(al);
  document.getElementById('notifPopover')?.classList.remove('open');

  if (!al.isRead) {
    al.isRead = true;
    renderDashboard();
    if (sb && state.ownerProfile) {
      await sb.from('notifications').update({ is_read: true }).eq('id', al.id);
    }
  }

  if (cat === 'booking') {
    switchScreen('appointments');
  } else if (cat === 'loyalty') {
    switchScreen('loyalty');
  }
}

async function markAllOwnerNotifsRead() {
  if (!sb || !state.ownerProfile) return;
  const { error } = await sb
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', state.ownerProfile.id)
    .eq('is_read', false);
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
}

function renderQuickActionBtn(a) {
  if (a.status === 'pending') return `<button class="btn-secondary btn-sm" onclick="updateApptStatus('${a.id}', 'confirmed', this)">Confirm</button>`;
  if (a.status === 'confirmed') return `<button class="btn-primary btn-sm" onclick="updateApptStatus('${a.id}', 'completed', this)">Complete</button>`;
  if (a.status === 'completed' && !a.stamped && a.clientId) return `<button class="btn-primary btn-sm" onclick="creditApptStamp('${a.id}')">+1 Stamp</button>`;
  if (a.stamped) return `<span style="font-size:11.5px; color:var(--green-deep); font-weight:600;">✓ Stamped</span>`;
  return `<span style="font-size:11.5px; color:var(--ink-muted);">—</span>`;
}

// =========================================================================
// APPOINTMENTS CRUD + CLIENT NOTIFICATIONS
// =========================================================================

const pendingStatusAppts = new Set();

function openApptInSchedule(id) {
  const appt = state.appointments.find(a => a.id === id);
  if (appt) state.selectedDate = appt.date;
  state.selectedApptId = id;
  switchScreen('appointments');
  renderAppointments();
}

function renderAppointments() {
  renderCalendars();
  const q = document.getElementById('apptSearchInput').value.trim().toLowerCase();
  const therFilter = document.getElementById('apptTherapistFilter')?.value || 'all';
  const dayAppts = state.appointments.filter(a => a.date === state.selectedDate);

  document.getElementById('apptDayHeading').textContent = formatPrettyDate(state.selectedDate);
  const allBtn = document.querySelector('#apptStatusPills [data-status="all"]');
  if (allBtn) allBtn.textContent = `All (${dayAppts.length})`;

  const filtered = dayAppts.filter(a => {
    const okStatus = state.apptStatusFilter === 'all' || a.status === state.apptStatusFilter;
    const okTher = therFilter === 'all' || a.therapistId === therFilter;
    const okQ = !q || a.client.toLowerCase().includes(q) || a.service.toLowerCase().includes(q) || a.therapist.toLowerCase().includes(q) || (a.bookingCode || '').toLowerCase().includes(q) || (a.groupCode || '').toLowerCase().includes(q) || (a.accountName || '').toLowerCase().includes(q);
    return okStatus && okTher && okQ;
  });

  document.getElementById('apptTableBody').innerHTML = filtered.length ? filtered.map(a => `
    <tr class="clickable ${a.id === state.selectedApptId ? 'row-selected' : ''}" onclick="state.selectedApptId='${a.id}'; renderAppointments();">
      <td class="nowrap"><strong>${escapeHtml(a.time)}</strong></td>
      <td class="nowrap cell-main">${escapeHtml(a.client)}${a.groupCode ? `<span class="pill pill-locked" style="margin-left:6px; font-size:10px; padding:2px 6px;">Group</span>` : ''}</td>
      <td>${escapeHtml(a.service)}</td>
      <td class="nowrap"><span class="pill ${pillClass(a.status)}">${escapeHtml(a.status)}</span></td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="4">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No bookings match</div>
          <div class="dash-empty-sub">Try another status filter or pick a different date on the calendar.</div>
        </div>
      </td>
    </tr>`;

  const sel = filtered.find(a => a.id === state.selectedApptId) || filtered[0];
  const pill = document.getElementById('inspStatusPill');
  const box = document.getElementById('apptInspectorContent');

  if (!sel) {
    pill.textContent = '—';
    pill.className = 'pill pill-locked';
    box.innerHTML = `
      <div class="dash-empty-state compact">
        <div class="dash-empty-title">No booking selected</div>
        <div class="dash-empty-sub">Select an appointment row to view details, update status, or credit a stamp.</div>
      </div>`;
    return;
  }

  state.selectedApptId = sel.id;
  pill.textContent = sel.status;
  pill.className = `pill ${pillClass(sel.status)}`;

  const clientInitial = (sel.client || 'C').trim().charAt(0).toUpperCase();
  const hasPhone = sel.phone && sel.phone.trim() && sel.phone.trim() !== '—';
  const isConfirmedOrDone = sel.status === 'confirmed' || sel.status === 'completed' || sel.status === 'canceled';
  const isDone = sel.status === 'completed' || sel.status === 'canceled';
  const groupSiblings = sel.groupCode
    ? state.appointments.filter(a => a.groupCode === sel.groupCode).sort((a, b) => a.client.localeCompare(b.client))
    : [];
  const groupTotal = groupSiblings.reduce((sum, a) => sum + Number(a.pricePhp || 0), 0);
  const groupPendingCount = groupSiblings.filter(a => a.status === 'pending').length;
  const groupOpenCount = groupSiblings.filter(a => a.status !== 'completed' && a.status !== 'canceled').length;

  box.innerHTML = `
    <div class="insp-hero">
      <div class="insp-client-row">
        <div class="insp-client-left">
          <div class="insp-avatar" aria-hidden="true">${escapeHtml(clientInitial)}</div>
          <div style="min-width:0;">
            <div class="insp-client-name">${escapeHtml(sel.client)}</div>
            ${hasPhone ? `<div class="insp-client-phone">${escapeHtml(sel.phone)}</div>` : ''}
          </div>
        </div>
        <strong class="insp-price">${formatPhp(sel.pricePhp)}</strong>
      </div>
      <div class="insp-kv-list">
        <div class="insp-kv-row">
          <span class="insp-kv-label">Service</span>
          <span class="insp-kv-service">${escapeHtml(sel.service)}</span>
        </div>
        <div class="insp-kv-row">
          <span class="insp-kv-label">Schedule</span>
          <span class="insp-kv-val">${escapeHtml(sel.time)} · ${escapeHtml(sel.duration)}</span>
        </div>
        <div class="insp-kv-row">
          <span class="insp-kv-label">Therapist</span>
          <span class="insp-kv-val">${escapeHtml(sel.therapist || 'Assigned at Spa')}</span>
        </div>
        <div class="insp-kv-row">
          <span class="insp-kv-label">Loyalty</span>
          <span class="insp-kv-val">${escapeHtml(sel.clientStamps)} stamps</span>
        </div>
        ${sel.accountName && sel.accountName.trim().toLowerCase() !== (sel.client || '').trim().toLowerCase() ? `
        <div class="insp-kv-row">
          <span class="insp-kv-label">Booked by</span>
          <span class="insp-kv-val">${escapeHtml(sel.accountName)}</span>
        </div>` : ''}
        ${sel.groupCode ? `
        <div class="insp-kv-row">
          <span class="insp-kv-label">Group</span>
          <code class="insp-ref-chip">${escapeHtml(sel.groupCode)}</code>
        </div>` : ''}
        ${sel.bookingCode ? `
        <div class="insp-kv-row">
          <span class="insp-kv-label">Reference</span>
          <code class="insp-ref-chip">${escapeHtml(sel.bookingCode)}</code>
        </div>` : ''}
      </div>
      ${groupSiblings.length > 1 ? `
      <div class="insp-group-box">
        <div class="insp-group-head">
          <span>Group Booking · ${groupSiblings.length} guests</span>
          <strong>${formatPhp(groupTotal)}</strong>
        </div>
        <div class="insp-group-list">
          ${groupSiblings.map(g => `
            <button type="button" class="insp-group-item ${g.id === sel.id ? 'active' : ''}" onclick="state.selectedApptId='${g.id}'; renderAppointments();">
              <div class="insp-group-item-left">
                <div class="insp-group-item-name">${escapeHtml(g.client)}</div>
                <div class="insp-group-item-meta">${escapeHtml(g.service)} · ${escapeHtml(g.therapist || 'Assigned at Spa')}</div>
              </div>
              <span class="pill ${pillClass(g.status)}" style="font-size:10px; padding:2px 7px;">${escapeHtml(g.status)}</span>
            </button>
          `).join('')}
        </div>
      </div>` : ''}
    </div>

    <div class="insp-section">
      <div class="form-label">Update Status</div>
      <div class="insp-status-grid">
        <button class="btn-secondary btn-sm" ${isConfirmedOrDone ? 'disabled' : ''} onclick="updateApptStatus('${sel.id}', 'confirmed', this)">${sel.status === 'confirmed' || sel.status === 'completed' ? '✓ Confirmed' : 'Confirm'}</button>
        <button class="btn-primary btn-sm" ${isDone ? 'disabled' : ''} onclick="updateApptStatus('${sel.id}', 'completed', this)">${sel.status === 'completed' ? '✓ Completed' : 'Complete'}</button>
      </div>
      ${groupSiblings.length > 1 && (groupPendingCount > 1 || groupOpenCount > 1) ? `
      <div class="insp-group-actions">
        ${groupPendingCount > 1 ? `<button class="btn-secondary btn-sm" onclick="updateGroupApptStatus('${escapeHtml(sel.groupCode)}', 'confirmed', this)">Confirm All (${groupPendingCount})</button>` : ''}
        ${groupOpenCount > 1 ? `<button class="btn-primary btn-sm" onclick="updateGroupApptStatus('${escapeHtml(sel.groupCode)}', 'completed', this)">Complete All (${groupOpenCount})</button>` : ''}
      </div>` : ''}
    </div>

    <div class="insp-stamp-wrap">
      ${sel.stamped
        ? `<div class="pill pill-confirmed" style="width:100%; justify-content:center; padding:10px; font-size:12.5px;">✓ Loyalty Stamp Credited</div>`
        : sel.status === 'completed' && sel.clientId
          ? `<button class="btn-primary" style="width:100%; justify-content:center;" onclick="creditApptStamp('${sel.id}')">Verify Visit (+1 Stamp)</button>`
          : `<button class="btn-secondary" style="width:100%; justify-content:center; opacity:0.65;" disabled>${sel.clientId ? 'Complete Visit First to Credit Stamp' : 'Walk-in (no linked Client account)'}</button>`
      }
    </div>
  `;
}

async function updateApptStatus(id, nextStatus, triggerBtn) {
  if (pendingStatusAppts.has(id)) return;
  const appt = state.appointments.find(a => a.id === id);
  if (!appt || appt.status === nextStatus || appt.status === 'completed' || appt.status === 'canceled') return;

  pendingStatusAppts.add(id);
  if (triggerBtn) triggerBtn.disabled = true;

  try {
    const { error } = await sb.from('appointments').update({ status: nextStatus }).eq('id', id);
    if (error) {
      if (triggerBtn) triggerBtn.disabled = false;
      return showToast(error.message);
    }

    // Notify linked client about status change
    if (appt.clientId) {
      const withTher = appt.therapist ? ` with ${appt.therapist}` : '';
      const labelMap = {
        confirmed: ['Booking Confirmed', `Your ${appt.service}${withTher} on ${formatShortDate(appt.date)} at ${appt.time} is confirmed.`],
        completed: ['Visit Completed', `Thank you for visiting DialScent! (${appt.service})`],
        canceled: ['Appointment Canceled', `Your ${appt.service} on ${formatShortDate(appt.date)} at ${appt.time} was canceled by the spa.`]
      };
      const msg = labelMap[nextStatus];
      if (msg) {
        await sb.from('notifications').insert({
          user_id: appt.clientId,
          title: msg[0],
          detail: msg[1],
          accent_color: nextStatus === 'canceled' ? '#5a655d' : '#3f6b47'
        });
      }
    }

    await loadAllFromSupabase();
    showToast(`Marked ${appt.client} as ${nextStatus}.`);
  } finally {
    pendingStatusAppts.delete(id);
  }
}

async function creditApptStamp(id) {
  const { data, error } = await sb.rpc('owner_credit_stamp', { p_appointment_id: id });
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast(data?.reward_ready
    ? 'Credited +1 stamp (10/10 · Reward ready!).'
    : `Credited +1 stamp (${data?.stamp_count}/10).`);
}

async function reassignTherapist(apptId, nextTherapistId) {
  const appt = state.appointments.find(a => a.id === apptId);
  if (!appt) return;
  const ther = nextTherapistId ? state.therapists.find(t => t.id === nextTherapistId) : null;
  const payload = ther
    ? { therapist_id: ther.id, therapist_name: ther.name }
    : { therapist_id: null, therapist_name: 'Assigned at Spa' };
  const { error } = await sb.from('appointments').update(payload).eq('id', apptId);
  if (error) {
    showToast(error.message || 'Could not reassign therapist (slot conflict?).');
    renderAppointments();
    return;
  }
  await loadAllFromSupabase();
  showToast(`Assigned ${payload.therapist_name} to ${appt.client}.`);
}

async function updateGroupApptStatus(groupCode, nextStatus, triggerBtn) {
  const lockKey = `grp:${groupCode}:${nextStatus}`;
  if (pendingStatusAppts.has(lockKey)) return;
  const targets = state.appointments.filter(a => {
    if (a.groupCode !== groupCode) return false;
    if (nextStatus === 'confirmed') return a.status === 'pending';
    if (nextStatus === 'completed') return a.status !== 'completed' && a.status !== 'canceled';
    return false;
  });
  if (!targets.length) return;

  pendingStatusAppts.add(lockKey);
  if (triggerBtn) triggerBtn.disabled = true;

  try {
    const targetIds = targets.map(a => a.id);
    const { error } = await sb.from('appointments').update({ status: nextStatus }).in('id', targetIds);
    if (error) {
      if (triggerBtn) triggerBtn.disabled = false;
      return showToast(error.message);
    }

    const first = targets[0];
    if (first?.clientId) {
      const title = nextStatus === 'confirmed'
        ? `Group Booking Confirmed (${targets.length} Guests)`
        : `Group Visit Completed (${targets.length} Guests)`;
      const detail = nextStatus === 'confirmed'
        ? `Your group booking (${groupCode}) on ${formatShortDate(first.date)} at ${first.time} is confirmed.`
        : `Thank you for visiting DialScent! (${groupCode})`;
      await sb.from('notifications').insert({
        user_id: first.clientId,
        title,
        detail,
        accent_color: '#3f6b47'
      });
    }

    await loadAllFromSupabase();
    showToast(`Marked ${targets.length} group bookings (${groupCode}) as ${nextStatus}.`);
  } finally {
    pendingStatusAppts.delete(lockKey);
  }
}

const walkinState = { qty: 1, extraServices: [] };

function formatOwnerDurationLabel(mins) {
  const m = Number(mins || 60);
  if (m === 60) return '1 hr';
  if (m === 90) return '1.5 hrs';
  if (m === 120) return '2 hrs';
  return `${m} mins`;
}

function getOwnerServiceDurationOptions(svc, pgTime) {
  if (!svc) return [];
  const raw = String(svc.rateText || '');
  const opts = [];
  const seen = new Set();
  const re = /(\d+(?:\.\d+)?)\s*(?:hrs?|hr|h)\s*₱\s*([\d,]+(?:\.\d+)?)/gi;
  let match;
  while ((match = re.exec(raw)) !== null) {
    const mins = Math.round(Number(match[1]) * 60);
    if (!mins || seen.has(mins)) continue;
    seen.add(mins);
    let price = Number(String(match[2]).replace(/,/g, ''));
    if (svc.code === 'MSG-1' && mins === 60 && pgTime && pgTime >= '17:00:00') {
      price = 448;
    }
    opts.push({ mins, label: formatOwnerDurationLabel(mins), price });
  }
  if (!opts.length) {
    const mins = Number(svc.durationMins || 60);
    let price = Number(svc.pricePhp || 0);
    if (svc.code === 'MSG-1' && mins === 60 && pgTime && pgTime >= '17:00:00') {
      price = 448;
    }
    opts.push({ mins, label: formatOwnerDurationLabel(mins), price });
  }
  return opts;
}

function resolveOwnerServiceOption(svc, pgTime, preferredMins) {
  const opts = getOwnerServiceDurationOptions(svc, pgTime);
  if (!opts.length) return { mins: 60, label: '1 hr', price: 0 };
  return opts.find(o => o.mins === Number(preferredMins)) || opts[0];
}

function getWalkinMaxGuests() {
  return Math.min(5, Math.max(1, state.therapists.length || 5));
}

function getWalkinTotalGuests() {
  const primary = Math.max(1, walkinState.qty || 1);
  const extra = walkinState.extraServices.reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);
  return primary + extra;
}

function changeWalkinQty(delta) {
  const maxQty = getWalkinMaxGuests();
  const extraQty = walkinState.extraServices.reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);
  const maxPrimary = Math.max(1, maxQty - extraQty);
  const next = Math.max(1, Math.min(maxPrimary, (walkinState.qty || 1) + delta));
  if (next === walkinState.qty) return;
  walkinState.qty = next;
  renderWalkinGuestControls();
}

function addWalkinExtraService() {
  const activeSvcs = state.services.filter(s => s.active);
  if (!activeSvcs.length) return showToast('No active services available.');
  const maxQty = getWalkinMaxGuests();
  const primaryId = document.getElementById('newBookService')?.value || activeSvcs[0].id;
  const fallbackSvc = activeSvcs.find(s => s.id !== primaryId) || activeSvcs[0];

  const willSplit = (walkinState.qty || 1) > 1 &&
    (walkinState.extraServices.length === 0 || getWalkinTotalGuests() >= maxQty);
  if (!willSplit && getWalkinTotalGuests() >= maxQty) {
    return showToast(`Maximum of ${maxQty} guests per group booking.`);
  }
  if (willSplit) {
    walkinState.qty = Math.max(1, walkinState.qty - 1);
  }
  const pgTime = timeToPg(document.getElementById('newBookTime')?.value || '');
  const defaultOpt = resolveOwnerServiceOption(fallbackSvc, pgTime, null);
  walkinState.extraServices.push({ serviceId: fallbackSvc.id, durationMins: defaultOpt.mins, quantity: 1 });
  renderWalkinGuestControls();
}

function updateWalkinExtraService(idx, field, val) {
  const item = walkinState.extraServices[idx];
  if (!item) return;
  if (field === 'serviceId') {
    item.serviceId = val;
    const svc = state.services.find(s => s.id === val);
    const pgTime = timeToPg(document.getElementById('newBookTime')?.value || '');
    item.durationMins = resolveOwnerServiceOption(svc, pgTime, null).mins;
  } else if (field === 'durationMins') {
    item.durationMins = Number(val);
  } else if (field === 'qtyDelta') {
    const delta = Number(val);
    if (delta > 0 && getWalkinTotalGuests() >= getWalkinMaxGuests()) {
      return showToast(`Maximum of ${getWalkinMaxGuests()} guests per group booking.`);
    }
    const next = (item.quantity || 1) + delta;
    if (next <= 0) walkinState.extraServices.splice(idx, 1);
    else item.quantity = next;
  }
  renderWalkinGuestControls();
}

function removeWalkinExtraService(idx) {
  walkinState.extraServices.splice(idx, 1);
  renderWalkinGuestControls();
}

function renderWalkinGuestControls() {
  const qty = Math.max(1, walkinState.qty || 1);
  const totalQty = getWalkinTotalGuests();
  const maxQty = getWalkinMaxGuests();
  const activeSvcs = state.services.filter(s => s.active);
  const primarySvcId = document.getElementById('newBookService')?.value || activeSvcs[0]?.id;
  const primarySvc = activeSvcs.find(s => s.id === primarySvcId);
  const pgTime = timeToPg(document.getElementById('newBookTime')?.value || '');

  const durWrap = document.getElementById('walkinDurationWrap');
  const durSel = document.getElementById('newBookDuration');
  const primaryOpts = getOwnerServiceDurationOptions(primarySvc, pgTime);
  const prevDur = Number(durSel?.value || 0);
  const primaryOpt = resolveOwnerServiceOption(primarySvc, pgTime, prevDur);
  if (durSel) {
    durSel.innerHTML = primaryOpts.map(o =>
      `<option value="${o.mins}" ${o.mins === primaryOpt.mins ? 'selected' : ''}>${escapeHtml(o.label)} — ${formatPhp(o.price)}</option>`
    ).join('');
  }
  if (durWrap) {
    durWrap.style.display = primaryOpts.length > 1 ? 'flex' : 'none';
  }

  const subEl = document.getElementById('walkinQtySub');
  const valEl = document.getElementById('walkinQtyVal');
  const minusBtn = document.getElementById('walkinQtyMinusBtn');
  const plusBtn = document.getElementById('walkinQtyPlusBtn');
  const addBtn = document.getElementById('walkinAddSvcBtn');
  const listEl = document.getElementById('walkinExtraServicesList');
  const sumLabelEl = document.getElementById('walkinSummaryLabel');
  const sumTotalEl = document.getElementById('walkinSummaryTotal');

  if (subEl) subEl.textContent = walkinState.extraServices.length && primarySvc ? `${primarySvc.name} (${primaryOpt.label})` : `${primaryOpt.label} · ${formatPhp(primaryOpt.price)}`;
  if (valEl) valEl.textContent = String(qty);
  if (minusBtn) minusBtn.disabled = qty <= 1;
  if (plusBtn) plusBtn.disabled = totalQty >= maxQty;
  if (addBtn) {
    addBtn.style.display = totalQty > 1 ? 'inline-flex' : 'none';
    addBtn.disabled = totalQty >= maxQty && qty <= 1;
  }

  let totalPrice = primarySvc ? primaryOpt.price * qty : 0;
  if (listEl) {
    listEl.innerHTML = walkinState.extraServices.map((it, idx) => {
      const s = activeSvcs.find(x => x.id === it.serviceId) || activeSvcs[0];
      const sOpts = getOwnerServiceDurationOptions(s, pgTime);
      const sOpt = resolveOwnerServiceOption(s, pgTime, it.durationMins);
      it.durationMins = sOpt.mins;
      if (s) totalPrice += sOpt.price * (it.quantity || 1);
      const optsHtml = activeSvcs.map(sv => {
        const svOpt = resolveOwnerServiceOption(sv, pgTime, sv.id === s?.id ? sOpt.mins : null);
        return `<option value="${escapeHtml(sv.id)}" ${sv.id === it.serviceId ? 'selected' : ''}>${escapeHtml(sv.name)} — ${formatPhp(svOpt.price)}</option>`;
      }).join('');
      const durHtml = sOpts.length > 1
        ? `<select class="select-control walkin-extra-select" style="flex:0 0 108px;" onchange="updateWalkinExtraService(${idx}, 'durationMins', this.value)">${sOpts.map(o => `<option value="${o.mins}" ${o.mins === sOpt.mins ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`
        : '';
      return `
        <div class="walkin-extra-row" style="flex-wrap:wrap;">
          <select class="select-control walkin-extra-select" onchange="updateWalkinExtraService(${idx}, 'serviceId', this.value)">${optsHtml}</select>
          ${durHtml}
          <div class="walkin-stepper compact">
            <button type="button" class="walkin-qty-btn" onclick="updateWalkinExtraService(${idx}, 'qtyDelta', -1)" aria-label="Decrease"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
            <span class="walkin-qty-val">${it.quantity}</span>
            <button type="button" class="walkin-qty-btn" onclick="updateWalkinExtraService(${idx}, 'qtyDelta', 1)" ${totalQty >= maxQty ? 'disabled' : ''} aria-label="Increase"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
          </div>
          <button type="button" class="walkin-extra-rm" onclick="removeWalkinExtraService(${idx})" aria-label="Remove service"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
      `;
    }).join('');
  }

  if (sumLabelEl) sumLabelEl.textContent = `Total · ${totalQty === 1 ? '1 guest' : `${totalQty} guests`}`;
  if (sumTotalEl) sumTotalEl.textContent = formatPhp(totalPrice);
}

function openBookingModal() {
  const svcSel = document.getElementById('newBookService');
  svcSel.innerHTML = state.services.filter(s => s.active).map(s =>
    `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} — ${formatPhp(s.pricePhp)}</option>`
  ).join('');
  walkinState.qty = 1;
  walkinState.extraServices = [];
  syncTherapistDropdowns();
  document.getElementById('newBookDate').value = state.selectedDate;
  document.getElementById('newBookDate').min = getManilaNow().isoDate;
  document.getElementById('newBookClient').value = '';
  document.getElementById('newBookPhone').value = '';
  ensureBookingTimeOptions();
  renderWalkinGuestControls();
  document.getElementById('bookingModal').classList.add('open');
}

function closeBookingModal() {
  document.getElementById('bookingModal').classList.remove('open');
}

async function saveNewBooking() {
  const clientName = document.getElementById('newBookClient').value.trim();
  const phone = document.getElementById('newBookPhone').value.trim();
  const date = document.getElementById('newBookDate').value;
  const timeLabel = document.getElementById('newBookTime').value;
  const primaryServiceId = document.getElementById('newBookService').value;
  const primaryTherapistId = document.getElementById('newBookTherapist')?.value || null;
  if (!clientName) return showToast('Enter a client name.');

  const primarySvc = state.services.find(s => s.id === primaryServiceId);
  if (!primarySvc) return showToast('Select a service.');

  const primaryDurMins = Number(document.getElementById('newBookDuration')?.value || 0) || null;
  const slotServices = [];
  for (let i = 0; i < Math.max(1, walkinState.qty || 1); i++) slotServices.push({ svc: primarySvc, durationMins: primaryDurMins });
  for (const ex of walkinState.extraServices) {
    const s = state.services.find(x => x.id === ex.serviceId && x.active);
    if (!s) return showToast('One of the added services is unavailable.');
    for (let i = 0; i < Math.max(1, ex.quantity || 1); i++) slotServices.push({ svc: s, durationMins: ex.durationMins || null });
  }

  const totalGuests = slotServices.length;
  const pgTime = timeToPg(timeLabel);
  const hhmm = pgTime.slice(0, 5);

  const openTherapists = state.therapists.filter(t => {
    if (!t.available) return false;
    if (state.therapistAbsences.some(ab => ab.therapist_id === t.id && ab.absent_date === date)) return false;
    if (!(t.workStart <= hhmm && t.workEnd > hhmm)) return false;
    const isBooked = state.appointments.some(a =>
      a.therapistId === t.id && a.date === date && a.startTimeHHMM === hhmm && a.status !== 'canceled'
    );
    return !isBooked;
  });

  if (state.therapists.length > 0 && openTherapists.length < totalGuests) {
    return showToast(`Only ${openTherapists.length} therapist(s) available at ${timeLabel}. Reduce guests or pick another slot.`);
  }

  const usedIds = new Set();
  const groupCode = totalGuests > 1 ? 'GRP-' + Math.random().toString(36).slice(2, 8).toUpperCase() : null;
  const rows = [];

  for (let i = 0; i < slotServices.length; i++) {
    const { svc, durationMins } = slotServices[i];
    const resolvedOpt = resolveOwnerServiceOption(svc, pgTime, durationMins);
    let assigned = null;
    if (state.therapists.length > 0) {
      if (i === 0 && primaryTherapistId) {
        const picked = openTherapists.find(t => t.id === primaryTherapistId && !usedIds.has(t.id));
        if (!picked) return showToast('Selected therapist is unavailable for that date and time.');
        assigned = picked;
      } else {
        assigned = openTherapists.find(t => !usedIds.has(t.id)) || null;
      }
      if (assigned) usedIds.add(assigned.id);
    }

    const bookingCode = 'WLK-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const guestName = i === 0 ? clientName : `${clientName} (Guest ${i + 1})`;

    rows.push({
      booking_code: bookingCode,
      group_code: groupCode,
      client_id: null,
      client_name: guestName,
      client_phone: phone || null,
      service_id: svc.id,
      service_name: svc.name,
      duration_label: resolvedOpt.label,
      price_php: resolvedOpt.price,
      therapist_id: assigned ? assigned.id : null,
      therapist_name: assigned ? assigned.name : 'Assigned at Spa',
      appointment_date: date,
      start_time: pgTime,
      status: 'confirmed',
      stamp_credited: false
    });
  }

  const { error } = await sb.from('appointments').insert(rows);
  if (error) return showToast(error.message);
  closeBookingModal();
  state.selectedDate = date;
  await loadAllFromSupabase();
  if (totalGuests > 1) {
    showToast(`Booked ${clientName} (${totalGuests} guests · ${groupCode}).`);
  } else {
    showToast(`Booked ${clientName} for ${primarySvc.name}.`);
  }
}

// =========================================================================
// SERVICES & THERAPISTS CRUD
// =========================================================================

function renderServices() {
  const counts = {};
  state.services.forEach(s => { counts[s.category] = (counts[s.category] || 0) + 1; });
  document.querySelectorAll('#serviceCatPills .tab-pill').forEach(btn => {
    btn.textContent = `${btn.dataset.cat} (${counts[btn.dataset.cat] || 0})`;
  });

  const items = state.services.filter(s => s.category === state.serviceCategoryFilter);
  document.getElementById('serviceCatalogGrid').innerHTML = items.length ? items.map(s => `
    <div class="service-item-card ${s.active ? '' : 'inactive'}">
      <div class="service-item-top">
        <div class="service-icon-box ${escapeHtml(s.tint)}">${iconSvg(s.icon)}</div>
        <div style="flex:1; min-width:0;">
          <div class="service-name">${escapeHtml(s.name)}</div>
          <span class="service-rate-chip">${escapeHtml(s.rateText)}</span>
        </div>
      </div>
      <div class="service-item-foot">
        <div class="svc-status-label">
          <label class="switch" title="Show or hide service">
            <input type="checkbox" ${s.active ? 'checked' : ''} onchange="toggleServiceActive('${s.id}')" />
            <span class="slider"></span>
          </label>
          <span style="color:${s.active ? 'var(--green-deep)' : 'var(--ink-muted)'};">${s.active ? 'Active' : 'Hidden'}</span>
        </div>
        <div class="svc-card-actions">
          <button class="svc-btn-edit" onclick="openServiceModal('${s.id}')">Update</button>
          <button class="svc-btn-delete" onclick="openDeleteServiceModal('${s.id}')">Delete</button>
        </div>
      </div>
    </div>
  `).join('') : `
    <div style="grid-column:1/-1;">
      <div class="dash-empty-state compact">
        <div class="dash-empty-title">No services yet</div>
        <div class="dash-empty-sub">No services in this category yet. Click <strong>+ Add Service</strong> to create one.</div>
      </div>
    </div>`;

  const subEl = document.getElementById('therapistScheduleSub');
  const listEl = document.getElementById('therapistScheduleList');
  if (subEl) {
    const availCnt = state.therapists.filter(t =>
      t.available && !state.therapistAbsences.some(ab => ab.therapist_id === t.id && ab.absent_date === state.selectedDate)
    ).length;
    subEl.textContent = `${availCnt} of ${state.therapists.length} available on ${formatShortDate(state.selectedDate)}`;
  }
  if (listEl) {
    listEl.innerHTML = state.therapists.length ? state.therapists.map(t => {
      const bookedCnt = state.appointments.filter(a => a.date === state.selectedDate && a.therapistId === t.id && a.status !== 'canceled').length;
      const tAbsences = state.therapistAbsences.filter(ab => ab.therapist_id === t.id);
      const absentSelectedDay = tAbsences.some(ab => ab.absent_date === state.selectedDate);
      const isOnDutySelectedDay = t.available && !absentSelectedDay;
      const statusPillClass = !t.available ? 'pill-locked' : absentSelectedDay ? 'pill-absent' : 'pill-confirmed';
      const statusPillLabel = !t.available ? 'Off' : absentSelectedDay ? 'Absent' : 'Available';
      const initial = (t.name || 'T').trim().charAt(0).toUpperCase();
      return `
        <div class="therapist-card">
          <div class="therapist-card-top">
            <div class="therapist-id-wrap">
              <div class="therapist-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
              <div style="min-width:0;">
                <div class="therapist-name">${escapeHtml(t.name)}</div>
                <div class="therapist-meta-chips">
                  <span class="therapist-meta-chip">${escapeHtml(t.shiftLabel)}</span>
                  <span class="therapist-meta-chip">${bookedCnt} booking${bookedCnt === 1 ? '' : 's'}</span>
                </div>
              </div>
            </div>
            <span class="pill ${statusPillClass}">${statusPillLabel}</span>
          </div>
          ${tAbsences.length ? `
          <div class="therapist-absences-bar">
            ${tAbsences.map(ab => `
              <span class="absence-date-chip" title="${escapeHtml(ab.reason || 'Marked absent')}">
                Off ${escapeHtml(formatShortDate(ab.absent_date))}${ab.reason ? ` · ${escapeHtml(ab.reason)}` : ''}
                <button type="button" class="absence-chip-x" aria-label="Remove absence on ${escapeHtml(formatShortDate(ab.absent_date))}" onclick="removeTherapistAbsence('${escapeHtml(ab.id)}')">&times;</button>
              </span>
            `).join('')}
          </div>` : ''}
          <div class="therapist-row-actions">
            <label style="display:inline-flex; align-items:center; gap:7px; font-size:11.5px; font-weight:500; color:var(--ink-secondary); cursor:pointer;">
              <span class="switch" title="Toggle availability">
                <input type="checkbox" ${isOnDutySelectedDay ? 'checked' : ''} onchange="toggleTherapistAvailable('${t.id}')" />
                <span class="slider"></span>
              </span>
              <span>${isOnDutySelectedDay ? 'On duty' : (absentSelectedDay ? 'Absent (off duty)' : 'Unavailable')}</span>
            </label>
            <div class="svc-card-actions">
              <button class="svc-btn-absent" onclick="openTherapistAbsenceModal('${t.id}')">Mark Absent</button>
              <button class="svc-btn-edit" onclick="openTherapistModal('${t.id}')">Update</button>
              <button class="svc-btn-delete" onclick="openDeleteTherapistModal('${t.id}')">Delete</button>
            </div>
          </div>
        </div>
      `;
    }).join('') : `
      <div class="dash-empty-state compact">
        <div class="dash-empty-title">No therapists added yet</div>
        <div class="dash-empty-sub">Click <strong>+ Add Therapist</strong> to let clients choose by name &amp; shift hours.</div>
      </div>`;
  }
}

async function toggleServiceActive(id) {
  const svc = state.services.find(s => s.id === id);
  if (!svc) return;
  const { error } = await sb.from('services').update({ is_active: !svc.active }).eq('id', id);
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
}

function suggestRateText() {
  const price = Number(document.getElementById('svcPriceInput').value || 0);
  const mins = Number(document.getElementById('svcDurationInput').value || 60);
  if (!price) return;
  const durLabel = mins === 60 ? '1 hr' : mins === 90 ? '1.5 hrs' : mins === 120 ? '2 hrs' : `${mins} mins`;
  document.getElementById('svcRateInput').value = `${durLabel} · ₱${price.toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;
}

function openServiceModal(serviceId = null) {
  state.editingServiceId = serviceId;
  const titleEl = document.getElementById('serviceModalTitle');
  const saveBtn = document.getElementById('serviceModalSaveBtn');
  if (serviceId) {
    const svc = state.services.find(s => s.id === serviceId);
    if (!svc) return;
    titleEl.textContent = 'Update Service';
    saveBtn.textContent = 'Update Service';
    document.getElementById('newSvcName').value = svc.name;
    document.getElementById('newSvcCat').value = svc.category;
    document.getElementById('svcPriceInput').value = svc.pricePhp;
    document.getElementById('svcDurationInput').value = svc.durationMins;
    document.getElementById('svcRateInput').value = svc.rateText;
  } else {
    titleEl.textContent = 'Add New Service';
    saveBtn.textContent = 'Save Service';
    document.getElementById('newSvcName').value = '';
    document.getElementById('newSvcCat').value = state.serviceCategoryFilter;
    document.getElementById('svcPriceInput').value = '';
    document.getElementById('svcDurationInput').value = 60;
    document.getElementById('svcRateInput').value = '';
  }
  document.getElementById('serviceModal').classList.add('open');
}

function closeServiceModal() {
  state.editingServiceId = null;
  document.getElementById('serviceModal').classList.remove('open');
}

async function saveServiceModal() {
  const name = document.getElementById('newSvcName').value.trim();
  const cat = document.getElementById('newSvcCat').value;
  const pricePhp = Number(document.getElementById('svcPriceInput').value || 0);
  const durationMins = Number(document.getElementById('svcDurationInput').value || 60);
  let rateText = document.getElementById('svcRateInput').value.trim();
  if (!name || pricePhp <= 0) return showToast('Enter a service name and valid price.');
  if (!rateText) {
    const durLabel = durationMins === 60 ? '1 hr' : durationMins === 90 ? '1.5 hrs' : `${durationMins} mins`;
    rateText = `${durLabel} · ₱${pricePhp}`;
  }

  if (state.editingServiceId) {
    const { error } = await sb.from('services')
      .update({ name, category: cat, price_php: pricePhp, duration_mins: durationMins, rate_text: rateText })
      .eq('id', state.editingServiceId);
    if (error) return showToast(error.message);
    showToast(`Updated "${name}".`);
  } else {
    const code = 'SVC-' + Date.now().toString().slice(-6);
    const { error } = await sb.from('services').insert({
      code, name, category: cat, price_php: pricePhp, duration_mins: durationMins, rate_text: rateText,
      is_active: true, tint: 'tint-sage', icon: 'leaf'
    });
    if (error) return showToast(error.message);
    showToast(`Added "${name}".`);
  }
  state.serviceCategoryFilter = cat;
  document.querySelectorAll('#serviceCatPills .tab-pill').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
  closeServiceModal();
  await loadAllFromSupabase();
}

function openDeleteServiceModal(id) {
  const svc = state.services.find(s => s.id === id);
  if (!svc) return;
  state.deletingServiceId = id;
  document.getElementById('deleteServiceDesc').textContent = `Remove "${svc.name}" from ${svc.category}? Past appointment records remain safe.`;
  document.getElementById('deleteServiceModal').classList.add('open');
}
function closeDeleteServiceModal() {
  state.deletingServiceId = null;
  document.getElementById('deleteServiceModal').classList.remove('open');
}
async function confirmDeleteService() {
  if (!state.deletingServiceId) return;
  const { error } = await sb.from('services').delete().eq('id', state.deletingServiceId);
  closeDeleteServiceModal();
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast('Service deleted.');
}

function openTherapistModal(therapistId = null) {
  state.editingTherapistId = therapistId;
  const titleEl = document.getElementById('therapistModalTitle');
  const saveBtn = document.getElementById('therapistModalSaveBtn');
  if (therapistId) {
    const t = state.therapists.find(item => item.id === therapistId);
    if (!t) return;
    titleEl.textContent = 'Update Therapist';
    saveBtn.textContent = 'Update Therapist';
    document.getElementById('therNameInput').value = t.name;
    document.getElementById('therStartInput').value = t.workStart || '10:00';
    document.getElementById('therEndInput').value = t.workEnd || '22:00';
    document.getElementById('therAvailInput').checked = t.available;
  } else {
    titleEl.textContent = 'Add Therapist';
    saveBtn.textContent = 'Save Therapist';
    document.getElementById('therNameInput').value = '';
    document.getElementById('therStartInput').value = '10:00';
    document.getElementById('therEndInput').value = '22:00';
    document.getElementById('therAvailInput').checked = true;
  }
  document.getElementById('therapistModal').classList.add('open');
}

function closeTherapistModal() {
  state.editingTherapistId = null;
  document.getElementById('therapistModal').classList.remove('open');
}

async function saveTherapistModal() {
  const therapist_name = document.getElementById('therNameInput').value.trim();
  const startHHMM = document.getElementById('therStartInput').value || '10:00';
  const endHHMM = document.getElementById('therEndInput').value || '22:00';
  const is_available = document.getElementById('therAvailInput').checked;
  if (!therapist_name) return showToast('Enter a therapist name.');
  if (endHHMM <= startHHMM) return showToast('Shift end must be later than shift start.');

  const shift_label = buildShiftLabel(startHHMM, endHHMM);
  const payload = {
    therapist_name,
    specialty: 'Spa Therapist',
    shift_label,
    work_start: startHHMM + ':00',
    work_end: endHHMM + ':00',
    is_available
  };

  if (state.editingTherapistId) {
    const { error } = await sb.from('therapist_schedules').update(payload).eq('id', state.editingTherapistId);
    if (error) return showToast(error.message);
    showToast(`Updated ${therapist_name}.`);
  } else {
    const { error } = await sb.from('therapist_schedules').insert(payload);
    if (error) return showToast(error.message);
    showToast(`Added ${therapist_name}.`);
  }
  closeTherapistModal();
  await loadAllFromSupabase();
}

async function toggleTherapistAvailable(id) {
  const t = state.therapists.find(item => item.id === id);
  if (!t) return;
  const dayAbs = state.therapistAbsences.find(ab => ab.therapist_id === id && ab.absent_date === state.selectedDate);
  if (dayAbs) {
    const { error: delErr } = await sb.from('therapist_absences').delete().eq('id', dayAbs.id);
    if (delErr) return showToast(delErr.message);
    if (!t.available) {
      const { error: updErr } = await sb.from('therapist_schedules').update({ is_available: true }).eq('id', id);
      if (updErr) return showToast(updErr.message);
    }
    await loadAllFromSupabase();
    showToast(`Marked ${t.name} back on duty for ${formatShortDate(state.selectedDate)}.`);
    return;
  }
  const { error } = await sb.from('therapist_schedules').update({ is_available: !t.available }).eq('id', id);
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
}

function openDeleteTherapistModal(id) {
  const t = state.therapists.find(item => item.id === id);
  if (!t) return;
  state.deletingTherapistId = id;
  document.getElementById('deleteTherapistDesc').textContent = `Remove "${t.name}" from therapist schedules? Past appointment records remain safe.`;
  document.getElementById('deleteTherapistModal').classList.add('open');
}

function closeDeleteTherapistModal() {
  state.deletingTherapistId = null;
  document.getElementById('deleteTherapistModal').classList.remove('open');
}

async function confirmDeleteTherapist() {
  if (!state.deletingTherapistId) return;
  const { error } = await sb.from('therapist_schedules').delete().eq('id', state.deletingTherapistId);
  closeDeleteTherapistModal();
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast('Therapist deleted.');
}

function getAffectedBookingsForAbsence(therapistId, dateStr) {
  if (!therapistId || !dateStr) return [];
  return state.appointments.filter(
    a => a.therapistId === therapistId && a.date === dateStr && (a.status === 'pending' || a.status === 'confirmed')
  );
}

function refreshAbsenceConflictPreview() {
  const box = document.getElementById('absenceConflictBox');
  const titleEl = document.getElementById('absenceConflictTitle');
  const listEl = document.getElementById('absenceConflictList');
  const dateStr = document.getElementById('absenceDateInput')?.value || '';
  if (!box || !titleEl || !listEl) return;

  const affected = getAffectedBookingsForAbsence(state.absenceTherapistId, dateStr);
  if (!affected.length) {
    box.style.display = 'none';
    listEl.innerHTML = '';
    return;
  }

  titleEl.textContent = `${affected.length} existing booking${affected.length === 1 ? '' : 's'} affected on ${formatShortDate(dateStr)}`;
  listEl.innerHTML = affected.map(a => `
    <div class="absence-conflict-row">
      <span><strong>${escapeHtml(a.time)}</strong> · ${escapeHtml(a.client)}</span>
      <span class="pill ${pillClass(a.status)}">${escapeHtml(a.status)}</span>
    </div>
  `).join('');
  box.style.display = 'block';
}

function openTherapistAbsenceModal(therapistId) {
  const t = state.therapists.find(item => item.id === therapistId);
  if (!t) return;
  state.absenceTherapistId = therapistId;
  const todayIso = getManilaNow().isoDate;
  document.getElementById('absenceModalTitle').textContent = `Mark ${t.name} Absent`;
  const dateInput = document.getElementById('absenceDateInput');
  dateInput.min = todayIso;
  dateInput.value = state.selectedDate >= todayIso ? state.selectedDate : todayIso;
  document.getElementById('absenceReasonInput').value = '';
  const reassignCheck = document.getElementById('absenceAutoReassignCheck');
  if (reassignCheck) reassignCheck.checked = true;
  refreshAbsenceConflictPreview();
  document.getElementById('therapistAbsenceModal').classList.add('open');
}

function closeTherapistAbsenceModal() {
  state.absenceTherapistId = null;
  document.getElementById('therapistAbsenceModal').classList.remove('open');
}

async function saveTherapistAbsence() {
  if (!state.absenceTherapistId) return;
  const therapistId = state.absenceTherapistId;
  const absent_date = document.getElementById('absenceDateInput').value;
  const reason = document.getElementById('absenceReasonInput').value.trim() || null;
  const shouldReassign = Boolean(document.getElementById('absenceAutoReassignCheck')?.checked);
  if (!absent_date) return showToast('Select a date.');

  const t = state.therapists.find(item => item.id === therapistId);
  const absentName = t ? t.name : 'Your therapist';
  const affected = getAffectedBookingsForAbsence(therapistId, absent_date);

  const { error } = await sb
    .from('therapist_absences')
    .upsert(
      { therapist_id: therapistId, absent_date, reason },
      { onConflict: 'therapist_id,absent_date' }
    );
  if (error) return showToast(error.message);

  let reassignedCount = 0;
  let notifiedCount = 0;
  const reservedSlots = new Set();
  const dateLabel = formatShortDate(absent_date);

  for (const appt of affected) {
    let alt = null;
    if (shouldReassign) {
      alt = state.therapists.find(cand => {
        if (cand.id === therapistId || !cand.available) return false;
        const candAbsent = state.therapistAbsences.some(
          ab => ab.therapist_id === cand.id && ab.absent_date === absent_date
        );
        if (candAbsent) return false;
        if (!(cand.workStart <= appt.startTimeHHMM && cand.workEnd > appt.startTimeHHMM)) return false;
        const slotKey = `${cand.id}|${appt.startTimeHHMM}`;
        if (reservedSlots.has(slotKey)) return false;
        const alreadyBooked = state.appointments.some(
          other => other.id !== appt.id &&
            other.therapistId === cand.id &&
            other.date === absent_date &&
            other.startTimeHHMM === appt.startTimeHHMM &&
            other.status !== 'canceled'
        );
        return !alreadyBooked;
      }) || null;
    }

    if (alt) {
      const { error: updErr } = await sb
        .from('appointments')
        .update({ therapist_id: alt.id, therapist_name: alt.name })
        .eq('id', appt.id);
      if (!updErr) {
        reservedSlots.add(`${alt.id}|${appt.startTimeHHMM}`);
        reassignedCount += 1;
        if (appt.clientId) {
          const { error: notifErr } = await sb.from('notifications').insert({
            user_id: appt.clientId,
            title: `Therapist Update (${appt.bookingCode || 'Booking'})`,
            detail: `${absentName} is not available on ${dateLabel}. Your ${appt.service} at ${appt.time} has been reassigned to ${alt.name}. You may also reschedule anytime in My Appointments.`,
            accent_color: '#a31f74'
          });
          if (!notifErr) notifiedCount += 1;
        }
        continue;
      }
    }

    if (appt.clientId) {
      const { error: notifErr } = await sb.from('notifications').insert({
        user_id: appt.clientId,
        title: `Therapist Unavailable (${appt.bookingCode || 'Booking'})`,
        detail: `${absentName} is not available on ${dateLabel} for your ${appt.service} at ${appt.time}. Please reschedule or choose another therapist in My Appointments.`,
        accent_color: '#9c2b38'
      });
      if (!notifErr) notifiedCount += 1;
    }
  }

  closeTherapistAbsenceModal();
  await loadAllFromSupabase();

  if (affected.length) {
    showToast(`Marked ${absentName} absent on ${dateLabel}. Reassigned ${reassignedCount}, notified ${notifiedCount} client${notifiedCount === 1 ? '' : 's'}.`);
  } else {
    showToast(`Marked ${absentName} absent on ${dateLabel}.`);
  }
}

async function removeTherapistAbsence(absenceId) {
  const { error } = await sb.from('therapist_absences').delete().eq('id', absenceId);
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast('Absence removed — therapist is available again on that date.');
}

// =========================================================================
// LOYALTY & CARD CODES
// =========================================================================

async function generateNewCardCode(goToTab) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  const code = `DS-${new Date().getFullYear()}-${suffix}`;

  const { error } = await sb.from('card_codes').insert({
    code,
    is_used: false,
    issued_by: state.ownerProfile ? state.ownerProfile.id : null
  });
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast(`Created Card Code: ${code}`);
  if (goToTab) switchScreen('loyalty');
}

function openDeleteCodeModal(code) {
  state.deletingCardCode = code;
  document.getElementById('deleteCodeDesc').textContent = `Remove unused code "${code}"? Clients will no longer be able to use it.`;
  document.getElementById('deleteCodeModal').classList.add('open');
}
function closeDeleteCodeModal() {
  state.deletingCardCode = null;
  document.getElementById('deleteCodeModal').classList.remove('open');
}
async function confirmDeleteCardCode() {
  if (!state.deletingCardCode) return;
  const code = state.deletingCardCode;
  const { error } = await sb.from('card_codes').delete().eq('code', code).eq('is_used', false);
  closeDeleteCodeModal();
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast(`Deleted unused code ${code}.`);
}

function renderLoyaltyScreen() {
  document.getElementById('cardCodeTableBody').innerHTML = state.cardCodes.length ? state.cardCodes.map(c => `
    <tr>
      <td class="nowrap"><code class="code-chip">${escapeHtml(c.code)}</code></td>
      <td class="nowrap"><span class="pill ${c.state === 'unused' ? 'pill-confirmed' : 'pill-locked'}">${c.state === 'unused' ? 'Unused' : 'Used'}</span></td>
      <td class="nowrap">${escapeHtml(c.client)}</td>
      <td class="nowrap" style="text-align:right;">
        <div style="display:inline-flex; align-items:center; gap:8px;">
          <button class="link-action" onclick="navigator.clipboard?.writeText('${escapeHtml(c.code)}'); showToast('Copied ${escapeHtml(c.code)}')">Copy</button>
          ${c.state === 'unused' ? `<button class="svc-btn-delete" onclick="openDeleteCodeModal('${escapeHtml(c.code)}')">Delete</button>` : ''}
        </div>
      </td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="4">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No card codes yet</div>
          <div class="dash-empty-sub">Click <strong>+ Issue Card Code</strong> above to generate a single-use unlock code.</div>
        </div>
      </td>
    </tr>`;

  const selEl = document.getElementById('loyaltyClientSelect');
  if (selEl) {
    selEl.onchange = () => {
      state.selectedLoyaltyClientId = selEl.value;
      renderLoyaltyScreen();
    };
    selEl.innerHTML = state.loyaltyCards.length
      ? state.loyaltyCards.map(c => {
          const label = c.card_status === 'locked' ? 'Locked' : `${c.stamp_count}/10`;
          return `<option value="${escapeHtml(c.client_id)}" ${c.client_id === state.selectedLoyaltyClientId ? 'selected' : ''}>${escapeHtml(c.client_name)} (${label})</option>`;
        }).join('')
      : '<option value="">No clients yet</option>';
  }

  const card = state.loyaltyCards.find(c => c.client_id === state.selectedLoyaltyClientId) || state.loyaltyCards[0];
  const cardEl = document.getElementById('loyaltyPreviewCard');
  const actionEl = document.getElementById('loyaltyActionBar');

  if (!card) {
    cardEl.style.background = 'var(--green-locked)';
    cardEl.innerHTML = `<div style="padding:18px; color:rgba(255,255,255,0.92);">No client loyalty cards yet. Cards appear here automatically when clients register.</div>`;
    actionEl.innerHTML = `<button class="btn-secondary btn-sm" onclick="generateNewCardCode(false)">+ Create First Card Code</button>`;
  } else {
    const isLocked = card.card_status === 'locked';
    cardEl.style.background = isLocked ? 'var(--green-locked)' : '';
    let dots = '';
    for (let i = 1; i <= 10; i++) {
      dots += (!isLocked && i <= card.stamp_count)
        ? `<div class="stamp-dot filled">✓</div>`
        : `<div class="stamp-dot empty">${i}</div>`;
    }
    cardEl.innerHTML = `
      <div class="loyalty-hero-top">
        <div class="loyalty-hero-title">Loyalty Card · ${escapeHtml(card.client_name)}</div>
        <div class="loyalty-hero-brand">${isLocked ? 'Locked' : `${card.stamp_count} / 10 stamps`}</div>
      </div>
      <div class="stamp-row-10">${dots}</div>
      <div class="loyalty-hero-foot">
        <span>Reward: <strong>FREE 30 mins Sauna Bath</strong></span>
        <span>${card.stamp_count >= 10 ? 'Ready to redeem' : ''}</span>
      </div>
    `;
    if (isLocked) {
      actionEl.innerHTML = `
        <span style="font-size:12px; color:var(--ink-secondary);">Locked until the client redeems a Card Code</span>
        <button class="btn-secondary btn-sm" onclick="generateNewCardCode(false)">Issue Card Code</button>
      `;
    } else if (card.stamp_count >= 10) {
      actionEl.innerHTML = `
        <span style="font-size:12px; font-weight:600; color:var(--magenta);">10 stamps reached · Ready to redeem</span>
        <button class="btn-primary btn-sm" onclick="redeemClientReward('${card.client_id}')">Redeem Sauna Reward</button>
      `;
    } else {
      actionEl.innerHTML = `
        <span style="font-size:12px; color:var(--ink-secondary);">${10 - card.stamp_count} more visit${10 - card.stamp_count === 1 ? '' : 's'} until free sauna</span>
        <button class="btn-primary btn-sm" onclick="creditDirectStamp('${card.client_id}')">Verify Visit (+1 Stamp)</button>
      `;
    }
  }

  document.getElementById('auditLogTableBody').innerHTML = state.auditLog.length ? state.auditLog.map(log => `
    <tr>
      <td class="nowrap" style="color:var(--ink-secondary);">${escapeHtml(log.ts)}</td>
      <td class="nowrap cell-main">${escapeHtml(log.client)}</td>
      <td class="nowrap"><span class="pill ${log.action === 'Reward redeemed' ? 'pill-magenta' : 'pill-sage'}">${escapeHtml(log.action)}</span></td>
      <td class="nowrap"><span class="audit-delta-pill">${escapeHtml(log.delta)}</span></td>
      <td class="nowrap">${escapeHtml(log.owner)}</td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="5">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No stamp history yet</div>
          <div class="dash-empty-sub">Every earned stamp and redeemed free sauna reward will be logged here.</div>
        </div>
      </td>
    </tr>`;
}

async function creditDirectStamp(clientId) {
  const { data, error } = await sb.rpc('owner_credit_stamp', { p_client_id: clientId });
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast(data?.reward_ready ? 'Credited +1 stamp (10/10 · Reward ready!).' : `Credited +1 stamp (${data?.stamp_count}/10).`);
}

async function redeemClientReward(clientId) {
  const { error } = await sb.rpc('owner_redeem_reward', { p_client_id: clientId });
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast('FREE 30 mins Sauna Bath redeemed!');
}

// =========================================================================
// REPORTS & SETTINGS
// =========================================================================

function filterApptsByRange(list) {
  const range = document.getElementById('reportsRangeSelect')?.value || 'all';
  if (range === 'all') return list;
  const now = getManilaNow();
  if (range === 'today') return list.filter(a => a.date === now.isoDate);
  if (range === 'month') {
    const prefix = now.isoDate.slice(0, 7);
    return list.filter(a => a.date.startsWith(prefix));
  }
  if (range === '30d') {
    const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    return list.filter(a => a.date >= cutoff);
  }
  return list;
}

function renderReportsScreen() {
  const rangedAppts = filterApptsByRange(state.appointments);
  const counts = { completed: 0, confirmed: 0, pending: 0, canceled: 0 };
  rangedAppts.forEach(a => { if (counts[a.status] !== undefined) counts[a.status] += 1; });
  const total = rangedAppts.length;
  const circ = 2 * Math.PI * 52;
  const seg = n => (total ? (n / total) * circ : 0);
  const cComp = seg(counts.completed);
  const cConf = seg(counts.confirmed);
  const cPend = seg(counts.pending);
  const cCanc = seg(counts.canceled);

  document.getElementById('reportTotalSub').textContent = `${total} booking${total === 1 ? '' : 's'} in selected range`;
  document.getElementById('reportDonutContainer').innerHTML = `
    <svg width="132" height="132" viewBox="0 0 140 140">
      <circle cx="70" cy="70" r="52" fill="none" stroke="#eef1e8" stroke-width="17"/>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#3f6b47" stroke-width="17" stroke-dasharray="${cComp.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 70 70)"/>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#a31f74" stroke-width="17" stroke-dasharray="${cConf.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-cComp).toFixed(1)}" transform="rotate(-90 70 70)"/>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#d8a23a" stroke-width="17" stroke-dasharray="${cPend.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(cComp + cConf)).toFixed(1)}" transform="rotate(-90 70 70)"/>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#b9c3b6" stroke-width="17" stroke-dasharray="${cCanc.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(cComp + cConf + cPend)).toFixed(1)}" transform="rotate(-90 70 70)"/>
      <text x="70" y="67" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="24" font-weight="500" fill="#242b26">${total}</text>
      <text x="70" y="84" text-anchor="middle" font-size="10.5" font-weight="500" fill="#8a958d">Total</text>
    </svg>
    <div class="report-legend-grid">
      <div class="report-stat-tile">
        <span class="report-stat-label"><span class="report-stat-dot" style="background:#3f6b47;"></span>Completed</span>
        <strong class="report-stat-value" style="color:#2f5237;">${counts.completed}</strong>
      </div>
      <div class="report-stat-tile">
        <span class="report-stat-label"><span class="report-stat-dot" style="background:#a31f74;"></span>Confirmed</span>
        <strong class="report-stat-value" style="color:#a31f74;">${counts.confirmed}</strong>
      </div>
      <div class="report-stat-tile">
        <span class="report-stat-label"><span class="report-stat-dot" style="background:#d8a23a;"></span>Pending</span>
        <strong class="report-stat-value" style="color:#8c5c00;">${counts.pending}</strong>
      </div>
      <div class="report-stat-tile">
        <span class="report-stat-label"><span class="report-stat-dot" style="background:#b9c3b6;"></span>Canceled</span>
        <strong class="report-stat-value" style="color:#5a655d;">${counts.canceled}</strong>
      </div>
    </div>
  `;

  const comboMap = new Map();
  rangedAppts.filter(a => a.status !== 'canceled').forEach(a => {
    const k = a.service;
    comboMap.set(k, (comboMap.get(k) || 0) + 1);
  });
  const colors = ['#3f6b47', '#a31f74', '#5e6f62', '#8ab08f'];
  const popular = Array.from(comboMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxPop = popular[0]?.[1] || 1;
  document.getElementById('popularityBarsContainer').innerHTML = popular.length ? `
    <div class="pop-bar-list">
      ${popular.map(([label, cnt], idx) => `
        <div class="pop-bar-item">
          <div class="pop-bar-head">
            <span class="pop-bar-label-wrap">
              <span class="pop-rank-badge">${idx + 1}</span>
              <span style="font-weight:500;">${escapeHtml(label)}</span>
            </span>
            <span class="nowrap" style="font-weight:600; color:var(--green-deep); font-variant-numeric:tabular-nums;">${cnt} booking${cnt === 1 ? '' : 's'}</span>
          </div>
          <div class="pop-bar-track">
            <div class="pop-bar-fill" style="width:${Math.round((cnt / maxPop) * 100)}%; background:${colors[idx % colors.length]};"></div>
          </div>
        </div>
      `).join('')}
    </div>` : `
    <div class="dash-empty-state compact">
      <div class="dash-empty-title">No bookings yet</div>
      <div class="dash-empty-sub">No bookings found in this selected period.</div>
    </div>`;

  const cardByClient = new Map(state.loyaltyCards.map(c => [c.client_id, c]));
  const q = document.getElementById('clientSearchInput').value.trim().toLowerCase();
  const rows = state.profiles
    .filter(p => p.role === 'client')
    .map(p => {
      const cAppts = rangedAppts.filter(a => a.clientId === p.id && a.status !== 'canceled');
      const latest = cAppts[cAppts.length - 1];
      const card = cardByClient.get(p.id);
      const loyalty = !card
        ? 'No card'
        : card.card_status === 'locked'
          ? 'Locked'
          : card.stamp_count >= 10
            ? '10/10 Reward Ready'
            : `${card.stamp_count}/10 Active`;
      return {
        name: p.full_name,
        visits: cAppts.length,
        service: latest ? latest.service : '—',
        loyalty,
        lastVisit: latest ? formatShortDate(latest.date) : '—'
      };
    })
    .filter(c => !q || c.name.toLowerCase().includes(q) || c.service.toLowerCase().includes(q))
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));

  document.getElementById('clientRecordsBody').innerHTML = rows.length ? rows.map(c => {
    const initial = (c.name || 'C').trim().charAt(0).toUpperCase();
    return `
      <tr>
        <td class="nowrap">
          <div class="client-cell-wrap">
            <span class="client-avatar-mini" aria-hidden="true">${escapeHtml(initial)}</span>
            <span class="cell-main">${escapeHtml(c.name)}</span>
          </div>
        </td>
        <td class="nowrap"><span class="visit-count-pill">${c.visits}</span></td>
        <td>${escapeHtml(c.service)}</td>
        <td class="nowrap"><span class="pill ${c.loyalty.includes('Reward') ? 'pill-magenta' : c.loyalty === 'Locked' ? 'pill-locked' : 'pill-confirmed'}">${escapeHtml(c.loyalty)}</span></td>
        <td class="nowrap" style="color:var(--ink-secondary);">${escapeHtml(c.lastVisit)}</td>
      </tr>
    `;
  }).join('') : `
    <tr>
      <td colspan="5">
        <div class="dash-empty-state compact">
          <div class="dash-empty-title">No client records yet</div>
          <div class="dash-empty-sub">Registered clients will appear here automatically.</div>
        </div>
      </td>
    </tr>`;
}

function exportReportsCsv() {
  const ranged = filterApptsByRange(state.appointments);
  if (!ranged.length) return showToast('No bookings to export yet.');
  const rows = [['Booking Code', 'Date', 'Time', 'Client', 'Service', 'Therapist', 'Status', 'Price (PHP)', 'Stamped']];
  ranged.forEach(a => {
    rows.push([a.bookingCode || '', a.date, a.time, a.client, a.service, a.therapist || 'Assigned at Spa', a.status, a.pricePhp.toFixed(2), a.stamped ? 'Yes' : 'No']);
  });
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dialscent-bookings-${getManilaNow().isoDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported CSV summary.');
}

function syncSettingsPreview() {
  document.getElementById('prevAddress').textContent = document.getElementById('setAddress').value || '—';
  document.getElementById('prevHours').textContent = document.getElementById('setHours').value || '—';
  document.getElementById('prevPhone').textContent = document.getElementById('setPhone').value || '—';
  document.getElementById('prevFacebook').textContent = document.getElementById('setFacebook').value || '—';
  document.getElementById('prevRewardRule').textContent = document.getElementById('setRewardRule').value || '—';
}

async function saveSpaSettings() {
  const payload = {
    spa_name: document.getElementById('setSpaName').value.trim(),
    operating_hours: document.getElementById('setHours').value.trim(),
    address: document.getElementById('setAddress').value.trim(),
    phone: document.getElementById('setPhone').value.trim(),
    facebook_page: document.getElementById('setFacebook').value.trim(),
    reward_rule: document.getElementById('setRewardRule').value.trim(),
    loyalty_guide: document.getElementById('setGuide').value
  };
  const { error } = await sb.from('spa_settings').update(payload).eq('id', 1);
  if (error) return showToast(error.message);
  await loadAllFromSupabase();
  showToast('Spa settings saved.');
}

function renderAll() {
  renderDashboard();
  renderAppointments();
  renderServices();
  renderLoyaltyScreen();
  renderReportsScreen();
  syncSettingsPreview();
}

// =========================================================================
// EVENT WIRING & BOOT
// =========================================================================

document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
  btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
});

document.querySelectorAll('#apptStatusPills .tab-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#apptStatusPills .tab-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.apptStatusFilter = btn.dataset.status;
    renderAppointments();
  });
});

document.querySelectorAll('#serviceCatPills .tab-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#serviceCatPills .tab-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.serviceCategoryFilter = btn.dataset.cat;
    renderServices();
  });
});

document.getElementById('notifBellBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  document.getElementById('notifPopover').classList.toggle('open');
});
document.getElementById('notifPopover').addEventListener('click', (e) => {
  e.stopPropagation();
});
document.addEventListener('click', () => {
  document.getElementById('notifPopover').classList.remove('open');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('notifPopover').classList.remove('open');
  }
});

function hideOwnerBootSkeleton() {
  document.body.classList.remove('owner-booting');
  const el = document.getElementById('ownerBootSkeleton');
  if (!el) return;
  el.classList.add('hidden');
  el.setAttribute('aria-busy', 'false');
  setTimeout(() => { el.style.display = 'none'; }, 220);
}

(async function boot() {
  const bootStartedAt = Date.now();
  try {
    document.getElementById('topbarDateText').textContent = formatPrettyDate(getManilaNow().isoDate);
    if (!sb) {
      showToast('Supabase configuration missing.');
      return;
    }
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      const ok = await verifyOwnerProfileAndEnter(session.user, false);
      if (ok) return;
    }
    switchScreen('login');
  } finally {
    const remaining = Math.max(0, 350 - (Date.now() - bootStartedAt));
    if (remaining > 0) await new Promise(r => setTimeout(r, remaining));
    hideOwnerBootSkeleton();
  }
})();
