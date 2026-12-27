// DialScent by Auly — Production Client Web App
// Connected live to Supabase (2-Role SRS Architecture: Client & Owner)

const CATEGORY_DEFS = [
  { id: 'Massage Menu', label: 'Massage Menu', tint: 'tile-sage' },
  { id: 'Spa Combos', label: 'Spa Combos', tint: 'tile-blush' },
  { id: 'Hotel & Home', label: 'Hotel & Home', tint: 'tile-olive' },
  { id: 'Hotel & Home Combos', label: 'H&H Combos', tint: 'tile-cream' }
];

const TIME_SLOTS = [
  { label: '10:00 AM', range: '10:00 AM – 11:00 AM', start: '10:00:00' },
  { label: '11:00 AM', range: '11:00 AM – 12:00 NN', start: '11:00:00' },
  { label: '12:00 PM', range: '12:00 PM – 1:00 PM', start: '12:00:00' },
  { label: '1:00 PM', range: '1:00 PM – 2:00 PM', start: '13:00:00' },
  { label: '2:00 PM', range: '2:00 PM – 3:00 PM', start: '14:00:00' },
  { label: '3:00 PM', range: '3:00 PM – 4:00 PM', start: '15:00:00' },
  { label: '4:00 PM', range: '4:00 PM – 5:00 PM', start: '16:00:00' },
  { label: '5:00 PM', range: '5:00 PM – 6:00 PM', start: '17:00:00' },
  { label: '6:00 PM', range: '6:00 PM – 7:00 PM', start: '18:00:00' },
  { label: '7:00 PM', range: '7:00 PM – 8:00 PM', start: '19:00:00' },
  { label: '8:00 PM', range: '8:00 PM – 9:00 PM', start: '20:00:00' },
  { label: '9:00 PM', range: '9:00 PM – 10:00 PM', start: '21:00:00' }
];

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
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const map = {};
  parts.forEach(p => { map[p.type] = p.value; });
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    isoDate: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute}:${map.second}`
  };
}

const initNow = getManilaNow();

const clientState = {
  screen: 'login',
  session: null,
  profile: null,
  loyaltyCard: null,
  loyaltyTx: [],
  loyaltyHistoryOpen: false,
  services: [],
  therapists: [],
  therapistAbsences: [],
  spaSettings: null,
  appointments: [],
  notifications: [],
  bookedSlots: [],
  aboutCat: 'Massage Menu',
  bookCat: 'Massage Menu',
  selectedServiceId: null,
  bookDurationFilter: null,
  selectedDurationMins: null,
  selectedSigTier: null,
  selectedTherapistId: null,
  bookingQuantity: 1,
  extraBookingServices: [],
  addSvcCat: 'Massage Menu',
  selectedTherapistIds: [],
  bookGuestNames: [''],
  isProfileAutoPrompt: false,
  calYear: initNow.year,
  calMonth: initNow.month, // 1..12
  selectedDate: initNow.isoDate,
  selectedTimeStart: null,
  pendingVerifyEmail: '',
  pendingVerifyType: 'signup',
  isPasswordRecovery: false,
  pendingCancelApptId: null,
  pendingReschedApptId: null,
  reschedBookedSlots: [],
  reschedTimeStart: null,
  realtimeChannel: null,
  catalogChannel: null
};

// =========================================================================
// HELPERS
// =========================================================================

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showClientToast(msg) {
  const el = document.getElementById('mToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window._cToast);
  window._cToast = setTimeout(() => el.classList.remove('show'), 3000);
}

function formatPhp(amount) {
  return '₱' + Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatPhpShort(amount) {
  return '₱' + Number(amount || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 });
}

function toIsoDate(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseIsoDateParts(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    mon: months[dt.getMonth()],
    day: String(dt.getDate()),
    year: String(dt.getFullYear()),
    full: `${days[dt.getDay()]}, ${months[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`
  };
}

function formatMonthLabel(year, month1) {
  return new Date(year, month1 - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatTime12(timeStr) {
  if (!timeStr) return '';
  const parts = String(timeStr).split(':');
  let h = Number(parts[0]);
  const m = parts[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function formatRelativeTime(isoStr) {
  if (!isoStr) return '';
  const diffMs = Date.now() - new Date(isoStr).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return email || '—';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(7, local.length - 2))}${local[local.length - 1]}@${domain}`;
}

function maskPhone(phone) {
  if (!phone) return 'Not set';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return phone;
  return `${'*'.repeat(Math.max(5, digits.length - 2))}${digits.slice(-2)}`;
}

function getGreetingPrefix() {
  const hr = Number(getManilaNow().time.slice(0, 2));
  if (hr < 12) return 'Good morning,';
  if (hr < 18) return 'Good afternoon,';
  return 'Good evening,';
}

function getFirstName() {
  const full = (clientState.profile && clientState.profile.full_name) || '';
  return full.trim().split(/\s+/)[0] || 'Guest';
}

function isCardUnlocked() {
  return Boolean(clientState.loyaltyCard && clientState.loyaltyCard.card_status === 'active');
}

function getSpaPhoneTelHref() {
  const digits = String(clientState.spaSettings?.phone || '').replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : '#';
}

function setBtnBusy(id, busy, labelBusy, labelIdle) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.disabled = busy;
  if (busy && labelBusy) btn.textContent = labelBusy;
  if (!busy && labelIdle) btn.textContent = labelIdle;
}

function togglePwd(id) {
  const inp = document.getElementById(id);
  if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
}

// =========================================================================
// NAVIGATION
// =========================================================================

function formatTodayPretty() {
  return parseIsoDateParts(getManilaNow().isoDate).full;
}

function renderTodayDate() {
  const txt = formatTodayPretty();
  const desk = document.getElementById('clientTopbarDate');
  const mob = document.getElementById('mobileHomeDate');
  if (desk) desk.textContent = txt;
  if (mob) mob.textContent = txt;
}

function toggleClientSidebar() {
  const hidden = document.body.classList.toggle('client-sidebar-hidden');
  const hideBtn = document.getElementById('clientSidebarHideBtn');
  const openBtn = document.getElementById('clientSidebarOpenBtn');
  if (hideBtn) hideBtn.setAttribute('aria-expanded', String(!hidden));
  if (openBtn) openBtn.setAttribute('aria-expanded', String(!hidden));
}

function syncClientDesktopTopbar(screenId) {
  const titleEl = document.getElementById('clientPageTitle');
  const subEl = document.getElementById('clientPageSubtitle');
  const ctaEl = document.getElementById('clientTopCta');
  if (!titleEl || !subEl) return;

  const firstName = typeof getFirstName === 'function' ? getFirstName() : 'Guest';
  const map = {
    home: {
      title: `Welcome, <span class="accent">${escapeHtml(firstName)}</span>`,
      sub: 'Breathe in the calm today.',
      cta: true
    },
    'book-step1': {
      title: 'Book <span class="accent">Appointment</span>',
      sub: 'Choose your treatment, time slot, and preferred therapist.',
      cta: false
    },
    'book-step2': {
      title: 'Book <span class="accent">Appointment</span>',
      sub: 'Pick your preferred date, time slot, and staff.',
      cta: false
    },
    about: {
      title: 'About &amp; <span class="accent">Services</span>',
      sub: 'Explore our spa menu, operating hours, and location.',
      cta: true
    },
    profile: {
      title: 'My <span class="accent">Profile</span>',
      sub: 'Manage your details, loyalty card, and appointments.',
      cta: true
    },
    'loyalty-unlock': {
      title: 'Loyalty <span class="accent">Card</span>',
      sub: 'Unlock your 10-stamp digital card with an in-spa code.',
      cta: true
    }
  };
  const info = map[screenId] || map.home;
  titleEl.innerHTML = info.title;
  subEl.textContent = info.sub;
  if (ctaEl) ctaEl.style.display = info.cta ? 'inline-flex' : 'none';
}

function showScreen(screenId) {
  if (!clientState.session && ['home', 'profile', 'loyalty-unlock'].includes(screenId)) {
    screenId = 'login';
  }
  clientState.screen = screenId;
  document.querySelectorAll('.m-screen').forEach(el => {
    el.classList.toggle('active', el.id === 'screen-' + screenId);
  });

  const navEl = document.getElementById('mBottomNav');
  const clientSidebar = document.getElementById('clientSidebar');
  const desktopTopbar = document.getElementById('desktopTopbar');
  const isAuth = ['login', 'register', 'verify'].includes(screenId);
  document.body.classList.toggle('auth-mode', isAuth);
  if (navEl) navEl.style.display = isAuth ? 'none' : 'grid';
  if (clientSidebar) clientSidebar.style.display = isAuth ? 'none' : 'flex';
  if (desktopTopbar) desktopTopbar.style.display = isAuth ? 'none' : 'flex';
  renderTodayDate();
  if (!isAuth) {
    syncClientDesktopTopbar(screenId);
    if (['home', 'about', 'book-step1', 'book-step2', 'profile', 'loyalty-unlock'].includes(screenId)) {
      try {
        sessionStorage.setItem('ds_client_last_screen', screenId);
        if (screenId === 'book-step2' && clientState.selectedServiceId) {
          sessionStorage.setItem('ds_client_last_svc_id', clientState.selectedServiceId);
        }
      } catch {}
    }
  } else if (['login', 'register', 'verify'].includes(screenId)) {
    try {
      sessionStorage.setItem('ds_client_last_screen', screenId);
    } catch {}
    ensureTurnstileWidget(screenId);
  }

  let activeTab = 'home';
  if (screenId.startsWith('book')) activeTab = 'book';
  else if (screenId === 'about') activeTab = 'about';
  else if (screenId === 'profile' || screenId === 'loyalty-unlock') activeTab = 'profile';

  document.querySelectorAll('.m-nav-tab, .desktop-nav-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === activeTab);
  });

  window.scrollTo(0, 0);

  if (screenId === 'book-step2') {
    fetchBookedSlots();
  }
  if (screenId === 'home') {
    maybePromptIncompleteGoogleProfile();
  }
}

function handleBottomTab(tab) {
  if (tab === 'home') {
    if (!clientState.session) return showScreen('login');
    showScreen('home');
  } else if (tab === 'book') {
    showScreen('book-step1');
  } else if (tab === 'about') {
    showScreen('about');
  } else if (tab === 'profile') {
    if (!clientState.session) {
      showScreen('login');
      showClientToast('Please log in to view your profile.');
      return;
    }
    showScreen('profile');
  }
}

function handleBackFromAbout() {
  showScreen(clientState.session ? 'home' : 'login');
}

function goToBookStep2() {
  if (!clientState.services.length) {
    return showClientToast('No services available right now.');
  }
  if (!clientState.selectedServiceId) {
    return showClientToast('Please select a service first.');
  }
  if (!Array.isArray(clientState.bookGuestNames) || !clientState.bookGuestNames.length) {
    clientState.bookGuestNames = [clientState.profile?.full_name || ''];
  } else if (!clientState.bookGuestNames[0] && clientState.profile?.full_name) {
    clientState.bookGuestNames[0] = clientState.profile.full_name;
  }
  ensureValidSelectedTime();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
  showScreen('book-step2');
}

// =========================================================================
// SUPABASE DATA LOADING & REALTIME
// =========================================================================

function isTherapistAbsentOnDate(therapistId, dateStr) {
  if (!therapistId || !dateStr) return false;
  return clientState.therapistAbsences.some(ab => ab.therapist_id === therapistId && ab.absent_date === dateStr);
}

async function loadPublicCatalog() {
  if (!sb) {
    showClientToast('System configuration missing.');
    return;
  }

  try {
    const [svcRes, therRes, absRes, setRes, slotsRes] = await Promise.all([
      sb.from('services').select('*').eq('is_active', true).order('category').order('name'),
      sb.from('therapist_schedules').select('id, therapist_name, shift_label, work_start, work_end, is_available').eq('is_available', true).order('therapist_name'),
      sb.from('therapist_absences').select('therapist_id, absent_date').gte('absent_date', getManilaNow().isoDate),
      sb.from('spa_settings').select('*').eq('id', 1).maybeSingle(),
      sb.rpc('get_booked_slots', { p_date: clientState.selectedDate, p_therapist_id: null })
    ]);

    if (svcRes.error) throw svcRes.error;
    if (therRes.error) throw therRes.error;
    if (absRes.error) throw absRes.error;
    if (setRes.error) throw setRes.error;

    clientState.services = svcRes.data || [];
    clientState.therapists = therRes.data || [];
    clientState.therapistAbsences = absRes.data || [];
    clientState.spaSettings = setRes.data || null;
    if (!slotsRes.error) clientState.bookedSlots = slotsRes.data || [];

    if (clientState.selectedTherapistId && !clientState.therapists.some(t => t.id === clientState.selectedTherapistId)) {
      clientState.selectedTherapistId = null;
    }

    if (clientState.services.length && !clientState.services.some(s => s.id === clientState.selectedServiceId)) {
      const preferred = clientState.services.find(s => s.category === clientState.bookCat) || clientState.services[0];
      clientState.selectedServiceId = preferred.id;
      clientState.bookCat = preferred.category;
    }

    renderHomeCategories();
    renderAboutScreen();
    renderBookingSteps();
    renderLoyaltyGuide();
    ensureValidSelectedTime();
    renderTimeSlotsAndSummary();
  } catch (err) {
    console.error('Catalog load error:', err);
    showClientToast('Could not load live spa menu. Please refresh.');
  }
}

function renderSlotSkeletons() {
  const timeEl = document.getElementById('clientTimeGrid');
  if (timeEl) {
    timeEl.innerHTML = Array(8).fill('<div class="sk-block sk-slot" aria-hidden="true"></div>').join('');
  }
  const therBox = document.getElementById('clientTherapistContainer');
  if (therBox) {
    therBox.innerHTML = `<div class="therapist-chip-grid">${Array(4).fill('<div class="sk-block sk-chip" aria-hidden="true"></div>').join('')}</div>`;
  }
}

async function fetchBookedSlots() {
  if (!sb) return;
  if (clientState.services.length) {
    renderSlotSkeletons();
  }
  try {
    const { data, error } = await sb.rpc('get_booked_slots', {
      p_date: clientState.selectedDate,
      p_therapist_id: null
    });
    if (error) throw error;
    clientState.bookedSlots = data || [];
    ensureValidSelectedTime();
    renderTimeSlotsAndSummary();
  } catch (err) {
    console.error('Slot check error:', err);
    showClientToast('Could not verify live slot availability.');
  }
}

async function loadClientData() {
  if (!sb || !clientState.session?.user) return;
  const userId = clientState.session.user.id;

  const { data: profile, error: profErr } = await sb
    .from('profiles')
    .select('*')
    .eq('auth_user_id', userId)
    .maybeSingle();

  if (profErr) throw profErr;
  if (!profile) throw new Error('Account profile not found.');

  clientState.profile = profile;

  const [cardRes, txRes, apptRes, notifRes] = await Promise.all([
    sb.from('loyalty_cards').select('*').eq('client_id', profile.id).maybeSingle(),
    sb.from('loyalty_transactions')
      .select('*')
      .eq('client_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(20),
    sb.from('appointments')
      .select('*')
      .eq('client_id', profile.id)
      .order('appointment_date', { ascending: false })
      .order('start_time', { ascending: false }),
    sb.from('notifications')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(30)
  ]);

  if (cardRes.error) throw cardRes.error;
  if (txRes.error) throw txRes.error;
  if (apptRes.error) throw apptRes.error;
  if (notifRes.error) throw notifRes.error;

  clientState.loyaltyCard = cardRes.data || { card_status: 'locked', stamp_count: 0 };
  clientState.loyaltyTx = txRes.data || [];
  clientState.appointments = apptRes.data || [];
  clientState.notifications = notifRes.data || [];

  if (!clientState.bookGuestNames?.length || (!clientState.bookGuestNames[0] && profile.full_name)) {
    clientState.bookGuestNames = [profile.full_name || '', ...(clientState.bookGuestNames || []).slice(1)];
  }

  renderAllClientViews();
  if (clientState.screen === 'home') {
    maybePromptIncompleteGoogleProfile();
  }
}

function clearClientData() {
  clientState.session = null;
  clientState.profile = null;
  clientState.loyaltyCard = null;
  clientState.loyaltyTx = [];
  clientState.loyaltyHistoryOpen = false;
  clientState.appointments = [];
  clientState.notifications = [];
  if (clientState.realtimeChannel && sb) {
    sb.removeChannel(clientState.realtimeChannel);
    clientState.realtimeChannel = null;
  }
  renderAllClientViews();
}

function subscribeCatalogRealtime() {
  if (!sb || clientState.catalogChannel) return;
  clientState.catalogChannel = sb
    .channel('client-public-catalog')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => loadPublicCatalog())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'therapist_schedules' }, () => loadPublicCatalog())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'therapist_absences' }, () => loadPublicCatalog())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'spa_settings' }, () => loadPublicCatalog())
    .subscribe();
}

function subscribeClientRealtime() {
  if (!sb || !clientState.profile) return;
  if (clientState.realtimeChannel) {
    sb.removeChannel(clientState.realtimeChannel);
  }
  const pid = clientState.profile.id;
  clientState.realtimeChannel = sb
    .channel(`client-live-${pid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `client_id=eq.${pid}` }, () => {
      loadClientData();
      fetchBookedSlots();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_cards', filter: `client_id=eq.${pid}` }, () => loadClientData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_transactions', filter: `client_id=eq.${pid}` }, () => loadClientData())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${pid}` }, (payload) => {
      loadClientData();
      if (payload?.new?.title) showClientToast(payload.new.title);
    })
    .subscribe();
}

function renderAllClientViews() {
  renderClientIdentity();
  renderLoyaltyCardViews();
  renderAppointmentsViews();
  renderNotifications();
  if (!['login', 'register', 'verify'].includes(clientState.screen)) {
    syncClientDesktopTopbar(clientState.screen);
  }
}

// =========================================================================
// AUTHENTICATION HANDLERS
// =========================================================================

function showDashboardSkeleton() {
  const el = document.getElementById('dashboardSkeleton');
  if (!el) return;
  el.classList.remove('fading');
  el.classList.add('open');
  el.setAttribute('aria-busy', 'true');
}

function hideDashboardSkeleton() {
  const el = document.getElementById('dashboardSkeleton');
  if (!el || !el.classList.contains('open')) return;
  el.classList.add('fading');
  el.setAttribute('aria-busy', 'false');
  setTimeout(() => {
    el.classList.remove('open', 'fading');
  }, 90);
}

// =========================================================================
// CLOUDFLARE TURNSTILE (EXPLICIT RENDER & SINGLE-USE LIFECYCLE)
// =========================================================================
const TURNSTILE_CONFIG = {
  login: { containerId: 'cfTurnstileLogin', action: 'login' },
  register: { containerId: 'cfTurnstileRegister', action: 'signup' },
  verify: { containerId: 'cfTurnstileVerify', action: 'otp' }
};
const turnstileState = {
  login: { id: null, token: '', retryTimer: null, waiters: [] },
  register: { id: null, token: '', retryTimer: null, waiters: [] },
  verify: { id: null, token: '', retryTimer: null, waiters: [] }
};

function notifyTurnstileWaiters(surface, token) {
  const st = turnstileState[surface];
  if (!st || !st.waiters.length) return;
  const list = st.waiters.splice(0, st.waiters.length);
  list.forEach(fn => fn(token));
}

function ensureTurnstileWidget(surface) {
  const cfg = TURNSTILE_CONFIG[surface];
  const st = turnstileState[surface];
  const sitekey = window.DIALSCENT_TURNSTILE_SITE_KEY;
  if (!cfg || !st || !sitekey) return;
  const container = document.getElementById(cfg.containerId);
  if (!container) return;
  if (st.id !== null) return;
  if (!window.turnstile || typeof window.turnstile.render !== 'function') {
    if (!st.retryTimer) {
      st.retryTimer = setTimeout(() => {
        st.retryTimer = null;
        ensureTurnstileWidget(surface);
      }, 250);
    }
    return;
  }
  try {
    st.id = window.turnstile.render(container, {
      sitekey,
      action: cfg.action,
      theme: 'light',
      size: 'flexible',
      callback: token => {
        st.token = token || '';
        if (st.token) notifyTurnstileWaiters(surface, st.token);
      },
      'expired-callback': () => { st.token = ''; },
      'error-callback': () => {
        st.token = '';
        notifyTurnstileWaiters(surface, '');
      }
    });
  } catch (err) {
    console.warn('Turnstile render skipped:', err);
  }
}

function resetTurnstileWidget(surface) {
  const st = turnstileState[surface];
  if (!st) return;
  st.token = '';
  if (st.id !== null && window.turnstile && typeof window.turnstile.reset === 'function') {
    try { window.turnstile.reset(st.id); } catch {}
  }
}

function waitForTurnstileToken(surface, timeoutMs = 8000) {
  const st = turnstileState[surface];
  if (!st || !window.DIALSCENT_TURNSTILE_SITE_KEY) return Promise.resolve('');
  ensureTurnstileWidget(surface);
  if (st.token) return Promise.resolve(st.token);
  return new Promise(resolve => {
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(val || '');
    };
    const timer = setTimeout(() => finish(''), timeoutMs);
    st.waiters.push(finish);
  });
}

async function handleClientLogin(e) {
  e.preventDefault();
  if (!sb) return;
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPwd').value;
  if (!email || !password) return showClientToast('Enter your email and password.');

  const captchaToken = turnstileState.login.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureTurnstileWidget('login');
    return showClientToast('Please complete the security check first.');
  }

  setBtnBusy('loginSubmitBtn', true, 'Logging in...', 'Log in');
  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined
    });
    if (error) throw error;
    clientState.session = data.session;
    showDashboardSkeleton();
    await Promise.all([
      loadClientData(),
      fetchBookedSlots(),
      new Promise(r => setTimeout(r, 3000))
    ]);
    subscribeClientRealtime();
    document.getElementById('loginPwd').value = '';
    showScreen('home');
    hideDashboardSkeleton();
    showClientToast(`Welcome, ${getFirstName()}!`);
  } catch (err) {
    hideDashboardSkeleton();
    console.error('Login error:', err);
    showClientToast(err.message || 'Invalid email or password.');
  } finally {
    resetTurnstileWidget('login');
    setBtnBusy('loginSubmitBtn', false, '', 'Log in');
  }
}

function showRegEmailWarning(email) {
  const inp = document.getElementById('regEmail');
  const box = document.getElementById('regEmailWarning');
  const txt = document.getElementById('regEmailWarningText');
  if (inp) {
    inp.classList.add('input-warn');
    inp.focus();
  }
  if (txt) {
    txt.textContent = `${email} is already registered. Please log in instead (or sign in with Google).`;
  }
  if (box) box.style.display = 'flex';
}

function clearRegEmailWarning() {
  document.getElementById('regEmail')?.classList.remove('input-warn');
  const box = document.getElementById('regEmailWarning');
  if (box) box.style.display = 'none';
}

function goToLoginWithEmail() {
  const email = document.getElementById('regEmail')?.value.trim() || '';
  const loginEmailInp = document.getElementById('loginEmail');
  if (email && loginEmailInp) loginEmailInp.value = email;
  clearRegEmailWarning();
  showScreen('login');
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

function showSignupCompleteModal(email) {
  clientState.pendingLoginEmail = email || '';
  ['regFirstName', 'regLastName', 'regSuffix', 'regEmail', 'regPhone', 'regPwd'].forEach(id => {
    const inp = document.getElementById(id);
    if (inp) inp.value = '';
  });
  const terms = document.getElementById('regTerms');
  if (terms) terms.checked = false;
  document.querySelectorAll('#otpGrid .otp-cell').forEach(i => { i.value = ''; });
  document.getElementById('signupCompleteSheet')?.classList.add('open');
}

function proceedToLoginAfterSignup() {
  document.getElementById('signupCompleteSheet')?.classList.remove('open');
  const loginEmailInp = document.getElementById('loginEmail');
  const loginPwdInp = document.getElementById('loginPwd');
  if (clientState.pendingLoginEmail && loginEmailInp) {
    loginEmailInp.value = clientState.pendingLoginEmail;
  }
  if (loginPwdInp) loginPwdInp.value = '';
  showScreen('login');
}

async function handleClientRegister(e) {
  e.preventDefault();
  if (!sb) return;
  clearRegEmailWarning();
  const firstName = document.getElementById('regFirstName').value.trim();
  const lastName = document.getElementById('regLastName').value.trim();
  const suffix = document.getElementById('regSuffix').value.trim();
  const fullName = [firstName, lastName, suffix].filter(Boolean).join(' ');
  const email = document.getElementById('regEmail').value.trim();
  const phone = formatPhPhoneValue(document.getElementById('regPhone').value.trim());
  const password = document.getElementById('regPwd').value;
  const termsOk = document.getElementById('regTerms').checked;

  if (!firstName || !lastName || !email || !phone) return showClientToast('Please complete all required fields.');
  if (password.length < 8) return showClientToast('Password must be at least 8 characters.');
  if (!termsOk) return showClientToast('Please agree to the Terms of Service and Privacy Policy.');

  const captchaToken = turnstileState.register.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureTurnstileWidget('register');
    return showClientToast('Please complete the security check first.');
  }

  setBtnBusy('regSubmitBtn', true, 'Creating account...', 'Create account');
  try {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, first_name: firstName, last_name: lastName, suffix: suffix || null, phone },
        ...(captchaToken ? { captchaToken } : {})
      }
    });
    if (error) throw error;

    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      showRegEmailWarning(email);
      showClientToast('This email is already used. Please log in instead.');
      return;
    }

    if (data.session) {
      await sb.auth.signOut();
      clientState.session = null;
      showSignupCompleteModal(email);
    } else {
      clientState.pendingVerifyEmail = email;
      clientState.pendingVerifyType = 'signup';
      document.getElementById('verifyEmailText').textContent = email;
      document.querySelectorAll('#otpGrid .otp-cell').forEach(i => { i.value = ''; });
      clearOtpError();
      showScreen('verify');
      startOtpResendCountdown(20);
      showClientToast('Verification code sent to your email.');
    }
  } catch (err) {
    console.error('Signup error:', err);
    if (/already registered|already exists|already been registered/i.test(err.message || '')) {
      showRegEmailWarning(email);
      showClientToast('This email is already used. Please log in instead.');
    } else {
      showClientToast(err.message || 'Could not create account.');
    }
  } finally {
    resetTurnstileWidget('register');
    setBtnBusy('regSubmitBtn', false, '', 'Create account');
  }
}

let otpResendTimerId = null;

function clearOtpResendCountdown() {
  if (otpResendTimerId) {
    clearInterval(otpResendTimerId);
    otpResendTimerId = null;
  }
  const btn = document.getElementById('resendOtpBtn');
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Resend';
    btn.style.opacity = '';
    btn.style.cursor = '';
    btn.style.textDecoration = 'underline';
  }
}

function startOtpResendCountdown(seconds = 20) {
  clearOtpResendCountdown();
  const btn = document.getElementById('resendOtpBtn');
  if (!btn) return;
  let remaining = Math.max(1, Number(seconds) || 20);
  btn.disabled = true;
  btn.textContent = `Resend in ${remaining}s`;
  btn.style.opacity = '0.55';
  btn.style.cursor = 'not-allowed';
  btn.style.textDecoration = 'none';
  otpResendTimerId = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearOtpResendCountdown();
      return;
    }
    btn.textContent = `Resend in ${remaining}s`;
  }, 1000);
}

function clearOtpError() {
  const alert = document.getElementById('otpErrorAlert');
  if (alert) alert.style.display = 'none';
  document.querySelectorAll('#otpGrid .otp-cell').forEach(i => i.classList.remove('is-invalid'));
}

function showOtpError(message, clearInputs = true) {
  const alert = document.getElementById('otpErrorAlert');
  const text = document.getElementById('otpErrorText');
  if (text) text.textContent = message || 'Invalid or expired verification code. Please try again.';
  if (alert) alert.style.display = 'flex';
  const cells = Array.from(document.querySelectorAll('#otpGrid .otp-cell'));
  cells.forEach(i => {
    i.classList.add('is-invalid');
    if (clearInputs) i.value = '';
  });
  if (clearInputs && cells[0]) cells[0].focus();
}

async function startGoogleOtpChallenge(session) {
  const email = session?.user?.email || '';
  const uid = session?.user?.id || '';
  if (!email) {
    sessionStorage.removeItem('ds_oauth_pending');
    sessionStorage.removeItem('ds_oauth_otp_sent_for');
    sessionStorage.removeItem('ds_oauth_verified_uid');
    sessionStorage.setItem('ds_client_last_screen', 'login');
    sessionStorage.removeItem('ds_client_last_svc_id');
    if (sb) await sb.auth.signOut();
    showScreen('login');
    return;
  }
  clientState.session = null;
  clientState.pendingVerifyEmail = email;
  clientState.pendingVerifyType = 'email';
  const emailTextEl = document.getElementById('verifyEmailText');
  if (emailTextEl) emailTextEl.textContent = email;
  document.querySelectorAll('#otpGrid .otp-cell').forEach(i => { i.value = ''; });
  clearOtpError();
  showScreen('verify');

  if (sessionStorage.getItem('ds_oauth_otp_sent_for') !== uid) {
    const captchaToken = await waitForTurnstileToken('verify', 8000);
    if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
      showClientToast('Complete the security check below, then tap Resend to receive your code.');
      return;
    }
    try {
      const { error } = await sb.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          ...(captchaToken ? { captchaToken } : {})
        }
      });
      if (error) throw error;
      sessionStorage.setItem('ds_oauth_otp_sent_for', uid);
      startOtpResendCountdown(20);
      showClientToast('Verification code sent to your Google email.');
    } catch (err) {
      const msg = String(err.message || '');
      startOtpResendCountdown(20);
      if (/(\d+)\s*second/i.test(msg)) {
        showClientToast('Please wait 20s before requesting another code.');
      } else {
        showClientToast(msg || 'Could not send verification code. Tap Resend in 20s.');
      }
    } finally {
      resetTurnstileWidget('verify');
    }
  } else {
    startOtpResendCountdown(20);
  }
}

async function handleVerifyBack() {
  clearOtpResendCountdown();
  clearOtpError();
  if (clientState.pendingVerifyType === 'email') {
    sessionStorage.removeItem('ds_oauth_pending');
    sessionStorage.removeItem('ds_oauth_otp_sent_for');
    sessionStorage.removeItem('ds_oauth_verified_uid');
    sessionStorage.setItem('ds_client_last_screen', 'login');
    sessionStorage.removeItem('ds_client_last_svc_id');
    clientState.pendingVerifyType = 'signup';
    clientState.pendingVerifyEmail = '';
    clientState.session = null;
    if (sb) await sb.auth.signOut();
    showScreen('login');
  } else {
    showScreen('register');
  }
}

async function handleVerifyOtp() {
  if (!sb) return;
  clearOtpError();
  const email = clientState.pendingVerifyEmail || document.getElementById('verifyEmailText').textContent.trim();
  const verifyType = clientState.pendingVerifyType || 'signup';
  const token = Array.from(document.querySelectorAll('#otpGrid .otp-cell')).map(i => i.value.trim()).join('');
  if (!email) return showClientToast('Please sign in or register again to receive a code.');
  if (token.length !== 6) {
    showOtpError('Enter all 6 digits from your email.', false);
    return showClientToast('Enter all 6 digits from your email.');
  }

  setBtnBusy('verifyOtpBtn', true, 'Verifying...', 'Verify email');
  try {
    const { data, error } = await sb.auth.verifyOtp({ email, token, type: verifyType });
    if (error) throw error;
    clearOtpResendCountdown();
    clearOtpError();

    if (verifyType === 'email') {
      sessionStorage.removeItem('ds_oauth_pending');
      sessionStorage.removeItem('ds_oauth_otp_sent_for');
      if (data?.session?.user?.id) {
        sessionStorage.setItem('ds_oauth_verified_uid', data.session.user.id);
      }
      clientState.session = data.session;
      clientState.pendingVerifyEmail = '';
      clientState.pendingVerifyType = 'signup';
      showDashboardSkeleton();
      await Promise.all([
        loadClientData(),
        fetchBookedSlots(),
        new Promise(r => setTimeout(r, 3000))
      ]);
      subscribeClientRealtime();
      showScreen('home');
      hideDashboardSkeleton();
      showClientToast(`Welcome, ${getFirstName()}!`);
    } else {
      await sb.auth.signOut();
      clientState.session = null;
      clientState.pendingVerifyEmail = '';
      clientState.pendingVerifyType = 'signup';
      showSignupCompleteModal(email);
    }
  } catch (err) {
    hideDashboardSkeleton();
    console.error('OTP error:', err);
    const rawMsg = err.message || '';
    const errMsg = /token has expired|invalid/i.test(rawMsg)
      ? 'Incorrect or expired code. Please try again.'
      : (rawMsg || 'Incorrect or expired code. Please try again.');
    showOtpError(errMsg, true);
    showClientToast(errMsg);
  } finally {
    setBtnBusy('verifyOtpBtn', false, '', 'Verify email');
  }
}

async function handleResendOtp() {
  if (!sb) return;
  const btn = document.getElementById('resendOtpBtn');
  if (btn && btn.disabled) return;
  const email = clientState.pendingVerifyEmail || document.getElementById('verifyEmailText').textContent.trim();
  const verifyType = clientState.pendingVerifyType || 'signup';
  if (!email) return showClientToast('Enter your email on the login or registration screen first.');
  const captchaToken = turnstileState.verify.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureTurnstileWidget('verify');
    return showClientToast('Please complete the security check first.');
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
    btn.style.opacity = '0.55';
    btn.style.cursor = 'not-allowed';
    btn.style.textDecoration = 'none';
  }
  try {
    const { error } = verifyType === 'email'
      ? await sb.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: false,
            ...(captchaToken ? { captchaToken } : {})
          }
        })
      : await sb.auth.resend({
          type: 'signup',
          email,
          options: captchaToken ? { captchaToken } : undefined
        });
    if (error) throw error;
    clearOtpError();
    startOtpResendCountdown(20);
    showClientToast('New verification code sent.');
  } catch (err) {
    const msg = String(err.message || '');
    const waitMatch = msg.match(/(\d+)\s*second/i);
    if (waitMatch) {
      startOtpResendCountdown(20);
      showClientToast('Please wait 20s before requesting another code.');
    } else {
      clearOtpResendCountdown();
      showClientToast(msg || 'Could not resend code right now.');
    }
  } finally {
    resetTurnstileWidget('verify');
  }
}

async function handleClientForgotPassword() {
  if (!sb) return;
  const email = document.getElementById('loginEmail').value.trim();
  if (!email) return showClientToast('Enter your email address first.');
  const captchaToken = turnstileState.login.token;
  if (window.DIALSCENT_TURNSTILE_SITE_KEY && !captchaToken) {
    ensureTurnstileWidget('login');
    return showClientToast('Please complete the security check above first.');
  }
  try {
    const redirectTo = window.location.origin.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;
    const opts = {
      ...(redirectTo ? { redirectTo } : {}),
      ...(captchaToken ? { captchaToken } : {})
    };
    const { error } = await sb.auth.resetPasswordForEmail(email, Object.keys(opts).length ? opts : undefined);
    if (error) throw error;
    showClientToast('Password reset link sent to your email.');
  } catch (err) {
    showClientToast(err.message || 'Could not send reset email.');
  } finally {
    resetTurnstileWidget('login');
  }
}

function closePwdResetCompleteModal() {
  document.getElementById('pwdResetCompleteSheet')?.classList.remove('open');
  showScreen('login');
  const loginEmailInp = document.getElementById('loginEmail');
  const loginPwdInp = document.getElementById('loginPwd');
  if (loginPwdInp) loginPwdInp.value = '';
  if (loginEmailInp && loginEmailInp.value.trim()) {
    loginPwdInp?.focus();
  } else {
    loginEmailInp?.focus();
  }
}

async function handleUpdatePassword(e) {
  e.preventDefault();
  if (!sb) return;
  const password = document.getElementById('newRecoveryPwd').value;
  if (password.length < 8) return showClientToast('Password must be at least 8 characters.');

  setBtnBusy('saveRecoveryPwdBtn', true, 'Updating...', 'Update password');
  try {
    const userEmail = clientState.session?.user?.email || (await sb.auth.getUser())?.data?.user?.email || '';
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
    document.getElementById('resetPwdSheet')?.classList.remove('open');
    document.getElementById('newRecoveryPwd').value = '';
    clientState.isPasswordRecovery = false;
    await sb.auth.signOut();
    clearClientData();
    if (window.location.hash) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    const loginEmailInp = document.getElementById('loginEmail');
    const loginPwdInp = document.getElementById('loginPwd');
    if (userEmail && loginEmailInp) loginEmailInp.value = userEmail;
    if (loginPwdInp) loginPwdInp.value = '';
    showScreen('login');
    document.getElementById('pwdResetCompleteSheet')?.classList.add('open');
  } catch (err) {
    showClientToast(err.message || 'Could not update password.');
  } finally {
    setBtnBusy('saveRecoveryPwdBtn', false, '', 'Update password');
  }
}

async function handleSocialAuth(provider) {
  if (!sb) return showClientToast('Supabase is not configured.');
  try {
    sessionStorage.setItem('ds_oauth_pending', '1');
    sessionStorage.removeItem('ds_oauth_verified_uid');
    sessionStorage.setItem('ds_client_last_screen', 'login');
    sessionStorage.removeItem('ds_client_last_svc_id');
    sessionStorage.removeItem('ds_oauth_otp_sent_for');
    const redirectTo = window.location.origin.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;
    const { error } = await sb.auth.signInWithOAuth({
      provider,
      options: redirectTo ? { redirectTo } : undefined
    });
    if (error) throw error;
  } catch (err) {
    sessionStorage.removeItem('ds_oauth_pending');
    console.error('OAuth error:', err);
    const label = provider.charAt(0).toUpperCase() + provider.slice(1);
    showClientToast(err.message || `${label} sign-in is not enabled yet. Use email & password or enable ${label} in Supabase Auth.`);
  }
}

function openMenuDrawer() {
  const userBox = document.getElementById('drawerUserBox');
  const navList = document.getElementById('drawerNavList');
  const foot = document.getElementById('drawerFooterAction');
  if (userBox) {
    const first = getFirstName();
    const initial = first.charAt(0).toUpperCase() || '?';
    const sub = clientState.profile
      ? (isCardUnlocked() ? `${clientState.loyaltyCard?.stamp_count || 0}/10 stamps · Active` : 'Loyalty card locked')
      : 'Guest visitor';
    userBox.innerHTML = `
      <div class="m-drawer-avatar">${escapeHtml(initial)}</div>
      <div style="min-width:0;">
        <div style="font-size:13.5px; font-weight:700; color:var(--green-deep); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(clientState.profile?.full_name || 'Guest')}</div>
        <div style="font-size:11px; color:var(--ink-secondary);">${escapeHtml(sub)}</div>
      </div>
    `;
  }
  if (navList) {
    navList.innerHTML = `
      <button type="button" class="m-drawer-item" onclick="closeMenuDrawer(); handleBottomTab('home');">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        Home
      </button>
      <button type="button" class="m-drawer-item" onclick="closeMenuDrawer(); showScreen('book-step1');">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        Book Appointment
      </button>
      <button type="button" class="m-drawer-item" onclick="closeMenuDrawer(); showScreen('about');">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        About &amp; Full Services
      </button>
      <button type="button" class="m-drawer-item" onclick="closeMenuDrawer(); showScreen(isCardUnlocked() ? 'profile' : 'loyalty-unlock');">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="3"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
        Loyalty Card
      </button>
      <button type="button" class="m-drawer-item" onclick="closeMenuDrawer(); handleBottomTab('profile');">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        Profile &amp; Appointments
      </button>
    `;
  }
  if (foot) {
    foot.innerHTML = clientState.session
      ? `<button type="button" class="m-btn-logout" onclick="closeMenuDrawer(); handleClientLogout();">Log out</button>`
      : `<button type="button" class="m-btn-primary" onclick="closeMenuDrawer(); showScreen('login');">Log in</button>`;
  }
  document.getElementById('menuDrawer')?.classList.add('open');
}

function closeMenuDrawer() {
  document.getElementById('menuDrawer')?.classList.remove('open');
}

async function handleClientLogout() {
  sessionStorage.removeItem('ds_oauth_pending');
  sessionStorage.removeItem('ds_oauth_otp_sent_for');
  sessionStorage.removeItem('ds_oauth_verified_uid');
  sessionStorage.setItem('ds_client_last_screen', 'login');
  sessionStorage.removeItem('ds_client_last_svc_id');
  if (sb) await sb.auth.signOut();
  clearClientData();
  showScreen('login');
  showClientToast('Logged out safely.');
}

// =========================================================================
// RENDERERS: IDENTITY, LOYALTY, APPOINTMENTS, NOTIFICATIONS
// =========================================================================

function renderClientIdentity() {
  const gt = document.getElementById('homeGreetingTime');
  const gn = document.getElementById('homeGreetingName');
  const av = document.getElementById('profileAvatar');
  const pg = document.getElementById('profileGreeting');
  const pe = document.getElementById('profileEmail');
  const pp = document.getElementById('profilePhone');

  const first = getFirstName();
  if (gt) gt.textContent = getGreetingPrefix();
  if (gn) gn.textContent = first;
  if (av) av.textContent = first.charAt(0).toUpperCase() || '?';
  if (pg) pg.textContent = `Hi, ${first}!`;
  if (pe) pe.textContent = clientState.profile ? maskEmail(clientState.profile.email) : '—';
  if (pp) pp.textContent = clientState.profile ? maskPhone(clientState.profile.phone) : '—';

  const sbInit = document.getElementById('sidebarClientInitial');
  const sbName = document.getElementById('sidebarClientName');
  const sbRole = document.getElementById('sidebarClientRole');
  if (sbInit) sbInit.textContent = first.charAt(0).toUpperCase() || '?';
  if (sbName) sbName.textContent = clientState.profile?.full_name || 'Guest';
  if (sbRole) sbRole.textContent = clientState.session ? 'Client' : 'Guest';

  const deskAuthBtn = document.getElementById('desktopAuthBtn');
  if (deskAuthBtn) {
    if (clientState.session) {
      deskAuthBtn.textContent = 'Log out';
      deskAuthBtn.onclick = handleClientLogout;
    } else {
      deskAuthBtn.textContent = 'Log in';
      deskAuthBtn.onclick = () => showScreen('login');
    }
  }
}

function renderLoyaltyCardViews() {
  const homeContainer = document.getElementById('homeLoyaltyCardContainer');
  const profileContainer = document.getElementById('profileLoyaltyContainer');
  const card = clientState.loyaltyCard || { card_status: 'locked', stamp_count: 0 };
  const unlocked = isCardUnlocked();
  const stamps = Math.max(0, Math.min(10, Number(card.stamp_count || 0)));
  const left = Math.max(0, 10 - stamps);
  const pct = Math.round((stamps / 10) * 100);
  const rewardRule = clientState.spaSettings?.reward_rule || 'Collect 10 verified stamps to earn a FREE 30 mins Sauna Bath';

  const ruleEl = document.getElementById('unlockRewardRule');
  if (ruleEl) ruleEl.textContent = rewardRule;

  if (homeContainer) {
    if (!unlocked) {
      homeContainer.innerHTML = `
        <div class="m-loyalty-card locked">
          <div class="m-loyalty-top">
            <div class="m-loyalty-title">Loyalty Card</div>
            <span class="m-locked-pill">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              Locked
            </span>
          </div>
          <div class="m-stamps-10">${'<div class="m-stamp empty"></div>'.repeat(10)}</div>
          <div class="m-card-foot">
            <span style="line-height:1.3;">Unlock to collect<br/>10 sauna stamps.</span>
            <button type="button" class="m-white-pill-btn" onclick="showScreen('loyalty-unlock')">Unlock card</button>
          </div>
        </div>
      `;
    } else {
      let dots = '';
      for (let i = 1; i <= 10; i++) {
        dots += i <= stamps ? '<div class="m-stamp filled">✓</div>' : '<div class="m-stamp empty"></div>';
      }
      homeContainer.innerHTML = `
        <div class="m-loyalty-card">
          <div class="m-loyalty-top">
            <div class="m-loyalty-title">Loyalty Card</div>
            <div style="font-size:11px; opacity:0.86;">dialScent by Auly</div>
          </div>
          <div class="m-stamps-10">${dots}</div>
          <div class="m-card-foot">
            <strong>${stamps} of 10 stamps</strong>
            <span style="opacity:0.9;">${left === 0 ? 'Ready: FREE 30 mins Sauna Bath!' : `${left} left: FREE 30 mins Sauna Bath`}</span>
          </div>
        </div>
      `;
    }
  }

  if (profileContainer) {
    if (!unlocked) {
      profileContainer.innerHTML = `
        <div class="m-loyalty-card locked">
          <div class="m-loyalty-top" style="margin-bottom:10px;">
            <div class="m-loyalty-title" style="font-size:20px;">Loyalty Card</div>
            <span class="m-locked-pill">Locked</span>
          </div>
          <div class="m-card-foot">
            <span style="line-height:1.35;">Ask the spa desk for your single-use code to unlock stamps.</span>
            <button type="button" class="m-white-pill-btn" onclick="showScreen('loyalty-unlock')">Unlock card</button>
          </div>
        </div>
      `;
    } else {
      const txHtml = clientState.loyaltyTx.length
        ? clientState.loyaltyTx.map(tx => {
            const dt = new Date(tx.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const label = tx.action_type === 'reward_redeemed' ? 'Free Sauna Redeemed (-10)' : '+1 Verified Stamp';
            return `
              <div style="display:flex; justify-content:space-between; font-size:11px; background:rgba(255,255,255,0.14); padding:7px 10px; border-radius:10px;">
                <span>${escapeHtml(label)} · ${escapeHtml(dt)}</span>
                <strong>${tx.stamps_after}/10</strong>
              </div>
            `;
          }).join('')
        : '<div style="font-size:11px; opacity:0.86; text-align:center;">No stamp activity yet.</div>';

      profileContainer.innerHTML = `
        <div class="m-loyalty-card">
          <div class="m-loyalty-top" style="margin-bottom:10px;">
            <div class="m-loyalty-title" style="font-size:20px;">Loyalty Card</div>
            <span style="font-size:12px; font-weight:600;">${stamps} of 10 stamps</span>
          </div>
          <div style="height:9px; border-radius:999px; background:rgba(255,255,255,0.22); overflow:hidden; margin-bottom:10px;">
            <div style="height:100%; width:${pct}%; background:#ffffff; border-radius:999px; transition:width 0.25s ease;"></div>
          </div>
          <div style="font-size:11.5px; opacity:0.92;">
            ${left === 0
              ? 'Ready to redeem <strong>FREE 30 mins Sauna Bath</strong> at the spa!'
              : `${left} more stamp${left === 1 ? '' : 's'} to unlock <strong>FREE 30 mins Sauna Bath</strong>`}
          </div>
          <button type="button" class="history-toggle-btn" onclick="toggleLoyaltyHistory()">
            ${clientState.loyaltyHistoryOpen ? 'Hide stamp history ▲' : `View stamp history (${clientState.loyaltyTx.length}) ▼`}
          </button>
          ${clientState.loyaltyHistoryOpen ? `<div class="history-list-box">${txHtml}</div>` : ''}
        </div>
      `;
    }
  }
}

function toggleLoyaltyHistory() {
  clientState.loyaltyHistoryOpen = !clientState.loyaltyHistoryOpen;
  renderLoyaltyCardViews();
}

function renderLoyaltyGuide() {
  const guideEl = document.getElementById('unlockGuideList');
  if (!guideEl) return;
  const raw = clientState.spaSettings?.loyalty_guide ||
    '1. Visit DialScent by Auly and ask for your single-use card code.\n2. Enter the code below to unlock 10-stamp tracking.';
  guideEl.innerHTML = String(raw).split('\n').map(l => l.trim()).filter(Boolean).map(line => {
    const match = line.match(/^(\d+\.)\s*(.*)$/);
    return match
      ? `<div><strong>${escapeHtml(match[1])}</strong> ${escapeHtml(match[2])}</div>`
      : `<div>${escapeHtml(line)}</div>`;
  }).join('');
}

function parseDurationMinsFromLabel(label) {
  const txt = String(label || '').trim().toLowerCase();
  const hrMatch = txt.match(/(\d+(?:\.\d+)?)\s*(?:hrs?|hr|h)/);
  if (hrMatch) return Math.round(Number(hrMatch[1]) * 60);
  const minMatch = txt.match(/(\d+)\s*(?:mins?|min|m)/);
  if (minMatch) return Number(minMatch[1]);
  return 60;
}

function formatBookedTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString('en-US', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  } catch {
    return d.toLocaleDateString('en-US');
  }
}

function renderAppointmentsViews() {
  const upcoming = clientState.appointments
    .filter(a => a.status === 'pending' || a.status === 'confirmed')
    .sort((a, b) => `${a.appointment_date} ${a.start_time}`.localeCompare(`${b.appointment_date} ${b.start_time}`));

  const homeCard = document.getElementById('homeUpcomingCard');
  if (homeCard) {
    const next = upcoming[0];
    if (!next) {
      homeCard.innerHTML = `
        <div class="m-card m-appt-row" onclick="showScreen('book-step1')">
          <div class="m-date-box" style="background:var(--bg-subtle); color:var(--ink-muted);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:13px; font-weight:700; color:var(--green-deep);">No upcoming appointments</div>
            <div style="font-size:11.5px; color:var(--ink-secondary); margin-top:2px;">Tap to browse services and reserve a slot</div>
          </div>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6d7870" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        </div>
      `;
    } else {
      const p = parseIsoDateParts(next.appointment_date);
      const mins = parseDurationMinsFromLabel(next.duration_label);
      const timeRange = next.start_time ? formatSlotRange(next.start_time, mins) : '—';
      homeCard.innerHTML = `
        <div class="m-card m-appt-row" onclick="showScreen('profile')">
          <div class="m-date-box"><span class="mo">${escapeHtml(p.mon)}</span><span class="dy">${escapeHtml(p.day)}</span></div>
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
              <div style="font-size:13.5px; font-weight:700; color:var(--magenta); line-height:1.25;">${escapeHtml(next.service_name)}</div>
              <span class="m-appt-price">${escapeHtml(formatPhp(next.price_php || 0))}</span>
            </div>
            <div style="font-size:11.5px; color:var(--ink-secondary); margin-top:3px;">${escapeHtml(p.full)} · ${escapeHtml(timeRange)}</div>
            <div style="font-size:11px; color:var(--ink-secondary); margin-top:2px;">Therapist: ${escapeHtml(next.therapist_name || 'Any Available')}</div>
            <div style="margin-top:5px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span class="m-status-pill ${escapeHtml(next.status)}">${escapeHtml(next.status)}</span>
              ${next.duration_label ? `<span class="m-appt-dur-pill">${escapeHtml(next.duration_label)}</span>` : ''}
              ${next.booking_code ? `<span style="font-size:10px; color:var(--ink-muted);">${escapeHtml(next.booking_code)}</span>` : ''}
            </div>
          </div>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6d7870" stroke-width="2" style="flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>
        </div>
      `;
    }
  }

  const listEl = document.getElementById('profileApptList');
  if (listEl) {
    if (!clientState.appointments.length) {
      listEl.innerHTML = '<div class="m-card m-empty-box">No appointments yet. Book your first relaxing visit!</div>';
      return;
    }
    listEl.innerHTML = clientState.appointments.map(a => {
      const p = parseIsoDateParts(a.appointment_date);
      const mins = parseDurationMinsFromLabel(a.duration_label);
      const timeRange = a.start_time ? formatSlotRange(a.start_time, mins) : '—';
      const canReschedule = a.status === 'pending';
      const canCancel = a.status === 'pending' || a.status === 'confirmed';
      return `
        <div class="m-card m-appt-detail-card">
          <div class="m-appt-detail-head">
            <div class="m-date-box"><span class="mo">${escapeHtml(p.mon)}</span><span class="dy">${escapeHtml(p.day)}</span></div>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
                <div style="font-size:13.5px; font-weight:700; color:var(--magenta); line-height:1.25;">${escapeHtml(a.service_name)}</div>
                <span class="m-appt-price">${escapeHtml(formatPhp(a.price_php || 0))}</span>
              </div>
              <div style="margin-top:5px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="m-status-pill ${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
                ${a.group_code ? `<span class="m-group-pill">Group · ${escapeHtml(a.group_code)}</span>` : ''}
                ${a.stamp_credited ? '<span class="m-appt-stamp-badge">+1 Stamp</span>' : ''}
              </div>
            </div>
          </div>
          <div class="m-appt-detail-grid">
            <div class="m-appt-kv"><span>Guest</span><strong>${escapeHtml(a.client_name || '—')}</strong></div>
            <div class="m-appt-kv"><span>Date</span><strong>${escapeHtml(p.full)}</strong></div>
            <div class="m-appt-kv"><span>Time</span><strong>${escapeHtml(timeRange)}</strong></div>
            <div class="m-appt-kv"><span>Duration</span><strong>${escapeHtml(a.duration_label || '—')}</strong></div>
            <div class="m-appt-kv"><span>Therapist</span><strong>${escapeHtml(a.therapist_name || 'Any Available')}</strong></div>
            <div class="m-appt-kv"><span>Reference</span><strong>${escapeHtml(a.booking_code || '—')}</strong></div>
            <div class="m-appt-kv"><span>Booked</span><strong>${escapeHtml(formatBookedTimestamp(a.created_at))}</strong></div>
          </div>
          ${canCancel ? `
            <div class="m-appt-detail-actions">
              ${canReschedule
                ? `<button type="button" class="m-mini-btn" data-resched-id="${escapeHtml(a.id)}">Reschedule</button>`
                : `<button type="button" class="m-mini-btn is-locked" disabled title="Confirmed appointments can no longer be rescheduled"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Reschedule locked</span></button>`
              }
              <button type="button" class="m-mini-btn danger" data-cancel-id="${escapeHtml(a.id)}">Cancel</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-resched-id]').forEach(btn => {
      btn.addEventListener('click', () => openReschedModal(btn.dataset.reschedId));
    });
    listEl.querySelectorAll('[data-cancel-id]').forEach(btn => {
      btn.addEventListener('click', () => openCancelApptModal(btn.dataset.cancelId));
    });
  }
}

function renderNotifications() {
  const unread = clientState.notifications.filter(n => !n.is_read).length;
  ['notifDotHome', 'notifDotAbout', 'notifDotProfile', 'notifDotDesktop'].forEach(id => {
    const dot = document.getElementById(id);
    if (dot) dot.style.display = unread > 0 ? 'block' : 'none';
  });
  const markBtn = document.getElementById('notifMarkReadBtn');
  if (markBtn) markBtn.style.display = unread > 0 ? 'inline-flex' : 'none';

  const listEl = document.getElementById('notifSheetList');
  if (!listEl) return;
  if (!clientState.session) {
    listEl.innerHTML = '<div class="m-empty-box">Log in to receive booking and loyalty stamp updates.</div>';
    return;
  }
  if (!clientState.notifications.length) {
    listEl.innerHTML = '<div class="m-empty-box">No notifications yet.</div>';
    return;
  }
  listEl.innerHTML = clientState.notifications.map(n => `
    <div class="m-card ${n.is_read ? '' : 'notif-unread-bar'}" style="padding:10px 12px;">
      <div style="display:flex; justify-content:space-between; gap:8px; align-items:baseline;">
        <strong style="font-size:12px;">${escapeHtml(n.title)}</strong>
        <span style="font-size:10px; color:var(--ink-muted); white-space:nowrap;">${escapeHtml(formatRelativeTime(n.created_at))}</span>
      </div>
      <div style="color:var(--ink-secondary); font-size:11px; margin-top:2px;">${escapeHtml(n.detail)}</div>
    </div>
  `).join('');
}

async function openNotifSheet() {
  document.getElementById('notifSheet')?.classList.add('open');
  if (sb && clientState.profile) {
    const { data, error } = await sb
      .from('notifications')
      .select('*')
      .eq('user_id', clientState.profile.id)
      .order('created_at', { ascending: false })
      .limit(30);
    if (!error && data) {
      clientState.notifications = data;
      renderNotifications();
    }
  }
}

function closeNotifSheet() {
  document.getElementById('notifSheet')?.classList.remove('open');
}

async function markAllNotificationsRead() {
  if (!sb || !clientState.profile) return;
  const { error } = await sb
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', clientState.profile.id)
    .eq('is_read', false);
  if (error) return showClientToast('Could not update notifications.');
  clientState.notifications = clientState.notifications.map(n => ({ ...n, is_read: true }));
  renderNotifications();
}

// =========================================================================
// EDIT PROFILE, RESCHEDULE & CANCEL MODALS
// =========================================================================

function splitLegacyFullName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function maybePromptIncompleteGoogleProfile() {
  const profile = clientState.profile;
  const user = clientState.session?.user;
  if (!profile || !user || clientState.screen !== 'home') return;
  if (document.getElementById('editProfileSheet')?.classList.contains('open')) return;
  const provider = user?.app_metadata?.provider || '';
  const providers = Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : [];
  const isGoogleUser = provider === 'google' || providers.includes('google');
  if (!isGoogleUser) return;
  const promptKey = 'dialscent_profile_prompted_' + profile.id;
  if (localStorage.getItem(promptKey) === '1') return;
  const missingLast = !String(profile.last_name || '').trim();
  const missingPhone = !String(profile.phone || '').trim();
  if (!missingLast && !missingPhone) return;
  openEditProfileModal(true);
}

function openEditProfileModal(isAutoPrompt = false) {
  if (!clientState.profile) return showScreen('login');
  const p = clientState.profile;
  clientState.isProfileAutoPrompt = Boolean(isAutoPrompt);

  const fallback = splitLegacyFullName(p.full_name);
  const firstVal = p.first_name || fallback.first;
  const lastVal = p.last_name || (p.first_name ? '' : fallback.last);
  const suffixVal = p.suffix || '';

  const titleEl = document.getElementById('editProfileTitle');
  const hintEl = document.getElementById('editProfileHint');
  if (titleEl) titleEl.textContent = isAutoPrompt ? 'Complete your profile' : 'Edit profile';
  if (hintEl) {
    if (isAutoPrompt) {
      hintEl.textContent = 'Add your real full name and mobile number so DialScent can easily track your bookings.';
      hintEl.style.display = 'block';
    } else {
      hintEl.textContent = '';
      hintEl.style.display = 'none';
    }
  }

  document.getElementById('editProfileFirstName').value = firstVal;
  document.getElementById('editProfileLastName').value = lastVal;
  document.getElementById('editProfileSuffix').value = suffixVal;
  document.getElementById('editProfilePhone').value = formatPhPhoneValue(p.phone || '');
  document.getElementById('editProfileSheet')?.classList.add('open');
}

function closeEditProfileModal() {
  if (clientState.isProfileAutoPrompt && clientState.profile?.id) {
    localStorage.setItem('dialscent_profile_prompted_' + clientState.profile.id, '1');
  }
  clientState.isProfileAutoPrompt = false;
  document.getElementById('editProfileSheet')?.classList.remove('open');
}

async function handleSaveProfile(e) {
  e.preventDefault();
  if (!sb || !clientState.session) return;
  const firstName = document.getElementById('editProfileFirstName').value.trim();
  const lastName = document.getElementById('editProfileLastName').value.trim();
  const suffix = document.getElementById('editProfileSuffix').value.trim();
  const phone = formatPhPhoneValue(document.getElementById('editProfilePhone').value.trim());

  if (!firstName) return showClientToast('First name is required.');
  if (!lastName) return showClientToast('Last name is required.');
  if (phone.replace(/\D/g, '').length < 10) return showClientToast('Enter a valid mobile number.');

  const fullName = [firstName, lastName, suffix].filter(Boolean).join(' ');
  const prevName = (clientState.profile?.full_name || '').trim();

  setBtnBusy('editProfileSaveBtn', true, 'Saving...', 'Save');
  try {
    const { data, error } = await sb
      .from('profiles')
      .update({
        first_name: firstName,
        last_name: lastName,
        suffix: suffix || null,
        full_name: fullName,
        phone
      })
      .eq('auth_user_id', clientState.session.user.id)
      .select('*')
      .single();
    if (error) throw error;
    clientState.profile = data;
    if (data?.id) {
      localStorage.setItem('dialscent_profile_prompted_' + data.id, '1');
    }
    const curBooker = (clientState.bookGuestNames?.[0] || '').trim();
    if (!curBooker || curBooker === prevName) {
      clientState.bookGuestNames[0] = data.full_name;
    }
    clientState.isProfileAutoPrompt = false;
    renderClientIdentity();
    renderGuestDetailsBox();
    renderTimeSlotsAndSummary();
    closeEditProfileModal();
    showClientToast('Profile updated.');
  } catch (err) {
    showClientToast(err.message || 'Could not update profile.');
  } finally {
    setBtnBusy('editProfileSaveBtn', false, '', 'Save');
  }
}

async function openReschedModal(apptId) {
  const appt = clientState.appointments.find(a => a.id === apptId);
  if (!appt) return;
  if (appt.status !== 'pending') {
    showClientToast(appt.status === 'confirmed'
      ? 'This booking is already confirmed and can no longer be rescheduled.'
      : 'Only pending bookings can be rescheduled.');
    return;
  }
  clientState.pendingReschedApptId = apptId;
  const today = getManilaNow().isoDate;

  document.getElementById('reschedApptTitle').textContent = `${appt.service_name} (${appt.booking_code || 'Booking'})`;
  const dateInp = document.getElementById('reschedDate');
  dateInp.min = today;
  dateInp.value = appt.appointment_date >= today ? appt.appointment_date : today;

  const therSel = document.getElementById('reschedTherapist');
  if (therSel) {
    therSel.dataset.preferred = appt.therapist_id || '';
  }

  clientState.reschedTimeStart = null;
  document.getElementById('reschedSheet')?.classList.add('open');
  await refreshReschedSlots();
}

function closeReschedModal() {
  clientState.pendingReschedApptId = null;
  document.getElementById('reschedSheet')?.classList.remove('open');
}

function renderReschedTherapistOptions(dateVal) {
  const therSel = document.getElementById('reschedTherapist');
  if (!therSel) return;

  if (!clientState.therapists.length) {
    therSel.innerHTML = '<option value="">Any Available (Assigned at Spa)</option>';
    therSel.value = '';
    return;
  }

  const prevVal = therSel.value || therSel.dataset.preferred || '';
  therSel.dataset.preferred = '';

  const evaluated = clientState.therapists.map(t => ({
    therapist: t,
    status: evaluateTherapistStatus(t, dateVal, clientState.reschedTimeStart, clientState.reschedBookedSlots)
  }));
  const openCount = evaluated.filter(x => x.status.available).length;
  const anyLabel = clientState.reschedTimeStart
    ? (openCount > 0 ? `Any Available (${openCount} open)` : 'No therapists available')
    : 'Pick a time first';

  therSel.innerHTML = `<option value="" ${openCount === 0 && clientState.reschedTimeStart ? 'disabled' : ''}>${escapeHtml(anyLabel)}</option>` +
    evaluated.map(({ therapist: t, status: st }) =>
      `<option value="${escapeHtml(t.id)}" ${st.available ? '' : 'disabled'}>${escapeHtml(t.therapist_name)} · ${st.available ? 'Available' : 'Unavailable'}</option>`
    ).join('');

  const stillOpen = prevVal && evaluated.some(x => x.therapist.id === prevVal && x.status.available);
  therSel.value = stillOpen ? prevVal : '';
}

async function refreshReschedSlots() {
  if (!sb || !clientState.pendingReschedApptId) return;
  const appt = clientState.appointments.find(a => a.id === clientState.pendingReschedApptId);
  const dateVal = document.getElementById('reschedDate').value;

  try {
    const { data, error } = await sb.rpc('get_booked_slots', {
      p_date: dateVal,
      p_therapist_id: null
    });
    if (error) throw error;
    let booked = Array.isArray(data) ? data.slice() : [];
    // Exclude this appointment's own current slot so keeping same slot/therapist isn't blocked
    if (appt && appt.appointment_date === dateVal && appt.therapist_id) {
      const idx = booked.findIndex(b => b.therapist_id === appt.therapist_id && b.start_time === appt.start_time);
      if (idx >= 0) booked.splice(idx, 1);
    }
    clientState.reschedBookedSlots = booked;
  } catch (err) {
    console.error('Reschedule slot check error:', err);
    clientState.reschedBookedSlots = [];
  }

  const grid = document.getElementById('reschedTimeGrid');
  const firstOpen = [];
  grid.innerHTML = TIME_SLOTS.map(slot => {
    const st = evaluateSlotStatus(slot.start, dateVal, null, clientState.reschedBookedSlots);
    if (st.available) firstOpen.push(slot.start);
    const active = st.available && clientState.reschedTimeStart === slot.start;
    return `<button type="button" class="time-pill-btn ${active ? 'selected' : ''}" data-rtime="${slot.start}" ${st.available ? '' : 'disabled'}>${escapeHtml(st.available ? slot.range : `${slot.label} (${st.reason})`)}</button>`;
  }).join('');

  if (!clientState.reschedTimeStart || !firstOpen.includes(clientState.reschedTimeStart)) {
    clientState.reschedTimeStart = firstOpen[0] || null;
    if (clientState.reschedTimeStart) {
      grid.querySelector(`[data-rtime="${clientState.reschedTimeStart}"]`)?.classList.add('selected');
    }
  }

  grid.querySelectorAll('[data-rtime]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      clientState.reschedTimeStart = btn.dataset.rtime;
      grid.querySelectorAll('.time-pill-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      renderReschedTherapistOptions(dateVal);
    });
  });

  renderReschedTherapistOptions(dateVal);
  document.getElementById('reschedSaveBtn').disabled = !clientState.reschedTimeStart;
}

async function confirmRescheduleAppointment(e) {
  e.preventDefault();
  if (!sb || !clientState.pendingReschedApptId || !clientState.reschedTimeStart) return;
  const appt = clientState.appointments.find(a => a.id === clientState.pendingReschedApptId);
  if (appt && appt.status !== 'pending') {
    closeReschedModal();
    showClientToast('This booking is already confirmed and can no longer be rescheduled.');
    return;
  }
  const dateVal = document.getElementById('reschedDate').value;
  const therId = document.getElementById('reschedTherapist')?.value || null;

  setBtnBusy('reschedSaveBtn', true, 'Saving...', 'Save new time');
  try {
    const { error } = await sb.rpc('client_reschedule_appointment', {
      p_appointment_id: clientState.pendingReschedApptId,
      p_appointment_date: dateVal,
      p_start_time: clientState.reschedTimeStart,
      p_therapist_id: therId
    });
    if (error) throw error;
    closeReschedModal();
    await loadClientData();
    await fetchBookedSlots();
    showClientToast('Appointment rescheduled (pending spa confirmation).');
  } catch (err) {
    showClientToast(err.message || 'Could not reschedule appointment.');
    await refreshReschedSlots();
  } finally {
    setBtnBusy('reschedSaveBtn', false, '', 'Save new time');
  }
}

function openCancelApptModal(apptId) {
  const appt = clientState.appointments.find(a => a.id === apptId);
  if (!appt) return;
  clientState.pendingCancelApptId = apptId;
  const p = parseIsoDateParts(appt.appointment_date);
  const therTxt = appt.therapist_name ? ` with ${appt.therapist_name}` : '';
  document.getElementById('cancelApptSummary').textContent =
    `Cancel ${appt.service_name}${therTxt} on ${p.full} at ${formatTime12(appt.start_time)}?`;
  document.getElementById('cancelApptSheet')?.classList.add('open');
}

function closeCancelApptModal() {
  clientState.pendingCancelApptId = null;
  document.getElementById('cancelApptSheet')?.classList.remove('open');
}

async function confirmCancelAppointment() {
  if (!sb || !clientState.pendingCancelApptId) return;
  setBtnBusy('cancelApptConfirmBtn', true, 'Canceling...', 'Yes, cancel');
  try {
    const { error } = await sb.rpc('client_cancel_appointment', {
      p_appointment_id: clientState.pendingCancelApptId
    });
    if (error) throw error;
    closeCancelApptModal();
    await loadClientData();
    await fetchBookedSlots();
    showClientToast('Appointment canceled.');
  } catch (err) {
    showClientToast(err.message || 'Could not cancel appointment.');
  } finally {
    setBtnBusy('cancelApptConfirmBtn', false, '', 'Yes, cancel');
  }
}

// =========================================================================
// RENDERERS: CATALOG, ABOUT, BOOKING
// =========================================================================

function getCategoryStats() {
  return CATEGORY_DEFS.map(def => {
    const items = clientState.services.filter(s => s.category === def.id);
    const minPrice = items.length ? Math.min(...items.map(i => Number(i.price_php || 0))) : 0;
    return {
      ...def,
      count: items.length,
      from: minPrice > 0 ? `from ${formatPhpShort(minPrice)}` : 'view menu'
    };
  });
}

function getCategoryIconSvg(catId) {
  switch (catId) {
    case 'Spa Combos':
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7L12 3z"/><path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7L19 15z"/></svg>';
    case 'Hotel & Home':
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/></svg>';
    case 'Hotel & Home Combos':
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>';
    case 'Massage Menu':
    default:
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';
  }
}

function renderHomeCategories() {
  const total = clientState.services.length;
  const su = document.getElementById('homeSeeAllServices');
  if (su) su.textContent = `See all (${total}) →`;

  const grid = document.getElementById('homeCatGrid');
  if (!grid) return;
  grid.innerHTML = getCategoryStats().map(c => {
    const unitLabel = c.count === 1 ? 'treatment' : 'treatments';
    const priceHtml = /^from\s+/i.test(c.from)
      ? `Starts at <strong>${escapeHtml(c.from.replace(/^from\s+/i, ''))}</strong>`
      : 'Browse menu';
    return `
    <div class="m-cat-card ${escapeHtml(c.tint)}" data-open-cat="${escapeHtml(c.id)}" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}">
      <div class="cat-bento-head">
        <div class="cat-bento-left">
          <div class="cat-bento-ico" aria-hidden="true">${getCategoryIconSvg(c.id)}</div>
          <span class="cat-bento-title">${escapeHtml(c.label)}</span>
        </div>
        <svg class="cat-bento-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
      </div>
      <div class="cat-bento-stat">
        <span class="cat-bento-num">${c.count}</span>
        <span class="cat-bento-unit">${unitLabel}</span>
      </div>
      <div class="cat-bento-foot">
        <span class="cat-bento-from">${priceHtml}</span>
        <span class="cat-bento-cta" aria-hidden="true">Explore</span>
      </div>
    </div>
  `;
  }).join('');

  grid.querySelectorAll('[data-open-cat]').forEach(card => {
    card.addEventListener('click', () => openAboutCategory(card.dataset.openCat));
  });
}

function openAboutCategory(catId) {
  clientState.aboutCat = catId;
  renderAboutServices();
  showScreen('about');
  requestAnimationFrame(() => {
    document.getElementById('aboutCatPills')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function renderAboutScreen() {
  const s = clientState.spaSettings;
  if (s) {
    document.getElementById('aboutAddress').textContent = s.address || '—';
    document.getElementById('aboutHours').textContent = s.operating_hours || '—';
    document.getElementById('aboutMapLabel').textContent = s.spa_name || 'DialScent by Auly';
    document.getElementById('aboutPhoneFb').innerHTML =
      `${escapeHtml(s.phone || '—')} · <span style="color:var(--magenta);">${escapeHtml(s.facebook_page || '')}</span>`;
    document.getElementById('aboutCallBtn').href = getSpaPhoneTelHref();
    const q = encodeURIComponent(`${s.spa_name || 'DialScent by Auly'}, ${s.address || ''}`);
    document.getElementById('aboutMapLink').href = `https://www.google.com/maps/search/?api=1&query=${q}`;
  }
  renderAboutServices();
}

function renderServiceRatePills(svc, filterMins = null, interactive = false) {
  const opts = getServiceDurationOptions(svc, clientState.selectedTimeStart);
  const shown = (filterMins && opts.some(o => o.mins === filterMins))
    ? opts.filter(o => o.mins === filterMins)
    : opts;
  if (interactive && shown.length > 1) {
    const isCardSelected = clientState.selectedServiceId === svc.id;
    const activeDur = isCardSelected ? getActiveDurationOption(svc, clientState.selectedTimeStart).mins : null;
    return shown.map(o => {
      const isPillSelected = isCardSelected && activeDur === o.mins;
      return `<button type="button" class="svc-rate-pill svc-rate-pill-btn ${isPillSelected ? 'selected' : ''}" data-pick-pill-svc="${escapeHtml(svc.id)}" data-pick-pill-dur="${o.mins}">${escapeHtml(o.label)} · ₱${Number(o.price).toLocaleString('en-PH', { maximumFractionDigits: 0 })}</button>`;
    }).join('');
  }
  return shown.map(o =>
    `<span class="svc-rate-pill">${escapeHtml(o.label)} · ₱${Number(o.price).toLocaleString('en-PH', { maximumFractionDigits: 0 })}</span>`
  ).join('');
}

function sortCategoryServices(catId, items) {
  const list = Array.isArray(items) ? items.slice() : [];
  if (catId === 'Massage Menu') {
    const order = { 'MSG-1': 1, 'MSG-3': 2, 'MSG-5': 3, 'MSG-4': 4, 'MSG-2': 5, 'MSG-6': 6 };
    return list.sort((a, b) => (order[a.code] ?? 99) - (order[b.code] ?? 99) || String(a.name).localeCompare(String(b.name)));
  }
  if (catId === 'Hotel & Home') {
    return list.sort((a, b) => {
      if (a.code === 'HHM-1') return -1;
      if (b.code === 'HHM-1') return 1;
      return String(a.name).localeCompare(String(b.name));
    });
  }
  return list;
}

function renderAboutServices() {
  const pillsEl = document.getElementById('aboutCatPills');
  if (pillsEl) {
    pillsEl.innerHTML = getCategoryStats().map(c => `
      <button type="button" class="cat-pill ${clientState.aboutCat === c.id ? 'active' : ''}" data-about-cat="${escapeHtml(c.id)}">
        ${escapeHtml(c.label)} (${c.count})
      </button>
    `).join('');
    pillsEl.querySelectorAll('[data-about-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        clientState.aboutCat = btn.dataset.aboutCat;
        renderAboutServices();
      });
    });
  }

  const items = sortCategoryServices(
    clientState.aboutCat,
    clientState.services.filter(s => s.category === clientState.aboutCat)
  );
  document.getElementById('aboutCatCount').textContent = `${items.length} service${items.length === 1 ? '' : 's'}`;
  const listEl = document.getElementById('aboutServiceList');
  if (!items.length) {
    listEl.innerHTML = '<div class="m-card m-empty-box">No services available in this category yet.</div>';
    return;
  }
  listEl.innerHTML = items.map(s => `
    <div class="about-svc-row" data-book-svc="${escapeHtml(s.id)}">
      <div style="min-width:0;">
        <div style="font-size:13px; font-weight:600; color:var(--magenta); line-height:1.25;">${escapeHtml(s.name)}</div>
        <div class="svc-rate-pills">${renderServiceRatePills(s)}</div>
      </div>
      <span style="font-size:12px; font-weight:700; color:var(--green-deep); white-space:nowrap;">Book →</span>
    </div>
  `).join('');
  listEl.querySelectorAll('[data-book-svc]').forEach(row => {
    row.addEventListener('click', () => bookSpecificService(row.dataset.bookSvc));
  });
}

function openBookCategory(catId) {
  clientState.bookCat = catId;
  clientState.bookDurationFilter = null;
  const first = clientState.services.find(s => s.category === catId);
  if (first) clientState.selectedServiceId = first.id;
  renderBookingSteps();
  showScreen('book-step1');
}

function bookSpecificService(svcId) {
  const svc = clientState.services.find(s => s.id === svcId);
  if (svc) {
    clientState.bookCat = svc.category;
    clientState.selectedServiceId = svc.id;
  }
  renderBookingSteps();
  showScreen('book-step1');
}

function getSignatureTimeRestriction(svc, durationMins) {
  if (!svc || svc.code !== 'MSG-1' || Number(durationMins) !== 60) return null;
  return clientState.selectedSigTier || 'day';
}

function countOpenTherapistsForSlot(startTime, dateStr, bookedList) {
  if (!clientState.therapists.length) return 5;
  const booked = Array.isArray(bookedList) ? bookedList : [];
  return clientState.therapists.filter(t =>
    t.work_start <= startTime &&
    t.work_end > startTime &&
    !isTherapistAbsentOnDate(t.id, dateStr) &&
    !booked.some(b => b.therapist_id === t.id && b.start_time === startTime)
  ).length;
}

function evaluateSlotStatus(startTime, dateStr, therapistId, bookedList, sigTier = null, requiredCount = 1) {
  const now = getManilaNow();
  if (dateStr < now.isoDate) return { available: false, reason: 'Past' };
  if (dateStr === now.isoDate && startTime <= now.time) return { available: false, reason: 'Passed' };

  if (sigTier === 'day' && startTime >= '17:00:00') {
    return { available: false, reason: '5 PM+ rate' };
  }
  if (sigTier === 'evening' && startTime < '17:00:00') {
    return { available: false, reason: 'Day rate' };
  }

  const booked = Array.isArray(bookedList) ? bookedList : [];

  if (therapistId) {
    const t = clientState.therapists.find(item => item.id === therapistId);
    if (!t) return { available: false, reason: 'Unavailable' };
    if (isTherapistAbsentOnDate(therapistId, dateStr)) return { available: false, reason: 'Unavailable' };
    if (!(t.work_start <= startTime && t.work_end > startTime)) {
      return { available: false, reason: 'Off shift' };
    }
    const taken = booked.some(b => b.therapist_id === therapistId && b.start_time === startTime);
    if (taken) return { available: false, reason: 'Booked' };
    return { available: true, reason: '' };
  }

  // "Any Available" — allow booking when no named therapists are configured yet
  if (!clientState.therapists.length) {
    return { available: true, reason: '' };
  }

  const onShift = clientState.therapists.filter(t =>
    t.work_start <= startTime &&
    t.work_end > startTime &&
    !isTherapistAbsentOnDate(t.id, dateStr)
  );
  if (!onShift.length) return { available: false, reason: 'Unavailable' };

  const openCount = countOpenTherapistsForSlot(startTime, dateStr, booked);
  if (openCount <= 0) return { available: false, reason: 'Full' };
  if (requiredCount > 1 && openCount < requiredCount) {
    return { available: false, reason: `Only ${openCount} left` };
  }
  return { available: true, reason: '' };
}

function evaluateTherapistStatus(therapist, dateStr, startTime, bookedList) {
  if (isTherapistAbsentOnDate(therapist.id, dateStr)) {
    return { available: false, reason: 'Unavailable' };
  }
  if (!startTime) return { available: false, reason: 'Pick a time first' };
  if (!(therapist.work_start <= startTime && therapist.work_end > startTime)) {
    return { available: false, reason: 'Off shift' };
  }
  const booked = Array.isArray(bookedList) ? bookedList : [];
  if (booked.some(b => b.therapist_id === therapist.id && b.start_time === startTime)) {
    return { available: false, reason: 'Booked' };
  }
  return { available: true, reason: 'Available' };
}

function getTotalBookingGuests() {
  const primary = Math.max(1, clientState.bookingQuantity || 1);
  const extra = (clientState.extraBookingServices || []).reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);
  return primary + extra;
}

function getServiceOptionByMins(svc, startTime, durationMins) {
  if (!svc) return { mins: 60, label: '1 hr', price: 0 };
  const raw = String(svc.rate_text || '');
  const re = /(\d+(?:\.\d+)?)\s*(?:hrs?|hr|h)\s*₱\s*([\d,]+(?:\.\d+)?)/gi;
  let match;
  let firstOpt = null;
  while ((match = re.exec(raw)) !== null) {
    const mins = Math.round(Number(match[1]) * 60);
    if (!mins) continue;
    let price = Number(String(match[2]).replace(/,/g, ''));
    if (svc.code === 'MSG-1' && mins === 60 && startTime && startTime >= '17:00:00') {
      price = 448;
    }
    const opt = { mins, label: formatDurationLabel(mins), price };
    if (!firstOpt) firstOpt = opt;
    if (durationMins && mins === Number(durationMins)) return opt;
  }
  return firstOpt || { mins: Number(svc.duration_mins || 60), label: formatDurationLabel(svc.duration_mins || 60), price: Number(svc.price_php || 0) };
}

function ensureValidSelectedTime() {
  const svc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  const activeDur = getActiveDurationOption(svc, clientState.selectedTimeStart);
  const sigTier = getSignatureTimeRestriction(svc, activeDur.mins);
  const reqQty = getTotalBookingGuests();

  if (!clientState.selectedTimeStart ||
      !evaluateSlotStatus(clientState.selectedTimeStart, clientState.selectedDate, null, clientState.bookedSlots, sigTier, reqQty).available) {
    const firstOpen = TIME_SLOTS.find(s =>
      evaluateSlotStatus(s.start, clientState.selectedDate, null, clientState.bookedSlots, sigTier, reqQty).available
    );
    clientState.selectedTimeStart = firstOpen ? firstOpen.start : null;
  }

  if (Array.isArray(clientState.selectedTherapistIds) && clientState.selectedTherapistIds.length) {
    clientState.selectedTherapistIds = clientState.selectedTherapistIds.filter(tid => {
      const ther = clientState.therapists.find(t => t.id === tid);
      return ther && evaluateTherapistStatus(ther, clientState.selectedDate, clientState.selectedTimeStart, clientState.bookedSlots).available;
    }).slice(0, reqQty);
  } else {
    clientState.selectedTherapistIds = [];
  }
  clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;
}

function changeBookMonth(delta) {
  const now = getManilaNow();
  let y = clientState.calYear;
  let m = clientState.calMonth + delta;
  if (m < 1) { m = 12; y -= 1; }
  if (m > 12) { m = 1; y += 1; }
  if (y < now.year || (y === now.year && m < now.month)) return;
  clientState.calYear = y;
  clientState.calMonth = m;
  renderBookingCalendar();
}

function renderBookingCalendar() {
  const now = getManilaNow();
  const label = document.getElementById('bookCalMonthLabel');
  const prevBtn = document.getElementById('calPrevBtn');
  const calEl = document.getElementById('clientCalGrid');
  if (!calEl) return;

  if (label) label.textContent = formatMonthLabel(clientState.calYear, clientState.calMonth);
  if (prevBtn) prevBtn.disabled = (clientState.calYear === now.year && clientState.calMonth === now.month);

  const firstDow = new Date(clientState.calYear, clientState.calMonth - 1, 1).getDay();
  const daysInMonth = new Date(clientState.calYear, clientState.calMonth, 0).getDate();
  let html = '<div></div>'.repeat(firstDow);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toIsoDate(clientState.calYear, clientState.calMonth, d);
    const isPast = iso < now.isoDate;
    const isToday = iso === now.isoDate;
    const isSelected = iso === clientState.selectedDate;
    html += `<button type="button" class="m-cal-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" data-pick-date="${iso}" ${isPast ? 'disabled' : ''}>${d}</button>`;
  }
  calEl.innerHTML = html;
  calEl.querySelectorAll('[data-pick-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      clientState.selectedDate = btn.dataset.pickDate;
      renderBookingCalendar();
      fetchBookedSlots();
    });
  });
}

function formatDurationLabel(mins) {
  const m = Number(mins || 60);
  if (m === 60) return '1 hr';
  if (m === 90) return '1.5 hrs';
  if (m === 120) return '2 hrs';
  return `${m} mins`;
}

function getServiceDurationOptions(svc, startTime) {
  if (!svc) return [];
  const raw = String(svc.rate_text || '');
  const opts = [];
  const seen = new Set();
  const re = /(\d+(?:\.\d+)?)\s*(?:hrs?|hr|h)\s*₱\s*([\d,]+(?:\.\d+)?)/gi;
  let match;
  while ((match = re.exec(raw)) !== null) {
    const hours = Number(match[1]);
    const mins = Math.round(hours * 60);
    if (!mins || seen.has(mins)) continue;
    seen.add(mins);
    let price = Number(String(match[2]).replace(/,/g, ''));
    if (svc.code === 'MSG-1' && mins === 60) {
      const isEvening = clientState.selectedSigTier
        ? clientState.selectedSigTier === 'evening'
        : Boolean(startTime && startTime >= '17:00:00');
      if (isEvening) price = 448;
    }
    opts.push({ mins, label: formatDurationLabel(mins), price });
  }
  if (!opts.length) {
    const fallbackMins = Number(svc.duration_mins || 60);
    opts.push({
      mins: fallbackMins,
      label: formatDurationLabel(fallbackMins),
      price: Number(svc.price_php || 0)
    });
  }
  return opts.sort((a, b) => a.mins - b.mins);
}

function getActiveDurationOption(svc, startTime) {
  const opts = getServiceDurationOptions(svc, startTime);
  if (!opts.length) return { mins: 60, label: '1 hr', price: 0, isMulti: false };
  const found = opts.find(o => o.mins === clientState.selectedDurationMins) || opts[0];
  return { ...found, isMulti: opts.length > 1 };
}

function formatSlotRange(startTime, durationMins) {
  if (!startTime) return '';
  const [hh, mm] = String(startTime).split(':').map(Number);
  const startTotal = (hh || 0) * 60 + (mm || 0);
  const endTotal = startTotal + Number(durationMins || 60);
  const fmt = (total) => {
    const h24 = Math.floor(total / 60) % 24;
    const m = total % 60;
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  };
  return `${fmt(startTotal)} – ${fmt(endTotal)}`;
}

function renderSignatureRateList(svc, isSelectedCard = false, filterMins = null) {
  let rows = [];
  if (svc.code === 'MSG-1') {
    rows = [
      { label: '10:00 AM – 4:59 PM', priceText: '₱398 / hr', mins: 60, tier: 'day' },
      { label: '5:00 PM onwards', priceText: '₱448 / hr', mins: 60, tier: 'evening' },
      { label: '1.5 hrs', priceText: '₱648', mins: 90, tier: '' },
      { label: '2 hrs', priceText: '₱848', mins: 120, tier: '' }
    ];
  } else if (svc.code === 'HHM-1') {
    rows = [
      { label: '1 hr', priceText: '₱698', mins: 60, tier: '' },
      { label: '1.5 hrs', priceText: '₱898', mins: 90, tier: '' },
      { label: '2 hrs', priceText: '₱1,098', mins: 120, tier: '' }
    ];
  } else {
    rows = getServiceDurationOptions(svc, clientState.selectedTimeStart).map(o => ({
      label: o.label,
      priceText: `₱${Number(o.price).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`,
      mins: o.mins,
      tier: ''
    }));
  }
  const activeDurMins = getActiveDurationOption(svc, clientState.selectedTimeStart).mins;
  const activeTier = clientState.selectedSigTier || (clientState.selectedTimeStart && clientState.selectedTimeStart >= '17:00:00' ? 'evening' : 'day');
  return rows.map(row => {
    const isRowBlocked = Boolean(filterMins && row.mins !== filterMins);
    const isRowSelected = Boolean(isSelectedCard && !isRowBlocked && activeDurMins === row.mins && (svc.code === 'MSG-1' && row.mins === 60 ? activeTier === row.tier : true));
    return `
      <button type="button" class="svc-sig-rate-row svc-sig-rate-btn ${isRowSelected ? 'selected' : ''} ${isRowBlocked ? 'blocked' : ''}" data-pick-sig-svc="${escapeHtml(svc.id)}" data-pick-sig-dur="${row.mins}" data-pick-sig-tier="${row.tier}" ${isRowBlocked ? 'disabled' : ''}>
        <span class="svc-sig-rate-left">
          <span class="sig-rate-radio" aria-hidden="true"></span>
          <span>${escapeHtml(row.label)}</span>
        </span>
        <strong>${escapeHtml(row.priceText)}</strong>
      </button>
    `;
  }).join('');
}

function renderDurationOptions() {
  const svc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  const opts = getServiceDurationOptions(svc, clientState.selectedTimeStart);
  if (clientState.bookDurationFilter && opts.some(o => o.mins === clientState.bookDurationFilter)) {
    clientState.selectedDurationMins = clientState.bookDurationFilter;
  } else if (opts.length && !opts.some(o => o.mins === clientState.selectedDurationMins)) {
    clientState.selectedDurationMins = opts[0].mins;
  }

  const dd2 = document.getElementById('bookStep2DurationDropdown');
  const show = opts.length > 1;
  if (dd2) dd2.style.display = show ? 'block' : 'none';

  if (!window._durDdListenerBound) {
    window._durDdListenerBound = true;
    document.addEventListener('click', () => {
      document.querySelectorAll('.dur-dd.open').forEach(el => el.classList.remove('open'));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.dur-dd.open').forEach(el => el.classList.remove('open'));
      }
    });
  }

  const active = opts.find(o => o.mins === clientState.selectedDurationMins) || opts[0];
  const priceFmt = (p) => `₱${Number(p).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
  const markup = show && active ? `
    <button type="button" class="dur-dd-trigger" aria-haspopup="listbox" aria-expanded="false">
      <span class="dur-dd-trigger-left">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span>${escapeHtml(active.label)}</span>
      </span>
      <span class="dur-dd-trigger-right">
        <span class="dur-dd-price-pill">${escapeHtml(priceFmt(active.price))}</span>
        <svg class="dur-dd-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </span>
    </button>
    <div class="dur-dd-menu" role="listbox">
      ${opts.map(o => {
        const isSel = o.mins === active.mins;
        return `
          <button type="button" class="dur-dd-option ${isSel ? 'selected' : ''}" role="option" aria-selected="${isSel}" data-pick-dur="${o.mins}">
            <span>${escapeHtml(o.label)}</span>
            <span class="dur-dd-opt-right">
              <span>${escapeHtml(priceFmt(o.price))}</span>
              ${isSel ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
            </span>
          </button>
        `;
      }).join('')}
    </div>
  ` : '';

  if (dd2) {
    dd2.classList.remove('open');
    dd2.innerHTML = markup;
    const trigger = dd2.querySelector('.dur-dd-trigger');
    if (trigger) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !dd2.classList.contains('open');
        document.querySelectorAll('.dur-dd.open').forEach(el => {
          el.classList.remove('open');
          el.querySelector('.dur-dd-trigger')?.setAttribute('aria-expanded', 'false');
        });
        if (willOpen) {
          dd2.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });
    }
    dd2.querySelectorAll('[data-pick-dur]').forEach(optBtn => {
      optBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clientState.selectedDurationMins = Number(optBtn.dataset.pickDur);
        dd2.classList.remove('open');
        ensureValidSelectedTime();
        renderDurationOptions();
        renderTimeSlotsAndSummary();
      });
    });
  }
}

function renderBookingSteps() {
  const pillsEl = document.getElementById('bookCatPills');
  if (pillsEl) {
    pillsEl.innerHTML = getCategoryStats().map(c => `
      <button type="button" class="cat-pill ${clientState.bookCat === c.id ? 'active' : ''}" data-book-cat="${escapeHtml(c.id)}">
        ${escapeHtml(c.label)} (${c.count})
      </button>
    `).join('');
    pillsEl.querySelectorAll('[data-book-cat]').forEach(btn => {
      btn.addEventListener('click', () => openBookCategory(btn.dataset.bookCat));
    });
  }

  const catItems = sortCategoryServices(
    clientState.bookCat,
    clientState.services.filter(s => s.category === clientState.bookCat)
  );
  const availDurations = Array.from(new Set(
    catItems.flatMap(s => getServiceDurationOptions(s, clientState.selectedTimeStart).map(o => o.mins))
  )).sort((a, b) => a - b);

  if (clientState.bookDurationFilter && !availDurations.includes(clientState.bookDurationFilter)) {
    clientState.bookDurationFilter = null;
  }

  const filterRow = document.getElementById('bookDurFilterRow');
  if (filterRow) {
    if (availDurations.length <= 1) {
      filterRow.style.display = 'none';
      filterRow.innerHTML = '';
    } else {
      filterRow.style.display = 'flex';
      filterRow.innerHTML = `
        <button type="button" class="dur-filter-pill ${clientState.bookDurationFilter === null ? 'active' : ''}" data-dur-filter="">All</button>
        ${availDurations.map(m => `
          <button type="button" class="dur-filter-pill ${clientState.bookDurationFilter === m ? 'active' : ''}" data-dur-filter="${m}">${escapeHtml(formatDurationLabel(m))}</button>
        `).join('')}
      `;
      filterRow.querySelectorAll('[data-dur-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.durFilter ? Number(btn.dataset.durFilter) : null;
          clientState.bookDurationFilter = val;
          if (val !== null) {
            clientState.selectedDurationMins = val;
            const curSvc = catItems.find(s => s.id === clientState.selectedServiceId);
            const curSupports = curSvc && getServiceDurationOptions(curSvc, clientState.selectedTimeStart).some(o => o.mins === val);
            if (!curSupports) {
              const firstMatch = catItems.find(s => getServiceDurationOptions(s, clientState.selectedTimeStart).some(o => o.mins === val));
              if (firstMatch) clientState.selectedServiceId = firstMatch.id;
            }
          }
          renderBookingSteps();
        });
      });
    }
  }

  const hintEl = document.getElementById('bookSvcScrollHint');
  if (hintEl) {
    const matchCount = clientState.bookDurationFilter
      ? catItems.filter(s => getServiceDurationOptions(s, clientState.selectedTimeStart).some(o => o.mins === clientState.bookDurationFilter)).length
      : catItems.length;
    hintEl.textContent = clientState.bookDurationFilter
      ? `${matchCount} of ${catItems.length} available`
      : `${catItems.length} item${catItems.length === 1 ? '' : 's'}`;
  }

  const step1Section = document.getElementById('screen-book-step1');
  const svcBox = document.getElementById('clientServiceChoices');
  if (svcBox) {
    const featuredSvc = catItems.find(s => s.code === 'MSG-1' || s.code === 'HHM-1');
    const useSigLayout = Boolean(featuredSvc);
    const useInlineOddCta = !useSigLayout && catItems.length > 0 && (catItems.length % 2 === 1);
    svcBox.classList.toggle('has-signature-layout', useSigLayout);
    if (step1Section) step1Section.classList.toggle('signature-desktop-active', useSigLayout || useInlineOddCta);

    const buildCardHtml = (s, isFeaturedCard = false, extraClass = '', extraStyle = '') => {
      const svcOpts = getServiceDurationOptions(s, clientState.selectedTimeStart);
      const isBlocked = Boolean(clientState.bookDurationFilter && !svcOpts.some(o => o.mins === clientState.bookDurationFilter));
      const onlyLabel = `${svcOpts.map(o => o.label).join(' / ')} only`;
      const rightIndicator = isBlocked
        ? `<span class="svc-blocked-tag">${escapeHtml(onlyLabel)}</span>`
        : '<div class="radio-dot"></div>';
      const styleAttr = extraStyle ? ` style="${extraStyle}"` : '';

      if (isFeaturedCard) {
        const isSelectedCard = clientState.selectedServiceId === s.id && !isBlocked;
        return `
          <div class="svc-radio-card svc-featured ${extraClass} ${isSelectedCard ? 'selected' : ''} ${isBlocked ? 'blocked' : ''}" data-pick-svc="${escapeHtml(s.id)}" ${isBlocked ? 'aria-disabled="true"' : ''}${styleAttr}>
            <div class="svc-featured-top">
              <span class="svc-featured-badge">Signature</span>
              ${rightIndicator}
            </div>
            <div class="svc-featured-body">
              <div class="svc-card-title" style="font-size:14px; font-weight:600; color:var(--magenta); line-height:1.25;">${escapeHtml(s.name)}</div>
              <div class="svc-sig-rates">${renderSignatureRateList(s, isSelectedCard, isBlocked ? null : clientState.bookDurationFilter)}</div>
            </div>
          </div>
        `;
      }

      return `
        <div class="svc-radio-card ${extraClass} ${clientState.selectedServiceId === s.id && !isBlocked ? 'selected' : ''} ${isBlocked ? 'blocked' : ''}" data-pick-svc="${escapeHtml(s.id)}" ${isBlocked ? 'aria-disabled="true"' : ''}${styleAttr}>
          <div style="min-width:0; flex:1;">
            <div class="svc-card-title" style="font-size:13px; font-weight:600; color:var(--magenta); line-height:1.25;">${escapeHtml(s.name)}</div>
            <div class="svc-rate-pills">${renderServiceRatePills(s, isBlocked ? null : clientState.bookDurationFilter, !isBlocked)}</div>
          </div>
          ${rightIndicator}
        </div>
      `;
    };

    if (!catItems.length) {
      svcBox.style.removeProperty('--sig-span');
      svcBox.style.removeProperty('--cta-row');
      svcBox.innerHTML = '<div class="m-card m-empty-box">No services available in this category yet.</div>';
    } else if (useSigLayout) {
      const leftItems = catItems.filter(s => s.id !== featuredSvc.id);
      const sigSpan = Math.max(2, leftItems.length - 1);
      const ctaRow = sigSpan + 1;
      svcBox.style.setProperty('--sig-span', String(sigSpan));
      svcBox.style.setProperty('--cta-row', String(ctaRow));
      svcBox.innerHTML = `
        ${leftItems.map((s, idx) => buildCardHtml(s, false, 'svc-left-item', `--left-row:${idx + 1};`)).join('')}
        ${buildCardHtml(featuredSvc, true)}
        <button type="button" class="m-btn-primary svc-right-cta" onclick="goToBookStep2()">Continue to Date &amp; Time →</button>
      `;
    } else {
      svcBox.style.removeProperty('--sig-span');
      svcBox.style.removeProperty('--cta-row');
      svcBox.innerHTML = catItems.map(s => buildCardHtml(s, false)).join('') +
        (useInlineOddCta ? '<button type="button" class="m-btn-primary svc-right-cta svc-odd-cta" onclick="goToBookStep2()">Continue to Date &amp; Time →</button>' : '');
    }

    svcBox.querySelectorAll('[data-pick-sig-svc]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.disabled) return;
        const tier = btn.dataset.pickSigTier || null;
        clientState.selectedServiceId = btn.dataset.pickSigSvc;
        clientState.selectedDurationMins = Number(btn.dataset.pickSigDur);
        clientState.selectedSigTier = tier;
        ensureValidSelectedTime();
        renderBookingSteps();
      });
    });

    svcBox.querySelectorAll('[data-pick-pill-svc]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        clientState.selectedServiceId = btn.dataset.pickPillSvc;
        clientState.selectedDurationMins = Number(btn.dataset.pickPillDur);
        clientState.selectedSigTier = null;
        renderBookingSteps();
      });
    });

    svcBox.querySelectorAll('[data-pick-svc]').forEach(card => {
      card.addEventListener('click', () => {
        if (card.classList.contains('blocked')) return;
        clientState.selectedServiceId = card.dataset.pickSvc;
        const nextSvc = clientState.services.find(s => s.id === clientState.selectedServiceId);
        const nextOpts = getServiceDurationOptions(nextSvc, clientState.selectedTimeStart);
        clientState.selectedDurationMins = (clientState.bookDurationFilter && nextOpts.some(o => o.mins === clientState.bookDurationFilter))
          ? clientState.bookDurationFilter
          : (nextOpts[0] ? nextOpts[0].mins : null);
        if (nextSvc && nextSvc.code === 'MSG-1' && clientState.selectedDurationMins === 60) {
          clientState.selectedSigTier = clientState.selectedSigTier || 'day';
        } else {
          clientState.selectedSigTier = null;
        }
        ensureValidSelectedTime();
        renderBookingSteps();
      });
    });
  }

  renderDurationOptions();

  const nextBtn = document.getElementById('bookStep1NextBtn');
  if (nextBtn) nextBtn.disabled = !clientState.services.length;

  renderBookingCalendar();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
}

function getMaxBookingQuantity() {
  return Math.min(5, Math.max(1, clientState.therapists.length || 5));
}

function changeBookingQuantity(delta) {
  const maxQty = getMaxBookingQuantity();
  const extraQty = (clientState.extraBookingServices || []).reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);
  const maxPrimary = Math.max(1, maxQty - extraQty);
  const nextQty = Math.max(1, Math.min(maxPrimary, (clientState.bookingQuantity || 1) + delta));
  if (nextQty === clientState.bookingQuantity) return;

  clientState.bookingQuantity = nextQty;
  const bookerName = clientState.bookGuestNames?.[0] ?? (clientState.profile?.full_name || '');
  clientState.bookGuestNames = [bookerName];
  const totalQty = getTotalBookingGuests();
  clientState.selectedTherapistIds = (clientState.selectedTherapistIds || []).slice(0, totalQty);
  clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;

  ensureValidSelectedTime();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
}

function openAddServiceModal() {
  if (getTotalBookingGuests() >= getMaxBookingQuantity() && (clientState.bookingQuantity || 1) <= 1) {
    return showClientToast(`Maximum of ${getMaxBookingQuantity()} guests per group booking.`);
  }
  clientState.addSvcCat = clientState.bookCat || 'Massage Menu';
  renderAddServiceModal();
  document.getElementById('addServiceSheet')?.classList.add('open');
}

function closeAddServiceModal() {
  document.getElementById('addServiceSheet')?.classList.remove('open');
}

function renderAddServiceModal() {
  const pillsEl = document.getElementById('addSvcCatPills');
  const listEl = document.getElementById('addSvcList');
  if (pillsEl) {
    pillsEl.innerHTML = getCategoryStats().map(c => `
      <button type="button" class="cat-pill ${clientState.addSvcCat === c.id ? 'active' : ''}" data-add-cat="${escapeHtml(c.id)}">
        ${escapeHtml(c.label)} (${c.count})
      </button>
    `).join('');
    pillsEl.querySelectorAll('[data-add-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        clientState.addSvcCat = btn.dataset.addCat;
        renderAddServiceModal();
      });
    });
  }
  if (!listEl) return;
  const items = sortCategoryServices(
    clientState.addSvcCat,
    clientState.services.filter(s => s.category === clientState.addSvcCat)
  );
  if (!items.length) {
    listEl.innerHTML = '<div class="m-empty-box">No services available in this category.</div>';
    return;
  }
  listEl.innerHTML = items.map(s => {
    const opts = getServiceDurationOptions(s, clientState.selectedTimeStart);
    const optButtons = (opts.length ? opts : [{ mins: s.duration_mins || 60, label: formatDurationLabel(s.duration_mins || 60), price: Number(s.price_php || 0) }]).map(o => `
      <button type="button" class="add-svc-opt-btn" data-add-svc="${escapeHtml(s.id)}" data-add-mins="${o.mins}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>${escapeHtml(o.label)} · ${escapeHtml(formatPhpShort(o.price))}</span></button>
    `).join('');
    return `
      <div class="add-svc-item">
        <div class="add-svc-item-info">
          <div class="add-svc-item-title">${escapeHtml(s.name)}</div>
          <div class="add-svc-opts">${optButtons}</div>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-add-svc]').forEach(btn => {
    btn.addEventListener('click', () => addExtraBookingService(btn.dataset.addSvc, Number(btn.dataset.addMins)));
  });
}

function addExtraBookingService(serviceId, durationMins) {
  const maxQty = getMaxBookingQuantity();
  if (!Array.isArray(clientState.extraBookingServices)) clientState.extraBookingServices = [];
  const primarySvc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  const primaryDur = getActiveDurationOption(primarySvc, clientState.selectedTimeStart);

  if (serviceId === clientState.selectedServiceId && durationMins === primaryDur.mins) {
    if (getTotalBookingGuests() >= maxQty) {
      closeAddServiceModal();
      return showClientToast(`Maximum of ${maxQty} guests per group booking.`);
    }
    changeBookingQuantity(1);
    closeAddServiceModal();
    return;
  }

  const willSplitPrimary = (clientState.bookingQuantity || 1) > 1 &&
    (clientState.extraBookingServices.length === 0 || getTotalBookingGuests() >= maxQty);
  if (!willSplitPrimary && getTotalBookingGuests() >= maxQty) {
    closeAddServiceModal();
    return showClientToast(`Maximum of ${maxQty} guests per group booking.`);
  }
  if (willSplitPrimary) {
    clientState.bookingQuantity = Math.max(1, (clientState.bookingQuantity || 1) - 1);
  }

  const existing = clientState.extraBookingServices.find(it => it.serviceId === serviceId && it.durationMins === durationMins);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + 1;
  } else {
    clientState.extraBookingServices.push({ serviceId, durationMins, quantity: 1 });
  }
  closeAddServiceModal();
  ensureValidSelectedTime();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
}

function changeExtraServiceQty(idx, delta) {
  const list = clientState.extraBookingServices || [];
  const item = list[idx];
  if (!item) return;
  if (delta > 0 && getTotalBookingGuests() >= getMaxBookingQuantity()) {
    return showClientToast(`Maximum of ${getMaxBookingQuantity()} guests per group booking.`);
  }
  const next = (item.quantity || 1) + delta;
  if (next <= 0) {
    list.splice(idx, 1);
  } else {
    item.quantity = next;
  }
  const totalQty = getTotalBookingGuests();
  clientState.selectedTherapistIds = (clientState.selectedTherapistIds || []).slice(0, totalQty);
  clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;
  ensureValidSelectedTime();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
}

function removeExtraService(idx) {
  if (!Array.isArray(clientState.extraBookingServices)) return;
  clientState.extraBookingServices.splice(idx, 1);
  const totalQty = getTotalBookingGuests();
  clientState.selectedTherapistIds = (clientState.selectedTherapistIds || []).slice(0, totalQty);
  clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;
  ensureValidSelectedTime();
  renderGuestDetailsBox();
  renderTimeSlotsAndSummary();
}

function renderGuestDetailsBox() {
  const qty = Math.max(1, clientState.bookingQuantity || 1);
  const extraItems = clientState.extraBookingServices || [];
  const totalQty = getTotalBookingGuests();
  const maxQty = getMaxBookingQuantity();
  const primarySvc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  const primarySubEl = document.getElementById('bookPrimarySvcSub');
  const valEl = document.getElementById('bookQtyVal');
  const hintEl = document.getElementById('bookQtyHint');
  const minusBtn = document.getElementById('bookQtyMinusBtn');
  const plusBtn = document.getElementById('bookQtyPlusBtn');
  const addBtn = document.getElementById('addAnotherSvcBtn');
  const extraListEl = document.getElementById('bookExtraServicesList');
  const container = document.getElementById('bookGuestNamesContainer');

  if (primarySubEl) {
    primarySubEl.textContent = extraItems.length && primarySvc ? primarySvc.name : 'Same date & time slot';
  }
  if (valEl) valEl.textContent = String(qty);
  if (hintEl) hintEl.textContent = totalQty === 1 ? '1 guest' : `${totalQty} guests`;
  if (minusBtn) minusBtn.disabled = qty <= 1;
  if (plusBtn) plusBtn.disabled = totalQty >= maxQty;
  if (addBtn) {
    addBtn.style.display = totalQty > 1 ? 'flex' : 'none';
    addBtn.disabled = totalQty >= maxQty && qty <= 1;
  }

  if (extraListEl) {
    extraListEl.innerHTML = extraItems.map((it, idx) => {
      const s = clientState.services.find(x => x.id === it.serviceId);
      const opt = getServiceOptionByMins(s, clientState.selectedTimeStart, it.durationMins);
      return `
        <div class="extra-svc-row">
          <div class="extra-svc-info">
            <div class="extra-svc-name">${escapeHtml(s ? s.name : 'Service')}</div>
            <div class="extra-svc-meta">${escapeHtml(opt.label)} · ${escapeHtml(formatPhpShort(opt.price))}</div>
          </div>
          <div class="extra-svc-actions">
            <div class="qty-stepper compact">
              <button type="button" class="qty-btn" onclick="changeExtraServiceQty(${idx}, -1)" aria-label="Decrease"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
              <span class="qty-val">${it.quantity}</span>
              <button type="button" class="qty-btn" onclick="changeExtraServiceQty(${idx}, 1)" ${totalQty >= maxQty ? 'disabled' : ''} aria-label="Increase"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
            </div>
            <button type="button" class="extra-svc-rm" onclick="removeExtraService(${idx})" aria-label="Remove service"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
          </div>
        </div>
      `;
    }).join('');
  }

  if (!container) return;

  if (!Array.isArray(clientState.bookGuestNames) || !clientState.bookGuestNames.length) {
    clientState.bookGuestNames = [clientState.profile?.full_name || ''];
  }
  const val = clientState.bookGuestNames[0] ?? '';

  container.innerHTML = `
    <div class="guest-name-field">
      <label class="m-label" for="bookGuestNameInp_0"><span>Booker name</span><span style="font-size:10.5px; color:var(--magenta); font-weight:600;">Required</span></label>
      <div class="m-input-box">
        <span class="m-input-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>
        <input class="m-input" id="bookGuestNameInp_0" type="text" value="${escapeHtml(val)}" placeholder="Full name of person booking" required />
      </div>
    </div>
  `;

  const inp = document.getElementById('bookGuestNameInp_0');
  if (inp) {
    inp.addEventListener('input', () => {
      clientState.bookGuestNames = [inp.value];
      const bookerSumEl = document.getElementById('bookSummaryBooker');
      if (bookerSumEl) bookerSumEl.textContent = inp.value.trim() || '—';
    });
  }
}

function renderTherapistChoices() {
  const therBox = document.getElementById('clientTherapistContainer');
  const hintEl = document.getElementById('bookTherAvailHint');
  if (!therBox) return;

  const qty = getTotalBookingGuests();

  if (!clientState.therapists.length) {
    clientState.selectedTherapistId = null;
    clientState.selectedTherapistIds = [];
    if (hintEl) hintEl.textContent = 'Assigned at spa';
    therBox.innerHTML = `
      <div class="therapist-chip-grid">
        <button type="button" class="t-chip selected" data-pick-ther="">
          Any Available
          <span class="t-chip-status">Assigned at spa</span>
        </button>
      </div>
    `;
    return;
  }

  const evaluated = clientState.therapists.map(t => ({
    therapist: t,
    status: evaluateTherapistStatus(t, clientState.selectedDate, clientState.selectedTimeStart, clientState.bookedSlots)
  }));
  const openCount = evaluated.filter(x => x.status.available).length;

  clientState.selectedTherapistIds = (clientState.selectedTherapistIds || [])
    .filter(tid => evaluated.some(x => x.therapist.id === tid && x.status.available))
    .slice(0, qty);
  clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;

  if (hintEl) {
    if (!clientState.selectedTimeStart) {
      hintEl.textContent = 'Pick a time first';
    } else if (qty > 1) {
      hintEl.textContent = `Pick up to ${qty} staff · ${openCount} available`;
    } else {
      hintEl.textContent = `${openCount} available`;
    }
  }

  const anyAvail = openCount >= qty;
  const anySelected = clientState.selectedTherapistIds.length === 0 && anyAvail;
  const anyStatus = anyAvail ? `${openCount} available` : (openCount > 0 ? `Only ${openCount} open` : 'Unavailable');

  therBox.innerHTML = `
    <div class="therapist-chip-grid">
      <button type="button" class="t-chip ${anySelected ? 'selected' : ''}" data-pick-ther="" ${anyAvail ? '' : 'disabled'}>
        Any Available
        <span class="t-chip-status">${escapeHtml(anyStatus)}</span>
      </button>
      ${evaluated.map(({ therapist: t, status: st }) => {
        const isSel = clientState.selectedTherapistIds.includes(t.id) && st.available;
        return `
        <button type="button" class="t-chip ${isSel ? 'selected' : ''}" data-pick-ther="${escapeHtml(t.id)}" ${st.available ? '' : 'disabled'}>
          ${escapeHtml(t.therapist_name)}
          <span class="t-chip-status"><span class="t-status-dot ${st.available ? 'available' : 'unavailable'}"></span>${st.available ? 'Available' : 'Unavailable'}</span>
        </button>
      `;
      }).join('')}
    </div>
  `;

  therBox.querySelectorAll('[data-pick-ther]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const tid = btn.dataset.pickTher || '';
      if (!tid) {
        clientState.selectedTherapistIds = [];
      } else if (qty === 1) {
        clientState.selectedTherapistIds = [tid];
      } else {
        const current = [...(clientState.selectedTherapistIds || [])];
        const existingIdx = current.indexOf(tid);
        if (existingIdx >= 0) {
          current.splice(existingIdx, 1);
        } else if (current.length < qty) {
          current.push(tid);
        } else {
          showClientToast(`You can select up to ${qty} staff for ${qty} guests.`);
          return;
        }
        clientState.selectedTherapistIds = current;
      }
      clientState.selectedTherapistId = clientState.selectedTherapistIds[0] || null;
      renderTimeSlotsAndSummary();
    });
  });
}

function renderTimeSlotsAndSummary() {
  const svc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  const activeDur = getActiveDurationOption(svc, clientState.selectedTimeStart);
  const sigTier = getSignatureTimeRestriction(svc, activeDur.mins);
  const primaryQty = Math.max(1, clientState.bookingQuantity || 1);
  const extraItems = clientState.extraBookingServices || [];
  const qty = getTotalBookingGuests();

  const timeEl = document.getElementById('clientTimeGrid');
  if (timeEl) {
    timeEl.innerHTML = TIME_SLOTS.map(slot => {
      const st = evaluateSlotStatus(slot.start, clientState.selectedDate, null, clientState.bookedSlots, sigTier, qty);
      const sel = st.available && clientState.selectedTimeStart === slot.start;
      const text = st.available ? formatSlotRange(slot.start, activeDur.mins) : `${slot.label} (${st.reason})`;
      return `<button type="button" class="time-pill-btn ${sel ? 'selected' : ''}" data-pick-time="${slot.start}" ${st.available ? '' : 'disabled'}>${escapeHtml(text)}</button>`;
    }).join('');
    timeEl.querySelectorAll('[data-pick-time]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        clientState.selectedTimeStart = btn.dataset.pickTime;
        if (!sigTier) {
          clientState.selectedSigTier = clientState.selectedTimeStart >= '17:00:00' ? 'evening' : 'day';
        }
        renderDurationOptions();
        renderTimeSlotsAndSummary();
      });
    });
  }

  renderTherapistChoices();

  const pickedNames = (clientState.selectedTherapistIds || [])
    .map(tid => clientState.therapists.find(t => t.id === tid)?.therapist_name)
    .filter(Boolean);
  let therLabel;
  if (!clientState.therapists.length) {
    therLabel = 'Assigned at Spa';
  } else if (!pickedNames.length) {
    therLabel = qty > 1 ? `Any Available (${qty} staff)` : 'Any Available';
  } else if (pickedNames.length < qty) {
    const rem = qty - pickedNames.length;
    therLabel = `${pickedNames.join(', ')} + ${rem} Any Available`;
  } else {
    therLabel = pickedNames.join(', ');
  }

  const curSlotOk = clientState.selectedTimeStart && evaluateSlotStatus(clientState.selectedTimeStart, clientState.selectedDate, null, clientState.bookedSlots, sigTier, qty).available;
  const slot = curSlotOk ? TIME_SLOTS.find(s => s.start === clientState.selectedTimeStart) : null;
  const datePretty = parseIsoDateParts(clientState.selectedDate).full;
  const rangeLabel = slot ? formatSlotRange(slot.start, activeDur.mins) : '';
  const bookerText = (clientState.bookGuestNames?.[0] || clientState.profile?.full_name || '').trim() || '—';

  const svcEl = document.getElementById('bookSummarySvc');
  const durBadge = document.getElementById('bookSummaryDurBadge');
  const itemsListEl = document.getElementById('bookSummaryItemsList');
  const bookerEl = document.getElementById('bookSummaryBooker');
  const qtyEl = document.getElementById('bookSummaryQty');
  const dateEl = document.getElementById('bookSummaryDate');
  const timeSumEl = document.getElementById('bookSummaryTime');
  const staffEl = document.getElementById('bookSummaryStaff');
  const priceEl = document.getElementById('bookSummaryPrice');

  let combinedTotal = svc ? activeDur.price * primaryQty : 0;
  if (extraItems.length) {
    const lines = [];
    if (svc) {
      const lineTotal = activeDur.price * primaryQty;
      lines.push(`<div class="receipt-item-line"><span>${escapeHtml(svc.name)} (${escapeHtml(activeDur.label)})${primaryQty > 1 ? ` × ${primaryQty}` : ''}</span><strong>${escapeHtml(formatPhp(lineTotal))}</strong></div>`);
    }
    extraItems.forEach(it => {
      const s = clientState.services.find(x => x.id === it.serviceId);
      const opt = getServiceOptionByMins(s, clientState.selectedTimeStart, it.durationMins);
      const lineTotal = opt.price * (it.quantity || 1);
      combinedTotal += lineTotal;
      lines.push(`<div class="receipt-item-line"><span>${escapeHtml(s ? s.name : 'Service')} (${escapeHtml(opt.label)})${it.quantity > 1 ? ` × ${it.quantity}` : ''}</span><strong>${escapeHtml(formatPhp(lineTotal))}</strong></div>`);
    });
    if (svcEl) svcEl.textContent = 'Multiple Services';
    if (durBadge) {
      durBadge.style.display = 'inline-flex';
      durBadge.textContent = `${qty} guests`;
    }
    if (itemsListEl) {
      itemsListEl.style.display = 'flex';
      itemsListEl.innerHTML = lines.join('');
    }
  } else {
    if (svcEl) svcEl.textContent = svc ? svc.name : 'Select a service';
    if (durBadge) {
      durBadge.style.display = svc ? 'inline-flex' : 'none';
      durBadge.textContent = activeDur.label;
    }
    if (itemsListEl) {
      itemsListEl.style.display = 'none';
      itemsListEl.innerHTML = '';
    }
  }
  if (bookerEl) bookerEl.textContent = bookerText;
  if (qtyEl) qtyEl.textContent = qty === 1 ? '1 guest' : `${qty} guests`;
  if (dateEl) dateEl.textContent = datePretty;
  if (timeSumEl) timeSumEl.textContent = slot ? rangeLabel : 'No available slot';
  if (staffEl) staffEl.textContent = therLabel;
  if (priceEl) priceEl.textContent = svc ? formatPhp(combinedTotal) : '₱0.00';

  const confirmBtn = document.getElementById('bookConfirmBtn');
  if (confirmBtn) {
    const canBook = Boolean(svc && slot);
    confirmBtn.disabled = !canBook;
    confirmBtn.textContent = !clientState.session
      ? 'Log in to book'
      : canBook ? (qty > 1 ? `Book ${qty} guests` : 'Book now') : 'No open slot selected';
  }
}

async function confirmClientBooking() {
  if (!sb) return;
  if (!clientState.session) {
    showScreen('login');
    showClientToast('Please log in to confirm your booking.');
    return;
  }
  const svc = clientState.services.find(s => s.id === clientState.selectedServiceId);
  if (!svc || !clientState.selectedTimeStart) return showClientToast('Choose a service and available time slot.');
  const primaryQty = Math.max(1, clientState.bookingQuantity || 1);
  const extraItems = clientState.extraBookingServices || [];
  const qty = getTotalBookingGuests();
  const firstGuest = (clientState.bookGuestNames?.[0] || '').trim();
  if (!firstGuest) {
    document.getElementById('bookGuestNameInp_0')?.focus();
    return showClientToast('Please enter the booker name for this appointment.');
  }
  const activeDur = getActiveDurationOption(svc, clientState.selectedTimeStart);

  setBtnBusy('bookConfirmBtn', true, 'Booking...', qty > 1 ? `Book ${qty} guests` : 'Book now');
  try {
    let data;
    let error;
    if (extraItems.length > 0) {
      const pItems = [
        { service_id: svc.id, duration_mins: activeDur.mins, quantity: primaryQty },
        ...extraItems.map(it => ({ service_id: it.serviceId, duration_mins: it.durationMins, quantity: it.quantity || 1 }))
      ];
      ({ data, error } = await sb.rpc('client_create_group_booking', {
        p_items: pItems,
        p_appointment_date: clientState.selectedDate,
        p_start_time: clientState.selectedTimeStart,
        p_booker_name: firstGuest,
        p_therapist_ids: clientState.selectedTherapistIds?.length ? clientState.selectedTherapistIds : null
      }));
    } else {
      ({ data, error } = await sb.rpc('client_create_booking', {
        p_service_id: svc.id,
        p_therapist_id: clientState.selectedTherapistIds?.[0] || null,
        p_appointment_date: clientState.selectedDate,
        p_start_time: clientState.selectedTimeStart,
        p_duration_mins: activeDur.mins,
        p_quantity: primaryQty,
        p_guest_names: [firstGuest],
        p_therapist_ids: clientState.selectedTherapistIds?.length ? clientState.selectedTherapistIds : null
      }));
    }
    if (error) throw error;

    clientState.bookingQuantity = 1;
    clientState.extraBookingServices = [];
    clientState.selectedTherapistIds = [];
    clientState.selectedTherapistId = null;
    clientState.bookGuestNames = [clientState.profile?.full_name || ''];

    await loadClientData();
    await fetchBookedSlots();
    renderGuestDetailsBox();
    showScreen('home');
    if (qty > 1 && data?.group_code) {
      showClientToast(`Booked ${qty} guests (${data.group_code})!`);
    } else {
      showClientToast(`Booking ${data.booking_code} requested with ${data.therapist_name}!`);
    }
  } catch (err) {
    showClientToast(err.message || 'Could not create booking.');
    await fetchBookedSlots();
  } finally {
    setBtnBusy('bookConfirmBtn', false, '', 'Book now');
  }
}

// =========================================================================
// LOYALTY UNLOCK
// =========================================================================

async function unlockClientCard(e) {
  e.preventDefault();
  if (!sb) return;
  if (!clientState.session) {
    showScreen('login');
    return showClientToast('Please log in first.');
  }
  const code = document.getElementById('unlockCodeInp').value.trim();
  if (!code) return showClientToast('Enter your single-use Card Code.');

  setBtnBusy('unlockCardBtn', true, 'Unlocking...', 'Unlock card');
  try {
    const { error } = await sb.rpc('client_activate_loyalty_card', { p_code: code });
    if (error) throw error;
    document.getElementById('unlockCodeInp').value = '';
    await loadClientData();
    showScreen('home');
    showClientToast('Your 10-stamp Loyalty Card is now active!');
  } catch (err) {
    showClientToast(err.message || 'Invalid or already used Card Code.');
  } finally {
    setBtnBusy('unlockCardBtn', false, '', 'Unlock card');
  }
}

// =========================================================================
// OTP INPUT UX & BOOTSTRAP
// =========================================================================

function wireOtpInputs() {
  const cells = Array.from(document.querySelectorAll('#otpGrid .otp-cell'));
  cells.forEach((cell, idx) => {
    cell.addEventListener('input', () => {
      clearOtpError();
      cell.value = cell.value.replace(/\D/g, '').slice(0, 1);
      if (cell.value && idx < cells.length - 1) cells[idx + 1].focus();
    });
    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !cell.value && idx > 0) cells[idx - 1].focus();
    });
    cell.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
      if (!text) return;
      e.preventDefault();
      text.split('').forEach((ch, i) => { if (cells[i]) cells[i].value = ch; });
      cells[Math.min(text.length, cells.length - 1)].focus();
    });
  });
}

function openLegalModal(tab = 'terms') {
  const isPrivacy = tab === 'privacy';
  const sheet = document.getElementById('legalSheet');
  const title = document.getElementById('legalModalTitle');
  const body = document.getElementById('legalModalBody');
  const tabTerms = document.getElementById('legalTabTerms');
  const tabPrivacy = document.getElementById('legalTabPrivacy');

  if (tabTerms) tabTerms.classList.toggle('active', !isPrivacy);
  if (tabPrivacy) tabPrivacy.classList.toggle('active', isPrivacy);
  if (title) title.textContent = isPrivacy ? 'Privacy Policy' : 'Terms of Service';

  if (body) {
    if (isPrivacy) {
      body.innerHTML = `
        <p class="m-legal-updated">Effective Date: December 2026</p>
        <h4>1. Information We Collect</h4>
        <p>When you create an account or book with DialScent by Auly, we collect your name, email address, phone number, appointment history, preferred therapist selections, and loyalty card activity.</p>
        <h4>2. How We Use Your Information</h4>
        <ul>
          <li>To schedule, confirm, reschedule, and manage your spa appointments.</li>
          <li>To send booking confirmations, verification codes, and service reminders.</li>
          <li>To track your loyalty stamps and available rewards.</li>
          <li>To improve our services and respond to your inquiries.</li>
        </ul>
        <h4>3. Data Storage &amp; Security</h4>
        <p>Your account and booking data are stored securely using encrypted connections and access-controlled database policies. We never sell or rent your personal information to third parties.</p>
        <h4>4. Your Rights &amp; Contact</h4>
        <p>You may update your profile details anytime in the app. To request access, correction, or deletion of your account and personal data, please contact DialScent by Auly directly through our listed phone number or Facebook page.</p>
      `;
    } else {
      body.innerHTML = `
        <p class="m-legal-updated">Effective Date: December 2026</p>
        <h4>1. Appointments &amp; Bookings</h4>
        <p>All bookings made through the DialScent by Auly client app are subject to real-time schedule and therapist availability. Please provide accurate contact details so our team can reach you regarding your reservation.</p>
        <h4>2. Arrival, Rescheduling &amp; Cancellations</h4>
        <ul>
          <li>Please arrive at least 10 minutes before your scheduled appointment time.</li>
          <li>Late arrivals may result in a shortened session to avoid delaying the next client.</li>
          <li>You can reschedule or cancel pending bookings directly in the app. Once your appointment is confirmed by the spa, in-app rescheduling is locked — please contact the spa directly if you need to change your schedule.</li>
        </ul>
        <h4>3. Pricing &amp; Service Duration</h4>
        <p>Rates and durations displayed during booking reflect our current menu. Time-based offers (such as Signature Body Massage day and evening tiers) apply strictly to their stated hours. Payment is settled at the spa unless otherwise stated.</p>
        <h4>4. Spa Etiquette &amp; Safety</h4>
        <p>Please inform your therapist of any health conditions, allergies, injuries, or sensitivities before your session begins. DialScent by Auly reserves the right to refuse or discontinue service for inappropriate behavior or safety concerns.</p>
        <h4>5. Loyalty Rewards</h4>
        <p>Loyalty stamps and rewards are issued according to active spa rules, are non-transferable, and may not be exchanged for cash.</p>
      `;
    }
    body.scrollTop = 0;
  }

  sheet?.classList.add('open');
}

function closeLegalModal() {
  document.getElementById('legalSheet')?.classList.remove('open');
}

function clearFieldValidation(el) {
  if (!el) return;
  const inputBox = el.closest('.m-input-box');
  if (inputBox) {
    inputBox.classList.remove('is-invalid');
    const next = inputBox.nextElementSibling;
    if (next && next.classList.contains('m-field-error')) next.remove();
    return;
  }
  if (el.type === 'checkbox') {
    const lbl = el.closest('label');
    if (lbl) {
      lbl.classList.remove('m-check-invalid');
      const next = lbl.nextElementSibling;
      if (next && next.classList.contains('m-field-error')) next.remove();
    }
    return;
  }
  el.classList.remove('is-invalid');
  const next = el.nextElementSibling;
  if (next && next.classList.contains('m-field-error')) next.remove();
}

function showFieldValidation(el, message) {
  if (!el) return;
  clearFieldValidation(el);
  const errEl = document.createElement('div');
  errEl.className = 'm-field-error';
  errEl.setAttribute('role', 'alert');
  errEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>${escapeHtml(message)}</span>`;

  const inputBox = el.closest('.m-input-box');
  if (inputBox) {
    inputBox.classList.add('is-invalid');
    inputBox.insertAdjacentElement('afterend', errEl);
    return;
  }
  if (el.type === 'checkbox') {
    const lbl = el.closest('label');
    if (lbl) {
      lbl.classList.add('m-check-invalid');
      lbl.insertAdjacentElement('afterend', errEl);
      return;
    }
  }
  el.classList.add('is-invalid');
  el.insertAdjacentElement('afterend', errEl);
}

function getFriendlyValidationMsg(el) {
  const v = el.validity;
  if (v.valueMissing) {
    return el.type === 'checkbox'
      ? 'Please agree to the Terms of Service and Privacy Policy.'
      : 'Please fill out this field.';
  }
  if (v.typeMismatch && el.type === 'email') {
    return 'Please enter a valid email address.';
  }
  if (v.tooShort) {
    return `Must be at least ${el.minLength} characters.`;
  }
  return el.validationMessage || 'Please check this field.';
}

function wireCustomFormValidation() {
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    form.querySelectorAll('input, select, textarea').forEach(clearFieldValidation);
    if (!form.checkValidity()) {
      e.preventDefault();
      e.stopPropagation();
      const invalids = Array.from(form.querySelectorAll(':invalid')).filter(
        el => el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
      );
      invalids.forEach(el => showFieldValidation(el, getFriendlyValidationMsg(el)));
      if (invalids[0]) invalids[0].focus();
    }
  }, true);

  const onFieldEdit = (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
      clearFieldValidation(el);
    }
  };
  document.addEventListener('input', onFieldEdit);
  document.addEventListener('change', onFieldEdit);
}

function hideBootSkeleton() {
  document.body.classList.remove('app-booting');
  const el = document.getElementById('appBootSkeleton');
  if (!el) return;
  el.classList.add('hidden');
  el.setAttribute('aria-busy', 'false');
  setTimeout(() => { el.style.display = 'none'; }, 90);
}

async function initApp() {
  try {
    renderTodayDate();
    wireOtpInputs();
    wireCustomFormValidation();
    const hasRecoveryHash = /type=recovery/i.test(window.location.hash || '');
    if (hasRecoveryHash) clientState.isPasswordRecovery = true;

    if (sb) {
      sb.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
          clientState.isPasswordRecovery = true;
          showScreen('login');
          document.getElementById('resetPwdSheet')?.classList.add('open');
        }
      });
    }

    // Run public catalog fetch and session check concurrently to cut refresh latency.
    const catalogPromise = loadPublicCatalog();
    subscribeCatalogRealtime();

    if (hasRecoveryHash || clientState.isPasswordRecovery) {
      await catalogPromise;
      renderAllClientViews();
      showScreen('login');
      document.getElementById('resetPwdSheet')?.classList.add('open');
      return;
    }

    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data?.session) {
          const user = data.session.user;
          const provider = user?.app_metadata?.provider || '';
          const providers = Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : [];
          const isGoogleUser = provider === 'google' || providers.includes('google');
          const oauthPending = sessionStorage.getItem('ds_oauth_pending') === '1';
          const alreadyVerified = sessionStorage.getItem('ds_oauth_verified_uid') === user?.id;
          if (oauthPending || (isGoogleUser && !alreadyVerified)) {
            await catalogPromise;
            await startGoogleOtpChallenge(data.session);
            return;
          }
          clientState.session = data.session;
          await Promise.all([catalogPromise, loadClientData()]);
          renderAllClientViews();
          subscribeClientRealtime();
          const allowedScreens = ['home', 'about', 'book-step1', 'book-step2', 'profile', 'loyalty-unlock'];
          let savedScreen = null;
          try { savedScreen = sessionStorage.getItem('ds_client_last_screen'); } catch {}
          if (savedScreen && allowedScreens.includes(savedScreen)) {
            if (savedScreen === 'book-step2') {
              let savedSvcId = null;
              try { savedSvcId = sessionStorage.getItem('ds_client_last_svc_id'); } catch {}
              const matchSvc = savedSvcId ? clientState.services.find(s => s.id === savedSvcId) : null;
              if (matchSvc) {
                clientState.selectedServiceId = matchSvc.id;
                clientState.bookCat = matchSvc.category;
                ensureValidSelectedTime();
                renderGuestDetailsBox();
                renderTimeSlotsAndSummary();
                showScreen('book-step2');
              } else {
                showScreen('book-step1');
              }
            } else {
              showScreen(savedScreen);
            }
          } else {
            showScreen('home');
          }
          return;
        }
      } catch (err) {
        console.error('Session restore failed:', err);
      }
    }

    await catalogPromise;
    renderAllClientViews();
    showScreen('login');
  } finally {
    hideBootSkeleton();
  }
}

initApp();
