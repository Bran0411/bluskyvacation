/* ───────── Face clock-in / clock-out (runs on the phone, uses face-api.js) ─────────
   Flow: enrol once (consent → liveness → 3 samples → office approves) → every clock-in/out:
   liveness challenge (blink or turn head) → selfie + face match + GPS → saved to `attendance`. */

const faceStyle = document.createElement("style");
faceStyle.textContent = `
#faceov{position:fixed;inset:0;z-index:40;background:#0b1f3a;color:#fff;display:grid;place-items:center;padding:16px;text-align:center}
.fbox{width:100%;max-width:380px}.fvid{position:relative;width:260px;height:260px;margin:0 auto 18px;border-radius:50%;overflow:hidden;background:#13335c}
.fvid video{width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.fring{position:absolute;inset:0;border-radius:50%;border:6px solid #ffffff55;transition:border-color .25s}.fring.ok{border-color:#22c55e}.fring.go{border-color:#ff8a1f}.fring.bad{border-color:#ef4444}
.fscan{position:absolute;left:0;right:0;height:4px;background:linear-gradient(90deg,transparent,#7dd3fc,transparent);animation:scan 1.6s ease-in-out infinite}
@keyframes scan{0%{top:6%}50%{top:92%}100%{top:6%}}
.fmsg{font-size:22px;font-weight:800;min-height:56px}.fsub{opacity:.75;font-size:14px;min-height:40px;margin-bottom:12px}`;
document.head.appendChild(faceStyle);

let clock = { in: false, at: null }, faceReady = null;
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const hhmm = iso => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function loadClock() {
  const { data } = await sb.from("attendance").select("*").eq("tech_id", me.id).gte("at", startOfDay()).order("at", { ascending: false }).limit(1);
  const last = (data || [])[0]; clock = last ? { in: last.kind === "in", at: last.at } : { in: false, at: null };
}
function clockCard() {
  return `<div class="card" style="display:flex;align-items:center;gap:12px"><div style="flex:1"><b>${clock.in ? tr("Clocked in since {0}", hhmm(clock.at)) : tr("Not clocked in")}</b>
    <div style="font-size:13px;color:var(--mut)">${clock.in ? tr("Your location is shared only while you are clocked in.") : tr("Clock in with your face to start your day. Your location is shared only while you are clocked in.")}</div></div>
    <button class="btn" id="clock" style="width:auto;${clock.in ? "background:#51607a" : ""}">${clock.in ? tr("Clock out") : tr("Clock in")}</button></div>`;
}
const getFace = async () => (await sb.from("face_profiles").select("*").eq("tech_id", me.id).maybeSingle()).data;
const getPos = () => new Promise(res => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res(p.coords), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }) : res(null));

function loadFaceModels() {
  if (!faceReady) faceReady = (async () => { const u = C.FACE_MODEL_URL; await faceapi.nets.tinyFaceDetector.loadFromUri(u); await faceapi.nets.faceLandmark68TinyNet.loadFromUri(u); await faceapi.nets.faceRecognitionNet.loadFromUri(u); })();
  return faceReady;
}
function noteSheet(html, ok = tr("OK"), cancel) {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "sheet"; d.style.zIndex = 50;
    d.innerHTML = `<div class="sbox" style="text-align:center">${html}<div class="row" style="margin-top:14px">${cancel ? `<button class="btn2" id="n_c">${cancel}</button>` : ""}<button class="btn" id="n_o">${ok}</button></div></div>`;
    document.body.appendChild(d); d.querySelector("#n_o").onclick = () => { d.remove(); res(true); }; const c = d.querySelector("#n_c"); if (c) c.onclick = () => { d.remove(); res(false); };
  });
}

/* ── Camera + liveness + capture. Returns {ok, descriptors, selfie, reason} or {cancelled:true} ── */
async function faceScan({ samples = 1 } = {}) {
  const ov = document.createElement("div"); ov.id = "faceov";
  ov.innerHTML = `<div class="fbox"><div class="fvid"><video id="fv" playsinline muted></video><div class="fring" id="fring"></div></div><div class="fmsg" id="fmsg"></div><div class="fsub" id="fsub"></div><button class="btn2" id="fcancel">${tr("Cancel")}</button></div>`;
  document.body.appendChild(ov);
  const msg = t => ov.querySelector("#fmsg").textContent = t, sub = t => ov.querySelector("#fsub").textContent = t, ring = c => ov.querySelector("#fring").className = "fring " + c;
  let cancelled = false, stream = null; ov.querySelector("#fcancel").onclick = () => cancelled = true;
  const done = r => { stream?.getTracks().forEach(t => t.stop()); ov.remove(); return r; };
  try {
    /* Preview demo: no camera available, so simulate the steps */
    if (C.DEMO_FACE) {
      ov.querySelector(".fvid").insertAdjacentHTML("beforeend", `<div class="fscan"></div><div style="position:absolute;inset:0;display:grid;place-items:center;font-size:90px">🙂</div>`);
      for (const [m, s, c, ms] of [[tr("Look at the camera"), "", "go", 1200], [tr("Blink twice"), tr("Demo: simulated camera"), "go", 1800], [tr("Now look straight at the camera"), "", "go", 1200], [tr("Checking…"), "", "go", 1100]]) { if (cancelled) return done({ cancelled: true }); msg(m); sub(s); ring(c); await sleep(ms); }
      ring("ok"); msg(tr("Verified ✓")); await sleep(500);
      return done({ ok: true, descriptors: [new Float32Array(128)], selfie: null, liveness: true, demo: true });
    }
    msg(tr("Loading face check…")); await loadFaceModels();
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch { msg(tr("Camera is blocked")); sub(tr("Allow camera access in your browser settings, then try again.")); await sleep(2500); return done({ ok: false, reason: "camera" }); }
    const v = ov.querySelector("#fv"); v.srcObject = stream; await v.play();
    const opt = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: .5 });
    const look = async () => { const r = await faceapi.detectAllFaces(v, opt).withFaceLandmarks(true); return r.length === 1 && r[0].detection.box.width > v.videoWidth * .22 ? r[0] : r.length > 1 ? "many" : null; };
    const ear = lm => { const e = p => (Math.hypot(p[1].x - p[5].x, p[1].y - p[5].y) + Math.hypot(p[2].x - p[4].x, p[2].y - p[4].y)) / (2 * Math.hypot(p[0].x - p[3].x, p[0].y - p[3].y)); return (e(lm.getLeftEye()) + e(lm.getRightEye())) / 2; };
    const yaw = lm => { const p = lm.positions; return (p[30].x - (p[0].x + p[16].x) / 2) / (p[16].x - p[0].x); };
    const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cancelled) return "cancel"; const r = await fn(); if (r) return r; await sleep(90); } return null; };

    // 1. find one face
    msg(tr("Look at the camera")); sub(""); ring("go");
    let r0 = await until(async () => { const f = await look(); if (f === "many") sub(tr("Only one face please")); else if (!f) sub(tr("No face found — move closer")); return f && f !== "many" ? f : null; }, 15000);
    if (r0 === "cancel") return done({ cancelled: true }); if (!r0) return done({ ok: false, reason: "noface" });
    const base = yaw(r0.landmarks);

    // 2. random liveness challenge (a still photo can't blink or turn)
    const challenge = Math.random() < .5 ? "blink" : "turn"; sub(""); ring("go");
    msg(challenge === "blink" ? tr("Blink twice") : tr("Turn your head to one side, then look back"));
    let phase = 0, blinks = 0, turned = false;
    const live = await until(async () => {
      const f = await look(); if (!f || f === "many") return null; const lm = f.landmarks;
      if (challenge === "blink") { const e = ear(lm); if (phase === 0 && e > .26) phase = 1; else if (phase === 1 && e < .2) phase = 2; else if (phase === 2 && e > .25) { blinks++; phase = 1; } return blinks >= 2; }
      const d = Math.abs(yaw(lm) - base); if (d > .17) turned = true; return turned && d < .08;
    }, 14000);
    if (live === "cancel") return done({ cancelled: true }); if (!live) { ring("bad"); msg(tr("Liveness check failed")); await sleep(1500); return done({ ok: false, reason: "liveness" }); }

    // 3. look straight, capture
    msg(tr("Now look straight at the camera")); sub(tr("Hold still…")); let still = 0;
    const ready = await until(async () => { const f = await look(); if (f && f !== "many" && Math.abs(yaw(f.landmarks) - base) < .08 && ear(f.landmarks) > .24) still++; else still = 0; return still >= 3; }, 8000);
    if (ready === "cancel") return done({ cancelled: true });
    msg(tr("Checking…")); sub("");
    const descriptors = []; let selfie = null;
    for (let i = 0; i < samples; i++) {
      const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d").drawImage(v, 0, 0);
      const r = await faceapi.detectSingleFace(cv, opt).withFaceLandmarks(true).withFaceDescriptor();
      if (r) { descriptors.push(r.descriptor); if (!selfie) { const s = 480 / Math.max(cv.width, cv.height), o = document.createElement("canvas"); o.width = cv.width * s; o.height = cv.height * s; o.getContext("2d").drawImage(cv, 0, 0, o.width, o.height); selfie = await new Promise(res => o.toBlob(res, "image/jpeg", .82)); } }
      await sleep(450);
    }
    if (!descriptors.length) return done({ ok: false, reason: "noface" });
    ring("ok"); await sleep(350);
    return done({ ok: true, descriptors, selfie, liveness: true });
  } catch (e) { console.error(e); return done({ ok: false, reason: "error", error: e.message }); }
}

const reasonText = r => ({ camera: tr("Camera is blocked"), noface: tr("No face found — move closer"), liveness: tr("Liveness check failed"), error: tr("Something went wrong") }[r] || tr("Something went wrong"));
async function uploadSelfie(blob, tag) {
  if (!blob) return null; const path = `attendance/${me.id}/${tag}-${Date.now()}.jpg`;
  const up = await sb.storage.from("job-photos").upload(path, blob, { contentType: "image/jpeg" }); return up.error ? null : path;
}

/* ── One-time enrolment (needs consent; you approve it in the admin app) ── */
async function enrolFlow() {
  const agree = await noteSheet(`<h3 style="margin:0 0 8px">${tr("Set up face clock-in")}</h3><div style="text-align:left;font-size:14px;color:#51607a">${tr("We will save a numeric “face template” and one photo of you. They are used only to check who clocks in for KK Pest Control. You can ask the office to delete them at any time.")}</div>`, tr("I agree"), tr("Cancel"));
  if (!agree) return false;
  const r = await faceScan({ samples: 3 }); if (r.cancelled) return false;
  if (!r.ok) { await noteSheet(reasonText(r.reason)); return false; }
  const avg = new Array(128).fill(0); r.descriptors.forEach(d => d.forEach((x, i) => avg[i] += x / r.descriptors.length));
  const photo = await uploadSelfie(r.selfie, "enrol");
  const { error } = await sb.from("face_profiles").upsert({ tech_id: me.id, descriptor: avg, photo_path: photo, status: "pending", consented_at: new Date().toISOString() });
  if (error) { await noteSheet(esc(error.message)); return false; }
  await noteSheet(`<div style="font-size:42px">✅</div>${tr("Face saved — the office will approve it. Until then your clock-ins are sent for manual approval.")}`);
  return true;
}

/* ── Clock in / out ── */
async function clockAction(kind) {
  if ((kind === "in") === clock.in) return;
  let prof = await getFace();
  if (!prof) { if (!(await enrolFlow())) return; prof = await getFace(); }
  const approved = prof?.status === "approved", stored = prof ? Float32Array.from(prof.descriptor) : null;
  let tries = 0, method = "face", dist = null, selfie = null, ok = false;
  while (!ok) {
    const r = await faceScan({ samples: 1 }); if (r.cancelled) return;
    if (!r.ok) { await noteSheet(reasonText(r.reason)); if (r.reason === "camera") return; tries++; }
    else {
      selfie = r.selfie || selfie;
      if (!approved) { method = "manual"; dist = null; ok = true; }
      else {
        dist = r.demo ? .31 : Math.min(...r.descriptors.map(d => faceapi.euclideanDistance(d, stored)));
        if (dist <= C.FACE_MATCH_THRESHOLD) ok = true;
        else { tries++; if (tries < C.MAX_FACE_TRIES) await noteSheet(tr("Face not recognised ({0}/{1}). Try again in better light.", tries, C.MAX_FACE_TRIES)); }
      }
    }
    if (!ok && tries >= C.MAX_FACE_TRIES) {
      if (!selfie) { await noteSheet(tr("Could not verify. Please ask the office.")); return; }
      if (!(await noteSheet(tr("Still not recognised. Send to the office for manual approval?"), tr("Send"), tr("Cancel")))) return;
      method = "manual"; ok = true;
    }
  }
  const pos = await getPos(), path = await uploadSelfie(selfie, kind);
  const { error } = await sb.from("attendance").insert({ tech_id: me.id, kind, lat: pos?.latitude ?? null, lng: pos?.longitude ?? null, accuracy: pos?.accuracy ?? null, match_distance: dist, liveness_ok: true, method, selfie_path: path });
  if (error) return noteSheet(esc(error.message));
  await loadClock();
  if (kind === "in") { lastSent = 0; startTrack(); } else stopTrack();
  await noteSheet(`<div style="font-size:42px">${method === "manual" ? "📨" : "✅"}</div><b>${kind === "in" ? tr("Clocked in ✓") : tr("Clocked out ✓")}</b><div style="color:#51607a;margin-top:6px">${hhmm(new Date().toISOString())}${method === "manual" ? "<br>" + tr("Sent to the office for approval") : ""}</div>`);
  listView();
}
