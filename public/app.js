/* S111 front-end: header, city map with 40 room tabs, presence, WebRTC P2P chat + voice calls */
(() => {
'use strict';
const { CITIES, COUNTRIES, CATS, TABS, ROOM_MAX } = window.S111;
const $ = (s, r = document) => r.querySelector(s);
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('s111_' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('s111_' + k, JSON.stringify(v)); } catch {} } };
const PAGE = document.body.dataset.page || 'map';
const CAT = document.body.dataset.cat || '';          // love/food/home/ride/services or '' on index

// ---------- icons ----------
const I = {
  love: '<svg viewBox="0 0 24 24"><path fill="#e3262f" d="M12 21s-7.5-4.6-10-9.4C.3 8 2.3 4 6.1 4c2.1 0 3.4 1.1 5.9 3.4C14.5 5.1 15.8 4 17.9 4 21.7 4 23.7 8 22 11.6 19.5 16.4 12 21 12 21z"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path fill="#d9531e" d="M3 10c0-3.9 4-6 9-6s9 2.1 9 6H3z"/><rect x="2.5" y="11.5" width="19" height="2.4" rx="1.2" fill="#8a3b12"/><path fill="#d9531e" d="M3 15.5h18c0 2.4-1.8 4-4 4H7c-2.2 0-4-1.6-4-4z"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path fill="#c2410c" d="M12 3 1.5 12h3v9h5.5v-6h4v6h5.5v-9h3z"/></svg>',
  ride: '<svg viewBox="0 0 24 24"><path fill="#c2410c" d="M5 11 7 6h10l2 5h1.5v7H19v2h-3v-2H8v2H5v-2H3.5v-7zm2.4-1h9.2l-1.2-3H8.6zM7 15.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg>',
  services: '<svg viewBox="0 0 24 24"><path fill="#c2410c" d="M21.7 6.3a6 6 0 0 1-7.9 7.2l-7.4 7.4a2.3 2.3 0 0 1-3.3-3.3l7.4-7.4a6 6 0 0 1 7.2-7.9L14.1 6l.9 3 3 .9z"/></svg>',
  signin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1e40af"/><path d="M12 6v6M8.2 8.3a5.2 5.2 0 1 0 7.6 0" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#4ade80" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
};
const FLAGS = {
  AU: '<svg viewBox="0 0 60 60"><rect width="60" height="60" fill="#012169"/><path d="M0 0l30 30M30 0L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l30 30M30 0L0 30" stroke="#C8102E" stroke-width="2.4"/><path d="M15 0v30M0 15h30" stroke="#fff" stroke-width="8"/><path d="M15 0v30M0 15h30" stroke="#C8102E" stroke-width="4.5"/><g fill="#fff"><circle cx="15" cy="45" r="4.5"/><circle cx="45" cy="13" r="2.2"/><circle cx="38" cy="28" r="2.2"/><circle cx="52" cy="25" r="2.2"/><circle cx="45" cy="48" r="2.6"/><circle cx="48" cy="34" r="1.3"/></g></svg>',
  UK: '<svg viewBox="0 0 60 60"><rect width="60" height="60" fill="#012169"/><path d="M0 0l60 60M60 0L0 60" stroke="#fff" stroke-width="12"/><path d="M0 0l60 60M60 0L0 60" stroke="#C8102E" stroke-width="5"/><path d="M30 0v60M0 30h60" stroke="#fff" stroke-width="18"/><path d="M30 0v60M0 30h60" stroke="#C8102E" stroke-width="10"/></svg>',
  US: '<svg viewBox="0 0 60 60"><rect width="60" height="60" fill="#fff"/><g fill="#B22234">' + [0,1,2,3,4,5,6].map(i => `<rect y="${i * 9.23}" width="60" height="4.6"/>`).join('') + '</g><rect width="28" height="32" fill="#3C3B6E"/><g fill="#fff">' + [...Array(12)].map((_, i) => `<circle cx="${5 + (i % 4) * 6}" cy="${5 + Math.floor(i / 4) * 10}" r="1.4"/>`).join('') + '</g></svg>',
};

// ---------- state ----------
let country = store.get('country', 'AU'); if (!CITIES[country]) country = 'AU';
let cityCode = store.get('city_' + country, CITIES[country][0].code);
let me = null, cfg = { ice: [{ urls: 'stun:stun.l.google.com:19302' }] };
const city = () => CITIES[country].find(c => c.code === cityCode) || CITIES[country][0];

// ---------- UI helpers ----------
function toast(msg, ms = 2800) { let t = $('.toast'); if (!t) { t = el('<div class="toast"></div>'); document.body.append(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
function modal(html, onMount) {
  const m = el(`<div class="modal open"><div class="card"><button class="x" aria-label="Close">×</button>${html}</div></div>`);
  const close = () => m.remove(); m.addEventListener('click', e => { if (e.target === m || e.target.classList.contains('x')) close(); });
  document.body.append(m); onMount && onMount(m, close); return close;
}
async function api(path, data) {
  const r = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j;
}

// ---------- header / footer ----------
function header() {
  const navItems = CATS.map(c => `<li><a class="rbtn ${c === CAT ? 'on' : ''}" href="${c}.html" aria-label="${c}" title="${c}">${I[c]}</a></li>`).join('');
  const acct = me
    ? `<div class="pill orange"><button class="rbtn" id="bProfile" title="My profile" aria-label="My profile" style="font-weight:800;color:#0a1f5c">${esc((me.name || '?')[0].toUpperCase())}</button><button class="rbtn" id="bOut" title="Sign out" aria-label="Sign out">⏻</button></div>`
    : `<div class="pill orange"><a class="rbtn" href="signin.html" aria-label="Sign in" title="Sign in">${I.signin}</a><a class="rbtn" href="signup.html" title="Sign up" aria-label="Sign up">📝</a></div>`;
  const h = el(`<header>
    <nav class="bar bar1"><ul style="display:flex;gap:10px;list-style:none;margin:0;padding:0;flex-wrap:wrap;align-items:center">
      ${navItems}
      <li class="pill"><button class="rbtn" id="bInfo" aria-label="Info: AU, UK, US" title="AU, UK, US"><i style="font:italic 800 20px Georgia">i</i></button><button class="rbtn" id="bFilm" aria-label="How it works" title="How it works">🎬</button></li>
      <li>${acct}</li></ul></nav>
    <nav class="bar bar2"><button class="flag" id="bFlag" aria-label="${COUNTRIES[country]}" title="${COUNTRIES[country]} — click to change">${FLAGS[country]}</button>
      <div class="cities" id="cities"></div></nav>
    <nav class="bar bar3">
      <button class="sw" id="bLoc" role="switch" aria-checked="false" title="Show my GPS location in the room">OFF</button>
      <button class="cbtn" id="bPhone" title="Phone & profile" aria-label="Mobile phone">${I.phone}</button>
      <button class="cbtn grey" id="bHelp" title="Help">?</button>
      <button class="cbtn white" id="bAddr" title="Set my position by tapping the map" aria-label="Address">📍</button>
      <button class="sw money" id="bPay" role="switch"><span class="coin"><sup>$</sup>0</span><span>$5 per<br>week</span></button>
    </nav></header>`);
  document.body.prepend(h);
  renderCities();
  $('#bFlag').onclick = () => { const ks = Object.keys(CITIES); country = ks[(ks.indexOf(country) + 1) % ks.length]; store.set('country', country);
    cityCode = store.get('city_' + country, CITIES[country][0].code); $('#bFlag').innerHTML = FLAGS[country];
    $('#bFlag').title = COUNTRIES[country]; $('#bFlag').setAttribute('aria-label', COUNTRIES[country]); renderCities(); onCityChange(); };
  $('#bInfo').onclick = infoModal; $('#bFilm').onclick = howModal; $('#bHelp').onclick = howModal;
  $('#bPhone').onclick = () => me ? profileModal() : location.href = 'signin.html';
  if (me) { $('#bProfile').onclick = profileModal; $('#bOut').onclick = async () => { await api('/api/signout', {}); location.href = 'index.html'; }; }
  $('#bPay').onclick = payClick; paintPay();
  $('#bLoc').onclick = () => Loc.toggle(); $('#bAddr').onclick = () => Loc.pick();
}
function renderCities() {
  const c = $('#cities'); c.innerHTML = '';
  CITIES[country].forEach(x => { const b = el(`<button class="${x.code === cityCode ? 'on' : ''}" title="${x.name}">${x.code}</button>`);
    b.onclick = () => { cityCode = x.code; store.set('city_' + country, cityCode); renderCities(); onCityChange(); }; c.append(b); });
}
function footer() {
  document.body.append(el(`<footer><div class="foot">
    <a class="cbd" href="index.html" aria-label="CBD">148 Elizabeth St.<br>CBD Sydney</a>
    <div><h3>CONTACTS</h3><a href="mailto:info@s111.com">info@s111.com</a></div></div>
    <div class="copy"><b>info:s111.com</b> ${new Date().getFullYear()}</div></footer>`));
}
function paintPay() {
  const b = $('#bPay'); if (!b) return; const on = me?.active;
  b.classList.toggle('on', !!on); b.setAttribute('aria-checked', on ? 'true' : 'false');
  b.querySelector('.coin').innerHTML = on ? '✓' : '<sup>$</sup>0';
  b.lastElementChild.innerHTML = on ? (me.free_mode ? 'free<br>mode' : 'active<br>' + new Date(me.paid_until).toLocaleDateString()) : '$5 per<br>week';
  b.title = on ? 'Subscription active — click to manage' : 'Subscribe: $5 per week';
}
async function payClick() {
  if (!me) return location.href = 'signin.html?next=' + location.pathname.slice(1);
  if (me.free_mode) return toast('Free mode is on — no payment needed.');
  try { const { url } = await api(me.active ? '/api/portal' : '/api/checkout', {}); location.href = url; } catch (e) { toast(e.message); }
}
function infoModal() {
  modal(`<h1>ℹ️ S111 — AU, UK, US</h1><p class="muted">Pick a country with the flag and a city with the 2-letter buttons. Each of ❤️ 🍔 🏠 🚗 🔧 has its own map per city, split into ${TABS} rooms of up to ${ROOM_MAX} people.</p>` +
    Object.keys(CITIES).map(k => `<p><b>${COUNTRIES[k]}</b><br><span class="muted">${CITIES[k].map(c => `${c.code} ${c.name}`).join(' · ')}</span></p>`).join(''));
}
function howModal() {
  modal(`<h1>🎬 How S111 works</h1><ol style="padding-left:18px;line-height:1.6">
    <li><b>Sign up</b> with email (or Google) and subscribe — $5 per week.</li>
    <li>Choose <b>country → city → category</b> (❤️ love, 🍔 food, 🏠 home, 🚗 ride, 🔧 services).</li>
    <li>The square map has <b>${TABS} tabs</b> (10 per side). Each tab is a room of up to <b>${ROOM_MAX}</b> people. Tab 1 = users 1–50 … tab 40 = users 1951–2000.</li>
    <li>Click a tab to <b>enter that room</b>. You are visible only in one room at a time — clicking another tab removes you from the previous one.</li>
    <li>Turn the <b>location switch ON</b> (GPS) or tap <b>📍</b> and then the map to place yourself manually. Your dot is shifted ~150 m for privacy.</li>
    <li>Tap a circle to <b>chat or call</b> directly, peer-to-peer (WebRTC). Messages and voice do not pass through our server.</li>
    <li>On <b>❤️ love</b>, men see only women (🩷 pink) and women see only men (🔵 blue). Other categories show everyone.</li></ol>
    <p class="muted">Tip: add your phone number in 📞 and tick “share” if you want people in your room to be able to call your mobile too.</p>`);
}
function profileModal(onSaved) {
  modal(`<h1>📞 My profile</h1>
    <label>Display name</label><input id="pName" maxlength="40" value="${esc(me.name)}">
    <label>I am</label><div class="gender"><label><input type="radio" name="pg" value="m" ${me.gender === 'm' ? 'checked' : ''}>🔵 Male</label><label><input type="radio" name="pg" value="f" ${me.gender === 'f' ? 'checked' : ''}>🩷 Female</label></div>
    <label>Mobile phone (optional)</label><input id="pPhone" type="tel" maxlength="25" value="${esc(me.phone)}" placeholder="+44 7700 900123">
    <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="pShare" style="width:auto" ${me.share_phone ? 'checked' : ''}> Share my number with people in my room</label>
    <p class="muted">${esc(me.email)} · ${me.active ? 'subscription active' : 'no active subscription'}</p>
    <div class="err" id="pErr"></div><button class="btn" id="pSave">Save</button>`, (m, close) => {
    $('#pSave', m).onclick = async () => {
      try { const g = m.querySelector('input[name=pg]:checked');
        const { user } = await api('/api/profile', { name: $('#pName', m).value, gender: g?.value, phone: $('#pPhone', m).value, share_phone: $('#pShare', m).checked });
        me = user; close(); toast('Saved'); paintPay(); onSaved && onSaved(); } catch (e) { $('#pErr', m).textContent = e.message; } };
  });
}

// ---------- auth pages ----------
function nextUrl() { const n = new URLSearchParams(location.search).get('next') || ''; return /^[a-z]+\.html$/.test(n) ? n : 'index.html'; }
function initGoogle() {
  if (!cfg.google) { $('#gwrap')?.remove(); return; }
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = () => { google.accounts.id.initialize({ client_id: cfg.google, callback: async r => {
      try { const { user } = await api('/api/google', { credential: r.credential }); location.href = user.gender ? nextUrl() : 'signup.html?complete=1&next=' + nextUrl(); }
      catch (e) { $('#err').textContent = e.message; } } });
    google.accounts.id.renderButton($('#gbtn'), { theme: 'filled_blue', shape: 'pill', text: 'continue_with', size: 'large' }); };
  document.head.append(s);
}
function signinPage() {
  $('main').innerHTML = `<a class="back" href="index.html">← Back</a><div class="card"><h1>🔑 Sign in</h1>
    <p class="muted">Sign in to use ❤️ 🍔 🏠 🚗 🔧.</p>
    <form id="f" autocomplete="on"><label>Email</label><input name="email" type="email" required autocomplete="email">
    <label>Password</label><input name="password" type="password" required autocomplete="current-password" minlength="8">
    <div class="err" id="err"></div><button class="btn">Sign in with email</button></form>
    <div id="gwrap"><div class="or">or</div><div id="gbtn"></div></div>
    <p class="muted" style="text-align:center">No account yet? <a href="signup.html?next=${nextUrl()}">Sign up</a></p></div>`;
  $('#f').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    try { await api('/api/signin', d); location.href = nextUrl(); } catch (x) { $('#err').textContent = x.message; } };
  initGoogle();
}
function signupPage() {
  if (me && new URLSearchParams(location.search).get('complete')) {   // Google users finish their profile
    $('main').innerHTML = `<div class="card"><h1>Almost done</h1><p class="muted">Tell us a bit about you.</p><div id="slot"></div></div>`;
    return profileModal(() => location.href = nextUrl());
  }
  $('main').innerHTML = `<a class="back" href="index.html">← Back</a><div class="card"><h1>📝 Sign up</h1>
    <p class="muted">Create your account with email. $5 per week after sign up to join rooms.</p>
    <form id="f" autocomplete="on"><label>Email</label><input name="email" type="email" required autocomplete="email">
    <label>Password (min 8)</label><input name="password" type="password" required minlength="8" autocomplete="new-password">
    <label>Display name</label><input name="name" required maxlength="40" autocomplete="nickname">
    <label>I am</label><div class="gender"><label><input type="radio" name="gender" value="m" required>🔵 Male</label><label><input type="radio" name="gender" value="f">🩷 Female</label></div>
    <label>Mobile phone (optional)</label><input name="phone" type="tel" maxlength="25" autocomplete="tel">
    <p class="muted">You must be 18+. Your GPS position is shown only inside the room you join, shifted ~150 m.</p>
    <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" required style="width:auto"> I am 18 or older and accept the terms</label>
    <div class="err" id="err"></div><button class="btn">Create account</button></form>
    <div id="gwrap"><div class="or">or</div><div id="gbtn"></div></div>
    <p class="muted" style="text-align:center">Have an account? <a href="signin.html?next=${nextUrl()}">Sign in</a></p></div>`;
  $('#f').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    try { const { user } = await api('/api/signup', d); location.href = user.active ? nextUrl() : 'index.html?welcome=1'; } catch (x) { $('#err').textContent = x.message; } };
  initGoogle();
}

// ---------- map ----------
let map, layerPeers, myMarker, tabsEls = [], currentTab = 0, tabCounts = new Array(TABS).fill(0);
function bbox(c) { const dLat = c.km / 2 / 111.32, dLng = c.km / 2 / (111.32 * Math.cos(c.lat * Math.PI / 180));
  return [[c.lat - dLat, c.lng - dLng], [c.lat + dLat, c.lng + dLng]]; }
function dms(v, pos, neg) { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = ((a - d - m / 60) * 3600).toFixed(1);
  return `${d}°${String(m).padStart(2, '0')}′${s.padStart(4, '0')}″${v >= 0 ? pos : neg}`; }
function mapPage() {
  $('main').innerHTML = `<div class="board">
    <div class="rail top"></div><div class="rail v right"></div><div class="rail bottom"></div><div class="rail v left"></div>
    <div class="mapwrap"><div id="map"></div>
      <div class="ov title"><b id="oCity"></b><small id="oReg"></small><br><small id="oKm"></small></div>
      <div class="ov tl" id="oTL"></div><div class="ov tr" id="oTR"></div><div class="ov bl" id="oBL"></div><div class="ov br" id="oBR"></div>
      <div class="ov room" id="oRoom" style="display:none"></div>
      <div class="blocker hide" id="blocker"></div></div></div>
    <p class="caption"><b id="cap"></b><br><span id="hint">Turn the location switch ON to show yourself on the map.</span></p>
    <div class="legend">${CAT === 'love' ? (me?.gender === 'f' ? '<span><i class="dot" style="background:var(--male)"></i>men in this room</span>' : '<span><i class="dot" style="background:var(--female)"></i>women in this room</span>')
      : '<span><i class="dot" style="background:var(--male)"></i>male</span><span><i class="dot" style="background:var(--female)"></i>female</span>'}
      <span><i class="dot" style="background:#fff;border:3px solid #2ecc71"></i>you</span><span><i class="dot" style="background:rgba(46,204,113,.6)"></i>tab fill = people in room</span></div>`;
  // tabs: top 1-10 (L→R), right 11-20 (T→B), bottom 21-30 (R→L), left 31-40 (B→T)
  const rails = ['.top', '.right', '.bottom', '.left'].map(s => $('.rail' + s));
  for (let i = 1; i <= TABS; i++) {
    const b = el(`<button class="tab" data-tab="${i}"><div class="fill"></div><span>${i}</span></button>`);
    b.onclick = () => joinTab(i); rails[Math.floor((i - 1) / 10)].append(b); tabsEls[i] = b;
  }
  map = L.map('map', { zoomControl: true, attributionControl: true, zoomSnap: 0.25, maxBoundsViscosity: 1 });
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar' }).addTo(map);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, opacity: .9 }).addTo(map);
  layerPeers = L.layerGroup().addTo(map);
  map.on('click', e => Loc.onMapClick(e.latlng));
  new ResizeObserver(() => { map.invalidateSize(); fitCity(); }).observe($('.mapwrap'));
  drawCity(); paintTabs();
  if (!CAT) blocker(`Choose ❤️ 🍔 🏠 🚗 🔧 above to see who is around in ${esc(city().name)}.`);
  else if (!me?.active) blocker(`Subscribe to join rooms — $5 per week.<br><button class="btn green" id="bSub">Subscribe</button>`, () => $('#bSub').onclick = payClick);
  const qs = new URLSearchParams(location.search);
  if (qs.get('paid') === '1') toast('Thanks! Your subscription will be active in a few seconds.', 5000);
  if (qs.get('welcome')) toast('Welcome! Subscribe ($5/week) to join rooms.', 5000);
}
function blocker(html, after) { const b = $('#blocker'); b.innerHTML = `<div>${html}</div>`; b.classList.remove('hide'); after && after(); }
function fitCity() { const bb = bbox(city()); map.setMinZoom(0); map.fitBounds(bb, { animate: false }); map.setMaxBounds(L.latLngBounds(bb).pad(0.05)); map.setMinZoom(map.getZoom()); }
function drawCity() {
  const c = city(), bb = bbox(c); map.setMinZoom(0); fitCity();
  $('#oCity').textContent = c.name.toUpperCase(); $('#oReg').textContent = `${c.region} · ${COUNTRIES[country]}`; $('#oKm').textContent = `${c.km} × ${c.km} km`;
  const [s, w] = bb[0], [n, e] = bb[1], la = v => dms(v, 'N', 'S'), lo = v => dms(v, 'E', 'W');
  $('#oTL').innerHTML = `${la(n)}<br>${lo(w)}`; $('#oTR').innerHTML = `${la(n)}<br>${lo(e)}`; $('#oBL').innerHTML = `${la(s)}<br>${lo(w)}`; $('#oBR').innerHTML = `${la(s)}<br>${lo(e)}`;
  $('#cap').textContent = `${c.name}, ${c.region} · ${COUNTRIES[country]}${CAT ? ' · ' + CAT : ''}`;
}
function paintTabs() {
  for (let i = 1; i <= TABS; i++) { const b = tabsEls[i], n = tabCounts[i - 1], pct = Math.round(n / ROOM_MAX * 100);
    const f = b.firstChild; if (b.parentNode.classList.contains('v')) f.style.height = pct + '%'; else f.style.width = pct + '%';
    b.classList.toggle('on', i === currentTab); b.classList.toggle('full', n >= ROOM_MAX && i !== currentTab);
    b.title = `Room ${i} · users ${(i - 1) * ROOM_MAX + 1}–${i * ROOM_MAX} · ${n}/${ROOM_MAX} online`; b.disabled = !CAT; }
}
function onCityChange() {
  if (PAGE !== 'map') return; Rtc.closeAll(); Net.leave(); currentTab = 0; tabCounts.fill(0);
  drawCity(); paintTabs(); layerPeers.clearLayers(); $('#oRoom').style.display = 'none'; Net.scope();
  if (!CAT) blocker(`Choose ❤️ 🍔 🏠 🚗 🔧 above to see who is around in ${esc(city().name)}.`);
}
function joinTab(i) {
  if (!CAT) return toast('Choose a category first.');
  if (!me) return location.href = 'signin.html?next=' + CAT + '.html';
  if (!me.active) return payClick();
  if (CAT === 'love' && !me.gender) return profileModal();
  if (i === currentTab) { Net.leave(); return; }
  Net.join(i);
}

// ---------- peers on map ----------
const peers = new Map(); // id -> info + marker
function color(g) { return g === 'f' ? '#ff3d8b' : g === 'm' ? '#2f7bff' : '#9aa3b5'; }
function upsertPeer(p) {
  let x = peers.get(p.id); if (!x) { x = { ...p }; peers.set(p.id, x); } else Object.assign(x, p);
  if (x.lat == null) { if (x.marker) { layerPeers.removeLayer(x.marker); x.marker = null; } return; }
  if (!x.marker) {
    x.marker = L.circleMarker([x.lat, x.lng], { radius: 9, weight: 3, color: '#fff', fillColor: color(x.g), fillOpacity: .95 }).addTo(layerPeers);
    x.marker.on('click', () => peerPopup(x));
  } else { x.marker.setLatLng([x.lat, x.lng]); x.marker.setStyle({ fillColor: color(x.g) }); }
  x.marker.bindTooltip(esc(x.name), { direction: 'top', offset: [0, -8] });
}
function removePeer(id) { const x = peers.get(id); if (x?.marker) layerPeers.removeLayer(x.marker); peers.delete(id); Rtc.close(id, true); }
function peerPopup(x) {
  const html = `<div class="pop"><b>${esc(x.name)}</b> <span class="muted">${x.g === 'f' ? '🩷' : x.g === 'm' ? '🔵' : ''}</span>
    <div class="row"><button class="chat">💬 Chat</button><button class="call">📞 Call</button>${x.phone ? `<a class="tel" href="tel:${esc(x.phone.replace(/[^+\d]/g, ''))}">📱 Mobile</a>` : ''}</div></div>`;
  const pop = L.popup({ offset: [0, -6] }).setLatLng(x.marker.getLatLng()).setContent(html).openOn(map);
  const n = pop.getElement(); n.querySelector('.chat').onclick = () => { map.closePopup(); Chat.open(x.id); Rtc.ensure(x.id); };
  n.querySelector('.call').onclick = () => { map.closePopup(); Rtc.call(x.id); };
}

// ---------- location (GPS / manual) ----------
const Loc = {
  on: false, watch: null, pos: null, picking: false, last: 0,
  fuzz: (() => { const a = Math.random() * 2 * Math.PI, r = 80 + Math.random() * 90; return { dLat: r * Math.cos(a) / 111320, dLng: r * Math.sin(a) / 111320 }; })(),
  set(lat, lng, manual) {
    const fl = manual ? lat : lat + this.fuzz.dLat, fg = manual ? lng : lng + this.fuzz.dLng / Math.cos(lat * Math.PI / 180);
    this.pos = { lat: +fl.toFixed(5), lng: +fg.toFixed(5) }; this.draw();
    const now = Date.now(); if (now - this.last > 4000 || manual) { this.last = now; Net.pos(this.pos); }
  },
  draw() { if (!map) return; if (!this.pos) { if (myMarker) { map.removeLayer(myMarker); myMarker = null; } return; }
    if (!myMarker) myMarker = L.circleMarker([this.pos.lat, this.pos.lng], { radius: 10, weight: 4, color: '#2ecc71', fillColor: '#fff', fillOpacity: 1 }).addTo(map).bindTooltip('you');
    else myMarker.setLatLng([this.pos.lat, this.pos.lng]);
    if (!L.latLngBounds(bbox(city())).contains([this.pos.lat, this.pos.lng])) $('#hint').textContent = `You are outside the ${city().name} map area — others will see you at the map edge only if you are inside. Use 📍 to place yourself.`;
    else $('#hint').textContent = currentTab ? `You are visible in room ${currentTab}.` : 'Click a tab around the map to enter a room.';
  },
  paint() { const b = $('#bLoc'); if (!b) return; b.classList.toggle('on', this.on); b.textContent = this.on ? 'ON' : 'OFF'; b.setAttribute('aria-checked', this.on); },
  toggle() {
    if (this.on) { this.on = false; if (this.watch != null) navigator.geolocation.clearWatch(this.watch); this.watch = null; this.pos = null; this.draw(); Net.pos(null); this.paint(); return; }
    if (!navigator.geolocation) return toast('GPS not available on this device. Use 📍 instead.');
    this.on = true; this.paint(); toast('Getting your location…');
    this.watch = navigator.geolocation.watchPosition(p => this.set(p.coords.latitude, p.coords.longitude, false),
      e => { toast('Location blocked: ' + e.message + '. Use 📍 to place yourself.'); this.on = false; this.paint(); },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 20000 });
  },
  pick() { if (PAGE !== 'map' || !CAT) return toast('Open a category first, then tap 📍 and the map.');
    this.picking = !this.picking; document.body.classList.toggle('pick-mode', this.picking); $('#bAddr').classList.toggle('on', this.picking);
    toast(this.picking ? 'Tap the map where you want to appear.' : 'Cancelled'); },
  onMapClick(ll) { if (!this.picking) return; this.picking = false; document.body.classList.remove('pick-mode'); $('#bAddr').classList.remove('on');
    if (this.watch != null) { navigator.geolocation.clearWatch(this.watch); this.watch = null; this.on = false; this.paint(); }
    this.set(ll.lat, ll.lng, true); toast('Position set.'); },
};

// ---------- signalling socket ----------
const Net = {
  ws: null, id: null, retry: 0, q: [],
  connect() {
    if (!me || !CAT) return;
    const ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    ws.onopen = () => { this.retry = 0; this.scope(); if (this._rejoin) this.join(this._rejoin); this.q.splice(0).forEach(m => this.send(m)); };
    ws.onmessage = e => this.on(JSON.parse(e.data));
    ws.onclose = () => { this.ws = null; if (this.kicked) return; const t = Math.min(15000, 1000 * 2 ** this.retry++);
      this._rejoin = currentTab || this._rejoin; setTimeout(() => this.connect(), t); };
  },
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); else if (m.t === 'sig') this.q.push(m); },
  scope() { this.send({ t: 'scope', country, city: cityCode, cat: CAT }); },
  join(tab) { this.send({ t: 'join', tab, lat: Loc.pos?.lat ?? null, lng: Loc.pos?.lng ?? null }); },
  leave() { if (currentTab) this.send({ t: 'leave' }); this._rejoin = 0; },
  pos(p) { if (currentTab) this.send({ t: 'pos', lat: p ? p.lat : null, lng: p ? p.lng : null }); },
  on(m) {
    switch (m.t) {
      case 'hello': this.id = m.id; me = m.user; paintPay(); break;
      case 'counts': tabCounts = m.counts; paintTabs(); break;
      case 'joined':
        Rtc.closeAll(); peers.forEach((_, id) => removePeer(id)); layerPeers.clearLayers();
        currentTab = m.tab; if (m.ice) cfg.ice = m.ice; m.peers.forEach(upsertPeer);
        tabCounts[m.tab - 1] = Math.max(tabCounts[m.tab - 1], m.peers.length + 1); paintTabs();
        $('#oRoom').style.display = ''; $('#oRoom').textContent = `Room ${m.tab} · users ${(m.tab - 1) * ROOM_MAX + 1}–${m.tab * ROOM_MAX}`;
        Loc.draw(); toast(`You joined room ${m.tab}` + (Loc.pos ? '' : ' — turn location ON or use 📍 to appear on the map'), 3500); Chat.fab(); break;
      case 'left': currentTab = 0; Rtc.closeAll(); peers.forEach((_, id) => removePeer(id)); layerPeers.clearLayers(); paintTabs(); $('#oRoom').style.display = 'none'; toast('You left the room'); break;
      case 'peer': upsertPeer(m.p); break;
      case 'pos': upsertPeer({ id: m.id, lat: m.lat, lng: m.lng }); break;
      case 'gone': removePeer(m.id); break;
      case 'sig': Rtc.onSignal(m.from, m.name, m.data); break;
      case 'error': toast(m.msg, 4000); if (m.code === 'pay') blocker(`Subscribe to join rooms — $5 per week.<br><button class="btn green" id="bSub">Subscribe</button>`, () => $('#bSub').onclick = payClick); if (m.code === 'gender') profileModal(); break;
      case 'kicked': this.kicked = true; toast(m.reason, 6000); break;
    }
  },
};

// ---------- WebRTC: one RTCPeerConnection per peer, "perfect negotiation" pattern ----------
const Rtc = {
  pcs: new Map(), mic: null,
  ensure(id) {
    if (this.pcs.has(id)) return this.pcs.get(id);
    const pc = new RTCPeerConnection({ iceServers: cfg.ice });
    const s = { pc, id, polite: Net.id < id, making: false, ignore: false, dc: null, audio: null, inCall: false };
    this.pcs.set(id, s);
    const sig = data => Net.send({ t: 'sig', to: id, data });
    pc.onicecandidate = e => e.candidate && sig({ ice: e.candidate });
    pc.onnegotiationneeded = async () => { try { s.making = true; await pc.setLocalDescription(); sig({ sdp: pc.localDescription }); } catch (e) { console.warn(e); } finally { s.making = false; } };
    pc.ondatachannel = e => this.wire(s, e.channel);
    pc.ontrack = e => { if (!s.audio) { s.audio = new Audio(); s.audio.autoplay = true; } s.audio.srcObject = e.streams[0] || new MediaStream([e.track]); s.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) { Chat.sys(id, 'Connection lost.'); this.close(id); } };
    if (!s.polite) this.wire(s, pc.createDataChannel('chat')); // impolite side opens the channel
    else sig({ hi: 1 });                                       // ask the other side to open it
    return s;
  },
  wire(s, dc) { s.dc = dc; dc.onopen = () => { Chat.sys(s.id, 'Connected peer-to-peer 🔒'); Chat.flush(s.id); };
    dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.text) Chat.recv(s.id, String(m.text).slice(0, 2000)); }; },
  async onSignal(from, name, d) {
    if (!peers.has(from)) peers.set(from, { id: from, name });
    if (d.ring) return this.ringing(from);
    if (d.accept) return this.startAudio(from, true);
    if (d.decline) { toast(`${peers.get(from)?.name || 'They'} declined the call`); return this.hangup(from, false); }
    if (d.hangup) { toast('Call ended'); return this.hangup(from, false); }
    const s = this.ensure(from), pc = s.pc;
    try {
      if (d.sdp) {
        const collision = d.sdp.type === 'offer' && (s.making || pc.signalingState !== 'stable');
        s.ignore = !s.polite && collision; if (s.ignore) return;
        await pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') { await pc.setLocalDescription(); Net.send({ t: 'sig', to: from, data: { sdp: pc.localDescription } }); }
      } else if (d.ice) { try { await pc.addIceCandidate(d.ice); } catch (e) { if (!s.ignore) throw e; } }
    } catch (e) { console.warn(e); }
  },
  call(id) { this.ensure(id); Net.send({ t: 'sig', to: id, data: { ring: 1 } }); CallBar.show(id, 'Calling ' + (peers.get(id)?.name || '') + '…', false); },
  ringing(id) { const name = peers.get(id)?.name || 'Someone'; CallBar.show(id, `📞 ${name} is calling`, true);
    try { navigator.vibrate?.([300, 200, 300]); } catch {} },
  async startAudio(id, accepted) {
    const s = this.ensure(id);
    try { if (!this.mic) this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!s.inCall) { this.mic.getTracks().forEach(t => s.pc.addTrack(t, this.mic)); s.inCall = true; }
      CallBar.show(id, '🔊 In call with ' + (peers.get(id)?.name || ''), false, true);
      if (!accepted) Net.send({ t: 'sig', to: id, data: { accept: 1 } });
    } catch (e) { toast('Microphone blocked: ' + e.message); this.hangup(id, true); }
  },
  hangup(id, notify) {
    const s = this.pcs.get(id); if (notify) Net.send({ t: 'sig', to: id, data: { hangup: 1 } });
    if (s) { s.pc.getSenders().forEach(snd => { if (snd.track?.kind === 'audio') { try { s.pc.removeTrack(snd); } catch {} } }); s.inCall = false; if (s.audio) s.audio.srcObject = null; }
    if (![...this.pcs.values()].some(x => x.inCall) && this.mic) { this.mic.getTracks().forEach(t => t.stop()); this.mic = null; }
    CallBar.hide(id);
  },
  close(id, quiet) { const s = this.pcs.get(id); if (!s) return; if (s.inCall) this.hangup(id, false); try { s.pc.close(); } catch {} this.pcs.delete(id); if (!quiet) Chat.sys(id, 'Closed.'); },
  closeAll() { [...this.pcs.keys()].forEach(id => this.close(id, true)); },
};
// polite side sends {hi:1}; impolite side creates the channel on receipt via ensure()

const CallBar = {
  el: null, id: null,
  show(id, text, incoming, active) {
    if (!this.el) { this.el = el('<div class="callbar"><span></span><button class="acc" style="background:#1a8f4c">Accept</button><button class="end" style="background:#c62d42">End</button></div>'); document.body.append(this.el); }
    this.id = id; this.el.firstChild.textContent = text; this.el.classList.add('show');
    const acc = this.el.querySelector('.acc'), end = this.el.querySelector('.end');
    acc.style.display = incoming ? '' : 'none'; end.textContent = incoming ? 'Decline' : 'End';
    acc.onclick = () => Rtc.startAudio(id, false);
    end.onclick = () => { if (incoming && !active) { Net.send({ t: 'sig', to: id, data: { decline: 1 } }); this.hide(id); } else Rtc.hangup(id, true); };
  },
  hide(id) { if (this.el && (!id || id === this.id)) this.el.classList.remove('show'); },
};

// ---------- chat drawer ----------
const Chat = {
  logs: new Map(), cur: null, outbox: new Map(), unread: new Set(),
  dom() {
    if (this.d) return this.d;
    this.d = el(`<div class="drawer"><div class="hd"><b>Chat</b><button class="dcall" style="background:#1a8f4c;color:#fff">📞 Call</button><button class="dx">✕</button></div>
      <div class="tabsx"></div><div class="msgs"></div><form><input maxlength="2000" placeholder="Message… (peer-to-peer)" autocomplete="off"><button>Send</button></form></div>`);
    document.body.append(this.d);
    this.fabEl = el('<button class="chatfab" aria-label="Open chats">💬<i></i></button>'); document.body.append(this.fabEl);
    this.fabEl.onclick = () => { this.d.classList.add('open'); this.render(); };
    this.d.querySelector('.dx').onclick = () => this.d.classList.remove('open');
    this.d.querySelector('.dcall').onclick = () => this.cur && Rtc.call(this.cur);
    this.d.querySelector('form').onsubmit = e => { e.preventDefault(); const i = e.target.querySelector('input'); const t = i.value.trim(); if (!t || !this.cur) return; i.value = ''; this.sendText(this.cur, t); };
    return this.d;
  },
  fab() { this.dom(); this.fabEl.classList.toggle('show', !!currentTab); },
  log(id) { if (!this.logs.has(id)) this.logs.set(id, []); return this.logs.get(id); },
  open(id) { this.dom().classList.add('open'); this.cur = id; this.unread.delete(id); this.log(id); this.render(); this.d.querySelector('input').focus(); },
  sendText(id, text) {
    const s = Rtc.ensure(id); this.log(id).push({ me: 1, text });
    if (s.dc?.readyState === 'open') s.dc.send(JSON.stringify({ text })); else { if (!this.outbox.has(id)) this.outbox.set(id, []); this.outbox.get(id).push(text); this.log(id).push({ sys: 1, text: 'connecting… message will be sent' }); }
    this.render();
  },
  flush(id) { const o = this.outbox.get(id); const s = Rtc.pcs.get(id); if (o && s?.dc?.readyState === 'open') { o.forEach(t => s.dc.send(JSON.stringify({ text: t }))); this.outbox.delete(id); } },
  recv(id, text) { this.log(id).push({ text }); if (this.cur !== id || !this.d.classList.contains('open')) { this.unread.add(id); if (!this.cur) this.cur = id; toast(`💬 ${peers.get(id)?.name || 'New message'}: ${text.slice(0, 60)}`); } this.render(); },
  sys(id, text) { if (this.logs.has(id)) { this.log(id).push({ sys: 1, text }); this.render(); } },
  render() {
    if (!this.d) return; const tabs = this.d.querySelector('.tabsx'), box = this.d.querySelector('.msgs');
    tabs.innerHTML = ''; [...this.logs.keys()].forEach(id => { const b = el(`<button class="${id === this.cur ? 'on' : ''} ${this.unread.has(id) ? 'unread' : ''}">${esc(peers.get(id)?.name || 'left')}</button>`);
      b.onclick = () => this.open(id); tabs.append(b); });
    this.d.querySelector('.hd b').textContent = this.cur ? (peers.get(this.cur)?.name || 'left the room') : 'Chat';
    box.innerHTML = (this.logs.get(this.cur) || []).map(m => `<div class="msg ${m.me ? 'me' : ''} ${m.sys ? 'sys' : ''}">${esc(m.text)}</div>`).join('') || '<div class="msg sys">Tap a circle on the map to start a chat.</div>';
    box.scrollTop = box.scrollHeight;
    const i = this.fabEl.querySelector('i'); i.textContent = this.unread.size; i.style.display = this.unread.size ? 'block' : 'none';
  },
};

// ---------- boot ----------
(async () => {
  try { cfg = { ...cfg, ...(await api('/api/config')) }; me = (await api('/api/me')).user; } catch { /* static preview without server */ }
  header(); if (!document.querySelector('main')) document.body.append(el('<main></main>')); footer();
  if (PAGE === 'signin') return signinPage();
  if (PAGE === 'signup') return signupPage();
  mapPage(); Loc.paint();
  if (CAT && me) { Net.connect(); if (me.active && me.last_room?.startsWith(`${country}:${cityCode}:${CAT}:`)) Net._rejoin = +me.last_room.split(':')[3]; }
})();
})();
