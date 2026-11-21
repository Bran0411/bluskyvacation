/* KK PestOps — pest control management system.
 * Single-page app, no backend. All data lives in localStorage on this device;
 * use Settings → Export backup to move data between devices. */
'use strict';

/* ============================================================
 * Utilities
 * ============================================================ */
const STORE_KEY = 'kkpestops.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => window.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => isoOf(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); };
const addMonths = (s, n) => {
  const d = parseISO(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return isoOf(d);
};
const monthKey = s => String(s).slice(0, 7);
const monthLabel = k => parseISO(k + '-01').toLocaleDateString('en-MY', { month: 'short', year: '2-digit' });
const fmtDate = s => s ? parseISO(s).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmtDay = s => parseISO(s).toLocaleDateString('en-MY', { weekday: 'short', day: '2-digit', month: 'short' });
const fmtTime = t => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};
const money = n => 'RM ' + (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = n => (Number(n) || 0).toLocaleString('en-MY', { maximumFractionDigits: 2 });
const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-');
const waNumber = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '6' + d; return d; };
const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

/* ============================================================
 * Reference data
 * ============================================================ */
const PESTS = ['Cockroach', 'Rodent', 'Ant', 'Termite (Drywood)', 'Termite (Subterranean)', 'Gecko', 'Bird', 'Mosquito', 'Fly', 'Bed Bug', 'Stored Product Pest', 'Bees / Wasps'];
const CUSTOMER_TYPES = ['Residential', 'Commercial', 'F&B', 'Hospitality / Resort', 'Industrial / Warehouse', 'Healthcare', 'Education', 'Government'];
const CUSTOMER_STATUS = ['Active', 'Prospect', 'Inactive'];
const JOB_TYPES = ['Routine Service', 'Inspection / Survey', 'Treatment', 'Callback / Complaint', 'Termite Treatment', 'Termite Baiting', 'Soil Treatment (Pre-construction)', 'Fogging', 'One-off Service'];
const JOB_STATUS = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const STATION_TYPES = ['Rodent Bait Station', 'Rodent Glue Board', 'Rodent Snap Trap', 'Insect Light Trap', 'Termite Bait Station', 'Cockroach Monitor', 'Bird Deterrent'];
const STATION_RESULTS = ['No Activity', 'Bait Eaten (Partial)', 'Bait Eaten (Full)', 'Catch', 'Droppings / Signs', 'Damaged', 'Missing', 'Inaccessible', 'Replaced'];
const ACTIVITY_RESULTS = new Set(['Bait Eaten (Partial)', 'Bait Eaten (Full)', 'Catch', 'Droppings / Signs']);
const LEVELS = ['None', 'Low', 'Medium', 'High'];
const FREQ = {
  weekly: { label: 'Weekly', days: 7, perYear: 52 },
  fortnightly: { label: 'Fortnightly', days: 14, perYear: 26 },
  monthly: { label: 'Monthly', months: 1, perYear: 12 },
  bimonthly: { label: 'Every 2 months', months: 2, perYear: 6 },
  quarterly: { label: 'Quarterly', months: 3, perYear: 4 },
  halfyearly: { label: 'Every 6 months', months: 6, perYear: 2 },
  yearly: { label: 'Yearly', months: 12, perYear: 1 },
  once: { label: 'One-off', perYear: 1 },
};
const TECH_COLORS = ['#2f8c53', '#2563eb', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#65a30d', '#db2777'];
/* Brand logo files (from the original artwork) */
const LOGO_SRC = 'logo-512.png';
const LOGO_MARK_SRC = 'logo-mark.png';
const PAY_METHODS = ['Bank Transfer', 'Cash', 'Cheque', 'DuitNow / QR', 'Card'];

/* ============================================================
 * Data store
 * ============================================================ */
function freshDB() {
  return {
    version: 1,
    firstRun: true,
    settings: {
      company: 'KK Pest Control', tagline: 'Serving Sabah Since 1991', regNo: '', licenseNo: '', address: 'Kota Kinabalu, Sabah', phone: '016-480 2332', email: '', website: '',
      bank: '', taxLabel: 'SST', taxRate: 0, paymentDays: 30, quoteValidDays: 30,
      quoteTerms: 'Prices quoted are valid for 30 days.\nService will be carried out by licensed technicians using pesticides registered with the Pesticides Board Malaysia.\nCallback service within the contract period is free of charge.',
      invoiceTerms: 'Payment due within 30 days. Please quote the invoice number as payment reference.',
      prefix: { job: 'JOB', quote: 'QT', invoice: 'INV', contract: 'CT' },
      skipSunday: true,
    },
    counters: { job: 0, quote: 0, invoice: 0, contract: 0 },
    customers: [], technicians: [], chemicals: [], stations: [], contracts: [], jobs: [], quotes: [], invoices: [],
  };
}
function loadDB() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw), base = freshDB();
      return { ...base, ...data, settings: { ...base.settings, ...data.settings, prefix: { ...base.settings.prefix, ...(data.settings || {}).prefix } }, counters: { ...base.counters, ...data.counters } };
    }
  } catch (e) { console.warn('Could not load data', e); }
  return freshDB();
}
let db = loadDB();
function save() {
  if (CLOUD.on) CLOUD.queue();
  else {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
    catch (e) { toast('Device storage is full. Export a backup and remove old photos.', 'error'); }
  }
  updateNavCounts();
}
const byId = (col, id) => db[col].find(x => x.id === id);
const customerName = id => byId('customers', id)?.name || '—';
// A job's customer; jobs created before customers existed fall back to the name stored on the job
const jobCustomer = j => byId('customers', j.customerId) || { name: j.clientName || '—', phone: j.clientPhone || '', address: j.address || '', contact: '' };
const jobClient = j => jobCustomer(j).name;
const tech = id => byId('technicians', id);
const techName = id => tech(id)?.name || 'Unassigned';
const techColor = id => tech(id)?.color || '#94a3b8';
function nextNo(kind) {
  db.counters[kind] = (db.counters[kind] || 0) + 1;
  return `${db.settings.prefix[kind]}-${new Date().getFullYear()}-${String(db.counters[kind]).padStart(4, '0')}`;
}
function remove(col, id) { db[col] = db[col].filter(x => x.id !== id); }

/* Derived state */
const isOverdueJob = j => j.status === 'Scheduled' && j.date < today();
const invoiceTotals = inv => docTotals(inv.items, inv.discount, inv.taxRate);
function docTotals(items = [], discount = 0, taxRate = 0) {
  const subtotal = sum(items, i => (Number(i.qty) || 0) * (Number(i.price) || 0));
  const disc = Math.min(Number(discount) || 0, subtotal);
  const tax = (subtotal - disc) * (Number(taxRate) || 0) / 100;
  return { subtotal, discount: disc, tax, total: subtotal - disc + tax };
}
function invoiceStatus(inv) {
  if (inv.status === 'Paid' || inv.status === 'Void') return inv.status;
  return inv.dueDate && inv.dueDate < today() ? 'Overdue' : 'Unpaid';
}
function contractState(ct) {
  if (ct.status !== 'Active') return ct.status;
  if (ct.endDate < today()) return 'Expired';
  if (ct.endDate <= addDays(today(), 45)) return 'Expiring';
  return 'Active';
}
const lowStock = () => db.chemicals.filter(c => Number(c.stock) <= Number(c.reorder));

/* ============================================================
 * UI primitives
 * ============================================================ */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clipboard: '<path d="M9 4h6v3H9z"/><path d="M15 5h3a1 1 0 011 1v15a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h3"/><path d="M9 13l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 010 8M22 21c0-3-2-5-4-5.5"/>',
  contract: '<path d="M14 3H6a1 1 0 00-1 1v16a1 1 0 001 1h12a1 1 0 001-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h5"/>',
  quote: '<path d="M4 4h16v13H8l-4 4z"/><path d="M8 9h8M8 13h5"/>',
  invoice: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  flask: '<path d="M9 3h6M10 3v6L4 20a1 1 0 001 1h14a1 1 0 001-1L14 9V3"/><path d="M7 15h10"/>',
  tech: '<circle cx="12" cy="7" r="4"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  print: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
  wa: '<path d="M21 12a9 9 0 01-13.5 7.8L3 21l1.3-4.4A9 9 0 1121 12z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
  cloud: '<path d="M7 18h10a4 4 0 000-8 6 6 0 00-11.6 1.5A3.5 3.5 0 007 18z"/>',
  camera: '<path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/>',
};
const icon = n => `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
const btn = (label, onclick, cls = '', ic = '') => `<button class="btn ${cls}" onclick="${esc(onclick)}">${ic ? icon(ic) : ''}${esc(label)}</button>`;
const linkBtn = (label, href, cls = '', ic = '', ext = false) => `<a class="btn ${cls}" href="${esc(href)}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${ic ? icon(ic) : ''}${esc(label)}</a>`;
const BADGE = {
  Scheduled: 'b-info', 'In Progress': 'b-warn', Completed: 'b-ok', Cancelled: '', Overdue: 'b-bad',
  Active: 'b-ok', Prospect: 'b-info', Inactive: '', Expiring: 'b-warn', Expired: 'b-bad', Ended: '', Draft: '',
  Sent: 'b-info', Accepted: 'b-ok', Rejected: 'b-bad', Unpaid: 'b-warn', Paid: 'b-ok', Void: '',
  None: 'b-ok', Low: 'b-info', Medium: 'b-warn', High: 'b-bad',
};
const badge = s => `<span class="badge ${BADGE[s] || ''}">${esc(s)}</span>`;
const empty = msg => `<div class="empty">${esc(msg)}</div>`;

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* Modal + generic form */
function openModal(title, bodyHTML, buttons = []) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHTML;
  const foot = $('#modalFoot'); foot.innerHTML = '';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.className = 'btn ' + (b.cls || ''); el.textContent = b.label; el.onclick = b.onclick;
    foot.appendChild(el);
  }
  $('#modal').hidden = false;
  setTimeout(() => $('#modalBody input:not([type=checkbox]), #modalBody select, #modalBody textarea')?.focus(), 30);
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
const optList = o => o.map(x => typeof x === 'object' ? x : { value: x, label: x });
function fieldHTML(f, v) {
  v = v ?? f.default ?? '';
  const id = 'f_' + f.name, req = f.required ? 'required' : '';
  let input;
  switch (f.type) {
    case 'textarea':
      input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" ${req} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`; break;
    case 'select':
      input = `<select id="${id}" name="${f.name}" ${req}>${f.placeholder !== undefined ? `<option value="">${esc(f.placeholder)}</option>` : ''}${optList(f.options).map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`; break;
    case 'chips': {
      const sel = Array.isArray(v) ? v : [];
      input = `<div class="chips">${optList(f.options).map(o => `<label class="chip"><input type="checkbox" name="${f.name}" value="${esc(o.value)}" ${sel.includes(o.value) ? 'checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>`; break;
    }
    case 'checkbox':
      input = `<label class="check"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.text || '')}</label>`; break;
    case 'color':
      input = `<input id="${id}" name="${f.name}" type="color" value="${esc(v || '#2f8c53')}" style="height:38px;padding:3px">`; break;
    default:
      input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${req} ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} placeholder="${esc(f.placeholder || '')}">`;
  }
  const full = f.full || f.type === 'textarea' || f.type === 'chips';
  return `<div class="field ${full ? 'full' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
}
function readForm(form, fields) {
  const d = {};
  for (const f of fields) {
    if (f.type === 'chips') { d[f.name] = $$(`[name="${f.name}"]:checked`, form).map(i => i.value); continue; }
    const el = form.elements.namedItem(f.name);
    if (f.type === 'checkbox') d[f.name] = el.checked;
    else if (f.type === 'number') d[f.name] = el.value === '' ? 0 : Number(el.value);
    else d[f.name] = el.value.trim();
  }
  return d;
}
function openForm({ title, fields, values = {}, onSave, submitLabel = 'Save', extraButtons = [] }) {
  openModal(title, `<form id="mform" class="form-grid" onsubmit="return false">${fields.map(f => fieldHTML(f, values[f.name])).join('')}</form>`, [
    ...extraButtons,
    { label: 'Cancel', cls: 'btn-ghost', onclick: closeModal },
    {
      label: submitLabel, cls: 'btn-primary', onclick: () => {
        const form = $('#mform');
        if (!form.reportValidity()) return;
        if (onSave(readForm(form, fields)) !== false) closeModal();
      },
    },
  ]);
}
function confirmBox(msg, onYes, yesLabel = 'Delete') {
  openModal('Please confirm', `<p>${esc(msg)}</p>`, [
    { label: 'Cancel', cls: 'btn-ghost', onclick: closeModal },
    { label: yesLabel, cls: 'btn-primary', onclick: () => { closeModal(); onYes(); } },
  ]);
}
function filterRows(input, tableSel) {
  const q = input.value.toLowerCase().trim();
  $$(`${tableSel} tbody tr`).forEach(tr => { tr.style.display = !q || tr.textContent.toLowerCase().includes(q) ? '' : 'none'; });
}

/* SVG bar chart */
function barChart(data, { height = 180, format = num, pct = false } = {}) {
  if (!data.length) return empty('No data yet');
  const W = Math.max(320, data.length * 56), H = height, padL = 8, padB = 24, padT = 18;
  const max = Math.max(pct ? 100 : 0, ...data.map(d => d.value), 1);
  const bw = (W - padL * 2) / data.length;
  const bars = data.map((d, i) => {
    const h = (d.value / max) * (H - padB - padT), x = padL + i * bw + bw * 0.18, y = H - padB - h;
    return `<rect class="bar ${d.alt ? 'alt' : ''}" x="${x}" y="${y}" width="${bw * 0.64}" height="${Math.max(h, 1)}" rx="3"><title>${esc(d.label)}: ${esc(format(d.value))}</title></rect>
      <text class="val" x="${x + bw * 0.32}" y="${y - 4}" text-anchor="middle">${esc(format(d.value))}</text>
      <text x="${x + bw * 0.32}" y="${H - 7}" text-anchor="middle">${esc(d.label)}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><g class="grid"><line x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}"/></g>${bars}</svg>`;
}
const lastMonths = n => { const out = [], d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(isoOf(x).slice(0, 7)); } return out; };

/* ============================================================
 * Router
 * ============================================================ */
const NAV = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['live', 'Live Map', 'pin', 'cloud'],
  ['schedule', 'Schedule', 'calendar'],
  ['jobs', 'Jobs & Reports', 'clipboard'],
  ['-', 'Sales & Clients'],
  ['customers', 'Customers', 'users'],
  ['contracts', 'Contracts', 'contract'],
  ['quotes', 'Quotations', 'quote'],
  ['invoices', 'Invoices', 'invoice'],
  ['-', 'Operations'],
  ['chemicals', 'Chemicals & Stock', 'flask'],
  ['technicians', 'Technicians', 'tech'],
  ['attendance', 'Attendance', 'clock', 'cloud'],
  ['commission', 'Commission', 'coins', 'cloud'],
  ['reports', 'Reports', 'chart'],
  ['settings', 'Settings', 'settings'],
];
function renderNav() {
  $('#nav').innerHTML = NAV.filter(n => n[3] !== 'cloud' || CLOUD.on).map(([r, label, ic]) => r === '-'
    ? `<div class="nav-sep">${esc(label)}</div>`
    : `<a href="#/${r}" data-r="${r}">${icon(ic)}<span>${esc(label)}</span><span class="count" data-count="${r}" hidden></span></a>`).join('');
  updateNavCounts();
}
function updateNavCounts() {
  const counts = {
    jobs: db.jobs.filter(isOverdueJob).length,
    invoices: db.invoices.filter(i => invoiceStatus(i) === 'Overdue').length,
    chemicals: lowStock().length,
    contracts: db.contracts.filter(c => ['Expiring', 'Expired'].includes(contractState(c))).length,
    ...(CLOUD.on ? cloudNavCounts() : {}),
  };
  $$('[data-count]').forEach(el => { const n = counts[el.dataset.count]; el.hidden = !n; el.textContent = n || ''; });
  $('#brandLockup').innerHTML = brandLockup();
}
const ui = { weekStart: null, schedTech: '', jobFilter: 'upcoming', jobTech: '', reportCust: '', reportFrom: '', reportTo: '' };
let afterRender = [];
// Route state is kept in memory and mirrored to the URL hash when the browser allows it,
// so the app also works inside sandboxed frames that do not pass hash paths.
const pathOf = h => String(h || '').replace(/^#\/?/, '');
let curPath = pathOf(location.hash);
function route() {
  const [name, id] = curPath.split('/');
  const view = VIEWS[name] ? name : 'dashboard';
  afterRender = [];
  let out;
  try { out = VIEWS[view](id); }
  catch (e) { console.error(e); out = { title: 'Error', body: `<div class="card">${esc(e.message)}</div>` }; }
  $('#pageTitle').textContent = out.title;
  document.title = `${out.title} · KK PestOps`;
  $('#pageActions').innerHTML = out.actions || '';
  $('#main').innerHTML = out.body;
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.r === (out.nav || view)));
  afterRender.forEach(fn => fn());
  A.toggleNav(false);
}
const rerender = () => { const y = window.scrollY; route(); window.scrollTo(0, y); };
const go = h => {
  curPath = pathOf(h);
  try { if (location.hash !== h) history.pushState(null, '', h); } catch { /* sandboxed frame */ }
  route(); window.scrollTo(0, 0);
};

/* ============================================================
 * Views
 * ============================================================ */
const VIEWS = {};

/* ---------- Dashboard ---------- */
VIEWS.dashboard = () => {
  const t = today(), weekEnd = addDays(t, 6);
  const todays = db.jobs.filter(j => j.date === t && j.status !== 'Cancelled').sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const week = db.jobs.filter(j => j.date >= t && j.date <= weekEnd && j.status !== 'Cancelled');
  const overdue = db.jobs.filter(isOverdueJob);
  const unpaid = db.invoices.filter(i => ['Unpaid', 'Overdue'].includes(invoiceStatus(i)));
  const overdueInv = unpaid.filter(i => invoiceStatus(i) === 'Overdue');
  const openQuotes = db.quotes.filter(q => ['Draft', 'Sent'].includes(q.status));
  const activeCt = db.contracts.filter(c => ['Active', 'Expiring'].includes(contractState(c)));
  const expiring = db.contracts.filter(c => contractState(c) === 'Expiring');
  const mrr = sum(activeCt, c => (Number(c.valuePerVisit) || 0) * (FREQ[c.frequency]?.perYear || 0) / 12);
  const low = lowStock();
  const months = lastMonths(6);
  const revenue = months.map(m => ({ label: monthLabel(m), value: sum(db.invoices.filter(i => i.status === 'Paid' && monthKey(i.paidDate || i.date) === m), i => invoiceTotals(i).total) }));
  const done = months.map(m => ({ label: monthLabel(m), value: db.jobs.filter(j => j.status === 'Completed' && monthKey(j.date) === m).length }));

  const welcome = db.firstRun ? `<div class="banner"><h3>Welcome to KK PestOps</h3>
    <p>Run your whole pest control operation here: customers, contracts, scheduling, digital service reports with signatures, bait station monitoring, chemical stock, quotations and invoices. Load demo data to explore, or start with a clean system.</p>
    ${btn('Load demo data', 'A.loadDemo()', 'btn-primary')} ${btn('Start fresh', 'A.dismissWelcome()')}</div>` : '';

  const kpi = (lbl, val, sub, href, cls = '') => `<a class="kpi ${cls}" href="${href}"><div class="lbl">${esc(lbl)}</div><div class="val">${val}</div><div class="sub">${sub}</div></a>`;
  return {
    title: 'Dashboard',
    actions: btn('New job', 'A.jobForm()', 'btn-primary', 'plus') + btn('New quotation', 'A.newQuote()', '', 'quote'),
    body: `${welcome}
    <div class="kpis">
      ${kpi("Today's jobs", todays.length, `${todays.filter(j => j.status === 'Completed').length} completed`, '#/schedule')}
      ${kpi('Next 7 days', week.length, 'scheduled visits', '#/schedule')}
      ${kpi('Overdue visits', overdue.length, 'not yet serviced', '#/jobs', overdue.length ? 'bad' : '')}
      ${kpi('Contract revenue', money(mrr), `per month · ${activeCt.length} contracts`, '#/contracts')}
      ${kpi('Outstanding', money(sum(unpaid, i => invoiceTotals(i).total)), `${overdueInv.length} overdue invoice(s)`, '#/invoices', overdueInv.length ? 'warn' : '')}
      ${kpi('Open quotations', money(sum(openQuotes, q => docTotals(q.items, q.discount, q.taxRate).total)), `${openQuotes.length} in pipeline`, '#/quotes')}
    </div>
    <div class="grid g-side">
      <div>
        <div class="card card-flush"><h3>Today · ${esc(fmtDay(t))}<span class="sp"></span>${linkBtn('Full schedule', '#/schedule', 'btn-sm')}</h3>
          ${todays.length ? jobTable(todays, { hideDate: true }) : empty('No jobs scheduled today.')}</div>
        ${overdue.length ? `<div class="card card-flush"><h3>Overdue visits<span class="sp"></span>${badge('Overdue')}</h3>${jobTable(overdue.slice(0, 8))}</div>` : ''}
        <div class="grid g2">
          <div class="card"><h3>Jobs completed</h3>${barChart(done)}</div>
          <div class="card"><h3>Collected revenue</h3>${barChart(revenue, { format: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : num(v) })}</div>
        </div>
      </div>
      <div>
        <div class="card"><h3>Needs attention</h3>${attentionList(expiring, low, overdueInv)}</div>
        <div class="card card-flush"><h3>Upcoming</h3>${upcomingList()}</div>
      </div>
    </div>`,
  };
};
function attentionList(expiring, low, overdueInv) {
  const items = [
    ...expiring.map(c => `<li><a href="#/contracts">${esc(c.no)}</a> — ${esc(customerName(c.customerId))} contract ends ${fmtDate(c.endDate)}. <b>Renewal opportunity.</b></li>`),
    ...overdueInv.map(i => `<li><a href="#/invoice/${i.id}">${esc(i.no)}</a> — ${esc(customerName(i.customerId))} ${money(invoiceTotals(i).total)} overdue since ${fmtDate(i.dueDate)}</li>`),
    ...low.map(c => `<li><a href="#/chemicals">${esc(c.name)}</a> low stock: ${num(c.stock)} ${esc(c.unit)} left</li>`),
    ...db.jobs.filter(j => j.status === 'Scheduled' && !j.techId && j.date >= today()).slice(0, 5).map(j => `<li><a href="#/job/${j.id}">${esc(j.no)}</a> on ${fmtDate(j.date)} has no technician assigned</li>`),
  ];
  return items.length ? `<ul class="small" style="margin:0;padding-left:18px;display:grid;gap:8px">${items.join('')}</ul>` : `<p class="muted small" style="margin:0">All clear. Nothing needs attention.</p>`;
}
function upcomingList() {
  const t = today();
  const list = db.jobs.filter(j => j.date > t && j.status === 'Scheduled').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8);
  if (!list.length) return empty('Nothing upcoming');
  return `<table><tbody>${list.map(j => `<tr class="click" onclick="go('#/job/${j.id}')"><td><b>${esc(fmtDay(j.date))}</b><div class="muted small">${esc(fmtTime(j.time))}</div></td><td>${esc(jobClient(j))}<div class="muted small">${esc(j.type)} · ${esc(techName(j.techId))}</div></td></tr>`).join('')}</tbody></table>`;
}
function jobTable(jobs, { hideDate = false, hideCustomer = false, id = 'jobsTable' } = {}) {
  if (!jobs.length) return empty('No jobs found.');
  return `<div class="table-wrap"><table id="${id}"><thead><tr><th>Job</th>${hideDate ? '' : '<th>Date</th>'}<th>Time</th>${hideCustomer ? '' : '<th>Customer</th>'}<th>Service</th><th>Technician</th><th>Status</th></tr></thead><tbody>
  ${jobs.map(j => `<tr class="click" onclick="go('#/job/${j.id}')"><td><b>${esc(j.no)}</b></td>${hideDate ? '' : `<td>${esc(fmtDate(j.date))}</td>`}<td>${esc(fmtTime(j.time)) || '—'}</td>${hideCustomer ? '' : `<td>${esc(jobClient(j))}</td>`}
  <td>${esc(j.type)}<div class="muted small">${esc((j.pests || []).join(', '))}</div></td><td><span style="color:${techColor(j.techId)}">●</span> ${esc(techName(j.techId))}</td><td>${badge(isOverdueJob(j) ? 'Overdue' : j.status)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

/* ---------- Schedule ---------- */
function weekStartOf(s) { const d = parseISO(s); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return isoOf(d); }
VIEWS.schedule = () => {
  ui.weekStart = ui.weekStart || weekStartOf(today());
  const days = [...Array(7)].map((_, i) => addDays(ui.weekStart, i));
  const jobs = db.jobs.filter(j => j.date >= days[0] && j.date <= days[6] && (!ui.schedTech || (ui.schedTech === 'none' ? !j.techId : j.techId === ui.schedTech)));
  const techOpts = `<option value="">All technicians</option><option value="none" ${ui.schedTech === 'none' ? 'selected' : ''}>Unassigned</option>` + db.technicians.map(t => `<option value="${t.id}" ${ui.schedTech === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const range = `${parseISO(days[0]).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })} – ${parseISO(days[6]).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const dayCol = d => {
    const list = jobs.filter(j => j.date === d).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    const date = parseISO(d);
    return `<div class="day ${d === today() ? 'today' : ''}" data-date="${d}" ondragover="A.dragOver(event)" ondragleave="this.classList.remove('drop')" ondrop="A.drop(event,'${d}')">
      <div class="day-head"><b>${date.getDate()}</b><span>${date.toLocaleDateString('en-MY', { weekday: 'short' })} · ${list.length} job${list.length === 1 ? '' : 's'}</span><button class="icon-btn add" title="Add job" onclick="A.jobForm(null,{date:'${d}'})">${icon('plus')}</button></div>
      <div class="day-body">${list.map(j => `<div class="job-card ${j.status === 'Completed' ? 'done' : ''} ${j.status === 'Cancelled' ? 'cancel' : ''}" style="--tc:${techColor(j.techId)}" draggable="${j.status === 'Scheduled'}" ondragstart="event.dataTransfer.setData('text/plain','${j.id}')" onclick="go('#/job/${j.id}')">
        <div class="t">${esc(fmtTime(j.time) || 'Any time')} ${j.status === 'Completed' ? '✓' : ''}</div><div class="c">${esc(jobClient(j))}</div><div class="muted">${esc(j.type)}</div><div class="muted">${esc(techName(j.techId))}</div></div>`).join('')}</div></div>`;
  };
  return {
    title: 'Schedule',
    actions: btn('New job', 'A.jobForm()', 'btn-primary', 'plus'),
    body: `<div class="toolbar">
      <div class="seg"><button onclick="A.week(-7)" aria-label="Previous week">${icon('left')}</button><button onclick="A.week(0)">This week</button><button onclick="A.week(7)" aria-label="Next week">${icon('right')}</button></div>
      <b>${esc(range)}</b><span class="sp"></span>
      <select style="width:auto" onchange="ui.schedTech=this.value;rerender()">${techOpts}</select></div>
      <div class="week">${days.map(dayCol).join('')}</div>
      <div class="legend" style="margin-top:14px">${db.technicians.map(t => `<span><i style="background:${t.color}"></i>${esc(t.name)}</span>`).join('')}<span><i style="background:#94a3b8"></i>Unassigned</span><span>Drag a scheduled job to another day to reschedule.</span></div>`,
  };
};

/* ---------- Jobs list ---------- */
VIEWS.jobs = () => {
  const t = today();
  const filters = {
    upcoming: ['Upcoming', j => j.status === 'Scheduled' && j.date >= t],
    overdue: ['Overdue', isOverdueJob],
    progress: ['In progress', j => j.status === 'In Progress'],
    completed: ['Completed', j => j.status === 'Completed'],
    all: ['All', () => true],
  };
  const [, fn] = filters[ui.jobFilter] || filters.upcoming;
  let list = db.jobs.filter(fn).filter(j => !ui.jobTech || j.techId === ui.jobTech);
  list.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  if (['completed', 'all'].includes(ui.jobFilter)) list.reverse();
  return {
    title: 'Jobs & Service Reports',
    actions: btn('New job', 'A.jobForm()', 'btn-primary', 'plus'),
    body: `<div class="toolbar"><div class="seg">${Object.entries(filters).map(([k, [l, f]]) => `<button class="${ui.jobFilter === k ? 'on' : ''}" onclick="ui.jobFilter='${k}';rerender()">${l} (${db.jobs.filter(f).length})</button>`).join('')}</div>
      <select style="width:auto" onchange="ui.jobTech=this.value;rerender()"><option value="">All technicians</option>${db.technicians.map(x => `<option value="${x.id}" ${ui.jobTech === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <span class="sp"></span><input class="search" placeholder="Search jobs…" oninput="filterRows(this,'#jobsTable')"></div>
      <div class="card card-flush">${jobTable(list.slice(0, 300))}</div>`,
  };
};

/* ---------- Job detail / digital service report ---------- */
VIEWS.job = id => {
  const j = byId('jobs', id);
  if (!j) return { title: 'Job not found', nav: 'jobs', body: empty('This job no longer exists.') };
  const c = jobCustomer(j);
  const ct = j.contractId ? byId('contracts', j.contractId) : null;
  const locked = j.status === 'Completed' || j.status === 'Cancelled';
  const dis = locked ? 'disabled' : '';
  const stations = db.stations.filter(s => s.customerId === j.customerId && (s.active || j.stationChecks?.[s.id]));
  const checks = j.stationChecks || {};
  const statusNow = isOverdueJob(j) ? 'Overdue' : j.status;

  const actions = [];
  if (j.status === 'Scheduled') actions.push(btn('Start job', `A.jobStart('${j.id}')`, 'btn-primary', 'play'));
  if (j.status === 'In Progress' || j.status === 'Scheduled') actions.push(btn('Complete & sign off', `A.jobComplete('${j.id}')`, 'btn-ok', 'check'));
  if (j.status === 'Completed') {
    actions.push(btn('Print report', `A.printJob('${j.id}')`, 'btn-primary', 'print'));
    actions.push(j.invoiceId && byId('invoices', j.invoiceId) ? linkBtn('View invoice', `#/invoice/${j.invoiceId}`, '', 'invoice') : btn('Create invoice', `A.invoiceFromJob('${j.id}')`, '', 'invoice'));
    actions.push(btn('Reopen', `A.jobReopen('${j.id}')`, 'btn-ghost'));
  }
  if (c.phone && j.status === 'Scheduled') actions.push(linkBtn('Remind', waLink(c.phone, reminderText(j)), '', 'wa', true));
  if (c.phone && j.status === 'Completed') actions.push(linkBtn('Send summary', waLink(c.phone, summaryText(j)), '', 'wa', true));
  if (!locked) actions.push(btn('Edit', `A.jobForm('${j.id}')`, '', 'edit'));

  const pestRows = (j.pests || []).map(p => `<div class="pest-item"><b>${esc(p)}</b><select ${dis} onchange="A.jobPest('${j.id}','${esc(p)}',this.value)">${LEVELS.map(l => `<option ${(j.pestActivity?.[p] || 'None') === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('');

  const stationRows = stations.map(s => {
    const ch = checks[s.id] || {};
    return `<tr class="station-row"><td><b>${esc(s.code)}</b><div class="muted small">${esc(s.type)}</div></td><td>${esc(s.location)}</td>
      <td><select ${dis} onchange="A.jobStation('${j.id}','${s.id}','result',this.value)"><option value="">— Not checked —</option>${STATION_RESULTS.map(r => `<option ${ch.result === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
      <td><input class="cnt" type="number" min="0" ${dis} value="${esc(ch.count ?? '')}" placeholder="0" onchange="A.jobStation('${j.id}','${s.id}','count',this.value)"></td>
      <td><input ${dis} value="${esc(ch.note || '')}" placeholder="Remarks / action" onchange="A.jobStation('${j.id}','${s.id}','note',this.value)"></td></tr>`;
  }).join('');
  const checked = stations.filter(s => checks[s.id]?.result).length;
  const hits = stations.filter(s => ACTIVITY_RESULTS.has(checks[s.id]?.result)).length;

  const chemRows = (j.chemicals || []).map((u, i) => {
    const chem = byId('chemicals', u.chemId);
    return `<tr><td><select ${dis} onchange="A.jobChem('${j.id}',${i},'chemId',this.value)"><option value="">Select chemical…</option>${db.chemicals.map(x => `<option value="${x.id}" ${x.id === u.chemId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></td>
      <td><div style="display:flex;gap:6px;align-items:center"><input type="number" min="0" step="any" style="width:90px" ${dis} value="${esc(u.qty ?? '')}" onchange="A.jobChem('${j.id}',${i},'qty',this.value)"><span class="muted">${esc(chem?.unit || '')}</span></div></td>
      <td><input ${dis} value="${esc(u.area || '')}" placeholder="Area / method" onchange="A.jobChem('${j.id}',${i},'area',this.value)"></td>
      <td>${locked ? '' : `<button class="icon-btn" title="Remove" onclick="A.jobChemDel('${j.id}',${i})">${icon('trash')}</button>`}</td></tr>`;
  }).join('');

  afterRender.push(() => { if (!locked) initSignature(j); if (CLOUD.on) cloudFillJobPage(j); });

  return {
    title: `${j.no} · ${c.name || ''}`,
    nav: 'jobs',
    actions: actions.join(''),
    body: `<div class="card"><div class="job-head">
      <div class="main"><h2>${esc(c.name || 'Unknown customer')}</h2>
        <div class="muted">${icon('pin')} ${esc(j.address || c.address || '')} ${c.address || j.address ? `<a class="small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(j.address || c.address)}">Open map</a>` : ''}</div>
        <div class="steps">${badge(statusNow)} <span class="badge b-primary">${esc(j.type)}</span> ${ct ? `<span class="badge">Contract ${esc(ct.no)}</span>` : ''}</div></div>
      <dl class="dl"><dt>Date</dt><dd>${esc(fmtDate(j.date))} ${esc(fmtTime(j.time))}</dd><dt>Technician</dt><dd><span style="color:${techColor(j.techId)}">●</span> ${esc(techName(j.techId))}</dd>
      <dt>Contact</dt><dd>${esc(c.contact || '—')} ${c.phone ? `· <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''}</dd>
      ${j.completedAt ? `<dt>Completed</dt><dd>${esc(new Date(j.completedAt).toLocaleString('en-MY'))}</dd>` : ''}</dl></div>
      ${j.instructions ? `<div class="alert alert-warn" style="margin:14px 0 0"><b>Instructions:</b> ${esc(j.instructions)}</div>` : ''}</div>

    ${CLOUD.on ? cloudFieldCard(j) : ''}
    <div class="card"><h3>1 · Pest activity observed</h3>${pestRows ? `<div class="pest-grid">${pestRows}</div>` : `<p class="muted small">No target pests set. Use Edit to add them.</p>`}</div>

    <div class="card card-flush"><h3>2 · Station inspection <span class="muted small" style="font-weight:500">${checked}/${stations.length} checked · ${hits} with activity</span><span class="sp"></span>
      ${!locked && stations.length ? btn('Mark unchecked as No Activity', `A.jobStationsAllClear('${j.id}')`, 'btn-sm') : ''} ${linkBtn('Manage stations', `#/customer/${j.customerId}`, 'btn-sm')}</h3>
      ${stations.length ? `<div class="table-wrap"><table><thead><tr><th>Station</th><th>Location</th><th>Result</th><th>Count</th><th>Remarks</th></tr></thead><tbody>${stationRows}</tbody></table></div>` : `<div class="empty">No monitoring stations registered for this customer.</div>`}</div>

    <div class="card card-flush"><h3>3 · Chemicals applied<span class="sp"></span>${locked ? '' : btn('Add chemical', `A.jobChemAdd('${j.id}')`, 'btn-sm', 'plus')}</h3>
      ${chemRows ? `<div class="table-wrap"><table><thead><tr><th>Chemical</th><th>Quantity</th><th>Area / method</th><th></th></tr></thead><tbody>${chemRows}</tbody></table></div>` : `<div class="empty">No chemicals recorded.</div>`}
      <div class="muted small" style="padding:0 18px 14px">Quantities are deducted from stock when the job is completed.</div></div>

    <div class="card"><h3>4 · Findings &amp; recommendations</h3><div class="form-grid">
      <div class="field full"><label>Areas serviced</label><input ${dis} value="${esc(j.areas || '')}" placeholder="e.g. Kitchen, store room, drains, perimeter" onchange="A.jobSet('${j.id}','areas',this.value)"></div>
      <div class="field full"><label>Findings</label><textarea rows="3" ${dis} placeholder="What did you observe?" onchange="A.jobSet('${j.id}','findings',this.value)">${esc(j.findings || '')}</textarea></div>
      <div class="field full"><label>Recommendations to customer</label><textarea rows="3" ${dis} placeholder="Sanitation, proofing, housekeeping advice…" onchange="A.jobSet('${j.id}','recommendations',this.value)">${esc(j.recommendations || '')}</textarea></div>
      <div class="field full"><label>Photos</label><div class="photos" id="sitePhotos">${(j.photos || []).map((p, i) => `<div class="photo"><img src="${p}" alt="Job photo ${i + 1}">${locked ? '' : `<button onclick="A.jobPhotoDel('${j.id}',${i})">✕</button>`}</div>`).join('')}
        ${locked ? '' : `<label class="btn" style="height:110px;width:110px;justify-content:center;flex-direction:column">${icon('camera')}Add photo<input type="file" accept="image/*" capture="environment" multiple hidden onchange="A.jobPhotos('${j.id}',this)"></label>`}</div>
        ${(j.photos || []).length || locked ? '' : `<small>${CLOUD.on ? 'Photos are compressed and saved to the cloud with the job.' : 'Photos are compressed and stored on this device.'}</small>`}</div>
    </div></div>

    <div class="card"><h3>5 · Customer acknowledgement</h3><div class="form-grid">
      <div class="field"><label>Customer name</label><input ${dis} value="${esc(j.signName || '')}" placeholder="Person acknowledging the service" onchange="A.jobSet('${j.id}','signName',this.value)"></div>
      <div class="field"><label>Designation</label><input ${dis} value="${esc(j.signRole || '')}" placeholder="e.g. Outlet manager" onchange="A.jobSet('${j.id}','signRole',this.value)"></div>
      <div class="field full"><label>Signature</label>
        ${locked ? (j.signature ? `<img class="sig-img" src="${j.signature}" alt="Customer signature">` : '<span class="muted">Not signed</span>')
        : `<div class="sig-wrap"><canvas id="sig"></canvas></div><div style="margin-top:6px">${btn('Clear signature', `A.sigClear('${j.id}')`, 'btn-sm')}</div>`}</div>
    </div></div>
    ${!locked ? `<div style="display:flex;gap:8px;justify-content:flex-end">${btn('Delete job', `A.jobDelete('${j.id}')`, 'btn-danger btn-ghost', 'trash')}${btn('Complete & sign off', `A.jobComplete('${j.id}')`, 'btn-ok', 'check')}</div>` : ''}`,
  };
};
function reminderText(j) {
  const c = jobCustomer(j);
  return `Hi ${c.contact || c.name || ''}, this is ${db.settings.company}. A reminder that your ${j.type.toLowerCase()} is scheduled on ${fmtDate(j.date)}${j.time ? ' at ' + fmtTime(j.time) : ''}. Our technician ${techName(j.techId)} will attend. Reply here if you need to reschedule. Thank you!`;
}
function summaryText(j) {
  const c = jobCustomer(j);
  const acts = Object.entries(j.pestActivity || {}).map(([p, l]) => `${p}: ${l}`).join(', ');
  return `Hi ${c.contact || c.name || ''}, your service (${j.no}) on ${fmtDate(j.date)} has been completed by ${techName(j.techId)}.\n${acts ? 'Activity: ' + acts + '\n' : ''}${j.recommendations ? 'Recommendation: ' + j.recommendations + '\n' : ''}The full service report will be sent to you. Thank you for choosing ${db.settings.company}!`;
}
function initSignature(j) {
  const canvas = $('#sig'); if (!canvas) return;
  const ratio = window.devicePixelRatio || 1, rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * ratio; canvas.height = rect.height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#0b1f1c';
  if (j.signature) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height); img.src = j.signature; }
  let drawing = false;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.onpointerdown = e => { drawing = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  canvas.onpointermove = e => { if (!drawing) return; ctx.lineTo(...pos(e)); ctx.stroke(); };
  canvas.onpointerup = () => { if (!drawing) return; drawing = false; j.signature = canvas.toDataURL('image/png'); save(); };
}

/* ---------- Customers ---------- */
VIEWS.customers = () => {
  const list = [...db.customers].sort((a, b) => a.name.localeCompare(b.name));
  return {
    title: 'Customers',
    actions: btn('New customer', 'A.customerForm()', 'btn-primary', 'plus'),
    body: `<div class="toolbar"><input class="search" placeholder="Search name, phone, area…" oninput="filterRows(this,'#custTable')"><span class="sp"></span><span class="muted small">${db.customers.filter(c => c.status === 'Active').length} active · ${db.customers.filter(c => c.status === 'Prospect').length} prospects</span></div>
    <div class="card card-flush">${list.length ? `<div class="table-wrap"><table id="custTable"><thead><tr><th>Customer</th><th>Type</th><th>Contact</th><th>Contract</th><th>Last service</th><th>Next service</th><th>Status</th></tr></thead><tbody>
    ${list.map(c => {
      const ct = db.contracts.find(x => x.customerId === c.id && ['Active', 'Expiring'].includes(contractState(x)));
      const jobs = db.jobs.filter(j => j.customerId === c.id);
      const last = jobs.filter(j => j.status === 'Completed').sort((a, b) => b.date.localeCompare(a.date))[0];
      const next = jobs.filter(j => j.status === 'Scheduled' && j.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
      return `<tr class="click" onclick="go('#/customer/${c.id}')"><td><b>${esc(c.name)}</b><div class="muted small">${esc(c.address)}</div></td><td>${esc(c.type)}</td><td>${esc(c.contact)}<div class="muted small">${esc(c.phone)}</div></td>
      <td>${ct ? `${esc(FREQ[ct.frequency]?.label)}<div class="muted small">${money(ct.valuePerVisit)}/visit</div>` : '<span class="muted">—</span>'}</td><td>${last ? esc(fmtDate(last.date)) : '—'}</td><td>${next ? esc(fmtDate(next.date)) : '—'}</td><td>${badge(c.status)}</td></tr>`;
    }).join('')}</tbody></table></div>` : empty('No customers yet. Add your first customer.')}</div>`,
  };
};
VIEWS.customer = id => {
  const c = byId('customers', id);
  if (!c) return { title: 'Customer not found', nav: 'customers', body: empty('This customer no longer exists.') };
  const stations = db.stations.filter(s => s.customerId === id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const contracts = db.contracts.filter(x => x.customerId === id);
  const jobs = db.jobs.filter(j => j.customerId === id).sort((a, b) => b.date.localeCompare(a.date));
  const invoices = db.invoices.filter(i => i.customerId === id).sort((a, b) => b.date.localeCompare(a.date));
  const quotes = db.quotes.filter(q => q.customerId === id).sort((a, b) => b.date.localeCompare(a.date));
  const lastStatus = sid => { const j = jobs.find(x => x.status === 'Completed' && x.stationChecks?.[sid]?.result); return j ? j.stationChecks[sid].result : ''; };
  return {
    title: c.name,
    nav: 'customers',
    actions: btn('New job', `A.jobForm(null,{customerId:'${id}'})`, 'btn-primary', 'plus') + btn('Quotation', `A.newQuote('${id}')`, '', 'quote') + btn('Contract', `A.contractForm(null,{customerId:'${id}'})`, '', 'contract') + btn('Trend report', `A.trendFor('${id}')`, '', 'chart') + btn('Edit', `A.customerForm('${id}')`, '', 'edit'),
    body: `<div class="grid g-side"><div class="card"><h3>Customer profile ${badge(c.status)}</h3><dl class="dl">
      <dt>Type</dt><dd>${esc(c.type)}</dd><dt>Contact person</dt><dd>${esc(c.contact || '—')}</dd>
      <dt>Phone</dt><dd>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a> · <a target="_blank" rel="noopener" href="${waLink(c.phone, `Hi ${c.contact || ''}, `)}">WhatsApp</a>` : '—'}</dd>
      <dt>Email</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd><dt>Address</dt><dd>${esc(c.address || '—')}</dd>
      <dt>Map location</dt><dd>${c.lat && c.lng ? `<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${esc(c.lat)},${esc(c.lng)}">${esc(c.lat)}, ${esc(c.lng)}</a>` : '<span class="muted">Not set</span>'} ${c.address ? btn('Find on map', `A.geocodeCustomer('${c.id}')`, 'btn-sm', 'pin') : ''}</dd>
      <dt>Billing</dt><dd>${esc(c.billingName || c.name)}${c.regNo ? ` (${esc(c.regNo)})` : ''}</dd>
      <dt>Notes</dt><dd style="white-space:pre-wrap">${esc(c.notes || '—')}</dd></dl></div>
      <div class="card"><h3>At a glance</h3><dl class="dl"><dt>Total services</dt><dd>${jobs.filter(j => j.status === 'Completed').length}</dd><dt>Stations</dt><dd>${stations.filter(s => s.active).length} active</dd>
      <dt>Billed</dt><dd>${money(sum(invoices.filter(i => i.status !== 'Void'), i => invoiceTotals(i).total))}</dd><dt>Outstanding</dt><dd>${money(sum(invoices.filter(i => ['Unpaid', 'Overdue'].includes(invoiceStatus(i))), i => invoiceTotals(i).total))}</dd>
      <dt>Customer since</dt><dd>${esc(fmtDate(c.createdAt?.slice(0, 10)))}</dd></dl></div></div>

    <div class="card card-flush"><h3>Monitoring stations<span class="sp"></span>${btn('Add stations', `A.stationBulk('${id}')`, 'btn-sm', 'plus')}</h3>
      ${stations.length ? `<div class="table-wrap"><table><thead><tr><th>Code</th><th>Type</th><th>Location</th><th>Last result</th><th>Status</th><th></th></tr></thead><tbody>
      ${stations.map(s => `<tr><td><b>${esc(s.code)}</b></td><td>${esc(s.type)}</td><td>${esc(s.location)}</td><td>${esc(lastStatus(s.id) || '—')}</td><td>${s.active ? badge('Active') : badge('Inactive')}</td>
      <td class="num"><button class="icon-btn" title="Edit" onclick="A.stationForm('${s.id}')">${icon('edit')}</button></td></tr>`).join('')}</tbody></table></div>`
        : empty('No stations yet. Add bait stations, glue boards or insect light traps to track activity trends per visit.')}</div>

    <div class="card card-flush"><h3>Contracts</h3>${contractTable(contracts)}</div>
    <div class="card card-flush"><h3>Service history</h3>${jobTable(jobs, { hideCustomer: true, id: 'custJobs' })}</div>
    <div class="grid g2"><div class="card card-flush"><h3>Invoices</h3>${invoiceTable(invoices, true)}</div><div class="card card-flush"><h3>Quotations</h3>${quoteTable(quotes, true)}</div></div>`,
  };
};

/* ---------- Contracts ---------- */
function contractTable(list) {
  if (!list.length) return empty('No contracts.');
  return `<div class="table-wrap"><table id="ctTable"><thead><tr><th>Contract</th><th>Customer</th><th>Services</th><th>Frequency</th><th>Period</th><th class="num">Per visit</th><th class="num">Annual value</th><th>Status</th><th></th></tr></thead><tbody>
  ${list.map(ct => {
    const st = contractState(ct), annual = (Number(ct.valuePerVisit) || 0) * (FREQ[ct.frequency]?.perYear || 0);
    const done = db.jobs.filter(j => j.contractId === ct.id && j.status === 'Completed').length, total = db.jobs.filter(j => j.contractId === ct.id && j.status !== 'Cancelled').length;
    return `<tr><td><b>${esc(ct.no)}</b><div class="muted small">${esc(ct.title || '')}</div></td><td><a href="#/customer/${ct.customerId}">${esc(customerName(ct.customerId))}</a></td>
    <td class="small">${esc((ct.pests || []).join(', '))}</td><td>${esc(FREQ[ct.frequency]?.label)}<div class="muted small">${done}/${total} visits done</div></td>
    <td class="small">${esc(fmtDate(ct.startDate))} –<br>${esc(fmtDate(ct.endDate))}</td><td class="num">${money(ct.valuePerVisit)}</td><td class="num">${money(annual)}</td><td>${badge(st)}</td>
    <td class="num" style="white-space:nowrap">${btn('Visits', `A.genVisits('${ct.id}')`, 'btn-sm', 'calendar')} ${['Expiring', 'Expired'].includes(st) ? btn('Renew', `A.renewContract('${ct.id}')`, 'btn-sm btn-primary', 'repeat') : ''} <button class="icon-btn" title="Print contract" onclick="A.printContract('${ct.id}')">${icon('print')}</button><button class="icon-btn" title="Edit" onclick="A.contractForm('${ct.id}')">${icon('edit')}</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
}
VIEWS.contracts = () => {
  const list = [...db.contracts].sort((a, b) => a.endDate.localeCompare(b.endDate));
  const active = list.filter(c => ['Active', 'Expiring'].includes(contractState(c)));
  return {
    title: 'Service Contracts',
    actions: btn('New contract', 'A.contractForm()', 'btn-primary', 'plus'),
    body: `<div class="kpis">
      <div class="kpi"><div class="lbl">Active contracts</div><div class="val">${active.length}</div></div>
      <div class="kpi"><div class="lbl">Recurring revenue / month</div><div class="val">${money(sum(active, c => c.valuePerVisit * (FREQ[c.frequency]?.perYear || 0) / 12))}</div></div>
      <div class="kpi"><div class="lbl">Annual contract value</div><div class="val">${money(sum(active, c => c.valuePerVisit * (FREQ[c.frequency]?.perYear || 0)))}</div></div>
      <div class="kpi ${list.some(c => contractState(c) === 'Expiring') ? 'warn' : ''}"><div class="lbl">Up for renewal (45 days)</div><div class="val">${list.filter(c => contractState(c) === 'Expiring').length}</div></div></div>
      <div class="toolbar"><input class="search" placeholder="Search contracts…" oninput="filterRows(this,'#ctTable')"></div>
      <div class="card card-flush">${contractTable(list)}</div>`,
  };
};

/* ---------- Quotations ---------- */
function quoteTable(list, compact = false) {
  if (!list.length) return empty('No quotations.');
  return `<div class="table-wrap"><table id="qtTable"><thead><tr><th>No.</th><th>Date</th>${compact ? '' : '<th>Customer</th><th>Title</th>'}<th class="num">Total</th><th>Status</th></tr></thead><tbody>
  ${list.map(q => `<tr class="click" onclick="go('#/quote/${q.id}')"><td><b>${esc(q.no)}</b></td><td>${esc(fmtDate(q.date))}</td>${compact ? '' : `<td>${esc(customerName(q.customerId))}</td><td>${esc(q.title || '')}</td>`}<td class="num">${money(docTotals(q.items, q.discount, q.taxRate).total)}</td><td>${badge(q.status)}</td></tr>`).join('')}</tbody></table></div>`;
}
VIEWS.quotes = () => {
  const list = [...db.quotes].sort((a, b) => b.date.localeCompare(a.date));
  const st = s => list.filter(q => q.status === s);
  const won = st('Accepted').length, decided = won + st('Rejected').length;
  return {
    title: 'Quotations',
    actions: btn('New quotation', 'A.newQuote()', 'btn-primary', 'plus'),
    body: `<div class="kpis">
      <div class="kpi"><div class="lbl">Draft</div><div class="val">${st('Draft').length}</div></div>
      <div class="kpi"><div class="lbl">Sent · awaiting reply</div><div class="val">${st('Sent').length}</div><div class="sub">${money(sum(st('Sent'), q => docTotals(q.items, q.discount, q.taxRate).total))}</div></div>
      <div class="kpi"><div class="lbl">Won</div><div class="val">${won}</div><div class="sub">${money(sum(st('Accepted'), q => docTotals(q.items, q.discount, q.taxRate).total))}</div></div>
      <div class="kpi"><div class="lbl">Win rate</div><div class="val">${decided ? Math.round(won / decided * 100) + '%' : '—'}</div></div></div>
      <div class="toolbar"><input class="search" placeholder="Search quotations…" oninput="filterRows(this,'#qtTable')"></div>
      <div class="card card-flush">${quoteTable(list)}</div>`,
  };
};
function itemsEditor(kind, doc, locked) {
  const dis = locked ? 'disabled' : '';
  const t = docTotals(doc.items, doc.discount, doc.taxRate);
  return `<div class="table-wrap"><table class="items"><thead><tr><th style="width:55%">Description</th><th class="num">Qty</th><th class="num">Unit price (RM)</th><th class="num">Amount</th><th></th></tr></thead><tbody>
  ${doc.items.map((it, i) => `<tr><td><textarea rows="2" ${dis} onchange="A.itemSet('${kind}','${doc.id}',${i},'desc',this.value)">${esc(it.desc)}</textarea></td>
  <td><input type="number" min="0" step="any" style="width:70px;text-align:right" ${dis} value="${esc(it.qty)}" onchange="A.itemSet('${kind}','${doc.id}',${i},'qty',this.value)"></td>
  <td><input type="number" min="0" step="0.01" style="width:110px;text-align:right" ${dis} value="${esc(it.price)}" onchange="A.itemSet('${kind}','${doc.id}',${i},'price',this.value)"></td>
  <td class="num">${money(it.qty * it.price)}</td><td>${locked ? '' : `<button class="icon-btn" onclick="A.itemDel('${kind}','${doc.id}',${i})">${icon('trash')}</button>`}</td></tr>`).join('')}
  </tbody></table></div>
  <div style="display:flex;gap:14px;flex-wrap:wrap;padding:14px 18px;align-items:flex-start">
    <div style="flex:1;min-width:220px">${locked ? '' : `${btn('Add line', `A.itemAdd('${kind}','${doc.id}')`, 'btn-sm', 'plus')} <select style="width:auto;margin-left:6px" onchange="A.itemPreset('${kind}','${doc.id}',this.value);this.value=''"><option value="">+ Add from service list…</option>${SERVICE_PRESETS.map((p, i) => `<option value="${i}">${esc(p.desc.split('\n')[0])}</option>`).join('')}</select>`}</div>
    <div class="totals"><div><span>Subtotal</span><b>${money(t.subtotal)}</b></div>
      <div><span>Discount (RM)</span><input type="number" min="0" step="0.01" style="width:110px;text-align:right" ${dis} value="${esc(doc.discount || 0)}" onchange="A.docSet('${kind}','${doc.id}','discount',Number(this.value))"></div>
      <div><span>${esc(db.settings.taxLabel)} (%)</span><input type="number" min="0" step="0.1" style="width:110px;text-align:right" ${dis} value="${esc(doc.taxRate || 0)}" onchange="A.docSet('${kind}','${doc.id}','taxRate',Number(this.value))"></div>
      ${t.tax ? `<div><span>${esc(db.settings.taxLabel)} amount</span><b>${money(t.tax)}</b></div>` : ''}
      <div class="grand"><span>Total</span><span>${money(t.total)}</span></div></div></div>`;
}
const SERVICE_PRESETS = [
  { desc: 'Construction chemical soil treatment (pre-construction anti-termite)\nSoil treatment of building footprint before slab casting, per m²', qty: 100, price: 6 },
  { desc: 'Termite prevention system — post-construction perimeter treatment', qty: 1, price: 1500 },
  { desc: 'General pest control — monthly service\nCockroach, ant & crawling insect treatment (spraying + gel baiting)', qty: 12, price: 180 },
  { desc: 'Rodent control programme — monthly service\nTamper-resistant bait stations, inspection & bait replenishment', qty: 12, price: 150 },
  { desc: 'Supply & install tamper-resistant rodent bait station', qty: 10, price: 35 },
  { desc: 'Insect light trap (ILT) — supply & install', qty: 1, price: 450 },
  { desc: 'Drywood termite treatment (localised injection / foaming)', qty: 1, price: 650 },
  { desc: 'Subterranean termite baiting system — installation & monitoring', qty: 1, price: 2800 },
  { desc: 'Gecko control treatment', qty: 1, price: 220 },
  { desc: 'Bird control — netting / spike installation (per area)', qty: 1, price: 900 },
  { desc: 'Fogging / misting (mosquito & flying insect)', qty: 1, price: 250 },
  { desc: 'One-off inspection & site survey', qty: 1, price: 0 },
];
VIEWS.quote = id => {
  const q = byId('quotes', id);
  if (!q) return { title: 'Quotation not found', nav: 'quotes', body: empty('This quotation no longer exists.') };
  const c = byId('customers', q.customerId) || {};
  const locked = q.status === 'Accepted' || q.status === 'Rejected';
  const actions = [btn('Print / PDF', `A.printQuote('${q.id}')`, 'btn-primary', 'print')];
  if (c.phone) actions.push(linkBtn('WhatsApp', waLink(c.phone, `Hi ${c.contact || c.name}, please find our quotation ${q.no} for ${q.title || 'pest control services'} totalling ${money(docTotals(q.items, q.discount, q.taxRate).total)}. Let us know if you have any questions. — ${db.settings.company}`), '', 'wa', true));
  if (q.status === 'Draft') actions.push(btn('Mark sent', `A.quoteStatus('${q.id}','Sent')`));
  if (['Draft', 'Sent'].includes(q.status)) actions.push(btn('Won', `A.quoteWon('${q.id}')`, 'btn-ok', 'check'), btn('Lost', `A.quoteStatus('${q.id}','Rejected')`, 'btn-danger'));
  if (locked) actions.push(btn('Reopen', `A.quoteStatus('${q.id}','Sent')`, 'btn-ghost'));
  return {
    title: `Quotation ${q.no}`,
    nav: 'quotes',
    actions: actions.join(''),
    body: `<div class="card"><div class="form-grid">
      <div class="field"><label>Customer</label><select ${locked ? 'disabled' : ''} onchange="A.docSet('quotes','${q.id}','customerId',this.value)">${db.customers.map(x => `<option value="${x.id}" ${x.id === q.customerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><div>${badge(q.status)}</div></div>
      <div class="field full"><label>Title / subject</label><input ${locked ? 'disabled' : ''} value="${esc(q.title || '')}" placeholder="e.g. Annual pest management programme" onchange="A.docSet('quotes','${q.id}','title',this.value)"></div>
      <div class="field"><label>Date</label><input type="date" ${locked ? 'disabled' : ''} value="${esc(q.date)}" onchange="A.docSet('quotes','${q.id}','date',this.value)"></div>
      <div class="field"><label>Valid until</label><input type="date" ${locked ? 'disabled' : ''} value="${esc(q.validUntil)}" onchange="A.docSet('quotes','${q.id}','validUntil',this.value)"></div>
      <div class="field full"><label>Scope / site findings</label><textarea rows="3" ${locked ? 'disabled' : ''} placeholder="Summary of inspection findings and proposed treatment programme" onchange="A.docSet('quotes','${q.id}','scope',this.value)">${esc(q.scope || '')}</textarea></div></div></div>
    <div class="card card-flush"><h3>Line items</h3>${itemsEditor('quotes', q, locked)}</div>
    <div class="card"><div class="field"><label>Terms &amp; conditions</label><textarea rows="4" ${locked ? 'disabled' : ''} onchange="A.docSet('quotes','${q.id}','terms',this.value)">${esc(q.terms || '')}</textarea></div></div>
    ${q.status === 'Accepted' ? `<div class="card"><h3>Next steps</h3><p class="muted small" style="margin-top:0">Turn this won quotation into a service contract (auto-schedules visits) or bill it directly.</p>${btn('Create contract', `A.contractFromQuote('${q.id}')`, 'btn-primary', 'contract')} ${btn('Create invoice', `A.invoiceFromQuote('${q.id}')`, '', 'invoice')}</div>` : ''}
    ${!locked ? `<div style="text-align:right">${btn('Delete quotation', `A.docDelete('quotes','${q.id}')`, 'btn-danger btn-ghost', 'trash')}</div>` : ''}`,
  };
};

/* ---------- Invoices ---------- */
function invoiceTable(list, compact = false) {
  if (!list.length) return empty('No invoices.');
  return `<div class="table-wrap"><table id="invTable"><thead><tr><th>No.</th><th>Date</th>${compact ? '' : '<th>Customer</th>'}<th>Due</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>
  ${list.map(i => `<tr class="click" onclick="go('#/invoice/${i.id}')"><td><b>${esc(i.no)}</b></td><td>${esc(fmtDate(i.date))}</td>${compact ? '' : `<td>${esc(customerName(i.customerId))}</td>`}<td>${esc(fmtDate(i.dueDate))}</td><td class="num">${money(invoiceTotals(i).total)}</td><td>${badge(invoiceStatus(i))}</td></tr>`).join('')}</tbody></table></div>`;
}
VIEWS.invoices = () => {
  const list = [...db.invoices].sort((a, b) => b.date.localeCompare(a.date));
  const by = s => list.filter(i => invoiceStatus(i) === s);
  const m = monthKey(today());
  return {
    title: 'Invoices',
    actions: btn('New invoice', 'A.newInvoice()', 'btn-primary', 'plus'),
    body: `<div class="kpis">
      <div class="kpi"><div class="lbl">Unpaid</div><div class="val">${money(sum(by('Unpaid'), i => invoiceTotals(i).total))}</div><div class="sub">${by('Unpaid').length} invoices</div></div>
      <div class="kpi ${by('Overdue').length ? 'bad' : ''}"><div class="lbl">Overdue</div><div class="val">${money(sum(by('Overdue'), i => invoiceTotals(i).total))}</div><div class="sub">${by('Overdue').length} invoices</div></div>
      <div class="kpi"><div class="lbl">Collected this month</div><div class="val">${money(sum(list.filter(i => i.status === 'Paid' && monthKey(i.paidDate || '') === m), i => invoiceTotals(i).total))}</div></div>
      <div class="kpi"><div class="lbl">Billed this month</div><div class="val">${money(sum(list.filter(i => i.status !== 'Void' && monthKey(i.date) === m), i => invoiceTotals(i).total))}</div></div></div>
      <div class="toolbar"><input class="search" placeholder="Search invoices…" oninput="filterRows(this,'#invTable')"></div>
      <div class="card card-flush">${invoiceTable(list)}</div>`,
  };
};
VIEWS.invoice = id => {
  const inv = byId('invoices', id);
  if (!inv) return { title: 'Invoice not found', nav: 'invoices', body: empty('This invoice no longer exists.') };
  const c = byId('customers', inv.customerId) || {};
  const st = invoiceStatus(inv), locked = inv.status === 'Paid' || inv.status === 'Void';
  const total = invoiceTotals(inv).total;
  const actions = [btn('Print / PDF', `A.printInvoice('${inv.id}')`, 'btn-primary', 'print')];
  if (c.phone && !locked) actions.push(linkBtn(st === 'Overdue' ? 'Payment reminder' : 'WhatsApp', waLink(c.phone, st === 'Overdue'
    ? `Hi ${c.contact || c.name}, a friendly reminder that invoice ${inv.no} (${money(total)}) was due on ${fmtDate(inv.dueDate)}. ${db.settings.bank ? 'Payment details: ' + db.settings.bank + '. ' : ''}Kindly let us know once payment is made. Thank you! — ${db.settings.company}`
    : `Hi ${c.contact || c.name}, please find invoice ${inv.no} for ${money(total)}, due ${fmtDate(inv.dueDate)}. ${db.settings.bank ? 'Payment details: ' + db.settings.bank + '. ' : ''}Thank you! — ${db.settings.company}`), '', 'wa', true));
  if (!locked) actions.push(btn('Record payment', `A.payInvoice('${inv.id}')`, 'btn-ok', 'check'));
  if (inv.status === 'Paid') actions.push(btn('Mark unpaid', `A.docSet('invoices','${inv.id}','status','Unpaid');rerender()`, 'btn-ghost'));
  return {
    title: `Invoice ${inv.no}`,
    nav: 'invoices',
    actions: actions.join(''),
    body: `<div class="card"><div class="form-grid">
      <div class="field"><label>Customer</label><select ${locked ? 'disabled' : ''} onchange="A.docSet('invoices','${inv.id}','customerId',this.value)">${db.customers.map(x => `<option value="${x.id}" ${x.id === inv.customerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><div>${badge(st)} ${inv.status === 'Paid' ? `<span class="muted small">Paid ${esc(fmtDate(inv.paidDate))} via ${esc(inv.payMethod || '')} ${esc(inv.payRef || '')}</span>` : ''}</div></div>
      <div class="field"><label>Invoice date</label><input type="date" ${locked ? 'disabled' : ''} value="${esc(inv.date)}" onchange="A.docSet('invoices','${inv.id}','date',this.value)"></div>
      <div class="field"><label>Due date</label><input type="date" ${locked ? 'disabled' : ''} value="${esc(inv.dueDate)}" onchange="A.docSet('invoices','${inv.id}','dueDate',this.value);rerender()"></div>
      <div class="field full"><label>Reference (PO / job no.)</label><input ${locked ? 'disabled' : ''} value="${esc(inv.ref || '')}" onchange="A.docSet('invoices','${inv.id}','ref',this.value)"></div></div></div>
    <div class="card card-flush"><h3>Line items</h3>${itemsEditor('invoices', inv, locked)}</div>
    <div class="card"><div class="field"><label>Notes / payment terms</label><textarea rows="3" ${locked ? 'disabled' : ''} onchange="A.docSet('invoices','${inv.id}','notes',this.value)">${esc(inv.notes || '')}</textarea></div></div>
    <div style="text-align:right">${inv.status !== 'Void' && inv.status !== 'Paid' ? btn('Void invoice', `A.docSet('invoices','${inv.id}','status','Void');rerender()`, 'btn-ghost') : ''} ${!locked ? btn('Delete', `A.docDelete('invoices','${inv.id}')`, 'btn-danger btn-ghost', 'trash') : ''}</div>`,
  };
};

/* ---------- Chemicals ---------- */
VIEWS.chemicals = () => {
  const list = [...db.chemicals].sort((a, b) => a.name.localeCompare(b.name));
  const since = addMonths(today(), -1);
  const usage = {};
  db.jobs.filter(j => j.status === 'Completed' && j.date >= since).forEach(j => (j.chemicals || []).forEach(u => { usage[u.chemId] = (usage[u.chemId] || 0) + (Number(u.qty) || 0); }));
  return {
    title: 'Chemicals & Stock',
    actions: btn('New chemical', 'A.chemForm()', 'btn-primary', 'plus'),
    body: `${lowStock().length ? `<div class="alert alert-warn"><b>${lowStock().length} item(s) at or below reorder level:</b> ${lowStock().map(c => esc(c.name)).join(', ')}</div>` : ''}
    <div class="card card-flush">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Product</th><th>Active ingredient</th><th>Reg. no.</th><th>Dilution</th><th class="num">In stock</th><th class="num">Used (30 days)</th><th class="num">Reorder at</th><th></th></tr></thead><tbody>
    ${list.map(c => `<tr><td><b>${esc(c.name)}</b><div class="muted small">${esc((c.pests || []).join(', '))}</div></td><td>${esc(c.ai)}</td><td class="small">${esc(c.regNo || '—')}</td><td class="small">${esc(c.dilution || '—')}</td>
    <td class="num"><b style="color:${Number(c.stock) <= Number(c.reorder) ? 'var(--bad)' : 'inherit'}">${num(c.stock)}</b> ${esc(c.unit)}</td><td class="num">${num(usage[c.id] || 0)} ${esc(c.unit)}</td><td class="num">${num(c.reorder)} ${esc(c.unit)}</td>
    <td class="num" style="white-space:nowrap">${btn('Restock', `A.restock('${c.id}')`, 'btn-sm', 'plus')} <button class="icon-btn" title="Edit" onclick="A.chemForm('${c.id}')">${icon('edit')}</button></td></tr>`).join('')}</tbody></table></div>` : empty('No chemicals registered. Add the products your team uses.')}</div>
    <div class="card card-flush"><h3>Recent usage log</h3>${chemLog()}</div>`,
  };
};
function chemLog(customerId, from, to) {
  const rows = [];
  db.jobs.filter(j => j.status === 'Completed' && (!customerId || j.customerId === customerId) && (!from || j.date >= from) && (!to || j.date <= to))
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach(j => (j.chemicals || []).forEach(u => { const c = byId('chemicals', u.chemId); if (c && u.qty) rows.push({ j, c, u }); }));
  if (!rows.length) return empty('No chemical usage recorded.');
  return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Job</th>${customerId ? '' : '<th>Customer</th>'}<th>Product</th><th>Active ingredient</th><th class="num">Qty</th><th>Area / method</th><th>Applied by</th></tr></thead><tbody>
  ${rows.slice(0, customerId ? 500 : 60).map(({ j, c, u }) => `<tr><td>${esc(fmtDate(j.date))}</td><td><a href="#/job/${j.id}">${esc(j.no)}</a></td>${customerId ? '' : `<td>${esc(jobClient(j))}</td>`}<td>${esc(c.name)}</td><td class="small">${esc(c.ai)}</td><td class="num">${num(u.qty)} ${esc(c.unit)}</td><td class="small">${esc(u.area || '')}</td><td>${esc(techName(j.techId))}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Technicians ---------- */
VIEWS.technicians = () => {
  const m = monthKey(today());
  return {
    title: 'Technicians',
    actions: btn('New technician', 'A.techForm()', 'btn-primary', 'plus'),
    body: `<div class="card card-flush">${db.technicians.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Licence / cert.</th><th class="num">Jobs today</th><th class="num">Completed this month</th><th class="num">Upcoming</th><th>Status</th><th></th></tr></thead><tbody>
    ${db.technicians.map(t => `<tr><td><span style="color:${t.color}">●</span> <b>${esc(t.name)}</b><div class="muted small">${esc(t.role || '')}</div></td><td>${t.phone ? `<a href="tel:${esc(t.phone)}">${esc(t.phone)}</a>` : '—'}</td><td class="small">${esc(t.license || '—')}</td>
    <td class="num">${db.jobs.filter(j => j.techId === t.id && j.date === today() && j.status !== 'Cancelled').length}</td><td class="num">${db.jobs.filter(j => j.techId === t.id && j.status === 'Completed' && monthKey(j.date) === m).length}</td>
    <td class="num">${db.jobs.filter(j => j.techId === t.id && j.status === 'Scheduled' && j.date >= today()).length}</td><td>${badge(t.active ? 'Active' : 'Inactive')}</td>
    <td class="num" style="white-space:nowrap">${t.phone ? linkBtn("Send today's jobs", waLink(t.phone, techDaySheet(t.id)), 'btn-sm', 'wa', true) : ''} <button class="icon-btn" title="Edit" onclick="A.techForm('${t.id}')">${icon('edit')}</button></td></tr>`).join('')}</tbody></table></div>` : empty('No technicians yet.')}</div>`,
  };
};
function techDaySheet(techId) {
  const list = db.jobs.filter(j => j.techId === techId && j.date === today() && j.status === 'Scheduled').sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  if (!list.length) return `Hi ${techName(techId)}, no jobs assigned for today (${fmtDate(today())}).`;
  return `Jobs for ${fmtDate(today())}:\n\n` + list.map((j, i) => { const c = jobCustomer(j); return `${i + 1}. ${fmtTime(j.time) || 'Any time'} — ${c.name}\n   ${j.type}: ${(j.pests || []).join(', ')}\n   ${c.address || ''}\n   Contact: ${c.contact || ''} ${c.phone || ''}${j.instructions ? '\n   Note: ' + j.instructions : ''}`; }).join('\n\n');
}

/* ---------- Reports ---------- */
VIEWS.reports = () => {
  ui.reportFrom = ui.reportFrom || addMonths(today(), -6);
  ui.reportTo = ui.reportTo || today();
  const { reportFrom: from, reportTo: to } = ui;
  const inRange = d => d >= from && d <= to;
  const months = []; for (let k = monthKey(from); k <= monthKey(to); k = monthKey(addMonths(k + '-01', 1))) months.push(k);
  const done = db.jobs.filter(j => j.status === 'Completed' && inRange(j.date));
  const paid = db.invoices.filter(i => i.status === 'Paid' && inRange(i.paidDate || i.date));
  const billed = db.invoices.filter(i => i.status !== 'Void' && inRange(i.date));
  const byTech = db.technicians.map(t => ({ label: t.name.split(' ')[0], value: done.filter(j => j.techId === t.id).length }));
  const pestCount = {};
  done.forEach(j => Object.entries(j.pestActivity || {}).forEach(([p, l]) => { if (l !== 'None') pestCount[p] = (pestCount[p] || 0) + 1; }));
  const custOpts = db.customers.filter(c => db.stations.some(s => s.customerId === c.id) || db.jobs.some(j => j.customerId === c.id));
  return {
    title: 'Reports',
    body: `<div class="card"><div class="toolbar" style="margin:0">
      <div class="field"><label>From</label><input type="date" value="${from}" onchange="ui.reportFrom=this.value;rerender()"></div>
      <div class="field"><label>To</label><input type="date" value="${to}" onchange="ui.reportTo=this.value;rerender()"></div>
      <span class="sp"></span><div class="field" style="min-width:240px"><label>Customer trend report (for client audits)</label>
      <div style="display:flex;gap:6px"><select id="trendCust"><option value="">Select customer…</option>${custOpts.map(c => `<option value="${c.id}" ${ui.reportCust === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${btn('Generate', `A.trendFor($('#trendCust').value)`, 'btn-primary', 'print')}</div></div></div></div>
    <div class="kpis">
      <div class="kpi"><div class="lbl">Services completed</div><div class="val">${done.length}</div></div>
      <div class="kpi"><div class="lbl">Billed</div><div class="val">${money(sum(billed, i => invoiceTotals(i).total))}</div></div>
      <div class="kpi"><div class="lbl">Collected</div><div class="val">${money(sum(paid, i => invoiceTotals(i).total))}</div></div>
      <div class="kpi"><div class="lbl">Callbacks / complaints</div><div class="val">${done.filter(j => j.type === 'Callback / Complaint').length}</div><div class="sub">${done.length ? Math.round(done.filter(j => j.type === 'Callback / Complaint').length / done.length * 100) : 0}% of services</div></div></div>
    <div class="grid g2">
      <div class="card"><h3>Revenue collected by month</h3>${barChart(months.map(m => ({ label: monthLabel(m), value: sum(paid.filter(i => monthKey(i.paidDate || i.date) === m), i => invoiceTotals(i).total) })), { format: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : num(v) })}</div>
      <div class="card"><h3>Services completed by month</h3>${barChart(months.map(m => ({ label: monthLabel(m), value: done.filter(j => monthKey(j.date) === m).length })))}</div>
      <div class="card"><h3>Technician productivity</h3>${barChart(byTech)}</div>
      <div class="card"><h3>Pest activity reported (visits)</h3>${barChart(Object.entries(pestCount).sort((a, b) => b[1] - a[1]).map(([p, v]) => ({ label: p.split(' ')[0], value: v, alt: true })))}</div>
    </div>
    <div class="card card-flush"><h3>Revenue by customer</h3>${revenueByCustomer(billed, paid)}</div>
    <div class="card card-flush"><h3>Chemical usage summary</h3>${chemSummary(done)}</div>`,
  };
};
function revenueByCustomer(billed, paid) {
  const rows = db.customers.map(c => ({ c, b: sum(billed.filter(i => i.customerId === c.id), i => invoiceTotals(i).total), p: sum(paid.filter(i => i.customerId === c.id), i => invoiceTotals(i).total), n: db.jobs.filter(j => j.customerId === c.id && j.status === 'Completed').length })).filter(r => r.b || r.p).sort((a, b) => b.b - a.b);
  if (!rows.length) return empty('No invoices in this period.');
  return `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Type</th><th class="num">Services (all time)</th><th class="num">Billed</th><th class="num">Collected</th></tr></thead><tbody>${rows.map(r => `<tr><td><a href="#/customer/${r.c.id}">${esc(r.c.name)}</a></td><td>${esc(r.c.type)}</td><td class="num">${r.n}</td><td class="num">${money(r.b)}</td><td class="num">${money(r.p)}</td></tr>`).join('')}</tbody></table></div>`;
}
function chemSummary(jobs) {
  const agg = {};
  jobs.forEach(j => (j.chemicals || []).forEach(u => { if (!u.chemId) return; agg[u.chemId] = agg[u.chemId] || { qty: 0, jobs: new Set() }; agg[u.chemId].qty += Number(u.qty) || 0; agg[u.chemId].jobs.add(j.id); }));
  const rows = Object.entries(agg).map(([id, a]) => ({ c: byId('chemicals', id), ...a })).filter(r => r.c);
  if (!rows.length) return empty('No chemical usage in this period.');
  return `<div class="table-wrap"><table><thead><tr><th>Product</th><th>Active ingredient</th><th class="num">Services</th><th class="num">Total used</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.c.name)}</td><td>${esc(r.c.ai)}</td><td class="num">${r.jobs.size}</td><td class="num">${num(r.qty)} ${esc(r.c.unit)}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Settings ---------- */
const SETTINGS_FIELDS = [
  { name: 'company', label: 'Company name', required: true },
  { name: 'tagline', label: 'Tagline', placeholder: 'Serving Sabah Since 1991' },
  { name: 'regNo', label: 'Company reg. no. (SSM)' },
  { name: 'licenseNo', label: 'Pest control licence no.' },
  { name: 'phone', label: 'Phone / WhatsApp', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'website', label: 'Website' },
  { name: 'address', label: 'Address', type: 'textarea', rows: 2 },
  { name: 'bank', label: 'Bank details for payment', placeholder: 'e.g. Maybank 5123-4567-8901 · KK Pest Control', full: true },
  { name: 'taxLabel', label: 'Tax label', placeholder: 'SST' },
  { name: 'taxRate', label: 'Default tax rate (%)', type: 'number', step: '0.1', min: 0, hint: 'Set to 0 if not SST-registered.' },
  { name: 'paymentDays', label: 'Invoice payment terms (days)', type: 'number', min: 0 },
  { name: 'quoteValidDays', label: 'Quotation validity (days)', type: 'number', min: 0 },
  { name: 'skipSunday', label: 'Scheduling', type: 'checkbox', text: 'Move contract visits that fall on Sunday to Monday' },
  { name: 'quoteTerms', label: 'Default quotation terms', type: 'textarea', rows: 4 },
  { name: 'invoiceTerms', label: 'Default invoice notes', type: 'textarea', rows: 2 },
];
VIEWS.settings = () => {
  const s = db.settings;
  let size = 0;
  try { size = new Blob([localStorage.getItem(STORE_KEY) || '']).size; } catch { /* storage blocked */ }
  return {
    title: 'Settings',
    body: `<div class="card"><h3>Company profile <span class="muted small" style="font-weight:500">appears on reports, quotations and invoices</span></h3>
      <form id="setForm" class="form-grid" onsubmit="return false">${SETTINGS_FIELDS.map(f => fieldHTML(f, s[f.name])).join('')}</form>
      <div style="margin-top:14px;text-align:right">${btn('Save settings', 'A.saveSettings()', 'btn-primary', 'check')}</div></div>
    <div class="card"><h3>Document numbering</h3><div class="form-grid">
      ${['job', 'contract', 'quote', 'invoice'].map(k => `<div class="field"><label>${k[0].toUpperCase() + k.slice(1)} prefix</label><input value="${esc(s.prefix[k])}" onchange="db.settings.prefix['${k}']=this.value.trim()||'${k.toUpperCase()}';save()"></div>`).join('')}</div></div>
    ${cloudSettingsCard()}
    <div class="card"><h3>Data &amp; backup</h3>
      <p class="muted small" style="margin-top:0">${CLOUD.on ? 'All records are saved in your cloud database and shared with the technician app. Export a backup monthly for your own records.' : `All records are stored in this browser (${(size / 1024).toFixed(0)} KB used). Export a backup at least weekly, and use Import to move data to another device.`}</p>
      <div class="toolbar">${btn('Export backup (.json)', 'A.exportData()', 'btn-primary', 'download')}
      ${CLOUD.on ? '' : `<label class="btn">${icon('upload')}Import backup<input type="file" accept="application/json,.json" hidden onchange="A.importData(this)"></label>`}
      ${btn('Export jobs (CSV)', 'A.exportCSV()', '', 'download')}<span class="sp"></span>
      ${CLOUD.on ? '' : btn('Load demo data', 'A.loadDemo()', '') + btn('Erase all data', 'A.resetAll()', 'btn-danger')}</div></div>`,
  };
};

/* ============================================================
 * Printable documents
 * ============================================================ */
function brandLockup() {
  const s = db.settings;
  return `<div class="lockup"><img class="lockup-mark" src="${LOGO_MARK_SRC}" alt=""><div class="lockup-text"><div class="lockup-word">${esc((s.company || 'KK Pest Control').toUpperCase())}</div>${s.tagline ? `<div class="lockup-tag">${esc(s.tagline)}</div>` : ''}</div></div>`;
}
function docHeader(title, rightLines = []) {
  const s = db.settings;
  return `<div class="doc-head"><div class="doc-co">${brandLockup()}<div>
    <p>${[s.regNo && `Reg. No. ${s.regNo}`, s.licenseNo && `Licence ${s.licenseNo}`].filter(Boolean).map(esc).join(' · ')}</p>
    <p>${esc(s.address).replace(/\n/g, '<br>')}</p><p>${[s.phone, s.email, s.website].filter(Boolean).map(esc).join(' · ')}</p></div></div>
    <div class="doc-title"><h2>${esc(title)}</h2>${rightLines.map(l => `<p>${l}</p>`).join('')}</div></div>`;
}
const docFoot = () => `<div class="foot">${esc(db.settings.company)} · Generated ${esc(new Date().toLocaleString('en-MY'))}</div>`;
function printHTML(html) {
  const el = $('#print');
  el.innerHTML = `<div class="print-bar">${btn('Close', 'A.closePrint()')}${btn('Print / Save as PDF', 'window.print()', 'btn-primary', 'print')}</div>${html}`;
  el.classList.add('show'); el.scrollTop = 0;
}
function serviceReportHTML(j) {
  const c = jobCustomer(j), t = tech(j.techId) || {};
  const stations = db.stations.filter(s => j.stationChecks?.[s.id]?.result).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const hits = stations.filter(s => ACTIVITY_RESULTS.has(j.stationChecks[s.id].result)).length;
  const chems = (j.chemicals || []).filter(u => u.chemId && u.qty);
  const photos = [...(j.photos || []), ...(CLOUD.on ? cloudPhotoUrls(j.id, 'site') : [])];
  return `<div class="doc">${docHeader('Service Report', [`<b>${esc(j.no)}</b>`, esc(fmtDate(j.date)) + (j.time ? ' · ' + esc(fmtTime(j.time)) : '')])}
  <div class="meta"><div><b>Customer</b>${esc(c.name)}</div><div><b>Service type</b>${esc(j.type)}</div><div><b>Premises</b>${esc(j.address || c.address)}</div><div><b>Technician</b>${esc(t.name || '')}${t.license ? ' (' + esc(t.license) + ')' : ''}</div>
  <div><b>Contact</b>${esc(c.contact)} ${esc(c.phone)}</div><div><b>Target pests</b>${esc((j.pests || []).join(', '))}</div>${j.areas ? `<div style="grid-column:1/-1"><b>Areas serviced</b>${esc(j.areas)}</div>` : ''}</div>
  ${Object.keys(j.pestActivity || {}).length ? `<h4>Pest activity observed</h4><table><tr>${Object.keys(j.pestActivity).map(p => `<th>${esc(p)}</th>`).join('')}</tr><tr>${Object.values(j.pestActivity).map(l => `<td>${esc(l)}</td>`).join('')}</tr></table>` : ''}
  ${stations.length ? `<h4>Station inspection — ${stations.length} checked, ${hits} with activity (${Math.round(hits / stations.length * 100)}%)</h4><table><thead><tr><th>Station</th><th>Type</th><th>Location</th><th>Result</th><th>Count</th><th>Remarks</th></tr></thead><tbody>
    ${stations.map(s => { const ch = j.stationChecks[s.id]; return `<tr><td>${esc(s.code)}</td><td>${esc(s.type)}</td><td>${esc(s.location)}</td><td>${ACTIVITY_RESULTS.has(ch.result) ? '<b>' + esc(ch.result) + '</b>' : esc(ch.result)}</td><td>${esc(ch.count || '')}</td><td>${esc(ch.note || '')}</td></tr>`; }).join('')}</tbody></table>` : ''}
  ${chems.length ? `<h4>Pesticides applied</h4><table><thead><tr><th>Product</th><th>Active ingredient</th><th>Reg. no.</th><th>Dilution</th><th>Quantity</th><th>Area / method</th></tr></thead><tbody>
    ${chems.map(u => { const ch = byId('chemicals', u.chemId) || {}; return `<tr><td>${esc(ch.name)}</td><td>${esc(ch.ai)}</td><td>${esc(ch.regNo || '')}</td><td>${esc(ch.dilution || '')}</td><td>${num(u.qty)} ${esc(ch.unit)}</td><td>${esc(u.area || '')}</td></tr>`; }).join('')}</tbody></table>` : ''}
  ${j.findings ? `<h4>Findings</h4><div class="note">${esc(j.findings)}</div>` : ''}
  ${j.recommendations ? `<h4>Recommendations</h4><div class="note">${esc(j.recommendations)}</div>` : ''}
  ${photos.length ? `<h4>Photos</h4><div class="photos" style="display:flex;gap:6px;flex-wrap:wrap">${photos.map(p => `<img src="${p}" alt="">`).join('')}</div>` : ''}
  <div class="sign"><div>${esc(t.name || '')}<br><span style="color:#666">Technician</span></div>
  <div>${j.signature ? `<img src="${j.signature}" alt="">` : ''}${esc(j.signName || '')}${j.signRole ? ', ' + esc(j.signRole) : ''}<br><span style="color:#666">Customer acknowledgement${j.completedAt ? ' · ' + esc(new Date(j.completedAt).toLocaleString('en-MY')) : ''}</span></div></div>
  ${docFoot()}</div>`;
}
function itemsDocHTML(doc) {
  const t = docTotals(doc.items, doc.discount, doc.taxRate);
  return `<table><thead><tr><th style="width:30px">#</th><th>Description</th><th style="width:50px">Qty</th><th style="width:100px">Unit price</th><th style="width:110px">Amount</th></tr></thead><tbody>
  ${doc.items.map((it, i) => `<tr><td>${i + 1}</td><td class="note">${esc(it.desc)}</td><td>${num(it.qty)}</td><td>${money(it.price)}</td><td>${money(it.qty * it.price)}</td></tr>`).join('')}</tbody></table>
  <div class="totals" style="margin-left:auto;margin-top:8px"><div><span>Subtotal</span><span>${money(t.subtotal)}</span></div>${t.discount ? `<div><span>Discount</span><span>- ${money(t.discount)}</span></div>` : ''}${t.tax ? `<div><span>${esc(db.settings.taxLabel)} ${num(doc.taxRate)}%</span><span>${money(t.tax)}</span></div>` : ''}<div class="grand"><span>Total</span><span>${money(t.total)}</span></div></div>`;
}
function billToHTML(c) { return `<div><b>${esc(c.billingName || c.name)}</b>${c.regNo ? ` (${esc(c.regNo)})` : ''}<br>${esc(c.address)}<br>Attn: ${esc(c.contact)} ${esc(c.phone)}<br>${esc(c.email)}</div>`; }
function quoteHTML(q) {
  const c = byId('customers', q.customerId) || {};
  return `<div class="doc">${docHeader('Quotation', [`<b>${esc(q.no)}</b>`, 'Date: ' + esc(fmtDate(q.date)), 'Valid until: ' + esc(fmtDate(q.validUntil))])}
  <div class="meta"><div style="display:block"><b style="display:block">Prepared for</b>${billToHTML(c)}</div><div style="display:block"><b style="display:block">Subject</b>${esc(q.title || 'Pest control services')}</div></div>
  ${q.scope ? `<h4>Scope of work</h4><div class="note">${esc(q.scope)}</div>` : ''}<h4>Pricing</h4>${itemsDocHTML(q)}
  ${q.terms ? `<h4>Terms &amp; conditions</h4><div class="note">${esc(q.terms)}</div>` : ''}
  <div class="sign"><div>${esc(db.settings.company)}<br><span style="color:#666">Authorised signature</span></div><div>Accepted by (name, signature, company stamp &amp; date)</div></div>${docFoot()}</div>`;
}
function invoiceHTML(inv) {
  const c = byId('customers', inv.customerId) || {}, s = db.settings;
  return `<div class="doc">${docHeader(inv.status === 'Paid' ? 'Invoice · Paid' : 'Invoice', [`<b>${esc(inv.no)}</b>`, 'Date: ' + esc(fmtDate(inv.date)), 'Due: ' + esc(fmtDate(inv.dueDate)), inv.ref ? 'Ref: ' + esc(inv.ref) : ''])}
  <div class="meta"><div style="display:block"><b style="display:block">Bill to</b>${billToHTML(c)}</div><div style="display:block">${s.bank ? `<b style="display:block">Payment details</b>${esc(s.bank)}` : ''}</div></div>
  <h4>Details</h4>${itemsDocHTML(inv)}${inv.notes ? `<h4>Notes</h4><div class="note">${esc(inv.notes)}</div>` : ''}
  ${inv.status === 'Paid' ? `<p><b>Payment received ${esc(fmtDate(inv.paidDate))}</b> via ${esc(inv.payMethod || '')} ${esc(inv.payRef || '')}. Thank you.</p>` : ''}${docFoot()}</div>`;
}
function contractHTML(ct) {
  const c = byId('customers', ct.customerId) || {}, f = FREQ[ct.frequency] || {};
  return `<div class="doc">${docHeader('Service Agreement', [`<b>${esc(ct.no)}</b>`, esc(fmtDate(ct.startDate)) + ' – ' + esc(fmtDate(ct.endDate))])}
  <div class="meta"><div style="display:block"><b style="display:block">Client</b>${billToHTML(c)}</div><div style="display:block"><b style="display:block">Programme</b>${esc(ct.title || 'Pest management programme')}<br>Target pests: ${esc((ct.pests || []).join(', '))}<br>Frequency: ${esc(f.label)} (${f.perYear} visits / year)<br>Preferred time: ${esc(fmtTime(ct.time) || 'To be arranged')}</div></div>
  <h4>Contract value</h4><table><tr><th>Per visit</th><th>Visits per year</th><th>Annual value</th><th>Billing</th></tr><tr><td>${money(ct.valuePerVisit)}</td><td>${f.perYear}</td><td>${money(ct.valuePerVisit * (f.perYear || 0))}</td><td>${esc(ct.billing || 'Per visit')}</td></tr></table>
  ${ct.notes ? `<h4>Scope &amp; special conditions</h4><div class="note">${esc(ct.notes)}</div>` : ''}
  <h4>Terms</h4><div class="note">${esc(db.settings.quoteTerms)}</div>
  <div class="sign"><div>For ${esc(db.settings.company)}</div><div>For ${esc(c.billingName || c.name)}</div></div>${docFoot()}</div>`;
}
function trendReportHTML(customerId, from, to) {
  const c = byId('customers', customerId) || {};
  const jobs = db.jobs.filter(j => j.customerId === customerId && j.status === 'Completed' && j.date >= from && j.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const stations = db.stations.filter(s => s.customerId === customerId).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const months = []; for (let k = monthKey(from); k <= monthKey(to); k = monthKey(addMonths(k + '-01', 1))) months.push(k);
  const monthly = months.map(m => {
    let checks = 0, hits = 0;
    jobs.filter(j => monthKey(j.date) === m).forEach(j => Object.values(j.stationChecks || {}).forEach(ch => { if (!ch.result) return; checks++; if (ACTIVITY_RESULTS.has(ch.result)) hits++; }));
    return { label: monthLabel(m), value: checks ? Math.round(hits / checks * 100) : 0, checks };
  });
  const pests = [...new Set(jobs.flatMap(j => Object.keys(j.pestActivity || {})))];
  const lvl = l => LEVELS.indexOf(l);
  const perStation = stations.map(s => {
    const hist = jobs.map(j => j.stationChecks?.[s.id]?.result).filter(Boolean);
    return { s, n: hist.length, hits: hist.filter(r => ACTIVITY_RESULTS.has(r)).length, last: hist[hist.length - 1] || '—' };
  });
  const hot = perStation.filter(r => r.n && r.hits / r.n >= 0.3).sort((a, b) => b.hits - a.hits);
  return `<div class="doc">${docHeader('Pest Activity Trend Report', [esc(fmtDate(from)) + ' – ' + esc(fmtDate(to))])}
  <div class="meta"><div><b>Customer</b>${esc(c.name)}</div><div><b>Services in period</b>${jobs.length}</div><div><b>Premises</b>${esc(c.address)}</div><div><b>Monitoring stations</b>${stations.filter(s => s.active).length} active</div></div>
  ${stations.length ? `<h4>Station activity rate by month (% of stations with activity)</h4>${barChart(monthly, { pct: true, format: v => v + '%' })}` : ''}
  ${pests.length ? `<h4>Pest activity level by month</h4><table><thead><tr><th>Pest</th>${months.map(m => `<th>${esc(monthLabel(m))}</th>`).join('')}</tr></thead><tbody>
    ${pests.map(p => `<tr><td>${esc(p)}</td>${months.map(m => { const ls = jobs.filter(j => monthKey(j.date) === m && j.pestActivity?.[p]).map(j => j.pestActivity[p]); const top = ls.sort((a, b) => lvl(b) - lvl(a))[0]; return `<td>${esc(top || '·')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>` : ''}
  ${hot.length ? `<h4>Hotspots — stations with activity in 30% or more of inspections</h4><table><thead><tr><th>Station</th><th>Location</th><th>Inspections</th><th>With activity</th><th>Last result</th></tr></thead><tbody>${hot.map(r => `<tr><td>${esc(r.s.code)}</td><td>${esc(r.s.location)}</td><td>${r.n}</td><td>${r.hits}</td><td>${esc(r.last)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${perStation.length ? `<h4>Station register</h4><table><thead><tr><th>Station</th><th>Type</th><th>Location</th><th>Inspections</th><th>Activity</th><th>Last result</th></tr></thead><tbody>${perStation.map(r => `<tr><td>${esc(r.s.code)}</td><td>${esc(r.s.type)}</td><td>${esc(r.s.location)}</td><td>${r.n}</td><td>${r.hits}</td><td>${esc(r.last)}</td></tr>`).join('')}</tbody></table>` : ''}
  <h4>Service log</h4><table><thead><tr><th>Date</th><th>Job</th><th>Service</th><th>Technician</th><th>Findings</th></tr></thead><tbody>${jobs.map(j => `<tr><td>${esc(fmtDate(j.date))}</td><td>${esc(j.no)}</td><td>${esc(j.type)}</td><td>${esc(techName(j.techId))}</td><td>${esc(j.findings || '')}</td></tr>`).join('') || '<tr><td colspan="5">No services in this period.</td></tr>'}</tbody></table>
  <h4>Pesticide usage</h4>${chemLog(customerId, from, to).replace('class="table-wrap"', '')}
  ${docFoot()}</div>`;
}

/* ============================================================
 * Actions
 * ============================================================ */
const A = window.A = {
  toggleNav(force) { document.body.classList.toggle('nav-open', force ?? !document.body.classList.contains('nav-open')); },
  closeModal,
  closePrint() { const el = $('#print'); el.classList.remove('show'); el.innerHTML = ''; },
  dismissWelcome() { db.firstRun = false; save(); rerender(); },
  loadDemo() {
    const run = () => { db = buildDemo(); save(); toast('Demo data loaded'); go('#/dashboard'); };
    if (db.customers.length || db.jobs.length) confirmBox('Loading demo data will replace everything currently stored. Continue?', run, 'Replace with demo');
    else run();
  },

  /* Schedule */
  week(n) { ui.weekStart = n ? addDays(ui.weekStart, n) : weekStartOf(today()); rerender(); },
  dragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drop'); },
  drop(e, date) {
    e.preventDefault(); e.currentTarget.classList.remove('drop');
    const j = byId('jobs', e.dataTransfer.getData('text/plain'));
    if (j && j.status === 'Scheduled' && j.date !== date) { j.date = date; save(); toast(`${j.no} moved to ${fmtDay(date)}`); rerender(); }
  },

  /* Customers */
  customerForm(id) {
    const c = id ? byId('customers', id) : null;
    openForm({
      title: c ? 'Edit customer' : 'New customer', values: c || { status: 'Active', type: 'Commercial' },
      fields: [
        { name: 'name', label: 'Customer / premises name', required: true, full: true },
        { name: 'type', label: 'Segment', type: 'select', options: CUSTOMER_TYPES },
        { name: 'status', label: 'Status', type: 'select', options: CUSTOMER_STATUS },
        { name: 'contact', label: 'Contact person' },
        { name: 'phone', label: 'Phone / WhatsApp', type: 'tel', placeholder: '012-345 6789' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'regNo', label: 'Company reg. no.' },
        { name: 'address', label: 'Service address', type: 'textarea', rows: 2 },
        { name: 'lat', label: 'Map latitude', placeholder: 'e.g. 5.9512', hint: 'Optional. Lets the live map show when a technician is on site.' },
        { name: 'lng', label: 'Map longitude', placeholder: 'e.g. 116.0461', hint: 'Use "Find on map" on the customer page, or right-click the spot in Google Maps and copy the numbers.' },
        { name: 'billingName', label: 'Billing name (if different)', full: true },
        { name: 'notes', label: 'Notes (access, parking, key contact hours…)', type: 'textarea', rows: 2 },
      ],
      extraButtons: c ? [{ label: 'Delete', cls: 'btn-danger btn-ghost', onclick: () => A.customerDelete(c.id) }] : [],
      onSave: d => {
        if (c) Object.assign(c, d);
        else { const n = { id: uid(), createdAt: new Date().toISOString(), ...d }; db.customers.push(n); setTimeout(() => go('#/customer/' + n.id)); }
        save(); toast('Customer saved'); rerender();
      },
    });
  },
  async geocodeCustomer(id) {
    const c = byId('customers', id);
    toast('Searching for the address…');
    try {
      const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=my&q=' + encodeURIComponent(c.address))).json();
      if (!r[0]) return toast('Address not found. Enter the coordinates with Edit (right-click the spot in Google Maps to copy them).', 'error');
      c.lat = (+r[0].lat).toFixed(6); c.lng = (+r[0].lon).toFixed(6);
      save(); toast('Map location set: ' + r[0].display_name.split(',').slice(0, 3).join(',')); rerender();
    } catch { toast('Lookup failed. Enter the coordinates with Edit.', 'error'); }
  },
  customerDelete(id) {
    const linked = db.jobs.some(j => j.customerId === id) || db.invoices.some(i => i.customerId === id);
    if (linked) { closeModal(); toast('This customer has jobs or invoices. Set status to Inactive instead.', 'error'); return; }
    confirmBox('Delete this customer permanently?', () => { remove('customers', id); db.stations = db.stations.filter(s => s.customerId !== id); db.contracts = db.contracts.filter(c => c.customerId !== id); db.quotes = db.quotes.filter(q => q.customerId !== id); save(); go('#/customers'); });
  },

  /* Stations */
  stationBulk(customerId) {
    openForm({
      title: 'Add monitoring stations', values: { type: 'Rodent Bait Station', prefix: 'RBS', from: 1, to: 10 }, submitLabel: 'Add stations',
      fields: [
        { name: 'type', label: 'Station type', type: 'select', options: STATION_TYPES, full: true },
        { name: 'prefix', label: 'Code prefix', required: true, hint: 'e.g. RBS, GB, ILT, TBS' },
        { name: 'location', label: 'Location / zone', placeholder: 'e.g. Kitchen back door' },
        { name: 'from', label: 'Number from', type: 'number', min: 1, required: true },
        { name: 'to', label: 'Number to', type: 'number', min: 1, required: true },
      ],
      onSave: d => {
        const existing = new Set(db.stations.filter(s => s.customerId === customerId).map(s => s.code));
        let n = 0;
        for (let i = d.from; i <= Math.min(d.to, d.from + 199); i++) {
          const code = `${d.prefix}-${pad(i)}`;
          if (existing.has(code)) continue;
          db.stations.push({ id: uid(), customerId, code, type: d.type, location: d.location, active: true }); n++;
        }
        save(); toast(`${n} station(s) added`); rerender();
      },
    });
  },
  stationForm(id) {
    const s = byId('stations', id);
    openForm({
      title: `Station ${s.code}`, values: s,
      fields: [
        { name: 'code', label: 'Code', required: true },
        { name: 'type', label: 'Type', type: 'select', options: STATION_TYPES },
        { name: 'location', label: 'Location', full: true },
        { name: 'active', label: 'Status', type: 'checkbox', text: 'Active (included in inspections)' },
      ],
      extraButtons: [{ label: 'Delete', cls: 'btn-danger btn-ghost', onclick: () => { remove('stations', id); save(); closeModal(); rerender(); } }],
      onSave: d => { Object.assign(s, d); save(); rerender(); },
    });
  },

  /* Jobs */
  jobForm(id, preset = {}) {
    const j = id ? byId('jobs', id) : null;
    if (!db.customers.length) { toast('Add a customer first', 'error'); go('#/customers'); return; }
    openForm({
      title: j ? `Edit ${j.no}` : 'New job', values: j ? { ...j, buildings: (j.buildings || []).join('\n') } : { date: today(), time: '09:00', type: 'Routine Service', techId: db.technicians.find(t => t.active)?.id || '', ...preset },
      fields: [
        { name: 'customerId', label: 'Customer', type: 'select', required: true, placeholder: 'Select customer…', options: [...db.customers].sort((a, b) => a.name.localeCompare(b.name)).filter(c => c.status !== 'Inactive' || c.id === j?.customerId).map(c => ({ value: c.id, label: c.name })), full: true },
        { name: 'type', label: 'Service type', type: 'select', options: JOB_TYPES },
        { name: 'techId', label: 'Technician', type: 'select', placeholder: 'Unassigned', options: db.technicians.filter(t => t.active || t.id === j?.techId).map(t => ({ value: t.id, label: t.name })) },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'time', label: 'Time', type: 'time' },
        { name: 'pests', label: 'Target pests', type: 'chips', options: PESTS },
        { name: 'address', label: 'Service address (leave blank to use customer address)', full: true },
        { name: 'instructions', label: 'Instructions for technician', type: 'textarea', rows: 2 },
        ...(CLOUD.on ? cloudJobFields(j) : []),
      ],
      onSave: d => {
        if (CLOUD.on && !cloudApplyJobFields(d, j)) return false;
        if (j) Object.assign(j, d);
        else { const n = newJob(d); db.jobs.push(n); setTimeout(() => go('#/job/' + n.id)); }
        save(); toast('Job saved'); rerender();
      },
    });
  },
  jobSet(id, k, v) { const j = byId('jobs', id); j[k] = v; save(); },
  jobPest(id, pest, level) { const j = byId('jobs', id); j.pestActivity = { ...(j.pestActivity || {}), [pest]: level }; save(); },
  jobStation(id, sid, k, v) {
    const j = byId('jobs', id); j.stationChecks = j.stationChecks || {};
    j.stationChecks[sid] = { ...(j.stationChecks[sid] || {}), [k]: k === 'count' ? (v === '' ? '' : Number(v)) : v };
    if (j.status === 'Scheduled') j.status = 'In Progress';
    save();
    if (k === 'result') rerender();
  },
  jobStationsAllClear(id) {
    const j = byId('jobs', id); j.stationChecks = j.stationChecks || {};
    db.stations.filter(s => s.customerId === j.customerId && s.active && !j.stationChecks[s.id]?.result).forEach(s => { j.stationChecks[s.id] = { ...(j.stationChecks[s.id] || {}), result: 'No Activity' }; });
    save(); rerender();
  },
  jobChemAdd(id) { const j = byId('jobs', id); (j.chemicals = j.chemicals || []).push({ chemId: '', qty: '', area: '' }); save(); rerender(); },
  jobChem(id, i, k, v) { const j = byId('jobs', id); j.chemicals[i][k] = k === 'qty' ? Number(v) : v; save(); if (k === 'chemId') rerender(); },
  jobChemDel(id, i) { const j = byId('jobs', id); j.chemicals.splice(i, 1); save(); rerender(); },
  async jobPhotos(id, input) {
    if (CLOUD.on) return cloudUploadPhotos(id, [...input.files]);
    const j = byId('jobs', id); j.photos = j.photos || [];
    for (const f of input.files) { try { j.photos.push(await compressImage(f)); } catch { toast('Could not read image', 'error'); } }
    save(); rerender();
  },
  jobPhotoDel(id, i) { byId('jobs', id).photos.splice(i, 1); save(); rerender(); },
  sigClear(id) { byId('jobs', id).signature = ''; save(); rerender(); },
  jobStart(id) { const j = byId('jobs', id); j.status = 'In Progress'; j.startedAt = new Date().toISOString(); save(); rerender(); },
  jobComplete(id) {
    const j = byId('jobs', id);
    const missing = [];
    if (!j.techId) missing.push('assign a technician');
    const unchecked = db.stations.filter(s => s.customerId === j.customerId && s.active && !j.stationChecks?.[s.id]?.result).length;
    if (unchecked) missing.push(`${unchecked} station(s) not inspected`);
    if (!j.signature) missing.push('no customer signature');
    const finish = () => {
      (j.chemicals || []).forEach(u => { const c = byId('chemicals', u.chemId); if (c && u.qty) c.stock = Math.round((Number(c.stock) - Number(u.qty)) * 100) / 100; });
      j.stockDeducted = true; j.status = 'Completed'; j.completedAt = new Date().toISOString();
      save(); toast('Job completed. Service report is ready.'); rerender();
    };
    if (!j.techId) { toast('Assign a technician before completing the job.', 'error'); return; }
    if (missing.length) confirmBox(`Before completing: ${missing.join('; ')}. Complete anyway?`, finish, 'Complete job');
    else finish();
  },
  jobReopen(id) {
    const j = byId('jobs', id);
    if (j.stockDeducted) (j.chemicals || []).forEach(u => { const c = byId('chemicals', u.chemId); if (c && u.qty) c.stock = Math.round((Number(c.stock) + Number(u.qty)) * 100) / 100; });
    j.stockDeducted = false; j.status = 'In Progress'; j.completedAt = null; save(); rerender();
  },
  jobDelete(id) { confirmBox('Delete this job and its service report?', () => { remove('jobs', id); save(); go('#/jobs'); }); },
  printJob(id) { printHTML(serviceReportHTML(byId('jobs', id))); },

  /* Contracts */
  contractForm(id, preset = {}) {
    const ct = id ? byId('contracts', id) : null;
    if (!db.customers.length) { toast('Add a customer first', 'error'); return; }
    const start = preset.startDate || today();
    openForm({
      title: ct ? `Edit ${ct.no}` : 'New service contract',
      values: ct || { startDate: start, endDate: addDays(addMonths(start, 12), -1), frequency: 'monthly', status: 'Active', time: '10:00', billing: 'Per visit', generate: true, ...preset },
      fields: [
        { name: 'customerId', label: 'Customer', type: 'select', required: true, placeholder: 'Select customer…', options: db.customers.map(c => ({ value: c.id, label: c.name })), full: true },
        { name: 'title', label: 'Programme title', placeholder: 'e.g. Integrated pest management — monthly', full: true },
        { name: 'pests', label: 'Pests covered', type: 'chips', options: PESTS },
        { name: 'frequency', label: 'Service frequency', type: 'select', options: Object.entries(FREQ).map(([v, f]) => ({ value: v, label: f.label })) },
        { name: 'valuePerVisit', label: 'Price per visit (RM)', type: 'number', step: '0.01', min: 0, required: true },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'endDate', label: 'End date', type: 'date', required: true },
        { name: 'time', label: 'Preferred visit time', type: 'time' },
        { name: 'techId', label: 'Default technician', type: 'select', placeholder: 'Unassigned', options: db.technicians.filter(t => t.active).map(t => ({ value: t.id, label: t.name })) },
        { name: 'billing', label: 'Billing', type: 'select', options: ['Per visit', 'Monthly', 'Quarterly', 'Annual upfront'] },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Ended', 'Cancelled'] },
        { name: 'notes', label: 'Scope & special conditions', type: 'textarea', rows: 2 },
        ...(ct ? [] : [{ name: 'generate', label: 'Scheduling', type: 'checkbox', text: 'Automatically schedule all visits for the contract period' }]),
      ],
      extraButtons: ct ? [{ label: 'Delete', cls: 'btn-danger btn-ghost', onclick: () => { closeModal(); confirmBox('Delete this contract? Scheduled (not completed) visits will also be removed.', () => { db.jobs = db.jobs.filter(j => !(j.contractId === ct.id && j.status === 'Scheduled')); remove('contracts', ct.id); save(); rerender(); }); } }] : [],
      onSave: d => {
        if (d.endDate < d.startDate) { toast('End date must be after start date', 'error'); return false; }
        const { generate, ...data } = d;
        let target = ct;
        if (ct) Object.assign(ct, data);
        else { target = { id: uid(), no: nextNo('contract'), createdAt: new Date().toISOString(), ...data }; db.contracts.push(target); }
        if (preset.quoteId) target.quoteId = preset.quoteId;
        if (preset.renewedFrom) { const old = byId('contracts', preset.renewedFrom); if (old) old.status = 'Ended'; }
        const c = byId('customers', data.customerId); if (c && c.status === 'Prospect') c.status = 'Active';
        save();
        if (generate) { const n = scheduleVisits(target); toast(`Contract saved · ${n} visit(s) scheduled`); } else toast('Contract saved');
        rerender();
      },
    });
  },
  genVisits(id) {
    const ct = byId('contracts', id);
    const n = scheduleVisits(ct);
    toast(n ? `${n} visit(s) added to the schedule` : 'All visits are already scheduled');
    rerender();
  },
  renewContract(id) {
    const ct = byId('contracts', id);
    const start = addDays(ct.endDate, 1);
    const { id: _i, no: _n, createdAt: _c, quoteId: _q, ...rest } = ct;
    A.contractForm(null, { ...rest, status: 'Active', startDate: start, endDate: addDays(addMonths(start, 12), -1), generate: true, renewedFrom: ct.id });
  },
  printContract(id) { printHTML(contractHTML(byId('contracts', id))); },

  /* Quotes & invoices */
  newQuote(customerId) {
    if (!db.customers.length) { toast('Add the customer or prospect first', 'error'); A.customerForm(); return; }
    const q = { id: uid(), no: nextNo('quote'), customerId: customerId || db.customers[0].id, date: today(), validUntil: addDays(today(), Number(db.settings.quoteValidDays) || 30), status: 'Draft', title: '', scope: '', items: [{ desc: '', qty: 1, price: 0 }], discount: 0, taxRate: Number(db.settings.taxRate) || 0, terms: db.settings.quoteTerms };
    db.quotes.push(q); save(); go('#/quote/' + q.id);
  },
  newInvoice(customerId, items, extra = {}) {
    if (!db.customers.length) { toast('Add a customer first', 'error'); return; }
    const inv = { id: uid(), no: nextNo('invoice'), customerId: customerId || db.customers[0].id, date: today(), dueDate: addDays(today(), Number(db.settings.paymentDays) || 30), status: 'Unpaid', items: items || [{ desc: '', qty: 1, price: 0 }], discount: 0, taxRate: Number(db.settings.taxRate) || 0, notes: db.settings.invoiceTerms, ...extra };
    db.invoices.push(inv); save(); go('#/invoice/' + inv.id);
    return inv;
  },
  invoiceFromJob(id) {
    const j = byId('jobs', id), ct = j.contractId ? byId('contracts', j.contractId) : null;
    const inv = A.newInvoice(j.customerId, [{ desc: `${j.type}${(j.pests || []).length ? ' — ' + j.pests.join(', ') : ''}\nService date ${fmtDate(j.date)} · Ref ${j.no}${ct ? ' · Contract ' + ct.no : ''}`, qty: 1, price: Number(ct?.valuePerVisit) || 0 }], { ref: j.no, jobId: j.id });
    if (inv) { j.invoiceId = inv.id; save(); }
  },
  invoiceFromQuote(id) {
    const q = byId('quotes', id);
    A.newInvoice(q.customerId, q.items.map(i => ({ ...i })), { ref: q.no, discount: q.discount, taxRate: q.taxRate });
  },
  contractFromQuote(id) {
    const q = byId('quotes', id);
    const visitLine = q.items.find(i => i.qty >= 4) || q.items[0] || { price: 0 };
    A.contractForm(null, { customerId: q.customerId, title: q.title, notes: q.scope, valuePerVisit: visitLine.price, quoteId: q.id });
  },
  quoteStatus(id, s) { const q = byId('quotes', id); q.status = s; q[s.toLowerCase() + 'At'] = new Date().toISOString(); save(); rerender(); },
  quoteWon(id) {
    const q = byId('quotes', id); A.quoteStatus(id, 'Accepted');
    const c = byId('customers', q.customerId); if (c && c.status === 'Prospect') { c.status = 'Active'; save(); }
    toast('Quotation won. Create the contract below.');
  },
  docSet(kind, id, k, v) { const d = byId(kind, id); d[k] = v; save(); if (['discount', 'taxRate'].includes(k)) rerender(); },
  itemSet(kind, id, i, k, v) { const d = byId(kind, id); d.items[i][k] = k === 'desc' ? v : Number(v) || 0; save(); if (k !== 'desc') rerender(); },
  itemAdd(kind, id) { byId(kind, id).items.push({ desc: '', qty: 1, price: 0 }); save(); rerender(); },
  itemDel(kind, id, i) { byId(kind, id).items.splice(i, 1); save(); rerender(); },
  itemPreset(kind, id, idx) {
    if (idx === '') return;
    const d = byId(kind, id), p = SERVICE_PRESETS[idx];
    if (d.items.length === 1 && !d.items[0].desc && !d.items[0].price) d.items = [];
    d.items.push({ ...p }); save(); rerender();
  },
  docDelete(kind, id) {
    confirmBox('Delete this document?', () => {
      if (kind === 'invoices') db.jobs.forEach(j => { if (j.invoiceId === id) j.invoiceId = null; });
      remove(kind, id); save(); go('#/' + kind);
    });
  },
  payInvoice(id) {
    const inv = byId('invoices', id);
    openForm({
      title: `Record payment · ${inv.no}`, submitLabel: 'Mark as paid', values: { paidDate: today(), payMethod: 'Bank Transfer' },
      fields: [
        { name: 'paidDate', label: 'Payment date', type: 'date', required: true },
        { name: 'payMethod', label: 'Method', type: 'select', options: PAY_METHODS },
        { name: 'payRef', label: 'Reference', full: true },
      ],
      onSave: d => { Object.assign(inv, d, { status: 'Paid' }); save(); toast('Payment recorded'); rerender(); },
    });
  },
  printQuote(id) { printHTML(quoteHTML(byId('quotes', id))); },
  printInvoice(id) { printHTML(invoiceHTML(byId('invoices', id))); },

  /* Chemicals */
  chemForm(id) {
    const c = id ? byId('chemicals', id) : null;
    openForm({
      title: c ? 'Edit chemical' : 'New chemical / material', values: c || { unit: 'ml', stock: 0, reorder: 0 },
      fields: [
        { name: 'name', label: 'Product name', required: true, full: true },
        { name: 'ai', label: 'Active ingredient & concentration', placeholder: 'e.g. Fipronil 0.05%' },
        { name: 'regNo', label: 'Pesticides Board reg. no.' },
        { name: 'dilution', label: 'Dilution rate', placeholder: 'e.g. 10 ml / 1 L water' },
        { name: 'unit', label: 'Unit', type: 'select', options: ['ml', 'L', 'g', 'kg', 'pcs', 'sachet', 'tube'] },
        { name: 'stock', label: 'Current stock', type: 'number', step: 'any', min: 0 },
        { name: 'reorder', label: 'Reorder level', type: 'number', step: 'any', min: 0 },
        { name: 'pests', label: 'Target pests', type: 'chips', options: PESTS },
      ],
      extraButtons: c ? [{ label: 'Delete', cls: 'btn-danger btn-ghost', onclick: () => { remove('chemicals', c.id); save(); closeModal(); rerender(); } }] : [],
      onSave: d => { if (c) Object.assign(c, d); else db.chemicals.push({ id: uid(), ...d }); save(); rerender(); },
    });
  },
  restock(id) {
    const c = byId('chemicals', id);
    openForm({
      title: `Restock · ${c.name}`, submitLabel: 'Add to stock', values: { qty: '' },
      fields: [{ name: 'qty', label: `Quantity received (${c.unit})`, type: 'number', step: 'any', min: 0, required: true }, { name: 'note', label: 'Supplier / invoice ref.' }],
      onSave: d => { c.stock = Math.round((Number(c.stock) + d.qty) * 100) / 100; (c.restocks = c.restocks || []).push({ date: today(), qty: d.qty, note: d.note }); save(); toast('Stock updated'); rerender(); },
    });
  },

  /* Technicians */
  techForm(id) {
    const t = id ? byId('technicians', id) : null;
    openForm({
      title: t ? 'Edit technician' : 'New technician', values: t || { active: true, color: TECH_COLORS[db.technicians.length % TECH_COLORS.length], role: 'Technician' },
      fields: [
        { name: 'name', label: 'Full name', required: true },
        { name: 'role', label: 'Role', placeholder: 'Technician / Team lead' },
        { name: 'phone', label: 'Phone / WhatsApp', type: 'tel' },
        { name: 'license', label: 'Licence / certification no.' },
        { name: 'color', label: 'Calendar colour', type: 'color' },
        { name: 'active', label: 'Status', type: 'checkbox', text: 'Active' },
      ],
      onSave: d => { if (t) Object.assign(t, d); else db.technicians.push({ id: uid(), ...d }); save(); rerender(); },
    });
  },

  /* Reports */
  trendFor(customerId) {
    if (!customerId) { toast('Select a customer', 'error'); return; }
    ui.reportCust = customerId;
    const from = ui.reportFrom || addMonths(today(), -6), to = ui.reportTo || today();
    printHTML(trendReportHTML(customerId, from, to));
  },

  /* Settings & data */
  saveSettings() {
    const form = $('#setForm'); if (!form.reportValidity()) return;
    Object.assign(db.settings, readForm(form, SETTINGS_FIELDS)); save(); toast('Settings saved'); rerender();
  },
  exportData() {
    download(`kk-pestops-backup-${today()}.json`, JSON.stringify(db), 'application/json');
    db.lastBackup = new Date().toISOString(); save();
  },
  importData(input) {
    const f = input.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.customers) || !Array.isArray(data.jobs)) throw new Error('Not a KK PestOps backup file');
        confirmBox(`Import backup with ${data.customers.length} customers and ${data.jobs.length} jobs? This replaces all current data.`, () => {
          const base = freshDB();
          db = { ...base, ...data, settings: { ...base.settings, ...data.settings, prefix: { ...base.settings.prefix, ...(data.settings || {}).prefix } }, counters: { ...base.counters, ...data.counters } };
          save(); toast('Backup imported'); go('#/dashboard');
        }, 'Import');
      } catch (e) { toast('Import failed: ' + e.message, 'error'); }
    };
    reader.readAsText(f);
  },
  exportCSV() {
    const rows = [['Job No', 'Date', 'Time', 'Customer', 'Type', 'Pests', 'Technician', 'Status', 'Stations checked', 'Stations with activity', 'Findings', 'Recommendations']];
    db.jobs.forEach(j => { const ch = Object.values(j.stationChecks || {}).filter(c => c.result); rows.push([j.no, j.date, j.time, jobClient(j), j.type, (j.pests || []).join('; '), techName(j.techId), j.status, ch.length, ch.filter(c => ACTIVITY_RESULTS.has(c.result)).length, j.findings || '', j.recommendations || '']); });
    download(`kk-pestops-jobs-${today()}.csv`, rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  },
  resetAll() {
    confirmBox('Erase ALL data on this device? Export a backup first if you need it. This cannot be undone.', () => { db = freshDB(); save(); go('#/dashboard'); }, 'Erase everything');
  },
};
window.go = go; window.ui = ui; window.rerender = rerender; window.filterRows = filterRows; window.save = save;
Object.defineProperty(window, 'db', { get: () => db });

function newJob(d) {
  return { id: uid(), no: nextNo('job'), status: 'Scheduled', pests: [], chemicals: [], stationChecks: {}, pestActivity: {}, photos: [], createdAt: new Date().toISOString(), ...d };
}
function scheduleVisits(ct) {
  const f = FREQ[ct.frequency]; if (!f) return 0;
  const existing = new Set(db.jobs.filter(j => j.contractId === ct.id).map(j => j.planned || j.date));
  const t = today();
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const planned = f.days ? addDays(ct.startDate, f.days * i) : f.months ? addMonths(ct.startDate, f.months * i) : ct.startDate;
    if (planned > ct.endDate || (i > 0 && !f.days && !f.months)) break;
    if (planned < t || existing.has(planned)) continue;
    let date = planned;
    if (db.settings.skipSunday && parseISO(date).getDay() === 0) date = addDays(date, 1);
    db.jobs.push(newJob({ customerId: ct.customerId, contractId: ct.id, date, planned, time: ct.time || '', techId: ct.techId || '', type: 'Routine Service', pests: [...(ct.pests || [])] }));
    n++;
  }
  save();
  return n;
}
function compressImage(file, max = 900, quality = 0.62) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject; img.src = url;
  });
}
function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ============================================================
 * Demo data
 * ============================================================ */
function buildDemo() {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const prev = db;
  db = freshDB(); db.firstRun = false;
  db.settings = { ...db.settings, ...prev.settings, prefix: { ...db.settings.prefix, ...prev.settings.prefix } };
  if (prev.settings.phone === '088-000 000') db.settings.phone = '016-480 2332';
  if (!prev.settings.bank) Object.assign(db.settings, { bank: 'Maybank 0000-0000-0000 · KK Pest Control (demo — replace in Settings)' });
  const T = [['Azlan Yusof', 'Team Lead', '0128000101'], ['Jimmy Chong', 'Technician', '0138000102'], ['Farid Ahmad', 'Technician', '0198000103']]
    .map(([name, role, phone], i) => ({ id: uid(), name, role, phone, license: '', color: TECH_COLORS[i], active: true }));
  db.technicians = T;
  const chem = (name, ai, unit, stock, reorder, dilution, pests) => ({ id: uid(), name, ai, unit, stock, reorder, dilution, pests, regNo: '' });
  const C = {
    gel: chem('Cockroach Gel Bait', 'Fipronil 0.05%', 'g', 420, 150, 'Ready to use', ['Cockroach']),
    block: chem('Rodenticide Wax Block', 'Bromadiolone 0.005%', 'pcs', 85, 100, 'Ready to use', ['Rodent']),
    spray: chem('Residual Insecticide EC', 'Cypermethrin 10%', 'ml', 2600, 1000, '10 ml / 1 L water', ['Cockroach', 'Ant', 'Mosquito']),
    termi: chem('Termiticide SC', 'Imidacloprid 5%', 'ml', 1800, 500, '20 ml / 1 L water', ['Termite (Drywood)', 'Termite (Subterranean)']),
    ant: chem('Ant Gel Bait', 'Indoxacarb 0.05%', 'g', 260, 100, 'Ready to use', ['Ant']),
    glue: chem('Rodent Glue Board', '—', 'pcs', 34, 40, '—', ['Rodent', 'Gecko']),
    fog: chem('Fogging Concentrate', 'Deltamethrin 2.5%', 'ml', 1500, 500, '25 ml / 1 L diesel', ['Mosquito', 'Fly']),
  };
  db.chemicals = Object.values(C);
  const cust = (name, type, contact, phone, address, status = 'Active', email = '') => ({ id: uid(), name, type, contact, phone, address, status, email, createdAt: addMonths(today(), -11) + 'T09:00:00.000Z', notes: '' });
  const resort = cust('Seri Pantai Beach Resort', 'Hospitality / Resort', 'Ms. Wong (Facilities)', '0128001001', 'Jalan Pantai, Tanjung Aru, 88100 Kota Kinabalu', 'Active', 'facilities@seripantai.example');
  const resto = cust('Ocean Catch Seafood Restaurant', 'F&B', 'Mr. Lee', '0168001002', 'Lot 12, Jalan Coastal, 88000 Kota Kinabalu');
  const ware = cust('Borneo Logistics Warehouse', 'Industrial / Warehouse', 'Encik Rahman', '0198001003', 'Lot 5, Kawasan Perindustrian Inanam, 88450 Kota Kinabalu');
  const house = cust('Lim Residence', 'Residential', 'Mrs. Lim', '0108001004', 'Taman Luyang Phase 3, 88300 Kota Kinabalu');
  const cafe = cust('Green Leaf Café', 'F&B', 'Ms. Aina', '0118001005', 'Gaya Street, 88000 Kota Kinabalu', 'Prospect');
  resort.notes = 'Check in with security at guard house. Kitchen service after 3pm only.';
  db.customers = [resort, resto, ware, house, cafe];
  const st = (c, prefix, n, type, locs) => { for (let i = 1; i <= n; i++) db.stations.push({ id: uid(), customerId: c.id, code: `${prefix}-${pad(i)}`, type, location: locs[(i - 1) % locs.length], active: true }); };
  st(resort, 'RBS', 12, 'Rodent Bait Station', ['Main kitchen loading bay', 'Refuse chamber', 'Staff canteen', 'Perimeter – car park', 'Perimeter – beach side', 'Laundry', 'Store room', 'Perimeter – lobby']);
  st(resort, 'ILT', 4, 'Insect Light Trap', ['Main kitchen', 'Pastry kitchen', 'Banquet pantry', 'Staff canteen']);
  st(resto, 'RBS', 6, 'Rodent Bait Station', ['Back lane', 'Refuse bin area', 'Dry store', 'Perimeter front']);
  st(resto, 'GB', 4, 'Rodent Glue Board', ['Kitchen under sink', 'Dry store', 'Cashier counter', 'Wash area']);
  st(resto, 'ILT', 2, 'Insect Light Trap', ['Kitchen', 'Dining entrance']);
  st(ware, 'RBS', 10, 'Rodent Bait Station', ['Loading dock A', 'Loading dock B', 'Perimeter – north', 'Perimeter – south', 'Office pantry']);

  const ctr = (c, title, pests, frequency, value, monthsAgo, techId, time) => {
    const start = addMonths(today(), -monthsAgo);
    return { id: uid(), no: nextNo('contract'), customerId: c.id, title, pests, frequency, valuePerVisit: value, startDate: start, endDate: addDays(addMonths(start, 12), -1), time, techId, billing: 'Per visit', status: 'Active', notes: '', createdAt: start };
  };
  const k1 = ctr(resort, 'Integrated pest management — resort-wide', ['Rodent', 'Cockroach', 'Ant', 'Fly', 'Gecko'], 'monthly', 1450, 11, T[0].id, '15:00');
  const k2 = ctr(resto, 'Restaurant pest control programme', ['Rodent', 'Cockroach', 'Fly'], 'fortnightly', 280, 6, T[1].id, '08:30');
  const k3 = ctr(ware, 'Warehouse rodent & crawling insect control', ['Rodent', 'Cockroach', 'Ant'], 'monthly', 520, 8, T[2].id, '10:00');
  db.contracts = [k1, k2, k3];

  const findingsTpl = ['Rodent droppings found near loading bay; bait replenished and entry gap noted.', 'Low cockroach activity in drains. Gel bait applied at harbourage points.', 'No significant activity observed. Routine treatment carried out.', 'Ant trails along kitchen skirting; gel bait applied.', 'Fly activity at refuse area; ILT catch moderate.'];
  const recTpl = ['Seal gap under loading bay door with brush strip.', 'Keep refuse bins closed and clean daily.', 'Remove cardboard stock from floor; store on racks 15 cm off the floor.', 'Repair torn insect screen at back door.', 'Maintain good housekeeping. No further action needed.'];
  const t = today();
  for (const k of db.contracts) {
    const f = FREQ[k.frequency];
    const stations = db.stations.filter(s => s.customerId === k.customerId);
    for (let i = 0; i < 400; i++) {
      const d = f.days ? addDays(k.startDate, f.days * i) : addMonths(k.startDate, f.months * i);
      if (d > k.endDate) break;
      const job = newJob({ customerId: k.customerId, contractId: k.id, date: d, planned: d, time: k.time, techId: k.techId, type: 'Routine Service', pests: [...k.pests] });
      if (d < t) {
        const progress = i / 14; // activity improves over the programme
        const pAct = Math.max(0.06, 0.45 - progress * 0.4);
        job.status = d === addDays(t, -1) && k === k2 ? 'Scheduled' : 'Completed';
        if (job.status === 'Completed') {
          stations.forEach(s => {
            const r = rnd();
            const result = r < pAct ? pick(s.type === 'Insect Light Trap' ? ['Catch'] : ['Bait Eaten (Partial)', 'Bait Eaten (Full)', 'Droppings / Signs']) : r < pAct + 0.04 ? pick(['Damaged', 'Replaced', 'Inaccessible']) : 'No Activity';
            job.stationChecks[s.id] = { result, count: s.type === 'Insect Light Trap' ? Math.round(rnd() * 30 * (1 - progress / 2)) : '', note: result === 'Damaged' ? 'Replaced lid' : '' };
          });
          k.pests.forEach(p => { const r = rnd() * (1.1 - progress * 0.6); job.pestActivity[p] = r > 0.75 ? 'High' : r > 0.5 ? 'Medium' : r > 0.25 ? 'Low' : 'None'; });
          job.chemicals = [{ chemId: C.block.id, qty: Math.round(stations.length * 0.6), area: 'Bait stations' }, { chemId: C.gel.id, qty: 20 + Math.round(rnd() * 30), area: 'Kitchen harbourages' }];
          if (k.pests.includes('Ant')) job.chemicals.push({ chemId: C.ant.id, qty: 10 + Math.round(rnd() * 10), area: 'Skirting & cracks' });
          job.findings = pick(findingsTpl); job.recommendations = pick(recTpl);
          job.areas = 'Kitchen, stores, refuse area, perimeter';
          job.signName = (byId('customers', k.customerId) || {}).contact; job.signRole = 'Customer representative';
          job.completedAt = d + 'T' + (k.time || '10:00') + ':00';
          job.stockDeducted = true;
        }
      }
      db.jobs.push(job);
    }
  }
  db.jobs.push(newJob({ customerId: house.id, date: t, time: '11:00', techId: T[1].id, type: 'Termite Treatment', pests: ['Termite (Drywood)'], instructions: 'Drywood termite frass at master bedroom door frame and kitchen cabinet. Bring foaming kit.' }));
  db.jobs.push(newJob({ customerId: cafe.id, date: addDays(t, 2), time: '16:00', techId: T[0].id, type: 'Inspection / Survey', pests: ['Cockroach', 'Rodent'], instructions: 'Free site survey for quotation. Meet Ms. Aina.' }));
  db.jobs.push(newJob({ customerId: resto.id, date: addDays(t, -3), time: '19:00', techId: T[1].id, type: 'Callback / Complaint', pests: ['Cockroach'], status: 'Completed', findings: 'Cockroach sighting at dishwashing area. German cockroach nymphs in motor housing of dishwasher.', recommendations: 'Degrease dishwasher area nightly. Follow-up in 7 days.', chemicals: [{ chemId: C.gel.id, qty: 25, area: 'Dishwasher housing' }], pestActivity: { Cockroach: 'Medium' }, signName: 'Mr. Lee', completedAt: addDays(t, -3) + 'T20:00:00', stockDeducted: true }));
  db.jobs.sort((a, b) => a.date.localeCompare(b.date));
  db.counters.job = 0;
  db.jobs.forEach(j => { j.no = nextNo('job'); });

  // invoices: one per completed contract job in the last 4 months
  const cutoff = addMonths(t, -4);
  db.jobs.filter(j => j.status === 'Completed' && j.contractId && j.date >= cutoff).forEach(j => {
    const k = byId('contracts', j.contractId);
    const inv = { id: uid(), no: nextNo('invoice'), customerId: j.customerId, date: j.date, dueDate: addDays(j.date, 30), status: 'Unpaid', items: [{ desc: `Routine pest control service — ${k.pests.join(', ')}\nService date ${fmtDate(j.date)} · Ref ${j.no} · Contract ${k.no}`, qty: 1, price: k.valuePerVisit }], discount: 0, taxRate: 0, notes: db.settings.invoiceTerms, ref: j.no, jobId: j.id };
    const age = (parseISO(t) - parseISO(j.date)) / 864e5;
    if (age > 40 || (age > 20 && rnd() > 0.3)) Object.assign(inv, { status: 'Paid', paidDate: addDays(j.date, 10 + Math.round(rnd() * 20)), payMethod: 'Bank Transfer' });
    if (inv.paidDate && inv.paidDate > t) inv.paidDate = t;
    j.invoiceId = inv.id;
    db.invoices.push(inv);
  });
  // older months: summarised paid invoices so revenue chart has history
  db.jobs.filter(j => j.status === 'Completed' && j.contractId && j.date < cutoff).forEach(j => {
    const k = byId('contracts', j.contractId);
    const inv = { id: uid(), no: nextNo('invoice'), customerId: j.customerId, date: j.date, dueDate: addDays(j.date, 30), status: 'Paid', paidDate: addDays(j.date, 14), payMethod: 'Bank Transfer', items: [{ desc: `Routine pest control service · Ref ${j.no}`, qty: 1, price: k.valuePerVisit }], discount: 0, taxRate: 0, notes: '', ref: j.no, jobId: j.id };
    j.invoiceId = inv.id; db.invoices.push(inv);
  });

  db.quotes.push({ id: uid(), no: nextNo('quote'), customerId: cafe.id, date: addDays(t, -5), validUntil: addDays(t, 25), status: 'Sent', title: 'Café pest management programme (12 months)', scope: 'Site survey found cockroach activity at bar counter and rodent entry gaps at the back door. Proposed: monthly general pest control with 6 rodent bait stations and 1 insect light trap.', items: [{ ...SERVICE_PRESETS[2], price: 160 }, { ...SERVICE_PRESETS[4], qty: 6 }, { ...SERVICE_PRESETS[5] }], discount: 100, taxRate: 0, terms: db.settings.quoteTerms });
  db.quotes.push({ id: uid(), no: nextNo('quote'), customerId: house.id, date: t, validUntil: addDays(t, 30), status: 'Draft', title: 'Drywood termite treatment', scope: 'Localised drywood termite infestation at bedroom door frame and kitchen cabinet.', items: [{ ...SERVICE_PRESETS[6] }], discount: 0, taxRate: 0, terms: db.settings.quoteTerms });
  db.quotes.push({ id: uid(), no: nextNo('quote'), customerId: ware.id, date: addMonths(t, -8), validUntil: addMonths(t, -7), status: 'Accepted', title: 'Warehouse rodent control', scope: '', items: [{ desc: 'Monthly rodent & crawling insect control', qty: 12, price: 520 }], discount: 0, taxRate: 0, terms: db.settings.quoteTerms });

  const result = db; db = prev; return result;
}

/* ============================================================
 * Boot
 * ============================================================ */
const syncFromURL = () => { const p = pathOf(location.hash); if (p !== curPath) { curPath = p; route(); } };
window.addEventListener('hashchange', syncFromURL);
window.addEventListener('popstate', syncFromURL);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); go(a.getAttribute('href'));
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#modal').hidden) closeModal(); else if ($('#print').classList.contains('show')) A.closePrint();
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
// Started by cloud.js once it knows whether a cloud database is configured
function bootApp() {
  renderNav();
  route();
}
