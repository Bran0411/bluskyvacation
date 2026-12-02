/* KK PestOps — quotations.
 * The admin types the details; the system lays them out as the company quotation
 * (letterhead, priced items, total in words, scope, terms, payment details, acceptance,
 * and an optional page of captioned site photos). */
'use strict';

/* ---------- Ready-made starting points (prices are typed per job) ---------- */
const STANDARD_TERMS = [
  'Payment: 50% deposit upon acceptance of this quotation; balance 50% upon completion of works.',
  'Pricing: Prices are in Ringgit Malaysia and cover the materials and labour stated above.',
  'Variations: Any additional work outside the scope above will be quoted separately and agreed in writing before work begins.',
  'Site access: The client is to provide access to the work areas and a safe working zone during the works.',
  'Validity: This quotation is valid for {days} days from the date of issue.',
];
const QUOTE_TEMPLATES = [
  {
    name: 'Bird netting',
    subject: 'Supply and installation of bird netting',
    toLines: 'Project: \nBird netting works',
    items: [
      { title: 'Openings', desc: 'Supply and install bird netting to seal the openings, per opening.', qty: 1, price: 0 },
      { title: 'Central opening', desc: 'Supply and install bird netting to seal the central opening of the building.', qty: 1, price: 0 },
    ],
    scope: [
      'Inspect the openings and take final measurements on site before installation.',
      'Supply and install bird netting over the openings listed above.',
      'Secure the netting firmly to the structure so that no gaps remain for birds to enter or roost.',
      'Work at height will be carried out using suitable access equipment (scaffold or rope access) by trained personnel.',
      'Remove installation waste and leave the work area clean on completion.',
    ],
    terms: [
      'Payment: 50% deposit upon acceptance of this quotation; balance 50% upon completion of works.',
      'Lead time: Upon confirmation and deposit payment, work will be carried out after 2 working weeks to allow for the materials to arrive.',
      'Warranty: 12 months on workmanship and installation of the netting, covering gaps, loosening or detachment under normal conditions. Damage from third parties, storms or alterations by others is excluded.',
      'Pricing: Prices are in Ringgit Malaysia and cover the supply of materials and installation labour as stated above.',
      'Variations: Any additional openings or work outside the scope above will be quoted separately and agreed in writing before work begins.',
      'Site access: The client is to provide access to the work areas and a safe working zone during installation.',
      'Validity: This quotation is valid for {days} days from the date of issue.',
    ],
    photosTitle: 'Site Photos and Proposed Netting',
    photosNote: 'The netting illustration is indicative only, to show the intended appearance. Final netting type, colour and fixing details are confirmed on site before installation.',
  },
  {
    name: 'Drywood termite treatment',
    subject: 'Drywood termite treatment',
    toLines: 'Premises: \nDrywood termite treatment',
    items: [{ title: 'Drywood termite treatment', desc: 'Localised treatment of infested timber (drilling, injection and foaming) at the affected areas identified during inspection.', qty: 1, price: 0 }],
    scope: [
      'Inspect the premises to confirm the extent of drywood termite activity before treatment.',
      'Drill and inject termiticide into infested door frames, cabinets and timber structures.',
      'Apply foam treatment into galleries and voids that cannot be reached by injection.',
      'Seal treatment holes and leave the work area clean on completion.',
      'Advise on timber that is too badly damaged and should be replaced.',
    ],
    terms: ['Payment: Full payment upon completion of works.', 'Warranty: 6 months against re-infestation at the treated areas. Untreated areas and new timber brought in after treatment are excluded.', ...STANDARD_TERMS.slice(1)],
    photosTitle: 'Site Photos', photosNote: '',
  },
  {
    name: 'Termite baiting system',
    subject: 'Subterranean termite baiting system',
    toLines: 'Premises: \nTermite baiting system',
    items: [
      { title: 'Installation of in-ground bait stations', desc: 'Supply and install in-ground termite bait stations around the building perimeter.', qty: 1, price: 0 },
      { title: 'Monitoring and bait replenishment', desc: 'Inspection of all stations and bait replenishment until colony elimination, per visit.', qty: 1, price: 0 },
    ],
    scope: [
      'Inspect the premises and map termite activity and entry points.',
      'Install in-ground bait stations around the building perimeter and above-ground stations at active areas.',
      'Monitor all stations and replenish bait until colony elimination.',
      'Provide a written report after each monitoring visit.',
    ],
    terms: ['Payment: 50% upon installation; balance 50% upon colony elimination.', 'Warranty: 12 months monitoring after colony elimination.', ...STANDARD_TERMS.slice(1)],
    photosTitle: 'Site Photos', photosNote: '',
  },
  {
    name: 'Soil treatment (pre-construction)',
    subject: 'Construction chemical soil treatment (pre-construction anti-termite)',
    toLines: 'Project: \nAnti-termite soil treatment',
    items: [{ title: 'Soil treatment', desc: 'Chemical soil treatment of the building footprint before slab casting, per m².', qty: 1, price: 0 }],
    scope: [
      'Treat the soil within the building footprint with registered termiticide at the recommended rate.',
      'Treatment is carried out after levelling and compaction, and before the vapour barrier and slab casting.',
      'Coordinate treatment dates with the main contractor.',
      'Issue a treatment certificate on completion.',
    ],
    terms: ['Payment: Full payment within 30 days of completion.', 'Warranty: 5 years against subterranean termite entry through the treated soil barrier, provided the barrier is not disturbed.', ...STANDARD_TERMS.slice(1)],
    photosTitle: 'Site Photos', photosNote: '',
  },
  {
    name: 'General pest control contract',
    subject: 'Integrated pest management programme (12 months)',
    toLines: 'Premises: \nMonthly pest control service',
    items: [{ title: 'Monthly pest control service', desc: 'Treatment for cockroaches, ants and crawling insects (spraying and gel baiting), per monthly visit.', qty: 12, price: 0 }],
    scope: [
      'Monthly service visit by licensed technicians.',
      'Treatment of kitchens, stores, drains, refuse areas and the perimeter.',
      'A digital service report with findings and recommendations after every visit.',
      'Free callback service between scheduled visits during the contract period.',
    ],
    terms: ['Payment: Monthly, within 30 days of each invoice.', 'Contract period: 12 months from the first service date.', 'Chemicals: Only pesticides registered with the Pesticides Board Malaysia are used.', ...STANDARD_TERMS.slice(1)],
    photosTitle: 'Site Photos', photosNote: '',
  },
  {
    name: 'Rodent control programme',
    subject: 'Rodent control programme (12 months)',
    toLines: 'Premises: \nRodent control programme',
    items: [
      { title: 'Supply of tamper-resistant bait stations', desc: 'Supply and install lockable rodent bait stations at the locations agreed on site.', qty: 1, price: 0 },
      { title: 'Monthly rodent control service', desc: 'Inspection of all stations, bait replenishment and catch removal, per monthly visit.', qty: 12, price: 0 },
    ],
    scope: [
      'Inspect the premises and identify rodent activity and entry points.',
      'Install numbered bait stations and keep a station map.',
      'Monthly inspection of every station with results recorded in the service report.',
      'Recommend proofing of entry points and housekeeping improvements.',
    ],
    terms: ['Payment: Bait stations on installation; monthly service within 30 days of each invoice.', 'Contract period: 12 months from the first service date.', ...STANDARD_TERMS.slice(1)],
    photosTitle: 'Site Photos', photosNote: '',
  },
];

/* ---------- Numbers in words: "Twenty-Seven Thousand Three Hundred and Fifty" ---------- */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function words99(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''); }
function words999(n) {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? ONES[h] + ' Hundred' : '', h && r ? 'and' : '', r ? words99(r) : ''].filter(Boolean).join(' ');
}
function numberWords(n) {
  if (!n) return 'Zero';
  const parts = [];
  for (const [v, name] of [[1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']]) if (n >= v) { parts.push(words999(Math.floor(n / v)) + ' ' + name); n %= v; }
  if (n) parts.push((parts.length && n < 100 ? 'and ' : '') + words999(n));
  return parts.join(' ');
}
function ringgitWords(amount) {
  const cents = Math.round((Number(amount) || 0) * 100), rm = Math.floor(cents / 100), sen = cents % 100;
  return `Ringgit Malaysia: ${numberWords(rm)}${sen ? ` and ${numberWords(sen)} Sen` : ''} only.`;
}

/* ---------- Helpers ---------- */
const amt = n => (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const longDate = s => (s ? parseISO(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const quoteDays = q => Number(q.validDays) || Number(db.settings.quoteValidDays) || 30;
function nextQuoteRef(date) {
  const base = `${db.settings.prefix.quote || 'KKPC-QT'}-${String(date).replace(/-/g, '')}-`;
  const used = db.quotes.map(q => q.no).filter(n => String(n).startsWith(base)).map(n => Number(String(n).slice(base.length)) || 0);
  return base + pad((used.length ? Math.max(...used) : 0) + 1);
}
function stampLabelFor(c) {
  if (!c) return 'Signature & company stamp:';
  if (c.type === 'Education') return 'Signature & school stamp:';
  if (c.type === 'Residential') return 'Signature:';
  return 'Signature & company stamp:';
}
const quoteClosing = (q, c) => q.closing || `Thank you for the opportunity to quote. We look forward to working with ${c?.billingName || c?.name || 'you'}.`;
const photoSrc = p => p.src || (p.path && CLOUD.photoUrls[p.path]) || '';
function bankLines() {
  const s = db.settings;
  const out = [s.bankName && `Bank: ${s.bankName}`, s.bankAccount && `Account No.: ${s.bankAccount}`, s.bankAccountName && `Account Name: ${s.bankAccountName}`].filter(Boolean);
  return out.length ? out : (s.bank ? [s.bank] : []);
}
const bankLine = () => bankLines().join(' · ');

/* ---------- Editor ---------- */
VIEWS.quote = id => {
  const q = byId('quotes', id);
  if (!q) return { title: 'Quotation not found', nav: 'quotes', body: empty('This quotation no longer exists.') };
  const c = byId('customers', q.customerId) || {};
  const locked = q.status === 'Accepted' || q.status === 'Rejected', dis = locked ? 'disabled' : '';
  const t = docTotals(q.items, q.discount, q.taxRate);
  const set = (k, extra = '') => `onchange="A.docSet('quotes','${q.id}','${k}',this.value)${extra}"`;
  const actions = [btn('Preview / PDF', `A.printQuote('${q.id}')`, 'btn-primary', 'print')];
  if (c.phone) actions.push(linkBtn('WhatsApp', waLink(c.phone, `Hi ${c.contact || c.name}, please find our quotation ${q.no} for ${q.title || 'pest control services'} totalling ${money(t.total)}. Let us know if you have any questions. — ${db.settings.company}`), '', 'wa', true));
  if (q.status === 'Draft') actions.push(btn('Mark sent', `A.quoteStatus('${q.id}','Sent')`));
  if (['Draft', 'Sent'].includes(q.status)) actions.push(btn('Won', `A.quoteWon('${q.id}')`, 'btn-ok', 'check'), btn('Lost', `A.quoteStatus('${q.id}','Rejected')`, 'btn-danger'));
  if (locked) actions.push(btn('Reopen', `A.quoteStatus('${q.id}','Sent')`, 'btn-ghost'));
  afterRender.push(() => loadQuotePhotoUrls(q));
  const photos = q.photos || [];
  return {
    title: `Quotation ${q.no}`,
    nav: 'quotes',
    actions: actions.join(''),
    body: `${locked ? '' : `<div class="card qt-start"><b>Start from a template</b><span class="muted small">Fills in the subject, items, scope and terms. You then type the customer details and prices.</span>
      <select id="qtTemplate" style="width:auto"><option value="">Choose…</option>${QUOTE_TEMPLATES.map((x, i) => `<option value="${i}">${esc(x.name)}</option>`).join('')}</select>${btn('Apply', `A.quoteTemplate('${q.id}', $('#qtTemplate').value)`, 'btn-sm')}</div>`}
    <div class="grid g2">
      <div class="card"><h3>Quotation to</h3><div class="form-grid">
        <div class="field full"><label>Customer</label><select ${dis} onchange="A.quoteCustomer('${q.id}',this.value)">${db.customers.map(x => `<option value="${x.id}" ${x.id === q.customerId ? 'selected' : ''}>${esc(x.billingName || x.name)}</option>`).join('')}</select></div>
        <div class="field full"><label>Lines under the customer name</label><textarea rows="3" ${dis} placeholder="Project: Tree Cube building&#10;Bird netting works" ${set('toLines')}>${esc(q.toLines || '')}</textarea><small>One line each, e.g. the project or premises and the type of work.</small></div>
      </div></div>
      <div class="card"><h3>Details ${badge(q.status)}</h3><div class="form-grid">
        <div class="field"><label>Date</label><input type="date" ${dis} value="${esc(q.date)}" onchange="A.quoteDate('${q.id}',this.value)"></div>
        <div class="field"><label>Valid for (days)</label><input type="number" min="1" ${dis} value="${quoteDays(q)}" onchange="A.quoteDays('${q.id}',this.value)"></div>
        <div class="field full"><label>Reference</label><input ${dis} value="${esc(q.no)}" ${set('no', ';rerender()')}></div>
      </div></div>
    </div>
    <div class="card"><div class="field"><label>Subject</label><input ${dis} value="${esc(q.title || '')}" placeholder="e.g. Supply and installation of bird netting, Tree Cube building" ${set('title')}></div></div>
    <div class="card card-flush"><h3>Items</h3>${itemsEditor('quotes', q, locked)}<div class="muted small" style="padding:0 18px 14px">${esc(ringgitWords(t.total))}</div></div>
    <div class="grid g2">
      <div class="card"><h3>Scope of work</h3><textarea rows="8" ${dis} placeholder="One point per line" ${set('scope')}>${esc(q.scope || '')}</textarea><small class="muted">One point per line; each becomes a bullet.</small></div>
      <div class="card"><h3>Terms and conditions</h3><textarea rows="8" ${dis} placeholder="Payment: 50% deposit upon acceptance…" ${set('terms')}>${esc(q.terms || '')}</textarea><small class="muted">One term per line. Text before a colon is printed in bold. {days} becomes the validity period.</small></div>
    </div>
    <div class="card"><h3>Site photos <span class="muted small" style="font-weight:500">printed on a separate page${photos.length ? '' : ' (optional)'}</span></h3>
      <div class="form-grid">
        <div class="field"><label>Page title</label><input ${dis} value="${esc(q.photosTitle || 'Site Photos')}" ${set('photosTitle')}></div>
        <div class="field"><label>Subtitle</label><input ${dis} value="${esc(q.photosSubtitle || '')}" placeholder="e.g. Tree Cube building, Sabah Tshung Tsin Secondary School" ${set('photosSubtitle')}></div>
      </div>
      <div class="qt-photos">${photos.map((p, i) => `<div class="qt-photo"><div class="qt-img">${photoSrc(p) ? `<img src="${esc(photoSrc(p))}" alt="">` : '<span class="muted small">Loading…</span>'}</div>
        <input ${dis} placeholder="Title (e.g. Current condition)" value="${esc(p.title || '')}" onchange="A.quotePhoto('${q.id}',${i},'title',this.value)">
        <input ${dis} placeholder="Caption" value="${esc(p.caption || '')}" onchange="A.quotePhoto('${q.id}',${i},'caption',this.value)">
        ${locked ? '' : `<div class="qt-photo-tools"><label class="check"><input type="checkbox" ${p.wide ? 'checked' : ''} onchange="A.quotePhoto('${q.id}',${i},'wide',this.checked)"> Full width</label><span class="sp"></span>
          <button class="icon-btn" title="Move earlier" onclick="A.quotePhotoMove('${q.id}',${i},-1)">${icon('left')}</button><button class="icon-btn" title="Move later" onclick="A.quotePhotoMove('${q.id}',${i},1)">${icon('right')}</button><button class="icon-btn" title="Remove" onclick="A.quotePhotoDel('${q.id}',${i})">${icon('trash')}</button></div>`}</div>`).join('')}
        ${locked ? '' : `<label class="qt-add">${icon('camera')}<span>Add photos</span><input type="file" accept="image/*" multiple hidden onchange="A.quotePhotosAdd('${q.id}',this)"></label>`}</div>
      <div class="field" style="margin-top:12px"><label>Note under the photos</label><textarea rows="2" ${dis} placeholder="e.g. The netting illustration is indicative only…" ${set('photosNote')}>${esc(q.photosNote || '')}</textarea></div></div>
    <div class="card"><h3>Acceptance and closing</h3><div class="form-grid">
      <div class="field"><label>Signature line</label><input ${dis} value="${esc(q.stampLabel || stampLabelFor(c))}" ${set('stampLabel')}></div>
      <div class="field"><label>Closing line</label><input ${dis} value="${esc(quoteClosing(q, c))}" ${set('closing')}></div>
    </div></div>
    ${q.status === 'Accepted' ? `<div class="card"><h3>Next steps</h3><p class="muted small" style="margin-top:0">Turn this won quotation into a service contract (auto-schedules visits) or bill it directly.</p>${btn('Create contract', `A.contractFromQuote('${q.id}')`, 'btn-primary', 'contract')} ${btn('Create invoice', `A.invoiceFromQuote('${q.id}')`, '', 'invoice')}</div>` : ''}
    ${!locked ? `<div style="text-align:right">${btn('Delete quotation', `A.docDelete('quotes','${q.id}')`, 'btn-danger btn-ghost', 'trash')}</div>` : ''}`,
  };
};
async function loadQuotePhotoUrls(q) {
  if (!CLOUD.on) return;
  const need = (q.photos || []).filter(p => p.path && !CLOUD.photoUrls[p.path]).map(p => p.path);
  if (!need.length) return;
  const { data } = await CLOUD.sb.storage.from('job-photos').createSignedUrls(need, 3600);
  (data || []).forEach(x => { CLOUD.photoUrls[x.path] = x.signedUrl; });
  if (curPath === 'quote/' + q.id) rerender();
}

/* ---------- The printed quotation ---------- */
function quoteHTML(q) {
  const s = db.settings, c = byId('customers', q.customerId) || {};
  const t = docTotals(q.items, q.discount, q.taxRate), days = quoteDays(q);
  const addr = lines(s.address);
  const foot = `${esc(s.company)}${s.addressShort || addr.length ? ' | ' + esc(s.addressShort || addr.join(', ')) : ''}`;
  const bullets = list => `<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const term = x => { const m = x.replace(/\{days\}/g, days).match(/^([^:]{1,40}):\s*(.*)$/); return m ? `<b>${esc(m[1])}:</b> ${esc(m[2])}` : esc(x.replace(/\{days\}/g, days)); };
  const extra = [t.discount ? ['Subtotal', t.subtotal] : null, t.discount ? ['Discount', -t.discount] : null, t.tax ? [`${s.taxLabel} ${num(q.taxRate)}%`, t.tax] : null].filter(Boolean);
  const photos = q.photos || [];
  const page1 = `<div class="qdoc">
    <div class="q-head"><div><div class="q-co">${esc(String(s.company).toUpperCase())}</div>${s.docTagline ? `<div class="q-tag">${esc(s.docTagline)}</div>` : ''}
      <div class="q-addr">${addr.map(esc).join('<br>')}${s.phone || s.email ? `<br>${[s.phone && 'Tel: ' + s.phone, s.email].filter(Boolean).map(esc).join(' | ')}` : ''}${s.regNo ? `<br>Reg. No. ${esc(s.regNo)}` : ''}${s.licenseNo ? ` · Licence ${esc(s.licenseNo)}` : ''}</div></div>
      <div class="q-title">QUOTATION</div></div>
    <div class="q-meta"><div><div class="q-label">Quotation To</div><div class="q-to"><b>${esc(c.billingName || c.name || '')}</b>${lines(q.toLines).map(l => `<div>${esc(l)}</div>`).join('')}</div></div>
      <div><div class="q-label">Details</div><table class="q-details"><tr><td>Date</td><td>${esc(longDate(q.date))}</td></tr><tr><td>Reference</td><td>${esc(q.no)}</td></tr><tr><td>Validity</td><td>${days} days from date of issue</td></tr></table></div></div>
    ${q.title ? `<div class="q-subject">Subject: ${esc(q.title)}</div>` : ''}
    <table class="q-items"><thead><tr><th style="width:44px">No.</th><th>Description</th><th class="r" style="width:60px">Qty</th><th class="r" style="width:120px">Unit Price (${esc(CFG.CURRENCY || 'RM')})</th><th class="r" style="width:120px">Amount (${esc(CFG.CURRENCY || 'RM')})</th></tr></thead><tbody>
      ${q.items.map((it, i) => `<tr><td>${i + 1}</td><td>${it.title ? `<b>${esc(it.title)}</b><br>` : ''}<span class="q-desc">${esc(it.desc || '').replace(/\n/g, '<br>')}</span></td><td class="r">${num(it.qty)}</td><td class="r">${amt(it.price)}</td><td class="r">${amt(it.qty * it.price)}</td></tr>`).join('')}
      ${extra.map(([l, v]) => `<tr class="q-sub"><td></td><td>${esc(l)}</td><td></td><td></td><td class="r">${v < 0 ? '- ' + amt(-v) : amt(v)}</td></tr>`).join('')}
      <tr class="q-total"><td></td><td>TOTAL (${esc(CFG.CURRENCY || 'RM')})</td><td></td><td></td><td class="r">${amt(t.total)}</td></tr></tbody></table>
    <div class="q-words">${esc(ringgitWords(t.total))}</div>
    ${lines(q.scope).length ? `<h3>Scope of Work</h3>${bullets(lines(q.scope).map(esc))}` : ''}
    ${lines(q.terms).length ? `<h3>Terms and Conditions</h3>${bullets(lines(q.terms).map(term))}` : ''}
    <div class="q-bottom"><div>${bankLines().length ? `<h3>Payment Details</h3><div class="q-bank">${bankLines().map(esc).join('<br>')}</div>` : ''}</div>
      <div><div class="q-acc-title">Acceptance</div><div class="q-acc"><span>Name / Position:</span><i></i></div><div class="q-acc"><span>${esc(q.stampLabel || stampLabelFor(c))}</span><i></i></div><div class="q-acc"><span>Date:</span><i></i></div></div></div>
    <p class="q-thanks">${esc(quoteClosing(q, c))}</p><p class="q-sign">${esc(s.company)}</p>
    <div class="q-foot">${foot}</div></div>`;
  if (!photos.length) return page1;
  // Photos: "full width" ones get their own row, the rest sit three to a row
  const rows = [];
  let row = [];
  photos.forEach(p => { if (p.wide) { if (row.length) rows.push(row); rows.push([p]); row = []; } else { row.push(p); if (row.length === 3) { rows.push(row); row = []; } } });
  if (row.length) rows.push(row);
  const fig = p => `<figure><img src="${esc(photoSrc(p))}" alt=""><figcaption>${p.wide ? `<b>${esc(p.title || '')}</b> ${esc(p.caption || '')}` : `${p.title ? `<b>${esc(p.title)}</b><br>` : ''}${esc(p.caption || '')}`}</figcaption></figure>`;
  const page2 = `<div class="qdoc q-photos-page"><h2>${esc(q.photosTitle || 'Site Photos')}</h2>${q.photosSubtitle ? `<div class="q-psub">${esc(q.photosSubtitle)}</div>` : ''}
    ${rows.map(r => `<div class="q-prow ${r[0].wide ? 'wide' : 'n' + r.length}">${r.map(fig).join('')}</div>`).join('')}
    ${q.photosNote ? `<p class="q-pnote">${esc(q.photosNote)}</p>` : ''}<div class="q-foot">${foot}</div></div>`;
  return page1 + page2;
}

/* ---------- Actions ---------- */
Object.assign(A, {
  newQuote(customerId) {
    if (!db.customers.length) { toast('Add the customer or prospect first', 'error'); A.customerForm(); return; }
    const c = byId('customers', customerId) || db.customers[0], d = today();
    const q = { id: uid(), no: nextQuoteRef(d), customerId: c.id, date: d, validDays: Number(db.settings.quoteValidDays) || 30, status: 'Draft', title: '', toLines: '', scope: '', items: [{ title: '', desc: '', qty: 1, price: 0 }], discount: 0, taxRate: Number(db.settings.taxRate) || 0, terms: db.settings.quoteTerms, photos: [], photosTitle: 'Site Photos', photosSubtitle: '', photosNote: '' };
    q.validUntil = addDays(d, q.validDays);
    db.quotes.push(q); save(); go('#/quote/' + q.id);
  },
  quoteTemplate(id, idx) {
    if (idx === '') return toast('Choose a template first', 'error');
    const q = byId('quotes', id), tpl = QUOTE_TEMPLATES[idx];
    const apply = () => {
      Object.assign(q, { title: tpl.subject, toLines: tpl.toLines, items: tpl.items.map(x => ({ ...x })), scope: tpl.scope.join('\n'), terms: tpl.terms.join('\n'), photosTitle: tpl.photosTitle, photosNote: tpl.photosNote });
      save(); toast(`"${tpl.name}" applied. Now type the customer lines and prices.`); rerender();
    };
    const hasContent = q.title || q.scope || q.items.some(i => i.title || i.desc || i.price);
    if (hasContent) confirmBox('Replace the subject, items, scope and terms with this template?', apply, 'Replace'); else apply();
  },
  quoteCustomer(id, cid) {
    const q = byId('quotes', id), old = byId('customers', q.customerId);
    // Keep a custom signature line, but follow the customer type when it was the automatic one
    if (!q.stampLabel || q.stampLabel === stampLabelFor(old)) q.stampLabel = '';
    if (q.closing === quoteClosing({}, old)) q.closing = '';
    q.customerId = cid; save(); rerender();
  },
  quoteDate(id, d) {
    const q = byId('quotes', id);
    q.date = d; q.validUntil = addDays(d, quoteDays(q));
    if (q.status === 'Draft' && /-\d{8}-\d+$/.test(q.no) && !q.no.includes(d.replace(/-/g, ''))) { q.no = ''; q.no = nextQuoteRef(d); }
    save(); rerender();
  },
  quoteDays(id, v) { const q = byId('quotes', id); q.validDays = Math.max(1, Number(v) || 30); q.validUntil = addDays(q.date, q.validDays); save(); },
  quotePhoto(id, i, k, v) { byId('quotes', id).photos[i][k] = v; save(); },
  quotePhotoMove(id, i, d) { const p = byId('quotes', id).photos, j = i + d; if (j < 0 || j >= p.length) return; [p[i], p[j]] = [p[j], p[i]]; save(); rerender(); },
  quotePhotoDel(id, i) { byId('quotes', id).photos.splice(i, 1); save(); rerender(); },
  async quotePhotosAdd(id, input) {
    const q = byId('quotes', id); q.photos = q.photos || [];
    for (const f of input.files) {
      try {
        const src = await compressImage(f, 1600, 0.8);
        if (CLOUD.on) {
          const path = `quotes/${id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
          const up = await CLOUD.sb.storage.from('job-photos').upload(path, await (await fetch(src)).blob(), { contentType: 'image/jpeg' });
          if (up.error) throw up.error;
          CLOUD.photoUrls[path] = src;
          q.photos.push({ path, title: '', caption: '', wide: false });
        } else q.photos.push({ src, title: '', caption: '', wide: false });
      } catch (e) { toast('Could not add photo: ' + (e.message || e), 'error'); }
    }
    save(); rerender();
  },
  async printQuote(id) {
    const q = byId('quotes', id);
    await loadQuotePhotoUrls(q);
    printHTML(quoteHTML(q), { pageFooter: true });
  },
});
