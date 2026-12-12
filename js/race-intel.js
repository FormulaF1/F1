// ====================================================================
// 📊 RACE INTEL (ข้อมูลช่วยทาย): วิเคราะห์รอบซ้อม FP1-FP3 จาก OpenF1
// - RACE PACE / LONG RUN: เวลาเฉลี่ยตอนวิ่งยาวต่อเนื่อง + ยางสึกกี่วิต่อรอบ (ใกล้สภาพวันแข่ง)
// - ONE-LAP PACE: เวลาเร็วสุด 1 รอบ
// แสดง 3 ที่: ปุ่มเล็กในหน้า PREDICT, ส่วน RACE INTEL ในแท็บ TRACK, หน้าเต็มจอ (#ixPage)
// ====================================================================

const IX_SESSION_TTL = 10 * 60 * 1000;      // ข้อมูลรอบซ้อมที่เพิ่งจบ: ดึงใหม่ทุก 10 นาที
const IX_STABLE_AFTER = 3 * 3600 * 1000;    // จบไปแล้วเกิน 3 ชม. = ข้อมูลนิ่งแล้ว จำถาวรในเครื่อง
const IX_STORE_PREFIX = 'f1_ix_v1_';
const IX_SEEN_KEY = 'f1_ix_seen';
const IX_SESSION_CODES = {
  'Practice 1': 'FP1', 'Practice 2': 'FP2', 'Practice 3': 'FP3',
  'Qualifying': 'QUALI', 'Sprint Qualifying': 'SPRINT Q', 'Sprint Shootout': 'SPRINT Q',
  'Sprint': 'SPRINT', 'Race': 'RACE'
};
const IX_TYRES = {
  SOFT: { c: '#ef4444', n: 'Soft' }, MEDIUM: { c: '#facc15', n: 'Medium' }, HARD: { c: '#e5e7eb', n: 'Hard' },
  INTERMEDIATE: { c: '#22c55e', n: 'Inter' }, WET: { c: '#3b82f6', n: 'Wet' }
};

const ixWeekendCache = {};   // mainRaceId -> Promise<weekend>
const ixAnalysisCache = {};  // session_key -> { at, data }
const ixState = { raceId: null, weekend: null, sessionKey: null, data: null, compareA: null, compareB: null, showAllPace: false, showAllLap: false, pushed: false, timer: null };

function ixEsc(s) { return typeof escapeHtml === 'function' ? escapeHtml(s) : String(s == null ? '' : s); }

// ---------- เวลา ----------
function ixFmtLap(sec) {
  if (!sec || !isFinite(sec)) return '-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + s.toFixed(3).padStart(6, '0');
}
function ixFmtAvg(sec) {
  if (!sec || !isFinite(sec)) return '-';
  const m = Math.floor(sec / 60);
  return m + ':' + (sec - m * 60).toFixed(2).padStart(5, '0');
}
function ixFmtGap(g, digits) { return (g >= 0 ? '+' : '−') + Math.abs(g).toFixed(digits || 2); }
function ixFmtDeg(d) { return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2); }
function ixDegClass(d) { return d <= 0.05 ? 'g' : (d <= 0.12 ? 'y' : 'r'); }
function ixThaiDay(d) {
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
  return days[d.getDay()] + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function ixTyre(compound) {
  const t = IX_TYRES[String(compound || '').toUpperCase()];
  return t || { c: '#9ca3af', n: compound ? String(compound).charAt(0) + String(compound).slice(1).toLowerCase() : '?' };
}
function ixTyreHtml(compound, extra) {
  const t = ixTyre(compound);
  return '<span class="ix-ty" style="--y:' + t.c + '">' + ixEsc(t.n) + (extra ? ' ' + extra : '') + '</span>';
}

// ---------- จับคู่สนามกับ OpenF1 ----------
async function ixGetMeetings() {
  let list = typeof getCachedOpenF1MeetingsSync === 'function' ? getCachedOpenF1MeetingsSync() : [];
  if (list.length) return list;
  list = await fetchOpenF1Cached('https://api.openf1.org/v1/meetings?year=' + APP_SEASON, 3600000);
  if (Array.isArray(list) && list.length) {
    try {
      sessionStorage.setItem('openF1_meetings_' + APP_SEASON, JSON.stringify(list));
      localStorage.setItem('openF1_meetings_' + APP_SEASON + '_perm', JSON.stringify(list));
    } catch (e) {}
  }
  return Array.isArray(list) ? list : [];
}

function ixMainId(raceId) {
  return typeof preferWeekendMain === 'function' ? preferWeekendMain(raceId) : String(raceId || '').replace(/-SPRINT$/i, '-MAIN');
}

function ixRoundOf(mainId) {
  const mains = (globalRaces || []).filter(function(r) { return r.id.includes('-MAIN') || r.type === 'Main'; });
  const idx = mains.findIndex(function(r) { return r.id === mainId; });
  return idx >= 0 ? String(idx + 1) : '';
}

// โหลดรายการเซสชันของสุดสัปดาห์: { meetingKey, sessions[], sprint }
function ixLoadWeekend(mainId) {
  if (ixWeekendCache[mainId]) return ixWeekendCache[mainId];
  const p = (async function() {
    const race = getRaceById(mainId);
    if (!race) return { sessions: [] };
    const meetings = (await ixGetMeetings()).filter(function(m) { return !/testing/i.test(m.meeting_name || ''); });
    const match = matchRaceByNameOrRound(cleanRaceLabel(race.name), ixRoundOf(mainId), meetings, function(m) { return m.meeting_name; });
    if (!match) return { sessions: [] };
    const key = match.meeting_key;
    const storeKey = IX_STORE_PREFIX + 'sess_' + key;
    let raw = null;
    try {
      raw = await fetchOpenF1Cached('https://api.openf1.org/v1/sessions?meeting_key=' + key, 1800000);
      if (Array.isArray(raw) && raw.length) { try { localStorage.setItem(storeKey, JSON.stringify(raw)); } catch (e) {} }
    } catch (e) {
      try { raw = JSON.parse(localStorage.getItem(storeKey) || 'null'); } catch (e2) {}
      if (!raw) throw e;
    }
    const now = Date.now();
    const sessions = (Array.isArray(raw) ? raw : []).map(function(s) {
      const start = new Date(s.date_start), end = new Date(s.date_end || s.date_start);
      return {
        key: String(s.session_key), name: s.session_name, code: IX_SESSION_CODES[s.session_name] || String(s.session_name || '').toUpperCase(),
        start: start, end: end, done: end.getTime() <= now, practice: /^Practice/i.test(s.session_name || '')
      };
    }).sort(function(a, b) { return a.start - b.start; });
    return { meetingKey: key, sessions: sessions, sprint: sessions.some(function(s) { return /^Sprint/i.test(s.name || ''); }) };
  })();
  ixWeekendCache[mainId] = p;
  p.catch(function() { delete ixWeekendCache[mainId]; });
  // ข้อมูลเวลาเซสชันเปลี่ยนสถานะ (จบ/ยังไม่จบ) ตามเวลา: ให้โหลดใหม่ได้ทุก 10 นาที
  setTimeout(function() { if (ixWeekendCache[mainId] === p) delete ixWeekendCache[mainId]; }, IX_SESSION_TTL);
  return p;
}

// ---------- วิเคราะห์รอบซ้อม ----------
function ixMean(a) { return a.reduce(function(s, v) { return s + v; }, 0) / a.length; }
function ixSlope(ys) {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2, my = ixMean(ys);
  let num = 0, den = 0;
  ys.forEach(function(y, i) { num += (i - mx) * (y - my); den += (i - mx) * (i - mx); });
  return den ? num / den : 0;
}
function ixMedian(a) { const s = a.slice().sort(function(x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; }

// คำนวณจากข้อมูลดิบของ OpenF1 (แยกออกมาเพื่อทดสอบได้)
function ixAnalyzeSession(drivers, laps, stints) {
  const dmap = {};
  (Array.isArray(drivers) ? drivers : []).forEach(function(d) {
    if (!d || d.driver_number === undefined) return;
    const name = typeof resolveAppDriverName === 'function' ? resolveAppDriverName(d) : (d.full_name || '');
    const info = (typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[name]) || null;
    dmap[d.driver_number] = {
      num: d.driver_number, name: name,
      code: d.name_acronym || String(d.last_name || name).slice(0, 3).toUpperCase(),
      color: info ? info.color : (d.team_colour ? '#' + String(d.team_colour).replace('#', '') : '#888888')
    };
  });

  const lapsBy = {};
  (Array.isArray(laps) ? laps : []).forEach(function(l) {
    if (!l || !(l.lap_duration > 0)) return;
    (lapsBy[l.driver_number] = lapsBy[l.driver_number] || []).push(l);
  });
  const stintsBy = {};
  (Array.isArray(stints) ? stints : []).forEach(function(s) {
    if (!s) return;
    (stintsBy[s.driver_number] = stintsBy[s.driver_number] || []).push(s);
  });

  const all = [];
  Object.keys(lapsBy).forEach(function(n) { lapsBy[n].forEach(function(l) { all.push(l.lap_duration); }); });
  if (!all.length) return { longRuns: [], oneLap: [], count: 0 };
  const sessionBest = Math.min.apply(null, all);

  const longRuns = [], oneLap = [];
  Object.keys(lapsBy).forEach(function(n) {
    const own = lapsBy[n].slice().sort(function(a, b) { return a.lap_number - b.lap_number; });
    const d = dmap[n] || { num: Number(n), name: '#' + n, code: '#' + n, color: '#888888' };
    const myStints = (stintsBy[n] || []).slice().sort(function(a, b) { return (a.lap_start || 0) - (b.lap_start || 0); });
    const compoundAt = function(lapNo) {
      const s = myStints.find(function(st) { return lapNo >= (st.lap_start || 0) && lapNo <= (st.lap_end || 999); });
      return s ? s.compound : '';
    };

    const bestLap = own.reduce(function(b, l) { return (!b || l.lap_duration < b.lap_duration) ? l : b; }, null);
    oneLap.push({ num: d.num, name: d.name, code: d.code, color: d.color, time: bestLap.lap_duration, compound: compoundAt(bestLap.lap_number) });

    // ช่วงวิ่งยาว: รอบติดกัน >= 5 รอบ ในยางชุดเดียว ไม่นับรอบออกพิท และรอบช้าเกิน (รอบชะลอ/ติดรถ)
    const limit = Math.min(bestLap.lap_duration * 1.07, sessionBest * 1.10);
    const groups = myStints.length ? myStints.map(function(st) {
      return { compound: st.compound, laps: own.filter(function(l) { return l.lap_number >= (st.lap_start || 0) && l.lap_number <= (st.lap_end || 999); }) };
    }) : [{ compound: '', laps: own }];

    let best = null;
    groups.forEach(function(g) {
      let seq = [];
      const flush = function() {
        if (seq.length >= 5) {
          const med = ixMedian(seq.map(function(l) { return l.lap_duration; }));
          const clean = seq.filter(function(l) { return l.lap_duration <= med + 1.5; });
          if (clean.length >= 5) {
            const times = clean.map(function(l) { return l.lap_duration; });
            const run = { compound: g.compound, laps: times, lapNos: clean.map(function(l) { return l.lap_number; }), avg: ixMean(times), deg: ixSlope(times), best: Math.min.apply(null, times) };
            if (!best || run.laps.length > best.laps.length || (run.laps.length === best.laps.length && run.avg < best.avg)) best = run;
          }
        }
        seq = [];
      };
      g.laps.forEach(function(l) {
        const ok = !l.is_pit_out_lap && l.lap_duration <= limit;
        if (ok && seq.length && l.lap_number !== seq[seq.length - 1].lap_number + 1) flush();
        if (ok) seq.push(l); else flush();
      });
      flush();
    });
    if (best) longRuns.push(Object.assign({ num: d.num, name: d.name, code: d.code, color: d.color }, best));
  });

  longRuns.sort(function(a, b) { return a.avg - b.avg; });
  oneLap.sort(function(a, b) { return a.time - b.time; });
  return { longRuns: longRuns, oneLap: oneLap, count: oneLap.length };
}

async function ixLoadSession(sess) {
  const key = sess.key;
  const mem = ixAnalysisCache[key];
  const stable = Date.now() - sess.end.getTime() > IX_STABLE_AFTER;
  if (mem && (stable || Date.now() - mem.at < IX_SESSION_TTL)) return mem.data;
  if (stable) {
    try {
      const saved = JSON.parse(localStorage.getItem(IX_STORE_PREFIX + key) || 'null');
      if (saved && saved.count) { ixAnalysisCache[key] = { at: Date.now(), data: saved }; return saved; }
    } catch (e) {}
  }
  const base = 'https://api.openf1.org/v1/';
  const ttl = stable ? 3600000 : IX_SESSION_TTL;
  const drivers = await fetchOpenF1Cached(base + 'drivers?session_key=' + key, ttl).catch(function() { return []; });
  const laps = await fetchOpenF1Cached(base + 'laps?session_key=' + key, ttl);
  const stints = await fetchOpenF1Cached(base + 'stints?session_key=' + key, ttl).catch(function() { return []; });
  const data = ixAnalyzeSession(drivers, laps, stints);
  ixAnalysisCache[key] = { at: Date.now(), data: data };
  if (stable && data.count) { try { localStorage.setItem(IX_STORE_PREFIX + key, JSON.stringify(data)); } catch (e) {} }
  return data;
}

// เลือกรอบซ้อมที่จะแสดงเริ่มต้น: รอบล่าสุดที่มีข้อมูลวิ่งยาวพอ (>= 3 คน) ไม่งั้นรอบล่าสุดที่มีข้อมูล
async function ixPickDefault(weekend) {
  const done = weekend.sessions.filter(function(s) { return s.practice && s.done; }).reverse();
  let fallback = null;
  for (let i = 0; i < done.length; i++) {
    let data = null;
    try { data = await ixLoadSession(done[i]); } catch (e) { continue; }
    if (data.longRuns.length >= 3) return { sess: done[i], data: data };
    if (!fallback && data.count) fallback = { sess: done[i], data: data };
  }
  return fallback;
}

// ข้อความสรุปอัตโนมัติ 1-3 บรรทัด
function ixVerdict(data) {
  const out = [];
  const lr = data.longRuns, ol = data.oneLap;
  if (lr[0]) out.push('🏁 <b>' + ixEsc(lr[0].code) + '</b> เร็วสุดตอนวิ่งยาว' + (ixDegClass(lr[0].deg) === 'g' ? ' และยางสึกน้อย' : '') + ' (เฉลี่ย ' + ixFmtAvg(lr[0].avg) + ')');
  if (ol[0]) {
    if (lr[0] && ol[0].num === lr[0].num) out.push('⚡ <b>' + ixEsc(ol[0].code) + '</b> ยังเร็วสุด 1 รอบด้วย (' + ixFmtLap(ol[0].time) + ')');
    else {
      const mine = lr.find(function(r) { return r.num === ol[0].num; });
      const tail = mine && lr[0] && mine.deg > lr[0].deg + 0.03 ? ' แต่ยางสึกเร็วกว่า ' + ixEsc(lr[0].code) : '';
      out.push('⚡ <b>' + ixEsc(ol[0].code) + '</b> เร็วสุด 1 รอบ (' + ixFmtLap(ol[0].time) + ')' + tail);
    }
  }
  const top = lr.slice(1, 6).filter(function(r) { return r.avg - lr[0].avg <= 0.5; });
  const watch = top.slice().sort(function(a, b) { return a.deg - b.deg; })[0];
  if (watch && (watch.deg < lr[0].deg || /HARD/i.test(watch.compound))) {
    out.push('👀 <b>' + ixEsc(watch.code) + '</b> ใช้ยาง ' + ixTyre(watch.compound).n + ' ห่างแค่ ' + (watch.avg - lr[0].avg).toFixed(2) + ' วิ ยางสึก ' + ixFmtDeg(watch.deg) + '/รอบ น่าจับตา');
  }
  return out;
}

function ixSummaryLine(data) {
  const lr = data.longRuns[0], ol = data.oneLap[0];
  if (lr && ol && lr.num !== ol.num) return lr.code + ' นำ Race Pace · ' + ol.code + ' เร็วสุด 1 รอบ';
  if (lr) return lr.code + ' นำทั้ง Race Pace' + (ol && ol.num === lr.num ? ' และ 1 รอบ' : '');
  if (ol) return ol.code + ' เร็วสุด 1 รอบ';
  return '';
}

// ---------- การ์ดนักแข่ง (หน้าตาเดียวกับ THE PADDOCK PICKS) ----------
// mode 'pace' = Race Pace (รูปใส่หมวก), 'lap' = One-lap (รูปไม่ใส่หมวก ให้สองส่วนดูต่างกัน)
function ixCardHtml(run, i, leader, onclick, mode) {
  const lap = mode === 'lap';
  const info = (typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[run.name]) || { color: run.color, img: (typeof DEFAULT_DRIVER_IMG !== 'undefined' ? DEFAULT_DRIVER_IMG : '') };
  const parts = typeof pdDriverParts === 'function' ? pdDriverParts(run.name) : { first: '', last: run.name };
  const logo = (typeof TEAM_LOGOS !== 'undefined' && TEAM_LOGOS[info.team]) ? getDriveDirectLink(TEAM_LOGOS[info.team]) : '';
  const usePick = !lap && !!info.pickImg;
  const photo = usePick ? info.pickImg : (info.heroImg || info.img);
  let stats;
  if (lap) {
    const gap = i === 0 ? 'เร็วสุด' : '<span class="ix-gap">' + ixFmtGap(run.time - leader.time, 3) + '</span>';
    stats = '<div class="ix-t">' + ixFmtLap(run.time) + '</div>' +
      '<div class="ix-l">เร็วสุด 1 รอบ · ' + gap + '</div>' +
      '<div class="ix-m">' + ixTyreHtml(run.compound) + '</div>';
  } else {
    const gap = i === 0 ? 'เร็วสุด' : '<span class="ix-gap">' + ixFmtGap(run.avg - leader.avg) + '</span>';
    stats = '<div class="ix-t">' + ixFmtAvg(run.avg) + '</div>' +
      '<div class="ix-l">เฉลี่ยตอนวิ่งยาว · ' + gap + '</div>' +
      '<div class="ix-m">' + ixTyreHtml(run.compound, run.laps.length + ' รอบ') +
        '<span class="ix-dg ' + ixDegClass(run.deg) + '">ยาง ' + ixFmtDeg(run.deg) + '/รอบ</span></div>';
  }
  return '<div class="pd-slot cm-slot ix-slot' + (lap ? ' ix-slot-lap' : '') + ' filled" style="--team-color:' + (info.color || run.color) + '" onclick="' + onclick + '">' +
    '<div class="pd-slot-lbl">P' + (i + 1) + '</div>' +
    '<div class="pd-frame"><div class="pd-filled">' +
      (photo ? '<img class="pd-photo' + (usePick ? ' pd-photo-pick' : '') + '" src="' + getDriveDirectLink(photo) + '" alt="" loading="lazy">' : '') +
      (logo ? '<img class="pd-logo" src="' + logo + '" alt="">' : '') +
      '<div class="pd-info">' +
        '<div class="pd-first">' + ixEsc(parts.first) + '</div>' +
        '<div class="pd-name">' + ixEsc(parts.last) + '</div>' +
        stats +
      '</div>' +
    '</div></div></div>';
}

function ixGridHtml(runs, onclickFn, mode) {
  return '<div class="pd-grid cm-grid ix-grid">' + runs.slice(0, 4).map(function(r, i) {
    return ixCardHtml(r, i, runs[0], onclickFn(r), mode);
  }).join('') + '</div>';
}

// แตะการ์ด One-lap: เปิดโปรไฟล์นักแข่ง (เหมือน THE PADDOCK PICKS)
function ixOpenDriver(name) {
  if (typeof openDriverHero === 'function' && typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[name]) openDriverHero(name);
}

function ixSessionLabel(sess) { return sess.code + ' จบแล้ว'; }
function ixMarkSeen(key) { try { localStorage.setItem(IX_SEEN_KEY, String(key)); } catch (e) {} }
function ixIsUnseen(key) { try { return localStorage.getItem(IX_SEEN_KEY) !== String(key); } catch (e) { return false; } }

// ข้อความสถานะเมื่อยังไม่มีข้อมูล
function ixWaitingText(weekend) {
  const fp1 = (weekend && weekend.sessions || []).find(function(s) { return s.practice; });
  if (fp1 && !fp1.done) return 'มาหลัง ' + fp1.code + ' จบ (' + ixThaiDay(fp1.end) + ')';
  if (fp1 && fp1.done) return 'รอ OpenF1 อัปเดตข้อมูล ' + fp1.code;
  return 'มาหลังรอบซ้อม FP1 จบ';
}

// ================= ① ปุ่มเล็กในหน้า PREDICT =================
let ixPillToken = 0;
async function ixUpdatePredictPill(raceId) {
  const el = document.getElementById('ixPredPill');
  if (!el) return;
  const mainId = ixMainId(raceId);
  const race = getRaceById(mainId);
  const token = ++ixPillToken;
  if (!race || getRaceStatusMeta(race).key === 'done') { el.innerHTML = ''; return; }
  const bars = '<span class="ix-bars"><b></b><b></b><b></b><b></b></span>';
  el.innerHTML = '';
  let weekend = null, pick = null;
  try {
    weekend = await ixLoadWeekend(mainId);
    pick = await ixPickDefault(weekend);
  } catch (e) {}
  if (token !== ixPillToken) return;
  const open = "ixOpenPage('" + mainId.replace(/'/g, "\\'") + "')";
  if (!pick) {
    el.innerHTML = '<button type="button" class="ix-pill off" onclick="' + open + '">' + bars + 'ข้อมูลช่วยทาย · ' + ixEsc(ixWaitingText(weekend)) + '</button>';
    return;
  }
  const dot = ixIsUnseen(pick.sess.key) ? '<span class="ix-dot"></span>' : '';
  const sum = ixSummaryLine(pick.data);
  el.innerHTML = '<button type="button" class="ix-pill" onclick="' + open + '">' + dot + bars + 'ข้อมูลช่วยทาย <span class="ix-tag">' + ixEsc(ixSessionLabel(pick.sess)) + '</span><span class="ix-go">›</span></button>' +
    (sum ? '<div class="ix-sum">' + ixEsc(sum) + '</div>' : '');
}

// ================= ② ส่วน RACE INTEL ในแท็บ TRACK =================
let ixTrackToken = 0;
async function ixRenderTrackSection(raceId) {
  const el = document.getElementById('ixTrackSec');
  if (!el) return;
  const mainId = ixMainId(raceId);
  const token = ++ixTrackToken;
  const head = function(status) {
    return '<div class="ix-hd"><h2 class="rc-sec-title m-0"><i class="fa-solid fa-chart-simple me-2"></i>RACE INTEL</h2>' + (status || '') + '</div>';
  };
  el.innerHTML = head('') + '<div class="ix-sub"><i class="fa-solid fa-spinner fa-spin me-1"></i>กำลังโหลดข้อมูลรอบซ้อม...</div>';
  let weekend = null, pick = null, failed = false;
  try {
    weekend = await ixLoadWeekend(mainId);
    pick = await ixPickDefault(weekend);
  } catch (e) { failed = true; }
  if (token !== ixTrackToken) return;
  const open = "ixOpenPage('" + mainId.replace(/'/g, "\\'") + "')";
  if (!pick) {
    const msg = failed ? 'โหลดข้อมูลจาก OpenF1 ไม่สำเร็จ (ระหว่างถ่ายทอดสด OpenF1 อาจปิดให้ใช้ชั่วคราว)' : 'ข้อมูลช่วยทาย · ' + ixWaitingText(weekend);
    el.innerHTML = head('') + '<div class="ix-sub">' + ixEsc(msg) + '</div>' +
      (failed ? '<div class="ix-lk"><button type="button" onclick="ixRetry(\'' + mainId + '\')">ลองใหม่ ›</button></div>' : '');
    return;
  }
  const data = pick.data;
  const status = '<small class="ix-st">● ' + ixEsc(ixSessionLabel(pick.sess)) + '</small>';
  let body;
  if (data.longRuns.length) {
    body = '<div class="ix-sub">ข้อมูลช่วยทาย · ' + Math.min(4, data.longRuns.length) + ' อันดับ Race Pace (เร็วตอนวิ่งยาว)</div>' +
      ixGridHtml(data.longRuns, function() { return open; });
  } else {
    body = '<div class="ix-sub">รอบนี้ยังไม่มีใครวิ่งยาวพอ · ดูเวลาเร็วสุด 1 รอบในหน้าเต็ม</div>';
  }
  el.innerHTML = head(status) + body + '<div class="ix-lk"><button type="button" onclick="' + open + '">ดูข้อมูลทั้งหมด ›</button></div>';
}

function ixRetry(mainId) {
  delete ixWeekendCache[mainId];
  ixRenderTrackSection(mainId);
}

// ================= ③ หน้า RACE INTEL เต็มจอ =================
async function ixOpenPage(raceId) {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  const page = document.getElementById('ixPage');
  if (!page) return;
  const mainId = ixMainId(raceId);
  ixState.raceId = mainId;
  ixState.showAllPace = false;
  ixState.showAllLap = false;
  page.classList.add('is-open');
  page.setAttribute('aria-hidden', 'false');
  document.body.classList.add('ix-lock');
  page.scrollTop = 0;
  if (!ixState.pushed) {
    try { history.pushState({ ixPage: 1 }, ''); ixState.pushed = true; } catch (e) {}
  }

  const race = getRaceById(mainId);
  const info = (typeof CIRCUIT_INFO !== 'undefined' && CIRCUIT_INFO[mainId]) || {};
  page.style.setProperty('--ix-color', info.color || '#e10600');
  document.getElementById('ixPageGp').textContent = info.gp || cleanRaceLabel(race ? race.name : '');
  ixStartCountdown(race);

  const body = document.getElementById('ixPageBody');
  body.innerHTML = '<div class="ix-empty"><i class="fa-solid fa-spinner fa-spin"></i><div>กำลังโหลดข้อมูลรอบซ้อม...</div></div>';
  let weekend = null, pick = null, failed = false;
  try {
    weekend = await ixLoadWeekend(mainId);
    pick = await ixPickDefault(weekend);
  } catch (e) { failed = true; }
  if (ixState.raceId !== mainId) return;
  ixState.weekend = weekend;
  ixState.sessionKey = pick ? pick.sess.key : null;
  ixState.data = pick ? pick.data : null;
  if (pick) {
    ixMarkSeen(pick.sess.key);
    ixUpdatePredictPill(mainId); // ลบจุดเขียว "มีข้อมูลใหม่"
  }
  ixRenderPage(failed);
}

function ixClosePage(fromPop) {
  const page = document.getElementById('ixPage');
  if (!page || !page.classList.contains('is-open')) return;
  ixCloseSheet(true);
  page.classList.remove('is-open');
  page.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('ix-lock');
  if (ixState.timer) { clearInterval(ixState.timer); ixState.timer = null; }
  if (ixState.pushed) {
    ixState.pushed = false;
    if (!fromPop) { try { history.back(); } catch (e) {} }
  }
}

window.addEventListener('popstate', function() {
  const sheet = document.getElementById('ixSheet');
  if (sheet && sheet.classList.contains('is-open')) {
    ixCloseSheet(true);
    try { history.pushState({ ixPage: 1 }, ''); } catch (e) {}
    return;
  }
  if (ixState.pushed) ixClosePage(true);
});

function ixStartCountdown(race) {
  const el = document.getElementById('ixPageCd');
  if (ixState.timer) { clearInterval(ixState.timer); ixState.timer = null; }
  if (!el) return;
  const dl = race && race.deadline ? parseThaiDeadline(race.deadline) : null;
  const meta = race ? getRaceStatusMeta(race) : { key: 'none' };
  if (!dl || isNaN(dl.getTime()) || meta.key !== 'open') {
    el.innerHTML = meta.key === 'locked' || meta.key === 'done' ? '<span class="ix-cd-off">🔒 ปิดรับแล้ว</span>' : '';
    return;
  }
  const tick = function() {
    const ms = dl.getTime() - Date.now();
    if (ms <= 0) { el.innerHTML = '<span class="ix-cd-off">🔒 ปิดรับแล้ว</span>'; clearInterval(ixState.timer); ixState.timer = null; return; }
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    el.innerHTML = '<b>' + (d > 0 ? d + 'd ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '</b><small>ปิดรับคำทาย</small>';
  };
  tick();
  ixState.timer = setInterval(tick, 1000);
}

function ixSessionChipsHtml(weekend) {
  const sessions = (weekend && weekend.sessions) || [];
  const pr = sessions.filter(function(s) { return s.practice; });
  const lockS = sessions.find(function(s) { return /Qualifying|Shootout/i.test(s.name || ''); });
  let html = '<div class="ix-sess">';
  pr.forEach(function(s) {
    const on = s.key === ixState.sessionKey;
    const cls = (s.done ? 'done' : 'up') + (on ? ' on' : '');
    const sub = s.done ? '✓ จบแล้ว' : ixThaiDay(s.start);
    html += '<button type="button" class="ix-ss ' + cls + '"' + (s.done ? ' onclick="ixSelectSession(\'' + s.key + '\')"' : ' disabled') + '><b>' + ixEsc(s.code) + '</b><small>' + ixEsc(sub) + '</small></button>';
  });
  if (lockS) html += '<div class="ix-ss lk"><b>' + ixEsc(lockS.code) + '</b><small>🔒 หลังปิดรับ</small></div>';
  return html + '</div>';
}

async function ixSelectSession(key) {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  const sess = ixState.weekend && ixState.weekend.sessions.find(function(s) { return s.key === key; });
  if (!sess || key === ixState.sessionKey) return;
  const raceId = ixState.raceId;
  ixState.sessionKey = key;
  ixState.data = null;
  ixState.showAllPace = false;
  ixState.showAllLap = false;
  ixRenderPage(false, true);
  let data = null, failed = false;
  try { data = await ixLoadSession(sess); } catch (e) { failed = true; }
  if (ixState.raceId !== raceId || ixState.sessionKey !== key) return;
  ixState.data = data;
  ixRenderPage(failed);
}

function ixRenderPage(failed, loading) {
  const body = document.getElementById('ixPageBody');
  if (!body) return;
  const weekend = ixState.weekend;
  const race = getRaceById(ixState.raceId);
  const meta = race ? getRaceStatusMeta(race) : { key: 'none' };
  let html = ixSessionChipsHtml(weekend);

  if (weekend && weekend.sprint) {
    html += '<div class="ix-note warn"><b>⚡ SPRINT WEEKEND</b><br>มีรอบซ้อมแค่ FP1 รอบเดียว ข้อมูลวิ่งยาวมีน้อย ใช้ประกอบการตัดสินใจเท่านั้น</div>';
  }

  const data = ixState.data;
  if (loading) {
    html += '<div class="ix-empty"><i class="fa-solid fa-spinner fa-spin"></i><div>กำลังโหลด...</div></div>';
  } else if (!data || !data.count) {
    const msg = failed ? 'โหลดข้อมูลจาก OpenF1 ไม่สำเร็จ<br><small>ระหว่างถ่ายทอดสด OpenF1 อาจปิดให้ใช้ชั่วคราว ลองใหม่หลังจบเซสชัน</small>'
      : 'ข้อมูลรอบซ้อมจะขึ้นที่นี่ ' + ixEsc(ixWaitingText(weekend)) + '<br><small>ระหว่างนี้ดูข้อมูลสนามได้ที่แท็บ TRACK</small>';
    html += '<div class="ix-empty">' + msg + '</div>';
  } else {
    const v = ixVerdict(data);
    if (v.length) html += '<div class="ix-sec"><span>PIT WALL VERDICT</span><em>สรุปอัตโนมัติจากตัวเลข</em></div><div class="ix-verdict">' + v.map(function(t) { return '<div>' + t + '</div>'; }).join('') + '</div>';

    html += '<div class="ix-sec"><span>🏁 RACE PACE · LONG RUN</span><em>ใช้ทายผลวันแข่ง</em></div>';
    if (data.longRuns.length) {
      html += ixGridHtml(data.longRuns, function(r) { return 'ixOpenCompare(' + r.num + ')'; });
      const rest = data.longRuns.slice(4);
      const shown = ixState.showAllPace ? rest : rest.slice(0, 3);
      html += '<div class="ix-list">' + shown.map(function(r, i) {
        return '<button type="button" class="ix-row" onclick="ixOpenCompare(' + r.num + ')"><span class="n">' + (i + 5) + '</span><i class="tb" style="background:' + r.color + '"></i><b>' + ixEsc(r.code) + '</b>' +
          '<span class="mid">' + ixTyreHtml(r.compound, r.laps.length + ' รอบ') + ' <span class="ix-dg ' + ixDegClass(r.deg) + '">' + ixFmtDeg(r.deg) + '/รอบ</span></span>' +
          '<code>' + ixFmtGap(r.avg - data.longRuns[0].avg) + '</code></button>';
      }).join('') + '</div>';
      if (rest.length > 3) html += '<button type="button" class="ix-more" onclick="ixToggleAll(\'pace\')">' + (ixState.showAllPace ? 'ย่อรายการ ▴' : 'ดูอันดับ 8–' + data.longRuns.length + ' ▾') + '</button>';
      html += '<div class="ix-hint">แตะนักแข่งเพื่อดูกราฟรอบต่อรอบ และเทียบกับคนอื่น · 🟢 ยางทน 🟡 ปานกลาง 🔴 สึกเร็ว</div>';
    } else {
      html += '<div class="ix-empty small">รอบนี้ยังไม่มีใครวิ่งยาวต่อเนื่อง 5 รอบขึ้นไป (มักมีใน FP2)</div>';
    }

    html += '<div class="ix-sec"><span>⚡ ONE-LAP PACE</span><em>ความเร็ว 1 รอบ</em></div>';
    html += ixGridHtml(data.oneLap, function(r) { return "ixOpenDriver('" + String(r.name).replace(/'/g, "\\'").replace(/"/g, '&quot;') + "')"; }, 'lap');
    const lapRest = data.oneLap.slice(4);
    const lapShown = ixState.showAllLap ? lapRest : lapRest.slice(0, 3);
    html += '<div class="ix-list">' + lapShown.map(function(r, i) {
      return '<div class="ix-row"><span class="n">' + (i + 5) + '</span><i class="tb" style="background:' + r.color + '"></i><b>' + ixEsc(r.code) + '</b>' +
        '<span class="mid">' + ixTyreHtml(r.compound) + '</span><code>' + ixFmtGap(r.time - data.oneLap[0].time, 3) + '</code></div>';
    }).join('') + '</div>';
    if (lapRest.length > 3) html += '<button type="button" class="ix-more" onclick="ixToggleAll(\'lap\')">' + (ixState.showAllLap ? 'ย่อรายการ ▴' : 'ดูอันดับ 8–' + data.oneLap.length + ' ▾') + '</button>';
    html += '<div class="ix-hint">⚠️ เวลา 1 รอบหลอกตาได้ (น้ำมันน้อย / ยางนิ่ม) ดู Race Pace ประกอบเสมอ</div>';
  }

  const gp = (document.getElementById('ixPageGp') || {}).textContent || '';
  if (meta.key === 'open') {
    html += '<button type="button" class="ix-cta" onclick="ixGoPredict()">ไปทายผล ' + ixEsc(gp) + ' →</button>';
  } else if (meta.key === 'locked' || meta.key === 'done') {
    html += '<button type="button" class="ix-cta alt" onclick="ixGoCommunity()">ปิดรับคำทายแล้ว · ดูโพยของลีก →</button>';
  }
  html += '<div class="ix-src">ข้อมูลจาก OpenF1 · คำนวณอัตโนมัติ</div>';
  body.innerHTML = html;
}

function ixToggleAll(which) {
  if (which === 'pace') ixState.showAllPace = !ixState.showAllPace;
  else ixState.showAllLap = !ixState.showAllLap;
  ixRenderPage(false);
}

function ixNavTo(tabId) {
  ixClosePage();
  const idx = { 'tab-lb': 0, 'tab-pred': 1, 'tab-center': 2, 'tab-schedule': 3, 'tab-community': 4 }[tabId];
  const btn = document.querySelectorAll('.f1-nav-link')[idx];
  setTimeout(function() {
    if (typeof setRaceContext === 'function' && ixState.raceId) setRaceContext(ixState.raceId);
    if (btn) showTab(tabId, btn);
    window.scrollTo(0, 0);
  }, 30);
}
function ixGoPredict() { ixNavTo('tab-pred'); }
function ixGoCommunity() { ixNavTo('tab-community'); }

// ---------- แผ่นเทียบ Long Run ----------
function ixRunByNum(num) { return ixState.data ? ixState.data.longRuns.find(function(r) { return r.num === num; }) : null; }

function ixOpenCompare(num) {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  const runs = ixState.data ? ixState.data.longRuns : [];
  if (!ixRunByNum(num)) return;
  ixState.compareA = num;
  const other = runs.find(function(r) { return r.num !== num; });
  ixState.compareB = other ? other.num : null;
  ixRenderSheet();
  const sheet = document.getElementById('ixSheet');
  sheet.classList.add('is-open');
  sheet.setAttribute('aria-hidden', 'false');
}

function ixSetCompare(num) {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  if (num === ixState.compareA) return;
  ixState.compareB = num;
  ixRenderSheet();
}

function ixCloseSheet(silent) {
  const sheet = document.getElementById('ixSheet');
  if (!sheet) return;
  sheet.classList.remove('is-open');
  sheet.setAttribute('aria-hidden', 'true');
  if (!silent && typeof triggerHaptic === 'function') triggerHaptic();
}

function ixChartSvg(a, b) {
  const W = 360, H = 180, L = 50, R = 10, T = 12, B = 24;
  const series = [a, b].filter(Boolean);
  const n = Math.max.apply(null, series.map(function(s) { return s.laps.length; }));
  let lo = Math.min.apply(null, series.map(function(s) { return Math.min.apply(null, s.laps); }));
  let hi = Math.max.apply(null, series.map(function(s) { return Math.max.apply(null, s.laps); }));
  const pad = Math.max(0.1, (hi - lo) * 0.12);
  lo -= pad; hi += pad;
  const x = function(i) { return L + (W - L - R) * (n > 1 ? i / (n - 1) : 0.5); };
  const y = function(v) { return T + (H - T - B) * (hi - v) / (hi - lo); }; // เส้นยิ่งต่ำ = ยิ่งเร็ว
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = lo + (hi - lo) * k / 4, yy = y(v);
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" class="gl"/>' +
      '<text x="' + (L - 5) + '" y="' + (yy + 3).toFixed(1) + '" text-anchor="end">' + ixFmtAvg(v) + '</text>';
  }
  const step = n > 10 ? 2 : 1;
  for (let i = 0; i < n; i += step) g += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + (i + 1) + '</text>';
  series.forEach(function(s) {
    const pts = s.laps.map(function(v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
    g += '<polyline points="' + pts + '" fill="none" stroke="' + s.color + '" stroke-width="2.4" stroke-linejoin="round"/>';
    g += s.laps.map(function(v, i) { return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="2.8" fill="' + s.color + '"/>'; }).join('');
  });
  return '<svg class="ix-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="กราฟเวลาต่อรอบ">' + g + '</svg>';
}

function ixReadText(a, b) {
  if (!b) return ixEsc(a.code) + ' วิ่งยาว ' + a.laps.length + ' รอบ เฉลี่ย ' + ixFmtAvg(a.avg) + ' ยางสึก ' + ixFmtDeg(a.deg) + ' วิ/รอบ';
  const faster = a.avg <= b.avg ? a : b, slower = faster === a ? b : a;
  const steadier = a.deg <= b.deg ? a : b, wearier = steadier === a ? b : a;
  const race = (typeof CIRCUIT_INFO !== 'undefined' && CIRCUIT_INFO[ixState.raceId] && CIRCUIT_INFO[ixState.raceId].laps) || 0;
  let t = '<b>' + ixEsc(faster.code) + '</b> เฉลี่ยเร็วกว่า ' + (slower.avg - faster.avg).toFixed(2) + ' วิ/รอบ';
  if (Math.abs(a.deg - b.deg) >= 0.03) {
    t += ' · <b>' + ixEsc(steadier.code) + '</b> ยางทนกว่า (' + ixFmtDeg(steadier.deg) + ' vs ' + ixFmtDeg(wearier.deg) + ' วิ/รอบ)';
    if (steadier !== faster && race) {
      const flip = (steadier.avg - faster.avg) / (wearier.deg - steadier.deg);
      t += flip > 0 && flip < race ? ' ถ้ายางสึกแบบนี้ต่อไป ' + ixEsc(steadier.code) + ' จะเร็วกว่าหลังผ่านไปราว ' + Math.ceil(flip) + ' รอบ' : '';
    } else if (steadier === faster) {
      t += ' → <b>' + ixEsc(faster.code) + '</b> ได้เปรียบชัด';
    }
  } else {
    t += ' · ยางสึกพอๆ กัน';
  }
  if (ixTyre(a.compound).n !== ixTyre(b.compound).n) t += '<br><small>ใช้ยางต่างกัน (' + ixTyre(a.compound).n + ' / ' + ixTyre(b.compound).n + ') และน้ำมันอาจไม่เท่ากัน เทียบตรงๆ ไม่ได้ 100%</small>';
  return t;
}

function ixRenderSheet() {
  const el = document.getElementById('ixSheetBody');
  const a = ixRunByNum(ixState.compareA), b = ixRunByNum(ixState.compareB);
  if (!el || !a) return;
  const sess = ixState.weekend && ixState.weekend.sessions.find(function(s) { return s.key === ixState.sessionKey; });
  const chip = function(r, cls) {
    const info = (typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[r.name]) || {};
    const img = info.img ? '<img src="' + getDriveDirectLink(info.img) + '" alt="">' : '';
    return '<span class="ix-dc ' + (cls || '') + '" style="--t:' + r.color + '">' + img + ixEsc(r.code) + '</span>';
  };
  const others = ixState.data.longRuns.filter(function(r) { return r.num !== a.num; });
  const pick = others.map(function(r) {
    return '<button type="button" class="ix-pk' + (b && r.num === b.num ? ' on' : '') + '" style="--t:' + r.color + '" onclick="ixSetCompare(' + r.num + ')">' + ixEsc(r.code) + '</button>';
  }).join('');
  const win = function(va, vb, lowerBetter) { return lowerBetter ? (va <= vb ? ' w' : '') : ''; };
  const row = function(label, fa, fb, va, vb) {
    return '<tr><td>' + label + '</td><td class="v' + (b ? win(va, vb, true) : '') + '">' + fa + '</td>' + (b ? '<td class="v' + win(vb, va, true) + '">' + fb + '</td>' : '') + '</tr>';
  };
  el.innerHTML =
    '<div class="ix-sec m0"><span>LONG RUN · ' + ixEsc(sess ? sess.code : '') + '</span><em>เส้นยิ่งต่ำ = ยิ่งเร็ว</em></div>' +
    '<div class="ix-vs">' + chip(a) + (b ? '<span class="ix-vs-t">VS</span>' + chip(b) : '') + '</div>' +
    ixChartSvg(a, b) +
    '<table class="ix-tbl"><tr><td></td><td class="v h" style="color:' + a.color + '">' + ixEsc(a.code) + '</td>' + (b ? '<td class="v h" style="color:' + b.color + '">' + ixEsc(b.code) + '</td>' : '') + '</tr>' +
      row('เวลาเฉลี่ย', ixFmtAvg(a.avg), b ? ixFmtAvg(b.avg) : '', a.avg, b ? b.avg : 0) +
      row('รอบเร็วสุดในช่วงวิ่งยาว', ixFmtLap(a.best), b ? ixFmtLap(b.best) : '', a.best, b ? b.best : 0) +
      row('ยางสึก (ช้าลงต่อรอบ)', ixFmtDeg(a.deg) + ' วิ', b ? ixFmtDeg(b.deg) + ' วิ' : '', a.deg, b ? b.deg : 0) +
      '<tr><td>ยาง · จำนวนรอบ</td><td class="v">' + ixTyreHtml(a.compound, a.laps.length) + '</td>' + (b ? '<td class="v">' + ixTyreHtml(b.compound, b.laps.length) + '</td>' : '') + '</tr>' +
    '</table>' +
    '<div class="ix-read"><div class="bt">💡 อ่านยังไง</div><p>' + ixReadText(a, b) + '</p></div>' +
    (others.length ? '<div class="ix-pick-lbl">เทียบกับคนอื่น</div><div class="ix-pick">' + pick + '</div>' : '');
}
