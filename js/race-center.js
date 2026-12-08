// หน้า Race Center: ข้อมูลสนาม, คลังรูป 2025, OpenF1 telemetry/ผลเซสชัน
// (แยกมาจาก app-ui.js เดิม — ทุกไฟล์ใช้ตัวแปร/ฟังก์ชัน global ร่วมกัน ต้องโหลดตามลำดับใน index.html)

function formatPirelliTires(tireStr) {
  if (!tireStr || tireStr.trim() === '-' || tireStr.trim() === '') return '-';
  
  const matches = tireStr.toUpperCase().match(/C\d/g);
  if (!matches || matches.length === 0) {
    return tireStr;
  }

  const sorted = matches.slice().sort(function(a, b) {
    return parseInt(a.replace('C', '')) - parseInt(b.replace('C', ''));
  });

  let html = '<div class="pirelli-compounds-wrap">';
  sorted.forEach(function(comp, idx) {
    let colorClass = 'tyre-medium';
    let labelTitle = 'Medium';
    if (sorted.length === 3) {
      if (idx === 0) { colorClass = 'tyre-hard'; labelTitle = 'Hard'; }
      else if (idx === 1) { colorClass = 'tyre-medium'; labelTitle = 'Medium'; }
      else if (idx === 2) { colorClass = 'tyre-soft'; labelTitle = 'Soft'; }
    } else if (idx === 0) {
      colorClass = 'tyre-hard';
    } else if (idx === sorted.length - 1) {
      colorClass = 'tyre-soft';
    }
    html += '<span class="tyre-compound-pill ' + colorClass + '" title="' + labelTitle + '">' + comp + '</span>';
  });
  html += '</div>';
  return html;
}

function onCenterRaceChange() {
  const raceId = document.getElementById('selCenterRace').value; 
  const currentRace = globalRaces.find(function(r) { return r.id === raceId; }); 
  const container = document.getElementById('rcContent');
  if (!currentRace) { container.style.display = 'none'; return; }
  container.style.display = 'block'; 
    currentCenterMedia = currentRace.media || null; 
  const m = currentCenterMedia || {};

  const practiceWrapper = document.getElementById('practiceSectionWrapper');
  const thumbPrac = document.getElementById('thumbPractice');
  
  if (practiceWrapper && thumbPrac) {
    if (m.practiceImg && m.practiceImg.trim() !== "") {
      thumbPrac.src = getDriveDirectLink(m.practiceImg);
      practiceWrapper.style.display = 'block';
    } else {
      thumbPrac.src = '';
      practiceWrapper.style.display = 'none';
    }
  }
  
  const oddsBtn = document.getElementById('rcExtLinkBtn');
  if (oddsBtn) { 
    if (m.extLink && m.extLink.trim() !== "") { 
      oddsBtn.href = m.extLink; 
      oddsBtn.onclick = null; 
    } else { 
      oddsBtn.href = "javascript:void(0)"; 
      oddsBtn.onclick = function() { showToast("ไม่มีลิงก์", "error"); }; 
    } 
  }
  
  const info = currentRace.trackInfo || {};
  document.getElementById('rcTrackType').innerText = info.trackType || '-'; 
  document.getElementById('rcTires').innerHTML = formatPirelliTires(info.tires || '-'); 
  document.getElementById('rcSafetyCar').innerText = info.safetyCar || '-'; 
  document.getElementById('rcWeather').innerHTML = '<span class="weather-icon-animated">' + (info.weather || '-') + '</span>'; 
  document.getElementById('rcPrevWinners').innerText = info.prevWinners || '-'; 
  document.getElementById('rcKeyNote').innerText = info.keyNote || '-';
  fetchLiveWeather();

  fillRaceCenterHero(raceId, currentRace);

  if (typeof loadTelemetryHUD === 'function') {
    loadTelemetryHUD('latest'); // บังคับให้ดึงข้อมูลของสนามล่าสุดเสมอ
  }
}

// ส่วนหัวข้อมูลสนามของหน้า TELEMETRY: ใช้ข้อมูลและดีไซน์เดียวกับหน้าต่างสนามในหน้า SCHEDULE
function fillRaceCenterHero(raceId, race) {
  if (typeof fillCircuitHero !== 'function') return;
  const mainId = String(raceId || '').replace(/-SPRINT$/i, '-MAIN');
  const mainRaces = (globalRaces || []).filter(function(r) { return r.id.includes('-MAIN') || r.type === 'Main'; });
  const idx = mainRaces.findIndex(function(r) { return r.id === mainId; });
  const roundNum = idx >= 0 ? String(idx + 1) : String(parseInt((mainId.match(/R(\d+)/i) || [])[1] || '', 10) || '');

  let ctx = (typeof scheduleCardContext !== 'undefined' && scheduleCardContext[mainId]) || null;
  if (!ctx) {
    // ยังไม่เคยเปิดหน้า SCHEDULE: ประมาณช่วงสุดสัปดาห์จากเวลาปิดทายผลของสนามหลัก
    const mainRace = mainRaces[idx] || race || {};
    const end = mainRace.deadline ? (typeof parseThaiDeadline === 'function' ? parseThaiDeadline(mainRace.deadline) : new Date(mainRace.deadline)) : null;
    let start = null, sunday = null;
    if (end && !isNaN(end.getTime())) {
      const toSun = end.getDay() === 6 ? 1 : (end.getDay() === 5 ? 2 : 0);
      sunday = new Date(end.getFullYear(), end.getMonth(), end.getDate() + toSun);
      start = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() - 2);
    }
    ctx = { roundNum: roundNum, podiumRound: roundNum, start: start, end: sunday };
  }
  // สีประจำสนามใช้แต้มทั้งแท็บ (ไอคอนหัวข้อ เส้นคั่น ปุ่มเลือกโหมด)
  const tab = document.getElementById('tab-center');
  const info = (typeof CIRCUIT_INFO !== 'undefined' && CIRCUIT_INFO[mainId]) || {};
  if (tab) tab.style.setProperty('--rc-color', info.color || '#e10600');
  const name = String((race && race.name) || '').replace(/\s*\(.*?\)\s*/g, '').trim();
  fillCircuitHero('rc', mainId, name, roundNum, ctx, function() {
    const sel = document.getElementById('selCenterRace');
    return !sel || sel.value === raceId;
  });
}

// =========================================================
// 🗄️ RACE ARCHIVE: ผลปีที่แล้ว (2025) ของสนามเดียวกัน ดึงจาก Jolpica อัตโนมัติ
// แท็บ RACE = รายชื่อผลแข่งแบบตารางคะแนน, แท็บ QUALIFYING = จำลองตำแหน่งรถตามช่วงห่างเวลา
// =========================================================
const ARCHIVE_YEAR = 2025;
let archiveRequestToken = 0;
let currentArchiveData = null;   // { gpName, raceName, results:[], quali:[] }
let archiveShowAllRace = false;

function archiveRoundForRace(raceId) {
  const mainId = String(raceId || '').replace(/-SPRINT$/i, '-MAIN');
  const mainRaces = (globalRaces || []).filter(function(r) { return r.id.includes('-MAIN') || r.type === 'Main'; });
  const idx = mainRaces.findIndex(function(r) { return r.id === mainId; });
  return { mainId: mainId, round: idx >= 0 ? String(idx + 1) : String(parseInt((mainId.match(/R(\d+)/i) || [])[1] || '', 10) || '') };
}

async function loadArchiveSeasonSchedule() {
  const key = 'f1_jolpica_schedule_' + ARCHIVE_YEAR;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && Array.isArray(saved.races) && saved.races.length > 0) return saved.races;
  } catch (e) {}
  const json = await fetchJolpicaCached('https://api.jolpi.ca/ergast/f1/' + ARCHIVE_YEAR + '.json?limit=100');
  const races = json?.MRData?.RaceTable?.Races || [];
  if (races.length > 0) { try { localStorage.setItem(key, JSON.stringify({ races: races })); } catch (e) {} }
  return races;
}

// หาสนามเดียวกันของปีที่แล้วจาก circuitId (ถ้าเป็นสนามใหม่ เช่น Madrid จะไม่มีข้อมูล)
async function loadArchiveData(round) {
  const sched26 = typeof loadJolpica2026FullSchedule === 'function' ? await loadJolpica2026FullSchedule() : [];
  const r26 = (sched26 || []).find(function(r) { return String(r.round) === String(round); });
  const circuitId = r26?.Circuit?.circuitId;
  if (!circuitId) return null;

  const cacheKey = 'f1_archive_' + ARCHIVE_YEAR + '_' + circuitId;
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (saved && (saved.results.length > 0 || saved.quali.length > 0)) return saved;
  } catch (e) {}

  const sched25 = await loadArchiveSeasonSchedule();
  const r25 = sched25.find(function(r) { return r?.Circuit?.circuitId === circuitId; });
  if (!r25) return { none: true };

  const base = 'https://api.jolpi.ca/ergast/f1/' + ARCHIVE_YEAR + '/' + r25.round + '/';
  const [resJson, qJson] = await Promise.all([
    fetchJolpicaCached(base + 'results.json?limit=30').catch(function() { return null; }),
    fetchJolpicaCached(base + 'qualifying.json?limit=30').catch(function() { return null; })
  ]);
  const data = {
    raceName: r25.raceName,
    results: resJson?.MRData?.RaceTable?.Races?.[0]?.Results || [],
    quali: qJson?.MRData?.RaceTable?.Races?.[0]?.QualifyingResults || []
  };
  if (data.results.length > 0 && data.quali.length > 0) {
    try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch (e) {}
  }
  return data;
}

function archiveDriverMeta(entry) {
  const team = typeof mapErgastTeamToApp === 'function' ? mapErgastTeamToApp(entry.Constructor?.name, entry.Constructor?.constructorId) : (entry.Constructor?.name || '');
  const appName = typeof mapErgastDriverToApp === 'function' ? mapErgastDriverToApp(entry.Driver) : '';
  const info = (typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[appName]) || null;
  return {
    code: entry.Driver?.code || String(entry.Driver?.familyName || '').slice(0, 3).toUpperCase(),
    fullName: ((entry.Driver?.givenName || '') + ' ' + (entry.Driver?.familyName || '')).trim(),
    team: team,
    teamLabel: entry.Constructor?.name || team,
    color: (typeof TEAM_COLORS !== 'undefined' && TEAM_COLORS[team]) || '#888888',
    logo: (typeof TEAM_LOGOS !== 'undefined' && TEAM_LOGOS[team]) || '',
    heroImg: info ? (info.heroImg || info.img || '') : ''
  };
}

function parseLapTimeSec(t) {
  if (!t) return null;
  const parts = String(t).split(':');
  const sec = parts.length === 2 ? (parseFloat(parts[0]) * 60 + parseFloat(parts[1])) : parseFloat(parts[0]);
  return isNaN(sec) ? null : sec;
}

// ---------- แท็บ RACE ----------
function renderArchiveRace(data) {
  const rows = data.results || [];
  if (rows.length === 0) return '';
  const winner = archiveDriverMeta(rows[0]);
  const gpTitle = escapeHtml((data.gpName || data.raceName) + ' ' + ARCHIVE_YEAR);
  const shown = archiveShowAllRace ? rows : rows.slice(0, 10);

  const statusText = function(r) {
    if (r.Time && r.Time.time) return r.Time.time;
    const st = String(r.status || '');
    if (/^\+\d+ Laps?$/i.test(st) || /^Lapped$/i.test(st)) return st === 'Lapped' ? '+1 Lap' : st;
    if (/disqualified/i.test(st)) return 'DSQ';
    if (/did not start|withdrew/i.test(st)) return 'DNS';
    return 'DNF';
  };

  let html = '<div class="ar-race" style="--tc:' + winner.color + ';">' +
    '<div class="ar-race-head">' +
      '<div class="ar-race-title">' + gpTitle + '</div>' +
      (winner.heroImg ? '<img class="ar-race-hero" src="' + winner.heroImg + '" alt="" decoding="async">' : '') +
    '</div><div class="ar-rows">';
  shown.forEach(function(r, i) {
    const d = archiveDriverMeta(r);
    const val = statusText(r);
    const lbl = i === 0 ? 'TIME' : (r.Time && r.Time.time ? 'GAP' : (/Lap/.test(val) ? 'LAPPED' : 'STATUS'));
    html += '<div class="ar-row">' +
      '<span class="ar-pos">' + String(r.position || i + 1).padStart(2, '0') + '</span>' +
      '<span class="ar-name"><b>' + escapeHtml(d.fullName) + '</b><span style="color:' + d.color + ';">' + escapeHtml(d.teamLabel) + '</span></span>' +
      '<span class="ar-val"><b>' + escapeHtml(val) + '</b><small>' + lbl + '</small></span>' +
    '</div>';
  });
  html += '</div>';
  if (rows.length > 10) {
    html += '<button type="button" class="ar-more" onclick="toggleArchiveRaceAll()">' +
      (archiveShowAllRace ? 'แสดงเฉพาะ 10 อันดับแรก <i class="fa-solid fa-chevron-up ms-1"></i>' : 'แสดงทั้งหมด ' + rows.length + ' คัน <i class="fa-solid fa-chevron-down ms-1"></i>') +
      '</button>';
  }
  return html + '</div>';
}

function toggleArchiveRaceAll() {
  triggerHaptic();
  archiveShowAllRace = !archiveShowAllRace;
  renderArchiveView();
}

// ---------- แท็บ QUALIFYING: จำลองตำแหน่งรถบนแทร็กตามช่วงห่างเวลา ----------
function archiveCarSvg(color) {
  return '<svg class="ar-car" viewBox="0 0 24 56" aria-hidden="true">' +
    '<rect x="1" y="2" width="22" height="5" rx="1.5" fill="' + color + '"/>' +
    '<rect x="2" y="9" width="5" height="9" rx="2" fill="#111"/><rect x="17" y="9" width="5" height="9" rx="2" fill="#111"/>' +
    '<path d="M10.5 3h3l1 14h3.5l1.5 9-1.5 14h-3l-.5 6h-5l-.5-6h-3L5.5 26 7 17h3.5z" fill="' + color + '"/>' +
    '<ellipse cx="12" cy="25" rx="2.4" ry="3.2" fill="#0b0b0b"/>' +
    '<rect x="1.5" y="36" width="5.5" height="10" rx="2" fill="#111"/><rect x="17" y="36" width="5.5" height="10" rx="2" fill="#111"/>' +
    '<rect x="3" y="48" width="18" height="6" rx="1.5" fill="' + color + '"/>' +
    '<rect x="3" y="48" width="18" height="2" fill="rgba(0,0,0,.35)"/>' +
  '</svg>';
}

function renderArchiveQuali(data) {
  const all = data.quali || [];
  if (all.length === 0) return '';
  const best = function(q) { return parseLapTimeSec(q.Q3) || parseLapTimeSec(q.Q2) || parseLapTimeSec(q.Q1); };
  const top = all.slice(0, 10).map(function(q) { return { q: q, t: best(q), d: archiveDriverMeta(q) }; }).filter(function(x) { return x.t; });
  if (top.length === 0) return '';
  const pole = top[0].t;

  // ตำแหน่งแนวตั้ง: ห่างจากโพลตามเวลาจริง แต่บังคับระยะขั้นต่ำไม่ให้ป้ายชื่อทับกัน แล้วย่อให้พอดีกรอบ
  const H = 600, POLE_Y = 430, TOP_Y = 46, AVAIL = POLE_Y - TOP_Y;
  const maxGap = Math.max(0.05, top[top.length - 1].t - pole);
  const scale = AVAIL / maxGap;
  const off = [];
  top.forEach(function(x, i) {
    let v = (x.t - pole) * scale;
    if (i > 0) v = Math.max(v, off[i - 1] + 26);
    if (i > 1) v = Math.max(v, off[i - 2] + 62);
    off.push(v);
  });
  const k = off[off.length - 1] > AVAIL ? AVAIL / off[off.length - 1] : 1;

  let cars = '';
  top.forEach(function(x, i) {
    const y = POLE_Y - off[i] * k;
    const right = i % 2 === 0; // โพลอยู่เลนขวา สลับซ้าย-ขวาแบบกริดสตาร์ท
    const gapTxt = i === 0 ? x.q.Q3 || x.q.Q2 || x.q.Q1 : '+' + (x.t - pole).toFixed(3);
    cars += '<div class="ar-qcar ' + (right ? 'is-right' : 'is-left') + '" style="top:' + y.toFixed(1) + 'px;">' +
      archiveCarSvg(x.d.color) +
      '<div class="ar-qtag">' +
        '<div class="ar-qtag-top"><span class="ar-qlogo" style="--lc:' + x.d.color + ';">' +
          (x.d.logo ? '<img src="' + x.d.logo + '" alt="">' : '') + '</span><b>' + escapeHtml(x.d.code) + '</b></div>' +
        '<div class="ar-qgap">' + escapeHtml(gapTxt) + '</div>' +
      '</div>' +
    '</div>';
  });

  const list = all.slice(0, 20).map(function(q, i) {
    const d = archiveDriverMeta(q);
    const t = best(q);
    return '<div class="ar-row ar-row-sm"><span class="ar-pos">' + String(q.position || i + 1).padStart(2, '0') + '</span>' +
      '<span class="ar-name"><b>' + escapeHtml(d.fullName) + '</b><span style="color:' + d.color + ';">' + escapeHtml(d.teamLabel) + '</span></span>' +
      '<span class="ar-val"><b>' + escapeHtml(i === 0 ? (q.Q3 || q.Q2 || q.Q1 || '-') : (t ? '+' + (t - pole).toFixed(3) : '-')) + '</b><small>' + (q.Q3 ? 'Q3' : (q.Q2 ? 'Q2' : 'Q1')) + '</small></span></div>';
  }).join('');

  return '<div class="ar-quali">' +
    '<div class="ar-track" style="height:' + H + 'px;">' +
      '<div class="ar-grid-line" style="top:' + (POLE_Y + 40) + 'px;"></div>' +
      cars +
      '<div class="ar-qtitle"><b>QUALIFYING GAPS</b><span>' + escapeHtml(String(data.raceName || '').toUpperCase() + ' ' + ARCHIVE_YEAR) + '</span></div>' +
    '</div>' +
    '<details class="ar-qlist"><summary>อันดับควอลิฟายทั้งหมด <i class="fa-solid fa-chevron-down ms-1"></i></summary>' + list + '</details>' +
  '</div>';
}

function renderArchiveView() {
  const view = document.getElementById('archiveDataView');
  const emptyState = document.getElementById('archiveEmptyState');
  const imgRow = document.getElementById('archiveImageRow');
  if (!view) return;

  const m = currentArchiveMedia || {};
  const hasImg = !!(m[currentArchiveMode] && String(m[currentArchiveMode]).trim() !== '');
  if (imgRow) imgRow.style.display = hasImg ? '' : 'none';
  const imgSub = document.getElementById('archiveImageRowSub');
  if (imgSub) imgSub.textContent = currentArchiveMode === 'quali2025' ? 'Qualifying classification' : 'Official race classification';

  if (currentArchiveData === 'loading') {
    view.innerHTML = '<div class="ar-loading"><i class="fa-solid fa-spinner fa-spin me-2"></i>กำลังโหลดผลปี ' + ARCHIVE_YEAR + '...</div>';
    if (emptyState) emptyState.style.display = 'none';
    return;
  }
  const data = currentArchiveData && typeof currentArchiveData === 'object' ? currentArchiveData : null;
  const html = data ? (currentArchiveMode === 'quali2025' ? renderArchiveQuali(data) : renderArchiveRace(data)) : '';
  view.innerHTML = html;
  if (emptyState) {
    emptyState.style.display = (!html && !hasImg) ? 'block' : 'none';
    const txt = document.getElementById('archiveEmptyText');
    if (txt) txt.textContent = (data && data.none) ? 'สนามนี้ไม่ได้จัดแข่งในปี ' + ARCHIVE_YEAR : 'ยังโหลดผลการแข่งขันปีที่แล้วไม่ได้ ลองรีเฟรชอีกครั้ง';
  }
}

function on2025RaceChange() {
  const raceId = document.getElementById('sel2025Race').value;
  const currentRace = globalRaces.find(function(r) { return r.id === raceId; });
  const container = document.getElementById('content2025');
  if (!currentRace) { container.style.display = 'none'; return; }
  container.style.display = 'block';
  currentArchiveMedia = currentRace.media || null;
  archiveShowAllRace = false;

  const ar = archiveRoundForRace(raceId);
  const info = (typeof CIRCUIT_INFO !== 'undefined' && CIRCUIT_INFO[ar.mainId]) || {};
  const sub = document.getElementById('archiveSubtitle');
  if (sub) sub.textContent = (info.gp ? info.gp + ' ' + ARCHIVE_YEAR + ' · ' : '') + 'ผลการแข่งขันปีที่แล้วของสนามนี้';

  const token = ++archiveRequestToken;
  currentArchiveData = 'loading';
  switchArchiveMode(currentArchiveMode, true);
  loadArchiveData(ar.round).then(function(data) {
    if (token !== archiveRequestToken) return;
    currentArchiveData = data ? Object.assign({ gpName: info.gp }, data) : null;
    renderArchiveView();
  }).catch(function(e) {
    if (token !== archiveRequestToken) return;
    console.warn('Archive load failed:', e && e.message);
    currentArchiveData = null;
    renderArchiveView();
  });
}

function switchArchiveMode(mode, skipHaptic) {
  if (!skipHaptic) triggerHaptic();
  currentArchiveMode = mode;
  const btnQuali = document.getElementById('segBtnQuali');
  const btnRace = document.getElementById('segBtnRace');
  if (btnQuali) btnQuali.className = 'archive-seg-btn' + (mode === 'quali2025' ? ' active-quali' : '');
  if (btnRace) btnRace.className = 'archive-seg-btn' + (mode === 'race2025' ? ' active-race' : '');
  renderArchiveView();
}

function openActiveArchivePreview() {
  const m = currentArchiveMedia || {};
  if (!m[currentArchiveMode] || m[currentArchiveMode].trim() === "") return;
  openMediaPreview2025(currentArchiveMode);
}

function refreshRaceCenter() {
  triggerHaptic();
  if (isRefreshing) return;
  isRefreshing = true;

const refreshBtns = document.querySelectorAll('.fa-rotate');
  refreshBtns.forEach(btn => btn.classList.add('fa-spin'));

  callGAS("getInitData").then(function(data) {
    isRefreshing = false;
    refreshBtns.forEach(btn => btn.classList.remove('fa-spin'));
    if(!data) return;
    
    localStorage.setItem('f1_cached_data', JSON.stringify(data));
    renderUI(data); // renderUI จะโหลดสนามใน Race Context ให้แท็บ TELEMETRY ใหม่อัตโนมัติ

    showToast('อัปเดตข้อมูลและรูปภาพล่าสุดแล้ว!', 'success');
}).catch(function(err) { 
    isRefreshing = false;
    refreshBtns.forEach(btn => btn.classList.remove('fa-spin'));
    showToast('Error: ' + err, 'error'); 
  });
}

async function loadOpenF1Meetings() {
  const rSel = document.getElementById('selResultsRace');
  if (!rSel) return;
  
  rSel.innerHTML = '<option value="" disabled selected>-- กำลังโหลดข้อมูลสนาม 2026 --</option>';
  
  try {
        let meetings = null;
    const cachedMeetings = sessionStorage.getItem('openF1_meetings_2026');
    
    if (cachedMeetings) {
      meetings = JSON.parse(cachedMeetings);
    } else {
      meetings = await fetchOpenF1Cached('https://api.openf1.org/v1/meetings?year=2026', 600000);
      sessionStorage.setItem('openF1_meetings_2026', JSON.stringify(meetings));
    }

    const now = new Date();
    const startedMeetings = (Array.isArray(meetings) ? meetings : []).filter(m => {
      const startDate = new Date(m.date_start);
      const isTesting = (m.meeting_name || '').toLowerCase().includes('testing');
      return startDate <= now && !isTesting;
    });
    
    if (startedMeetings.length === 0) {
      rSel.innerHTML = '<option value="" disabled selected>-- ยังไม่มีสนามที่ทำการแข่งขันในปี 2026 --</option>';
      return;
    }

    startedMeetings.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
    
    let opts = '<option value="" disabled selected>-- เลือกสนาม --</option>';
    startedMeetings.forEach(m => {
      opts += `<option value="${m.meeting_key}" data-name="${escapeHtml(m.meeting_name || '')}">🏁 ${escapeHtml(m.meeting_name || '')}</option>`;
});
    rSel.innerHTML = opts;

    // เลือก meeting ที่ตรงกับสนามใน Race Context (แทนการเลือกสนามล่าสุดเสมอ)
    applyRaceContextToResults(true);

  } catch (error) {
    console.error('OpenF1 Meetings Error:', error);
    // หากโดน Block (429) หรือมีปัญหาขัดข้อง ให้แสดงข้อความนี้
    rSel.innerHTML = '<option value="" disabled selected>เชื่อมต่อฐานข้อมูลล่าช้า (API Limit)</option>';
  }
}

async function onResultsRaceChange() {
  const rSel = document.getElementById('selResultsRace');
  const meetingKey = rSel.value;
  if (!meetingKey) return;
  
  const btnGroup = document.getElementById('resultsSessionBtnGroup');
  btnGroup.innerHTML = '<span class="text-secondary small"><i class="fa-solid fa-spinner fa-spin me-2"></i>กำลังโหลด Sessions...</span>';
  
  try {
        const sessions = await fetchOpenF1Cached(`https://api.openf1.org/v1/sessions?meeting_key=${meetingKey}`, 300000);
    
    const now = new Date();
    
    const startedSessions = (Array.isArray(sessions) ? sessions : []).filter(s => {
      return new Date(s.date_start) <= now;
    });
    
    startedSessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
    
    if (startedSessions.length === 0) {
      btnGroup.innerHTML = '';
      document.getElementById('resultsSessionDataList').innerHTML = '<div class="text-center text-secondary py-4">ยังไม่มีเซสชันที่เริ่มแข่งขันในสนามนี้</div>';
      return;
    }

    const lastIdx = startedSessions.length - 1;
    btnGroup.innerHTML = startedSessions.map((s, index) => 
      `<button class="btn btn-sm btn-outline-secondary rounded-pill px-3 py-1 ${index === lastIdx ? 'active text-white border-white' : ''}" style="font-family: 'Rajdhani', sans-serif; font-weight: 700;" onclick="loadResultsSessionData('${s.session_key}', this)">${s.session_name.toUpperCase()}</button>`
    ).join('');
    
    loadResultsSessionData(startedSessions[lastIdx].session_key, btnGroup.lastElementChild);
    
  } catch (error) {
    btnGroup.innerHTML = '<span class="text-danger small">โหลดเซสชันล้มเหลว</span>';
  }
}

function refreshTelemetryDashboard(sessionKey = 'latest') {
  triggerHaptic();
  
  if (typeof loadTelemetryHUD === 'function') {
    loadTelemetryHUD(sessionKey);
  } else {
    console.warn("ไม่พบฟังก์ชัน loadTelemetryHUD กรุณาตรวจสอบไฟล์ api-service.js");
  }
}
