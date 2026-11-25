/* KK PestOps — cloud connection.
 * When config.js holds a Supabase project, the office system signs in, keeps all records in the
 * shared database and works with the technician app (tech.html) in real time. Without it, the
 * office system runs on this device only (localStorage), exactly as before. */
'use strict';

const CFG = window.KKPC || {};
const CLOUD = {
  on: false, sb: null, me: null, jobTypes: [], locs: {}, clockToday: {}, pending: { attendance: 0, faces: 0 },
  snap: new Map(), timer: null, busy: false, again: false, state: 'idle',
  photoUrls: {}, jobPhotos: {},
  queue() { clearTimeout(this.timer); this.timer = setTimeout(() => cloudFlush(), 450); setSyncState('pending'); },
  async flushNow() { clearTimeout(this.timer); this.timer = null; await cloudFlush(); },
};
const RECORD_COLS = ['customers', 'stations', 'contracts', 'chemicals', 'quotes', 'invoices'];
const ST_TO_ROW = { Scheduled: 'assigned', 'In Progress': 'in_progress', Completed: 'done', Cancelled: 'cancelled' };
const ST_FROM_ROW = { assigned: 'Scheduled', in_progress: 'In Progress', done: 'Completed', cancelled: 'Cancelled' };
const PEST_TASK = {
  Cockroach: ['🪳', 'Cockroach treatment'], Rodent: ['🐀', 'Rodent control'], Ant: ['🐜', 'Ant treatment'],
  'Termite (Drywood)': ['🪵', 'Drywood termite'], 'Termite (Subterranean)': ['🪵', 'Subterranean termite'],
  Gecko: ['🦎', 'Gecko control'], Bird: ['🐦', 'Bird control'], Mosquito: ['🦟', 'Mosquito control'], Fly: ['🪰', 'Fly control'],
  'Bed Bug': ['🛏️', 'Bed bug treatment'], 'Stored Product Pest': ['📦', 'Stored product pest'], 'Bees / Wasps': ['🐝', 'Bee / wasp removal'],
};
const PAY_LABEL = { cash: 'Cash', transfer: 'Bank Transfer', qr: 'DuitNow / QR', cheque: 'Cheque', invoice: 'Invoice later' };
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const dayStartISO = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

const cloudConfigured = () => !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/YOUR-PROJECT/.test(CFG.SUPABASE_URL) && !/YOUR-ANON/.test(CFG.SUPABASE_ANON_KEY));

/* ───────── Sign-in session: "Remember me" keeps it on this device, otherwise until the browser closes ───────── */
const REM_KEY = 'kkpc_admin_remember', USER_KEY = 'kkpc_admin_user';
const remembered = () => { try { return localStorage.getItem(REM_KEY) === '1'; } catch { return false; } };
const savedUser = () => { try { return localStorage.getItem(USER_KEY) || ''; } catch { return ''; } };
const authStore = {
  getItem: k => { try { return (remembered() ? localStorage : sessionStorage).getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { (remembered() ? localStorage : sessionStorage).setItem(k, v); } catch { /* storage blocked */ } },
  removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* storage blocked */ } },
};
const setRemember = (on, user) => {
  try {
    [localStorage, sessionStorage].forEach(s => Object.keys(s).filter(k => k.startsWith('sb-')).forEach(k => s.removeItem(k)));
    localStorage.setItem(REM_KEY, on ? '1' : '0');
    if (on && user) localStorage.setItem(USER_KEY, user); else localStorage.removeItem(USER_KEY);
  } catch { /* storage blocked */ }
};
const makeTempClient = () => window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storage: { getItem: () => null, setItem() {}, removeItem() {} } } });

/* ───────── Sign-in screen ───────── */
function gate(html) { const g = $('#gate'); g.hidden = !html; g.innerHTML = html ? `<div class="gate-card">${brandLockup()}${html}</div>` : ''; }
function showLogin(msg = '') {
  gate(`<h2>Office sign in</h2><p class="muted small">For the owner and office staff. Technicians use the technician app.</p>
    <form id="gateForm" class="gate-form" onsubmit="return false">
      <input id="gEmail" type="email" placeholder="Email" autocomplete="username" value="${esc(savedUser())}" required>
      <input id="gPass" type="password" placeholder="Password" autocomplete="current-password" required>
      <label class="check"><input type="checkbox" id="gRem" ${remembered() ? 'checked' : ''}> Remember me on this device</label>
      <div class="gate-err">${esc(msg)}</div>
      <button class="btn btn-primary" id="gGo">Sign in</button></form>
    <p class="small"><a href="#" id="gFirst">First time? Create the owner account</a> · <a href="tech.html">Technician app</a></p>`);
  $('#gGo').onclick = async () => {
    if (!$('#gateForm').reportValidity()) return;
    $('#gGo').disabled = true;
    setRemember($('#gRem').checked, $('#gEmail').value.trim());
    const { error } = await CLOUD.sb.auth.signInWithPassword({ email: $('#gEmail').value.trim(), password: $('#gPass').value });
    if (error) return showLogin('Wrong email or password.');
    enter();
  };
  $('#gFirst').onclick = e => { e.preventDefault(); showOwnerSetup(); };
}
function showOwnerSetup(msg = '') {
  gate(`<h2>Create the owner account</h2><p class="muted small">First time only. The first account created becomes the administrator.</p>
    <form id="gateForm" class="gate-form" onsubmit="return false">
      <input id="gName" placeholder="Your name" required>
      <input id="gEmail" type="email" placeholder="Your email" autocomplete="username" required>
      <input id="gPass" type="password" placeholder="Password (min 8 characters)" minlength="8" autocomplete="new-password" required>
      <div class="gate-err">${esc(msg)}</div>
      <button class="btn btn-primary" id="gGo">Create account</button></form>
    <p class="small"><a href="#" id="gBack">← Back to sign in</a></p>`);
  $('#gBack').onclick = e => { e.preventDefault(); showLogin(); };
  $('#gGo').onclick = async () => {
    if (!$('#gateForm').reportValidity()) return;
    $('#gGo').disabled = true;
    setRemember(false, '');
    const { error } = await CLOUD.sb.auth.signUp({ email: $('#gEmail').value.trim(), password: $('#gPass').value, options: { data: { name: $('#gName').value.trim() } } });
    if (error) return showOwnerSetup(error.message);
    enter();
  };
}
async function signOutCloud() {
  await CLOUD.flushNow();
  await CLOUD.sb.auth.signOut();
  location.reload();
}

/* ───────── Mapping between database rows and the office data model ───────── */
function rowToJob(r) {
  const rep = r.report || {};
  const tasks = (r.job_tasks || []).map(t => ({ id: t.id, label: t.label, emoji: t.emoji, done: t.done, doneAt: t.done_at }));
  return {
    id: r.id, no: r.job_no || 'JOB-' + String(r.id).slice(0, 6).toUpperCase(),
    customerId: r.customer_id || '', contractId: r.contract_id || '',
    clientName: r.client_name, clientPhone: r.client_phone || '', address: r.address || '', lat: r.lat, lng: r.lng,
    date: r.scheduled_date, time: String(r.scheduled_time || '').slice(0, 5), techId: r.tech_id || '',
    type: r.service_type || CLOUD.jobTypes.find(t => t.id === r.job_type_id)?.name || 'Routine Service',
    pests: r.pests || [], instructions: r.notes || '', status: ST_FROM_ROW[r.status] || 'Scheduled',
    startedAt: r.started_at || null, completedAt: r.finished_at || null, price: r.price == null ? null : Number(r.price),
    jobTypeId: r.job_type_id || '', rate: Number(r.rate || 0), perBuilding: !!r.per_building, reviewBonus: Number(r.review_bonus || 0),
    payment: { method: r.payment_method || '', amount: r.payment_amount == null ? null : Number(r.payment_amount), status: r.payment_status || 'unpaid', verified: !!r.payment_verified },
    reviewStatus: r.review_status || 'none', tasks,
    buildings: rep.buildings || (r.per_building ? tasks.map(t => t.label) : []),
    findings: rep.findings || '', recommendations: rep.recommendations || '', areas: rep.areas || '',
    pestActivity: rep.pestActivity || {}, stationChecks: rep.stationChecks || {}, chemicals: rep.chemicals || [],
    signature: rep.signature || '', signName: rep.signName || '', signRole: rep.signRole || '',
    stockDeducted: !!rep.stockDeducted, invoiceId: rep.invoiceId || null, planned: rep.planned || null,
    photos: [], createdAt: r.created_at,
  };
}
function jobToRow(j) {
  const c = byId('customers', j.customerId);
  const numOrNull = v => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
  return {
    job_no: j.no, customer_id: j.customerId || null, contract_id: j.contractId || null,
    client_name: c?.name || j.clientName || '—', client_phone: c?.phone || j.clientPhone || null,
    address: j.address || c?.address || '—', lat: numOrNull(c?.lat ?? j.lat), lng: numOrNull(c?.lng ?? j.lng),
    scheduled_date: j.date, scheduled_time: j.time || null, tech_id: j.techId || null,
    service_type: j.type || null, pests: j.pests || [], notes: j.instructions || null,
    status: ST_TO_ROW[j.status] || 'assigned', started_at: j.startedAt || null, finished_at: j.completedAt || null,
    price: numOrNull(j.price), job_type_id: j.jobTypeId || null, rate: Number(j.rate || 0), per_building: !!j.perBuilding,
    review_bonus: Number(j.reviewBonus ?? CFG.REVIEW_BONUS ?? 0), review_status: j.reviewStatus || 'none',
    payment_verified: !!j.payment?.verified,
    report: {
      findings: j.findings || '', recommendations: j.recommendations || '', areas: j.areas || '',
      pestActivity: j.pestActivity || {}, stationChecks: j.stationChecks || {}, chemicals: j.chemicals || [],
      signature: j.signature || '', signName: j.signName || '', signRole: j.signRole || '',
      stockDeducted: !!j.stockDeducted, invoiceId: j.invoiceId || null, planned: j.planned || null,
      buildings: j.perBuilding && j.buildings?.length ? j.buildings : undefined,
    },
  };
}
const techToProfile = t => ({ name: t.name, phone: t.phone || null, license_no: t.license || null, title: t.role || null, color: t.color || null, active: !!t.active });
const profileToTech = (p, i) => ({ id: p.id, name: p.name, phone: p.phone || '', license: p.license_no || '', role: p.title || 'Technician', color: p.color || TECH_COLORS[i % TECH_COLORS.length], active: !!p.active });

function defaultJobType(type) {
  const act = CLOUD.jobTypes.filter(t => t.active);
  if (/fog/i.test(type || '')) { const f = act.find(t => /fog/i.test(t.name)); if (f) return f; }
  return act.find(t => !t.per_building && /standard/i.test(t.name)) || act.find(t => !t.per_building) || act[0] || null;
}
function ensureJobType(j) {
  if (j.jobTypeId) return;
  const t = defaultJobType(j.type);
  if (!t) return;
  Object.assign(j, { jobTypeId: t.id, rate: Number(t.rate), perBuilding: !!t.per_building, reviewBonus: Number(CFG.REVIEW_BONUS ?? 0) });
}
function desiredTasks(j) {
  if (j.perBuilding) return (j.buildings || []).map(label => ({ emoji: '🏢', label }));
  const list = (j.pests || []).map(p => PEST_TASK[p] || ['🛡️', p]).map(([emoji, label]) => ({ emoji, label }));
  return list.length ? list : [{ emoji: '🛡️', label: j.type || 'General pest' }];
}
// Technician commission: per-building jobs pay rate × buildings done; others pay the rate once finished; plus an approved review bonus
const jobPay = j => (j.perBuilding ? j.rate * (j.tasks || []).filter(t => t.done).length : (j.status === 'Completed' ? j.rate : 0)) + (j.reviewStatus === 'approved' ? j.reviewBonus : 0);
const jobPotential = j => (j.perBuilding ? j.rate * (j.tasks || []).length : j.rate);

/* ───────── Load everything ───────── */
async function fetchAll(make) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}
async function cloudLoad() {
  const sb = CLOUD.sb;
  const [profiles, types, jobRows, recs, locs, att] = await Promise.all([
    fetchAll(() => sb.from('profiles').select('*').order('name')),
    fetchAll(() => sb.from('job_types').select('*').order('name')),
    fetchAll(() => sb.from('jobs').select('*, job_tasks(*)').order('scheduled_date')),
    fetchAll(() => sb.from('records').select('id,collection,data')),
    fetchAll(() => sb.from('locations').select('*')),
    fetchAll(() => sb.from('attendance').select('tech_id,kind,at,status').gte('at', dayStartISO()).order('at')),
  ]);
  CLOUD.jobTypes = types;
  const next = freshDB();
  next.firstRun = false;
  for (const r of recs) {
    if (r.id === 'meta:settings') next.settings = upgradeSettings({ ...next.settings, ...r.data, prefix: { ...next.settings.prefix, ...(r.data.prefix || {}) } });
    else if (r.id === 'meta:counters') next.counters = { ...next.counters, ...r.data };
    else if (next[r.collection]) next[r.collection].push({ ...r.data, id: r.id });
  }
  next.technicians = profiles.filter(p => p.role === 'tech').map(profileToTech);
  db = next;
  db.jobs = jobRows.map(rowToJob);
  CLOUD.locs = Object.fromEntries(locs.map(l => [l.tech_id, l]));
  CLOUD.clockToday = {};
  att.forEach(a => { CLOUD.clockToday[a.tech_id] = a; });
  CLOUD.snap = new Map([...currentRows()].map(([k, v]) => [k, { table: v.table, row: clone(v.row) }]));
  // Settings and counters live in the database too; a brand-new database gets them on the first save
  if (!recs.some(r => r.id === 'meta:settings')) CLOUD.snap.delete('rec:meta:settings');
  if (!recs.some(r => r.id === 'meta:counters')) CLOUD.snap.delete('rec:meta:counters');
  await loadPendingCounts();
}
async function loadPendingCounts() {
  const [a, f] = await Promise.all([
    CLOUD.sb.from('attendance').select('id').eq('status', 'pending'),
    CLOUD.sb.from('face_profiles').select('tech_id').eq('status', 'pending'),
  ]);
  CLOUD.pending = { attendance: (a.data || []).length, faces: (f.data || []).length };
}
function cloudNavCounts() {
  return {
    attendance: CLOUD.pending.attendance + CLOUD.pending.faces,
    commission: db.jobs.filter(j => (j.payment?.method && j.payment.method !== 'invoice' && !j.payment.verified) || j.reviewStatus === 'pending').length,
  };
}

/* ───────── Saving: compare with what the database last confirmed and send only the changes ───────── */
function currentRows() {
  const out = new Map();
  for (const col of RECORD_COLS) for (const x of db[col]) { const { id, ...data } = x; out.set('rec:' + id, { table: 'records', id, row: { collection: col, data } }); }
  out.set('rec:meta:settings', { table: 'records', id: 'meta:settings', row: { collection: 'meta', data: db.settings } });
  out.set('rec:meta:counters', { table: 'records', id: 'meta:counters', row: { collection: 'meta', data: db.counters } });
  for (const t of db.technicians) out.set('tech:' + t.id, { table: 'profiles', id: t.id, row: techToProfile(t) });
  for (const j of db.jobs) {
    if (!CLOUD.snap.has('job:' + j.id)) ensureJobType(j);
    out.set('job:' + j.id, { table: 'jobs', id: j.id, row: jobToRow(j) });
  }
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function setSyncState(s, detail = '') {
  CLOUD.state = s;
  const el = $('#syncState');
  if (!el) return;
  el.className = 'sync sync-' + s;
  el.textContent = { idle: 'All changes saved', pending: 'Saving…', saving: 'Saving…', error: 'Not saved — ' + detail }[s] || '';
}
async function cloudFlush() {
  if (!CLOUD.on) return;
  if (CLOUD.busy) { CLOUD.again = true; return; }
  CLOUD.busy = true;
  setSyncState('saving');
  const sb = CLOUD.sb, snap = CLOUD.snap;
  try {
    const cur = currentRows();
    const recUpserts = [], recDeletes = [], jobInserts = [], jobUpdates = [], jobDeletes = [], profileUpdates = [];
    for (const [k, v] of cur) {
      const prev = snap.get(k);
      if (v.table === 'records') { if (!prev || !same(prev.row, v.row)) recUpserts.push([k, v]); }
      else if (v.table === 'jobs') {
        if (!prev) jobInserts.push([k, v]);
        else { const changed = Object.keys(v.row).filter(c => !same(prev.row[c], v.row[c])); if (changed.length) jobUpdates.push([k, v, changed, prev.row]); }
      } else if (v.table === 'profiles' && prev) {
        const changed = Object.keys(v.row).filter(c => !same(prev.row[c], v.row[c]));
        if (changed.length) profileUpdates.push([k, v, changed]);
      }
    }
    for (const [k, v] of snap) if (!cur.has(k)) (v.table === 'records' ? recDeletes : v.table === 'jobs' ? jobDeletes : []).push(k);

    if (recUpserts.length) {
      const now = new Date().toISOString();
      const { error } = await sb.from('records').upsert(recUpserts.map(([, v]) => ({ id: v.id, collection: v.row.collection, data: v.row.data, updated_at: now })));
      if (error) throw error;
      recUpserts.forEach(([k, v]) => snap.set(k, { table: 'records', row: clone(v.row) }));
    }
    if (recDeletes.length) {
      const { error } = await sb.from('records').delete().in('id', recDeletes.map(k => k.slice(4)));
      if (error) throw error;
      recDeletes.forEach(k => snap.delete(k));
    }
    if (jobInserts.length) {
      const { error } = await sb.from('jobs').insert(jobInserts.map(([, v]) => ({ id: v.id, ...v.row })));
      if (error) throw error;
      const tasks = jobInserts.flatMap(([, v]) => desiredTasks(byId('jobs', v.id)).map(t => ({ job_id: v.id, ...t })));
      if (tasks.length) {
        const { data, error: e2 } = await sb.from('job_tasks').insert(tasks).select();
        if (e2) throw e2;
        (data || []).forEach(t => { const j = byId('jobs', t.job_id); if (j) (j.tasks = j.tasks || []).push({ id: t.id, label: t.label, emoji: t.emoji, done: t.done }); });
      }
      jobInserts.forEach(([k, v]) => snap.set(k, { table: 'jobs', row: clone(v.row) }));
    }
    for (const [k, v, changed, prevRow] of jobUpdates) {
      const patch = Object.fromEntries(changed.map(c => [c, v.row[c]]));
      const { error } = await sb.from('jobs').update(patch).eq('id', v.id);
      if (error) throw error;
      snap.set(k, { table: 'jobs', row: clone(v.row) });
      // Re-plan the technician's checklist while the job has not been started
      const j = byId('jobs', v.id);
      const planChanged = changed.includes('pests') || changed.includes('per_building') || !same(prevRow.report?.buildings, v.row.report?.buildings) || changed.includes('service_type');
      if (j && planChanged && v.row.status === 'assigned' && !(j.tasks || []).some(t => t.done)) await replaceTasks(j);
    }
    if (jobDeletes.length) {
      const { error } = await sb.from('jobs').delete().in('id', jobDeletes.map(k => k.slice(4)));
      if (error) throw error;
      jobDeletes.forEach(k => snap.delete(k));
    }
    for (const [k, v, changed] of profileUpdates) {
      const { error } = await sb.from('profiles').update(Object.fromEntries(changed.map(c => [c, v.row[c]]))).eq('id', v.id);
      if (error) throw error;
      snap.set(k, { table: 'profiles', row: clone(v.row) });
    }
    setSyncState('idle');
  } catch (e) {
    console.error(e);
    setSyncState('error', e.message || 'connection problem');
    toast('Could not save to the cloud: ' + (e.message || e) + '. Your changes will be retried.', 'error');
    setTimeout(() => CLOUD.queue(), 8000);
  } finally {
    CLOUD.busy = false;
    if (CLOUD.again) { CLOUD.again = false; cloudFlush(); }
  }
}
async function replaceTasks(j) {
  const sb = CLOUD.sb;
  const { error } = await sb.from('job_tasks').delete().eq('job_id', j.id);
  if (error) throw error;
  const { data, error: e2 } = await sb.from('job_tasks').insert(desiredTasks(j).map(t => ({ job_id: j.id, ...t }))).select();
  if (e2) throw e2;
  j.tasks = (data || []).map(t => ({ id: t.id, label: t.label, emoji: t.emoji, done: t.done }));
}

/* ───────── Live updates from the technician app ───────── */
let rerenderTimer = null;
function softRerender() {
  clearTimeout(rerenderTimer);
  rerenderTimer = setTimeout(() => {
    const el = document.activeElement;
    const typing = el && el.closest && el.closest('#main, #modal') && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    if (typing || !$('#modal').hidden || $('#print').classList.contains('show')) { updateNavCounts(); return; }
    if (curPath.startsWith('live')) { drawLive(); updateNavCounts(); return; }
    rerender();
  }, 300);
}
async function refreshJob(id) {
  if (!id) return;
  await CLOUD.flushNow();
  const { data, error } = await CLOUD.sb.from('jobs').select('*, job_tasks(*)').eq('id', id).maybeSingle();
  if (error) return;
  const i = db.jobs.findIndex(x => x.id === id);
  if (!data) { if (i >= 0) db.jobs.splice(i, 1); CLOUD.snap.delete('job:' + id); }
  else {
    const nj = rowToJob(data);
    if (i >= 0) db.jobs[i] = nj; else db.jobs.push(nj);
    CLOUD.snap.set('job:' + id, { table: 'jobs', row: clone(jobToRow(nj)) });
    delete CLOUD.jobPhotos[id];
  }
  reconcileStock();
  softRerender();
}
function subscribeRealtime() {
  CLOUD.sb.channel('office')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, p => refreshJob(p.new?.id || p.old?.id))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'job_tasks' }, p => refreshJob(p.new?.job_id || p.old?.job_id))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, p => { if (p.new?.tech_id) CLOUD.locs[p.new.tech_id] = p.new; if (curPath.startsWith('live')) drawLive(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, async p => {
      if (p.new?.tech_id) CLOUD.clockToday[p.new.tech_id] = p.new;
      await loadPendingCounts(); softRerender();
    })
    .subscribe();
}
// Jobs finished in the technician app still need their chemicals taken off stock — the office does that once
function reconcileStock() {
  let changed = false;
  for (const j of db.jobs) {
    if (j.status !== 'Completed' || j.stockDeducted) continue;
    (j.chemicals || []).forEach(u => { const c = byId('chemicals', u.chemId); if (c && u.qty) c.stock = Math.round((Number(c.stock) - Number(u.qty)) * 100) / 100; });
    j.stockDeducted = true; changed = true;
  }
  if (changed) save();
}

/* ───────── Job page: what happened in the technician app ───────── */
async function loadJobPhotos(jobId) {
  const { data } = await CLOUD.sb.from('job_photos').select('*').eq('job_id', jobId).order('created_at');
  const list = data || [];
  const need = list.filter(p => !CLOUD.photoUrls[p.path]).map(p => p.path);
  if (need.length) {
    const { data: s } = await CLOUD.sb.storage.from('job-photos').createSignedUrls(need, 3600);
    (s || []).forEach(x => { CLOUD.photoUrls[x.path] = x.signedUrl; });
  }
  CLOUD.jobPhotos[jobId] = list;
  return list;
}
const cloudPhotoUrls = (jobId, kind) => (CLOUD.jobPhotos[jobId] || []).filter(p => (p.kind || 'site') === kind).map(p => CLOUD.photoUrls[p.path]).filter(Boolean);
function cloudFieldCard(j) {
  const t = CLOUD.jobTypes.find(x => x.id === j.jobTypeId);
  const tasks = j.tasks || [], done = tasks.filter(x => x.done).length;
  const p = j.payment || {};
  const mins = j.startedAt && j.completedAt ? Math.round((new Date(j.completedAt) - new Date(j.startedAt)) / 60000) : null;
  return `<div class="card"><h3>${icon('cloud')} Technician app<span class="sp"></span>${t ? `<span class="badge">${esc(t.emoji)} ${esc(t.name)}</span>` : ''}</h3>
  <div class="grid g3">
    <div><div class="muted small">${j.perBuilding ? 'Buildings' : 'Checklist'} · ${done}/${tasks.length}</div>
      <div class="small" style="margin-top:4px">${tasks.map(x => `<div>${x.done ? '✅' : '⬜'} ${esc(x.emoji)} ${esc(x.label)}</div>`).join('') || '<span class="muted">Created when the job is saved</span>'}</div></div>
    <div><div class="muted small">Technician commission</div><div style="font-size:20px;font-weight:750">${money(jobPay(j))}</div>
      <div class="muted small">of ${money(jobPotential(j))}${j.reviewBonus ? ` + ${money(j.reviewBonus)} review bonus` : ''}</div>
      ${j.price != null ? `<div class="small" style="margin-top:6px">Job price ${money(j.price)}</div>` : ''}</div>
    <div><div class="muted small">On site</div><div class="small" style="margin-top:4px">${j.startedAt ? `Started ${esc(new Date(j.startedAt).toLocaleString('en-MY'))}` : 'Not started'}${mins != null ? `<br>${mins} min on site` : ''}</div></div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div><b class="small">Customer payment</b>
      <p class="small" style="margin:4px 0">${p.method ? `${esc(PAY_LABEL[p.method] || p.method)}${p.amount != null ? ' · ' + money(p.amount) : ''} · ${p.verified ? '✅ verified' : '🟠 not verified'}` : '<span class="muted">Not recorded yet.</span>'}</p>
      ${p.method && !p.verified ? btn('Verify payment', `A.verifyPayment('${j.id}')`, 'btn-sm btn-ok', 'check') : ''}
      <div class="photos" data-kind="payment" style="margin-top:8px"></div></div>
    <div><b class="small">Customer review</b> <span class="muted small">(bonus ${money(j.reviewBonus)})</span>
      <p class="small" style="margin:4px 0">${{ none: '<span class="muted">No review uploaded.</span>', pending: '🟠 Waiting for your approval', approved: '✅ Approved', rejected: '❌ Rejected' }[j.reviewStatus] || ''}</p>
      ${j.reviewStatus === 'pending' ? btn('Approve', `A.reviewSet('${j.id}','approved')`, 'btn-sm btn-ok', 'check') + ' ' + btn('Reject', `A.reviewSet('${j.id}','rejected')`, 'btn-sm') : ''}
      <div class="photos" data-kind="review" style="margin-top:8px"></div></div>
  </div>
  <div style="margin-top:12px"><b class="small">Paper report photos</b><div class="photos" data-kind="report" style="margin-top:6px"></div></div></div>`;
}
async function cloudFillJobPage(j) {
  await loadJobPhotos(j.id);
  if (curPath !== 'job/' + j.id) return;
  const thumbs = urls => urls.map(u => `<a class="photo" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`).join('');
  $$('[data-kind]', $('#main')).forEach(el => { el.innerHTML = thumbs(cloudPhotoUrls(j.id, el.dataset.kind)) || '<span class="muted small">None uploaded</span>'; });
  const site = $('#sitePhotos');
  if (site) site.insertAdjacentHTML('afterbegin', thumbs(cloudPhotoUrls(j.id, 'site')));
}
async function cloudUploadPhotos(jobId, files) {
  let i = 0;
  for (const f of files) {
    try {
      const blob = await (await fetch(await compressImage(f, 1600, 0.8))).blob();
      const path = `${jobId}/site-${Date.now()}-${++i}.jpg`;
      const up = await CLOUD.sb.storage.from('job-photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      const ins = await CLOUD.sb.from('job_photos').insert({ job_id: jobId, path, kind: 'site' });
      if (ins.error) throw ins.error;
    } catch (e) { toast('Photo upload failed: ' + (e.message || e), 'error'); }
  }
  delete CLOUD.jobPhotos[jobId];
  rerender();
}

/* Job form: commission type, price and buildings */
function cloudJobFields(j) {
  return [
    { name: 'jobTypeId', label: 'Technician commission', type: 'select', placeholder: 'Automatic (Fogging or Standard job)', options: CLOUD.jobTypes.filter(t => t.active || t.id === j?.jobTypeId).map(t => ({ value: t.id, label: `${t.emoji} ${t.name} · ${money(t.rate)}${t.per_building ? ' / building' : ' / job'}` })) },
    { name: 'price', label: 'Job price (RM)', type: 'number', step: '0.01', min: 0, hint: 'Shown to the technician when collecting payment on site.' },
    { name: 'buildings', label: 'Buildings to service (per-building jobs only, one per line)', type: 'textarea', rows: 3, placeholder: 'Block A\nBlock B\nDewan Makan' },
  ];
}
function cloudApplyJobFields(d, j) {
  d.buildings = String(d.buildings || '').split('\n').map(s => s.trim()).filter(Boolean);
  d.price = d.price ? Number(d.price) : null;
  if (!d.jobTypeId) delete d.jobTypeId;
  else if (d.jobTypeId !== j?.jobTypeId) {
    const t = CLOUD.jobTypes.find(x => x.id === d.jobTypeId);
    Object.assign(d, { rate: Number(t.rate), perBuilding: !!t.per_building, reviewBonus: Number(CFG.REVIEW_BONUS ?? 0) });
  }
  if ((d.perBuilding ?? j?.perBuilding) && !d.buildings.length) { toast('List the buildings to service (one per line).', 'error'); return false; }
  return true;
}

/* ───────── Technicians, commission rates and team access ───────── */
function cloudTechView() {
  const m = monthKey(today());
  const lastSeen = id => CLOUD.locs[id] ? timeAgo(CLOUD.locs[id].updated_at) : 'Never';
  return {
    title: 'Technicians & Rates',
    actions: btn('Add technician', 'A.techForm()', 'btn-primary', 'plus'),
    body: `<div class="card card-flush">${db.technicians.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Licence / cert.</th><th class="num">Today</th><th class="num">Done this month</th><th>Last seen</th><th>Access</th><th></th></tr></thead><tbody>
    ${db.technicians.map(t => `<tr><td><span style="color:${t.color}">●</span> <b>${esc(t.name)}</b><div class="muted small">${esc(t.role || '')}</div></td><td>${t.phone ? esc(t.phone) : '—'}</td><td class="small">${esc(t.license || '—')}</td>
      <td class="num">${db.jobs.filter(j => j.techId === t.id && j.date === today() && j.status !== 'Cancelled').length}</td><td class="num">${db.jobs.filter(j => j.techId === t.id && j.status === 'Completed' && monthKey(j.date) === m).length}</td>
      <td class="small">${esc(lastSeen(t.id))}</td><td>${badge(t.active ? 'Active' : 'Inactive')}</td>
      <td class="num" style="white-space:nowrap">${t.phone ? linkBtn("Today's jobs", waLink(t.phone, techDaySheet(t.id)), 'btn-sm', 'wa', true) : ''} ${btn(t.active ? 'Remove access' : 'Restore access', `A.techAccess('${t.id}')`, 'btn-sm')} <button class="icon-btn" title="Edit" onclick="A.techForm('${t.id}')">${icon('edit')}</button></td></tr>`).join('')}
    </tbody></table></div>` : empty('No technicians yet. Add the first one; they sign in to the technician app with a username and PIN.')}</div>
    <div class="card card-flush"><h3>Commission rates<span class="sp"></span>${btn('Add job type', 'A.jobTypeForm()', 'btn-sm', 'plus')}</h3>
      <p class="muted small" style="margin:0 18px 10px">Technicians are on base salary; this is their extra commission per job. A change only affects jobs created afterwards.</p>
      <div class="table-wrap"><table><thead><tr><th>Job type</th><th class="num">Commission</th><th>Paid</th><th>Status</th><th></th></tr></thead><tbody>
      ${CLOUD.jobTypes.map(t => `<tr><td>${esc(t.emoji)} ${esc(t.name)}</td><td class="num">${money(t.rate)}</td><td>${t.per_building ? 'per building' : 'per job'}</td><td>${badge(t.active ? 'Active' : 'Inactive')}</td><td class="num"><button class="icon-btn" title="Edit" onclick="A.jobTypeForm('${t.id}')">${icon('edit')}</button></td></tr>`).join('')}
      </tbody></table></div><div class="muted small" style="padding:10px 18px 14px">A customer review bonus of ${money(CFG.REVIEW_BONUS || 0)} is added once you approve it (set in config.js).</div></div>`,
  };
}
function timeAgo(iso) { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function cloudTechForm(id) {
  const t = id ? byId('technicians', id) : null;
  const common = [
    { name: 'name', label: 'Full name', required: true },
    { name: 'role', label: 'Role', placeholder: 'Technician / Team lead' },
    { name: 'phone', label: 'Phone / WhatsApp', type: 'tel' },
    { name: 'license', label: 'Licence / certification no.' },
    { name: 'color', label: 'Calendar colour', type: 'color' },
  ];
  if (t) return openForm({ title: 'Edit technician', values: t, fields: common, onSave: d => { Object.assign(t, d); save(); rerender(); } });
  openForm({
    title: 'Add technician', submitLabel: 'Create account',
    values: { role: 'Technician', color: TECH_COLORS[db.technicians.length % TECH_COLORS.length] },
    fields: [...common,
      { name: 'username', label: 'Username for the technician app', required: true, placeholder: 'e.g. azlan', hint: 'Letters and numbers only.' },
      { name: 'pin', label: 'PIN (at least 6 digits)', required: true, type: 'tel' }],
    onSave: d => {
      const user = d.username.toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (!user || d.pin.length < 6) { toast('Enter a username and a PIN of at least 6 digits.', 'error'); return false; }
      createTechAccount({ ...d, username: user });
    },
  });
}
async function createTechAccount(d) {
  toast('Creating account…');
  const { data, error } = await makeTempClient().auth.signUp({ email: `${d.username}@${CFG.LOGIN_DOMAIN}`, password: d.pin, options: { data: { name: d.name } } });
  if (error || !data.user) return toast(error ? error.message : 'Could not create the account.', 'error');
  const profile = { name: d.name, phone: d.phone || null, license_no: d.license || null, title: d.role || null, color: d.color, active: true };
  const up = await CLOUD.sb.from('profiles').update(profile).eq('id', data.user.id);
  if (up.error) return toast('Account made but not activated: ' + up.error.message, 'error');
  const t = { id: data.user.id, name: d.name, phone: d.phone, license: d.license, role: d.role, color: d.color, active: true };
  db.technicians.push(t);
  CLOUD.snap.set('tech:' + t.id, { table: 'profiles', row: clone(techToProfile(t)) });
  openModal('Technician account created', `<p>Give these sign-in details to <b>${esc(d.name)}</b>. They open the technician app on their phone:</p>
    <dl class="dl"><dt>App link</dt><dd>${esc(new URL('tech.html', location.href).href)}</dd><dt>Username</dt><dd><b>${esc(d.username)}</b></dd><dt>PIN</dt><dd><b>${esc(d.pin)}</b></dd></dl>
    <p class="muted small">To change a PIN later: Supabase → Authentication → Users → the user → reset password.</p>`, [{ label: 'Done', cls: 'btn-primary', onclick: closeModal }]);
  rerender();
}
function jobTypeForm(id) {
  const t = id ? CLOUD.jobTypes.find(x => x.id === id) : null;
  openForm({
    title: t ? 'Edit job type' : 'Add job type', values: t ? { ...t, perBuilding: t.per_building } : { emoji: '🛡️', active: true, rate: 0 },
    fields: [
      { name: 'emoji', label: 'Icon (emoji)' }, { name: 'name', label: 'Name', required: true },
      { name: 'rate', label: 'Commission (RM)', type: 'number', step: '0.01', min: 0 },
      { name: 'perBuilding', label: 'Paid', type: 'checkbox', text: 'Per building serviced (instead of per job)' },
      { name: 'active', label: 'Status', type: 'checkbox', text: 'Active (can be chosen for new jobs)' },
    ],
    onSave: d => {
      (async () => {
        const row = { emoji: d.emoji || '🛡️', name: d.name, rate: d.rate, per_building: d.perBuilding, active: d.active };
        const res = t ? await CLOUD.sb.from('job_types').update(row).eq('id', t.id).select().single() : await CLOUD.sb.from('job_types').insert(row).select().single();
        if (res.error) return toast(res.error.message, 'error');
        if (t) Object.assign(t, res.data); else CLOUD.jobTypes.push(res.data);
        toast('Commission rate saved'); rerender();
      })();
    },
  });
}

/* ───────── Live map ───────── */
let lmap = null, techMk = {}, jobLayer = null, selTech = null;
const hav = (a, b, c, d) => { const r = x => x * Math.PI / 180, s = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(s)); };
const initials = n => (n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function techStatus(t) {
  const l = CLOUD.locs[t.id], c = CLOUD.clockToday[t.id];
  const near = l && db.jobs.filter(j => j.date === today() && j.lat != null).map(j => ({ j, d: hav(l.lat, l.lng, j.lat, j.lng) })).filter(x => x.d < 150).sort((a, b) => a.d - b.d)[0];
  const kmh = l && l.speed != null ? l.speed * 3.6 : 0;
  if (!c || c.kind === 'out') return { k: 'off', label: 'Off duty', color: '#9aa5b5', l };
  if (!l || Date.now() - new Date(l.updated_at) > 10 * 60000) return { k: 'lost', label: 'No signal', color: '#dc2626', l };
  if (near) return { k: 'job', label: 'At ' + jobClient(near.j), color: '#dfa225', l, near: near.j };
  if (kmh > 8) return { k: 'drive', label: `Driving · ${Math.round(kmh)} km/h`, color: '#038443', l };
  return { k: 'idle', label: 'Stopped', color: '#2563eb', l };
}
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  return new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
}
function liveView() {
  afterRender.push(async () => {
    try { await loadLeaflet(); } catch { $('#map').innerHTML = empty('The map could not load. Check your internet connection.'); return; }
    lmap?.remove(); techMk = {}; jobLayer = null; trail = null; scrubMk = null; trailPts = [];
    lmap = L.map('map', { zoomControl: false }).setView(CFG.MAP_CENTER || [5.9804, 116.0735], 12);
    L.control.zoom({ position: 'topright' }).addTo(lmap);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { attribution: '© OpenStreetMap © CARTO', subdomains: 'abcd', maxZoom: 19 }).addTo(lmap);
    drawLive();
    const pts = Object.values(CLOUD.locs).map(l => [l.lat, l.lng]);
    if (pts.length) lmap.fitBounds(pts, { maxZoom: 15, padding: [60, 60] });
    if (selTech) drawDetail();
  });
  return {
    title: 'Live Map',
    actions: btn('Fit all', 'A.fitLive()', '', 'pin'),
    body: `<div class="live-chips" id="liveChips"></div><div class="livewrap"><div id="map"></div><div class="live-detail" id="liveDetail" hidden></div></div><div class="live-dock" id="liveDock"></div>`,
  };
}
function drawLive() {
  const S = db.technicians.filter(t => t.active).map(t => ({ t, s: techStatus(t) }));
  const n = k => S.filter(x => x.s.k === k).length;
  const chips = $('#liveChips');
  if (chips) chips.innerHTML = `<span class="badge b-ok">${S.length - n('off')} on duty</span><span class="badge b-warn">${n('job')} on a job</span><span class="badge b-info">${n('drive')} driving</span>${n('lost') ? `<span class="badge b-bad">${n('lost')} no signal</span>` : ''}`;
  const dock = $('#liveDock');
  if (dock) dock.innerHTML = S.map(({ t, s }) => {
    const mine = db.jobs.filter(j => j.techId === t.id && j.date === today() && j.status !== 'Cancelled'), done = mine.filter(j => j.status === 'Completed');
    return `<button class="tcard ${selTech === t.id ? 'sel' : ''}" onclick="A.pickTech('${t.id}')"><span class="avi" style="background:${t.color};box-shadow:0 0 0 3px ${s.color}">${esc(initials(t.name))}</span>
      <span><b>${esc(t.name)}</b><span class="small" style="display:block;color:${s.color};font-weight:650">● ${esc(s.label)}</span><span class="muted small">${s.l ? timeAgo(s.l.updated_at) + ' · ' : ''}${done.length}/${mine.length} jobs · ${money(sum(done, jobPay))}</span></span></button>`;
  }).join('') || empty('No active technicians yet.');
  if (!lmap || !window.L) return;
  jobLayer?.remove(); jobLayer = L.layerGroup().addTo(lmap);
  db.jobs.filter(j => j.date === today() && j.lat != null && j.status !== 'Cancelled').forEach(j => {
    L.circle([j.lat, j.lng], { radius: 150, color: j.status === 'Completed' ? '#038443' : '#dfa225', weight: 1, dashArray: '4 4', fillOpacity: 0.08 }).addTo(jobLayer);
    L.marker([j.lat, j.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="map-site">${j.status === 'Completed' ? '✅' : '📍'} ${esc(jobClient(j))}</div>` }) }).addTo(jobLayer);
  });
  S.forEach(({ t, s }) => {
    if (!s.l) return;
    const ic = L.divIcon({ className: '', iconSize: [64, 64], iconAnchor: [32, 22], html: `<div class="map-av"><span class="avi" style="background:${t.color};box-shadow:0 0 0 3px ${s.color}">${esc(initials(t.name))}</span><span class="map-name">${esc(t.name.split(' ')[0])}</span></div>` });
    if (techMk[t.id]) techMk[t.id].setLatLng([s.l.lat, s.l.lng]).setIcon(ic);
    else techMk[t.id] = L.marker([s.l.lat, s.l.lng], { icon: ic, zIndexOffset: 1000 }).addTo(lmap).on('click', () => A.pickTech(t.id));
  });
  if (selTech) updateDetail();
}

/* Selected technician: where they are, today's work, and today's route with a time slider */
let trail = null, trailPts = [], scrubMk = null;
const geoCache = {};
async function placeName(l) {
  const k = l.lat.toFixed(3) + ',' + l.lng.toFixed(3);
  if (k in geoCache) return geoCache[k];
  try { const r = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${l.lat}&lon=${l.lng}`)).json(); geoCache[k] = (r.name || r.display_name || '').split(',').slice(0, 3).join(','); } catch { geoCache[k] = ''; }
  return geoCache[k];
}
// Keep markers clear of the technician panel (bottom-left on wide screens, bottom on phones)
function mapPad() {
  const d = $('#liveDetail'), m = $('#map');
  if (!d || d.hidden || !m) return { padding: [60, 60] };
  return m.clientWidth > 720 ? { paddingTopLeft: [d.offsetWidth + 40, 50], paddingBottomRight: [60, 50] } : { paddingTopLeft: [40, 40], paddingBottomRight: [40, d.offsetHeight + 30] };
}
function clearTrail() { trail?.remove(); trail = null; scrubMk?.remove(); scrubMk = null; trailPts = []; }
function drawDetail() {
  const el = $('#liveDetail');
  if (!el) return;
  const t = selTech && byId('technicians', selTech);
  if (!t) { el.hidden = true; return; }
  const l = CLOUD.locs[t.id];
  el.hidden = false;
  el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><b style="font-size:16px">${esc(t.name)}</b><div id="ldStatus" style="font-weight:700;font-size:13px"></div></div><button class="icon-btn" onclick="A.pickTech('')" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div id="ldPlace" class="small" style="margin:6px 0;color:var(--muted)"></div>
    <div class="ld-grid"><div><span>Last update</span><b id="ldLast"></b></div><div><span>Jobs today</span><b id="ldJobs"></b></div><div><span>Commission</span><b id="ldPay"></b></div></div>
    <div id="ldJob" class="small" style="margin-top:8px"></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${l ? btn(trail ? 'Hide route' : "Show today's route", 'A.toggleTrail()', 'btn-sm') + linkBtn('Directions to them', `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`, 'btn-sm', 'pin', true) : ''}${t.phone ? linkBtn('WhatsApp', waLink(t.phone, `Hi ${t.name.split(' ')[0]}, `), 'btn-sm', 'wa', true) : ''}</div>
    <div id="ldScrub" style="margin-top:8px"></div>`;
  if (trail && trailPts.length) {
    $('#ldScrub').innerHTML = `<input id="ldRange" type="range" min="0" max="${trailPts.length - 1}" value="${trailPts.length - 1}" style="padding:0"><div id="ldRangeLbl" class="muted small"></div>`;
    const mv = i => {
      const p = trailPts[i];
      scrubMk ||= L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: t.color, fillOpacity: 1 }).addTo(lmap);
      scrubMk.setLatLng([p.lat, p.lng]);
      $('#ldRangeLbl').textContent = new Date(p.at).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' }) + (p.speed != null && p.speed * 3.6 > 3 ? ` · ${Math.round(p.speed * 3.6)} km/h` : ' · stopped');
    };
    $('#ldRange').oninput = e => mv(+e.target.value);
    mv(trailPts.length - 1);
  }
  updateDetail();
}
function updateDetail() {
  const t = selTech && byId('technicians', selTech);
  if (!t || !$('#ldStatus')) return;
  const s = techStatus(t), l = s.l;
  const mine = db.jobs.filter(j => j.techId === t.id && j.date === today() && j.status !== 'Cancelled'), done = mine.filter(j => j.status === 'Completed');
  const active = mine.find(j => j.status === 'In Progress');
  $('#ldStatus').style.color = s.color; $('#ldStatus').textContent = '● ' + s.label;
  $('#ldLast').textContent = l ? timeAgo(l.updated_at) : '—';
  $('#ldJobs').textContent = `${done.length}/${mine.length}`;
  $('#ldPay').textContent = money(sum(done, jobPay));
  $('#ldJob').innerHTML = active ? `Working on <a href="#/job/${active.id}">${esc(active.no)} · ${esc(jobClient(active))}</a>` : mine.filter(j => j.status === 'Scheduled').length ? `Next: ${esc(jobClient(mine.find(j => j.status === 'Scheduled')))}` : '';
  const pl = $('#ldPlace');
  if (!l) pl.textContent = 'No location yet. Location is shared only while clocked in with the app open.';
  else if (s.near) pl.textContent = '📍 ' + (s.near.address || jobClient(s.near));
  else { pl.textContent = '📍 Finding place…'; placeName(l).then(n => { if ($('#ldPlace') === pl) pl.textContent = n ? '📍 Near ' + n : `📍 ${l.lat.toFixed(4)}, ${l.lng.toFixed(4)}`; }); }
}
async function toggleTrail() {
  if (trail) { clearTrail(); return drawDetail(); }
  const { data } = await CLOUD.sb.from('location_log').select('lat,lng,at,speed').eq('tech_id', selTech).gte('at', dayStartISO()).order('at').limit(3000);
  trailPts = data || [];
  const t = byId('technicians', selTech);
  if (trailPts.length < 2) { trailPts = []; $('#ldScrub').innerHTML = '<span class="muted small">No route recorded yet today.</span>'; return; }
  const pts = trailPts.map(p => [p.lat, p.lng]);
  trail = L.layerGroup([
    L.polyline(pts, { color: t.color, weight: 5, opacity: 0.85 }),
    L.circleMarker(pts[0], { radius: 6, color: '#fff', weight: 2, fillColor: '#038443', fillOpacity: 1 }).bindTooltip('Start ' + new Date(trailPts[0].at).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })),
  ]).addTo(lmap);
  drawDetail();
  lmap.fitBounds([...pts, [CLOUD.locs[selTech]?.lat ?? pts.at(-1)[0], CLOUD.locs[selTech]?.lng ?? pts.at(-1)[1]]], mapPad());
}

/* ───────── Attendance & face approvals ───────── */
let attDay = '';
function attendanceView() {
  attDay = attDay || today();
  afterRender.push(fillAttendance);
  return {
    title: 'Attendance',
    body: `<div class="card"><h3>Face clock-in enrolments</h3><p class="muted small" style="margin-top:0">Check the photo really is that technician, then approve. Until approved, their clock-ins come to you for manual approval. Face data is sensitive personal data under the PDPA: keep consent on record and delete it when someone leaves.</p><div id="faceTable">Loading…</div></div>
    <div class="card"><div class="toolbar" style="margin:0"><h3 style="margin:0">Daily attendance</h3><span class="sp"></span><input type="date" id="attDay" value="${attDay}" style="width:auto" onchange="A.attDay(this.value)"></div><div id="attSummary">Loading…</div></div>
    <div class="card card-flush"><h3>Clock-in / clock-out log</h3><div id="attLog">Loading…</div></div>`,
  };
}
async function fillAttendance() {
  const sb = CLOUD.sb, from = parseISO(attDay), to = new Date(from.getTime() + 864e5);
  const [fp, at] = await Promise.all([sb.from('face_profiles').select('*'), sb.from('attendance').select('*').gte('at', from.toISOString()).lt('at', to.toISOString()).order('at')]);
  if (!curPath.startsWith('attendance')) return;
  const faces = Object.fromEntries((fp.data || []).map(f => [f.tech_id, f])), rows = at.data || [];
  const paths = [...Object.values(faces).map(f => f.photo_path), ...rows.map(r => r.selfie_path)].filter(Boolean);
  const { data: s } = paths.length ? await sb.storage.from('job-photos').createSignedUrls(paths, 3600) : { data: [] };
  const url = Object.fromEntries((s || []).map(x => [x.path, x.signedUrl]));
  const img = p => (p && url[p] ? `<a href="${esc(url[p])}" target="_blank" rel="noopener"><img class="att-img" src="${esc(url[p])}" alt=""></a>` : '—');
  const hm = iso => new Date(iso).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });
  const stBadge = st => badge(st === 'ok' ? 'Verified' : st === 'pending' ? 'Pending' : 'Rejected');
  $('#faceTable').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Technician</th><th>Photo</th><th>Status</th><th></th></tr></thead><tbody>${db.technicians.map(t => {
    const f = faces[t.id];
    return `<tr><td>${esc(t.name)}</td><td>${f ? img(f.photo_path) : '—'}</td><td>${f ? stBadge(f.status === 'approved' ? 'ok' : f.status) + `<div class="muted small">consent ${esc(fmtDate(f.consented_at.slice(0, 10)))}</div>` : '<span class="muted">Not enrolled</span>'}</td>
      <td class="num" style="white-space:nowrap">${f ? `${f.status !== 'approved' ? btn('Approve', `A.faceSet('${t.id}','approve')`, 'btn-sm btn-ok') : ''} ${f.status === 'pending' ? btn('Reject', `A.faceSet('${t.id}','reject')`, 'btn-sm') : ''} ${btn('Delete face data', `A.faceSet('${t.id}','delete')`, 'btn-sm btn-danger')}` : ''}</td></tr>`;
  }).join('') || '<tr><td>No technicians yet.</td></tr>'}</tbody></table></div>`;
  const by = {};
  rows.forEach(r => { const o = (by[r.tech_id] ||= {}); if (r.kind === 'in') o.in ||= r.at; else o.out = r.at; });
  $('#attSummary').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Technician</th><th>First in</th><th>Last out</th><th class="num">Hours</th></tr></thead><tbody>${Object.entries(by).map(([k, v]) => `<tr><td>${esc(techName(k))}</td><td>${v.in ? hm(v.in) : '—'}</td><td>${v.out ? hm(v.out) : '—'}</td><td class="num">${v.in && v.out ? ((new Date(v.out) - new Date(v.in)) / 36e5).toFixed(1) + ' h' : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No clock-ins on this day.</td></tr>'}</tbody></table></div>`;
  $('#attLog').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Technician</th><th></th><th>Selfie</th><th>Face match</th><th>Where</th><th>Status</th></tr></thead><tbody>${rows.map(r => `<tr><td>${hm(r.at)}</td><td>${esc(techName(r.tech_id))}</td><td><b>${r.kind === 'in' ? 'IN' : 'OUT'}</b></td><td>${img(r.selfie_path)}</td>
    <td>${r.method === 'manual' ? 'manual' : r.match_distance != null ? (r.match_distance <= 0.4 ? '✅ ' : '🟠 ') + Number(r.match_distance).toFixed(2) : '—'}</td><td>${r.lat != null ? `<a href="https://www.google.com/maps?q=${r.lat},${r.lng}" target="_blank" rel="noopener">map</a>` : 'no GPS'}</td>
    <td>${stBadge(r.status)}${r.status === 'pending' ? `<div style="margin-top:4px">${btn('Approve', `A.attSet('${r.id}','ok')`, 'btn-sm btn-ok')} ${btn('Reject', `A.attSet('${r.id}','rejected')`, 'btn-sm')}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing recorded on this day.');
}

/* ───────── Commission & payments ───────── */
let comFrom = '', comTo = '';
function commissionView() {
  comFrom = comFrom || today().slice(0, 8) + '01'; comTo = comTo || today();
  const done = db.jobs.filter(j => j.status === 'Completed' && (j.completedAt || j.date).slice(0, 10) >= comFrom && (j.completedAt || j.date).slice(0, 10) <= comTo);
  const by = {};
  done.forEach(j => { const o = (by[j.techId || 'none'] ||= { jobs: 0, tasks: 0, pay: 0, value: 0 }); o.jobs++; o.tasks += (j.tasks || []).filter(t => t.done).length; o.pay += jobPay(j); o.value += Number(j.price || 0); });
  const toVerify = db.jobs.filter(j => j.payment?.method && j.payment.method !== 'invoice' && !j.payment.verified);
  const reviews = db.jobs.filter(j => j.reviewStatus === 'pending');
  const row = j => `<tr class="click" onclick="go('#/job/${j.id}')"><td>${esc(fmtDate(j.date))}</td><td><b>${esc(j.no)}</b></td><td>${esc(jobClient(j))}</td><td>${esc(techName(j.techId))}</td><td>${esc(PAY_LABEL[j.payment.method] || '')}</td><td class="num">${j.payment.amount != null ? money(j.payment.amount) : '—'}</td></tr>`;
  return {
    title: 'Commission & Payments',
    body: `<div class="card"><div class="toolbar" style="margin:0"><div class="field"><label>From</label><input type="date" value="${comFrom}" onchange="A.comRange('from',this.value)"></div><div class="field"><label>To</label><input type="date" value="${comTo}" onchange="A.comRange('to',this.value)"></div></div></div>
    <div class="kpis">
      <div class="kpi"><div class="lbl">Technician commission</div><div class="val">${money(sum(done, jobPay))}</div><div class="sub">${done.length} jobs finished</div></div>
      <div class="kpi"><div class="lbl">Collected on site</div><div class="val">${money(sum(done, j => j.payment?.amount || 0))}</div><div class="sub">${done.filter(j => j.payment?.method === 'invoice').length} to invoice later</div></div>
      <div class="kpi ${toVerify.length ? 'warn' : ''}"><div class="lbl">Payments to verify</div><div class="val">${toVerify.length}</div></div>
      <div class="kpi ${reviews.length ? 'warn' : ''}"><div class="lbl">Reviews to approve</div><div class="val">${reviews.length}</div></div></div>
    <div class="card card-flush"><h3>Commission by technician</h3><div class="table-wrap"><table><thead><tr><th>Technician</th><th class="num">Jobs</th><th class="num">Tasks / buildings</th><th class="num">Job value</th><th class="num">Commission</th></tr></thead><tbody>
      ${Object.entries(by).map(([k, v]) => `<tr><td>${esc(techName(k === 'none' ? '' : k))}</td><td class="num">${v.jobs}</td><td class="num">${v.tasks}</td><td class="num">${money(v.value)}</td><td class="num"><b>${money(v.pay)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No finished jobs in this period.</td></tr>'}</tbody></table></div></div>
    ${toVerify.length ? `<div class="card card-flush"><h3>Payments collected on site, waiting for you to check</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Job</th><th>Customer</th><th>Technician</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>${toVerify.map(row).join('')}</tbody></table></div></div>` : ''}
    ${reviews.length ? `<div class="card card-flush"><h3>Customer reviews to approve</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Job</th><th>Customer</th><th>Technician</th><th></th><th></th></tr></thead><tbody>${reviews.map(j => `<tr class="click" onclick="go('#/job/${j.id}')"><td>${esc(fmtDate(j.date))}</td><td><b>${esc(j.no)}</b></td><td>${esc(jobClient(j))}</td><td>${esc(techName(j.techId))}</td><td colspan="2">Open the job to see the screenshot</td></tr>`).join('')}</tbody></table></div></div>` : ''}`,
  };
}

/* ───────── Settings card ───────── */
function cloudSettingsCard() {
  if (CLOUD.on) return `<div class="card"><h3>${icon('cloud')} Cloud connection ${badge('Active')}</h3><dl class="dl"><dt>Signed in as</dt><dd>${esc(CLOUD.me?.name || '')} (${esc(CLOUD.me?.email || '')})</dd><dt>Database</dt><dd>${esc(CFG.SUPABASE_URL)}</dd><dt>Technician app</dt><dd><a href="tech.html" target="_blank" rel="noopener">${esc(new URL('tech.html', location.href).href)}</a></dd></dl>
    <div style="margin-top:12px">${btn('Sign out', 'A.signOut()', '', '')}</div></div>`;
  return `<div class="card"><h3>${icon('cloud')} Cloud connection <span class="badge">Not connected</span></h3>
    <p class="muted small" style="margin-top:0">Right now everything is saved on this device only. Connect a free Supabase database to share live data with the technician app: technicians get their own logins, face clock-in, GPS tracking and job checklists on their phones, and you see their reports, photos and payments here instantly.</p>
    <ol class="small" style="margin:0;padding-left:18px;display:grid;gap:4px"><li>Create a free project at supabase.com.</li><li>SQL Editor → paste all of <b>schema.sql</b> → Run.</li><li>Authentication → Providers → Email → turn off "Confirm email".</li><li>Project Settings → API → copy the Project URL and anon public key into <b>config.js</b>, then upload the files again.</li><li>Open this page and create the owner account.</li></ol>
    <p class="muted small">Data already on this device is not moved automatically. Export a backup first; setting up the cloud starts with a clean database.</p></div>`;
}

/* ───────── Actions ───────── */
Object.assign(A, {
  signOut: signOutCloud,
  techAccess(id) { const t = byId('technicians', id); t.active = !t.active; save(); toast(t.active ? 'Access restored' : 'Access removed. Their job history is kept.'); rerender(); },
  jobTypeForm,
  verifyPayment(id) {
    const j = byId('jobs', id), p = j.payment;
    p.verified = true;
    if (p.method && p.method !== 'invoice' && p.amount > 0) {
      let inv = j.invoiceId && byId('invoices', j.invoiceId);
      if (!inv) {
        const ct = j.contractId ? byId('contracts', j.contractId) : null;
        inv = { id: uid(), no: nextNo('invoice'), customerId: j.customerId, date: j.date, dueDate: j.date, status: 'Unpaid', items: [{ desc: `${j.type}${(j.pests || []).length ? ' — ' + j.pests.join(', ') : ''}\nService date ${fmtDate(j.date)} · Ref ${j.no}`, qty: 1, price: Number(j.price || ct?.valuePerVisit || p.amount) }], discount: 0, taxRate: Number(db.settings.taxRate) || 0, notes: db.settings.invoiceTerms, ref: j.no, jobId: j.id };
        if (j.customerId) { db.invoices.push(inv); j.invoiceId = inv.id; } else inv = null;
      }
      if (inv && inv.status !== 'Paid' && p.amount >= invoiceTotals(inv).total - 0.005) Object.assign(inv, { status: 'Paid', paidDate: today(), payMethod: PAY_LABEL[p.method], payRef: 'Collected on site · ' + j.no });
      toast(inv ? (inv.status === 'Paid' ? `Payment verified. Invoice ${inv.no} marked as paid.` : `Payment verified. Invoice ${inv.no} still has a balance.`) : 'Payment verified.');
    } else toast('Payment verified.');
    save(); rerender();
  },
  reviewSet(id, s) { const j = byId('jobs', id); j.reviewStatus = s; save(); toast(s === 'approved' ? 'Review approved. Bonus added to commission.' : 'Review rejected.'); rerender(); },
  fitLive() { const pts = Object.values(CLOUD.locs).map(l => [l.lat, l.lng]); if (lmap && pts.length) lmap.fitBounds(pts, { maxZoom: 15, padding: [60, 60] }); },
  pickTech(id) { selTech = id || null; clearTrail(); drawLive(); drawDetail(); const l = CLOUD.locs[id]; if (lmap && l) lmap.flyToBounds([[l.lat, l.lng], [l.lat, l.lng]], { ...mapPad(), maxZoom: 16, duration: 0.8 }); },
  toggleTrail,
  attDay(v) { attDay = v; rerender(); },
  async faceSet(id, a) {
    const run = async () => {
      const q = CLOUD.sb.from('face_profiles');
      const { error } = a === 'delete' ? await q.delete().eq('tech_id', id) : await q.update({ status: a === 'approve' ? 'approved' : 'rejected', approved_at: a === 'approve' ? new Date().toISOString() : null }).eq('tech_id', id);
      if (error) return toast(error.message, 'error');
      await loadPendingCounts(); rerender();
    };
    if (a === 'delete') confirmBox("Delete this technician's face data? They will need to enrol again.", run); else run();
  },
  async attSet(id, s) { const { error } = await CLOUD.sb.from('attendance').update({ status: s }).eq('id', id); if (error) return toast(error.message, 'error'); await loadPendingCounts(); rerender(); },
  comRange(k, v) { if (k === 'from') comFrom = v; else comTo = v; rerender(); },
});
// Cloud versions of the technician screens; the local ones stay for device-only mode
{
  const localTechView = VIEWS.technicians, localTechForm = A.techForm;
  VIEWS.technicians = () => (CLOUD.on ? cloudTechView() : localTechView());
  A.techForm = id => (CLOUD.on ? cloudTechForm(id) : localTechForm(id));
  VIEWS.live = () => (CLOUD.on ? liveView() : VIEWS.dashboard());
  VIEWS.attendance = () => (CLOUD.on ? attendanceView() : VIEWS.dashboard());
  VIEWS.commission = () => (CLOUD.on ? commissionView() : VIEWS.dashboard());
}

/* ───────── Start ───────── */
async function enter() {
  gate('<p class="muted">Loading your data…</p>');
  try {
    const { data: { session } } = await CLOUD.sb.auth.getSession();
    if (!session) return showLogin();
    const { data: prof } = await CLOUD.sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (!prof || prof.role !== 'admin') {
      await CLOUD.sb.auth.signOut();
      return showLogin(prof ? 'This is a technician account. Technicians sign in on the technician app (tech.html).' : 'This account has no access yet.');
    }
    CLOUD.me = { ...prof, email: session.user.email };
    await cloudLoad();
  } catch (e) {
    console.error(e);
    return gate(`<h2>Could not connect</h2><p class="muted small">${esc(e.message || e)}</p><p class="small">Check your internet connection. If this is a new setup, check that schema.sql was run and config.js has the right project URL and key.</p><button class="btn btn-primary" onclick="location.reload()">Try again</button>`);
  }
  CLOUD.on = true;
  gate('');
  $('.sidebar-foot').innerHTML = `<div id="syncState" class="sync sync-idle">All changes saved</div><div>${esc(CLOUD.me.name || CLOUD.me.email)} · <a href="#" onclick="A.signOut();return false">Sign out</a></div>`;
  bootApp();
  subscribeRealtime();
  reconcileStock();
  CLOUD.queue();
  window.addEventListener('beforeunload', e => { if (CLOUD.timer || CLOUD.busy) { CLOUD.flushNow(); e.preventDefault(); e.returnValue = ''; } });
}
(function start() {
  $('#topLogo').src = LOGO_SRC;
  if (!cloudConfigured() || !window.supabase) { bootApp(); return; }
  CLOUD.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { storage: authStore, persistSession: true, autoRefreshToken: true } });
  enter();
})();
