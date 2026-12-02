/* KK PestOps — location field.
 * Staff search for a place or address and pick it from suggestions, paste a Google Maps link,
 * or use their current position. The map coordinates are stored behind the scenes. */
'use strict';

const PLACE_BIAS = (window.KKPC && window.KKPC.MAP_CENTER) || [5.9804, 116.0735]; // suggestions near Kota Kinabalu first

// "5.95, 116.04", Google Maps links (…/@5.95,116.04,17z · ?q=5.95,116.04 · !3d5.95!4d116.04) and WhatsApp location links
function coordsFromText(t) {
  const s = String(t || '');
  const pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /[?&](?:q|query|ll|destination|center)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/];
  for (const p of pats) {
    const m = s.match(p);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat: lat.toFixed(6), lng: lng.toFixed(6) };
    }
  }
  return null;
}
async function searchPlaces(q) {
  try {
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en&lat=${PLACE_BIAS[0]}&lon=${PLACE_BIAS[1]}`);
    const j = await r.json();
    const out = (j.features || []).map(f => {
      const p = f.properties || {};
      const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ');
      const detail = [p.name && p.street ? [p.housenumber, p.street].filter(Boolean).join(' ') : '', p.district || p.locality, p.city || p.county, p.postcode, p.state, p.country].filter(Boolean);
      return { name: name || detail.shift() || 'Location', detail: [...new Set(detail)].join(', '), lat: f.geometry.coordinates[1].toFixed(6), lng: f.geometry.coordinates[0].toFixed(6) };
    });
    if (out.length) return out;
  } catch { /* fall back below */ }
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=my&q=${encodeURIComponent(q)}`);
  return (await r.json()).map(x => { const parts = x.display_name.split(', '); return { name: parts[0], detail: parts.slice(1).join(', '), lat: (+x.lat).toFixed(6), lng: (+x.lon).toFixed(6) }; });
}
async function placeNameFor(lat, lng) {
  try {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lng}`)).json();
    return (r.display_name || '').split(', ').slice(0, 4).join(', ');
  } catch { return ''; }
}

function placeFieldHTML(f, v) {
  v = v || {};
  return `<div class="place" data-place="${f.name}">
    <div class="place-search"><input class="place-q" placeholder="${esc(f.placeholder || 'Search a place or address, or paste a Google Maps link')}" autocomplete="off" enterkeyhint="search"><div class="place-results" hidden></div></div>
    <input type="hidden" name="${f.name}_lat" value="${esc(v.lat || '')}"><input type="hidden" name="${f.name}_lng" value="${esc(v.lng || '')}"><input type="hidden" name="${f.name}_label" value="${esc(v.label || '')}">
    <div class="place-status"></div>
    <button type="button" class="btn btn-sm place-here">${icon('pin')}Use my current location</button></div>`;
}
function readPlace(form, name) {
  const g = k => form.elements.namedItem(`${name}_${k}`).value;
  return { lat: g('lat'), lng: g('lng'), label: g('label') };
}
function initPlaceFields(root = document) {
  $$('[data-place]', root).forEach(el => {
    const q = $('.place-q', el), list = $('.place-results', el), status = $('.place-status', el);
    const hid = k => el.querySelector(`[name$="_${k}"]`);
    let timer = null, seq = 0, results = [];
    const show = () => {
      const lat = hid('lat').value, lng = hid('lng').value, label = hid('label').value;
      status.innerHTML = lat && lng
        ? `<span class="place-set">📍 ${esc(label || 'Location set')}</span> <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener">View</a> · <a href="#" class="place-clear">Remove</a>`
        : '<span class="muted">No map location yet. Without one, the live map cannot tell when a technician is at this customer.</span>';
      $('.place-clear', status)?.addEventListener('click', e => { e.preventDefault(); set({ lat: '', lng: '', label: '' }); });
    };
    const set = (p, fillAddress) => {
      hid('lat').value = p.lat; hid('lng').value = p.lng; hid('label').value = p.label || '';
      list.hidden = true; q.value = '';
      // Fill an empty address box with the chosen place, so staff do not have to type it twice
      const addr = el.closest('form')?.elements.namedItem('address');
      if (fillAddress && addr && !addr.value.trim()) addr.value = fillAddress;
      show();
    };
    const pick = i => { const r = results[i]; if (r) set({ lat: r.lat, lng: r.lng, label: [r.name, r.detail].filter(Boolean).join(', ') }, [r.name, r.detail].filter(Boolean).join(', ')); };
    const render = (msg) => {
      list.hidden = false;
      list.innerHTML = msg ? `<div class="place-msg">${esc(msg)}</div>` : results.map((r, i) => `<button type="button" class="place-opt" data-i="${i}"><b>${esc(r.name)}</b><span>${esc(r.detail)}</span></button>`).join('');
      $$('.place-opt', list).forEach(b => b.addEventListener('mousedown', e => { e.preventDefault(); pick(+b.dataset.i); }));
    };
    q.addEventListener('input', () => {
      clearTimeout(timer);
      const text = q.value.trim();
      const c = coordsFromText(text);
      if (c) {
        set({ ...c, label: 'Pinned location' });
        placeNameFor(c.lat, c.lng).then(n => { if (n && hid('lat').value === c.lat) { hid('label').value = n; show(); } });
        return;
      }
      if (/maps\.app\.goo\.gl|goo\.gl\/maps/.test(text)) return render('Short links cannot be read. Open the link in your browser, then copy the full address from the address bar and paste it here.');
      if (text.length < 3) { list.hidden = true; return; }
      timer = setTimeout(async () => {
        const my = ++seq;
        render('Searching…');
        let failed = false;
        try { results = await searchPlaces(text); } catch { results = []; failed = true; }
        if (my !== seq) return;
        if (results.length) render();
        else render(failed ? 'Search is not reachable right now. Paste a Google Maps link instead, or use your current location.' : 'No places found. Try a shorter name, the street, or paste a Google Maps link.');
      }, 450);
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (results.length && !list.hidden) pick(0); } if (e.key === 'Escape') list.hidden = true; });
    q.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
    $('.place-here', el).addEventListener('click', () => {
      if (!navigator.geolocation) return toast('This device cannot share its location.', 'error');
      toast('Getting your location…');
      navigator.geolocation.getCurrentPosition(async p => {
        const lat = p.coords.latitude.toFixed(6), lng = p.coords.longitude.toFixed(6);
        set({ lat, lng, label: 'Current location' });
        const n = await placeNameFor(lat, lng);
        if (n && hid('lat').value === lat) { hid('label').value = n; show(); }
      }, () => toast('Location blocked. Allow location access in your browser settings, or search instead.', 'error'), { enableHighAccuracy: true, timeout: 15000 });
    });
    show();
  });
}

// Quick action on the customer page: find the map location from the address already typed
A.geocodeCustomer = async id => {
  const c = byId('customers', id);
  toast('Searching for the address…');
  try {
    const r = (await searchPlaces(c.address))[0];
    if (!r) return toast('Address not found. Open Edit and search for the place name instead.', 'error');
    Object.assign(c, { lat: r.lat, lng: r.lng, placeName: [r.name, r.detail].filter(Boolean).join(', ') });
    save(); toast('Map location set: ' + r.name); rerender();
  } catch { toast('Search is not available right now. Open Edit and paste a Google Maps link instead.', 'error'); }
};
