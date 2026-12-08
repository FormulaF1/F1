// หน้า Race Center: ข้อมูลสนาม, คลังรูป 2025, OpenF1 telemetry/ผลเซสชัน
// (แยกมาจาก app-ui.js เดิม — ทุกไฟล์ใช้ตัวแปร/ฟังก์ชัน global ร่วมกัน ต้องโหลดตามลำดับใน index.html)

// ไอคอนยางแบบลายเส้น สีตามชนิดยาง (Hard ขาว / Medium เหลือง / Soft แดง)
function tyreIconSvg(color) {
  let spokes = '';
  for (let i = 0; i < 10; i++) {
    const ang = i * Math.PI / 5;
    spokes += '<line x1="' + (40 + 4 * Math.cos(ang)).toFixed(1) + '" y1="' + (32 + 7 * Math.sin(ang)).toFixed(1) + '" x2="' + (40 + 9.5 * Math.cos(ang)).toFixed(1) + '" y2="' + (32 + 17 * Math.sin(ang)).toFixed(1) + '"/>';
  }
  return '<svg class="rc-tyre-ic" viewBox="0 0 56 64" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M40 4H18C9 4 4 17 4 32s5 28 14 28h22"/>' +
    '<ellipse cx="40" cy="32" rx="12" ry="28"/>' +
    '<ellipse cx="40" cy="32" rx="9.5" ry="21"/>' +
    '<ellipse cx="40" cy="32" rx="4" ry="7.5"/>' + spokes +
    '<circle cx="40" cy="32" r="1.6" fill="' + color + '"/>' +
  '</svg>';
}

function renderTyreCompounds(tireStr) {
  const matches = String(tireStr || '').toUpperCase().match(/C\d/g);
  if (!matches || matches.length === 0) return '';
  const sorted = matches.filter(function(v, i, a) { return a.indexOf(v) === i; })
    .sort(function(a, b) { return parseInt(a.slice(1)) - parseInt(b.slice(1)); });
  return sorted.map(function(comp, idx) {
    let name = 'Medium', color = '#f5c518';
    if (idx === 0 && sorted.length > 1) { name = 'Hard'; color = '#ffffff'; }
    else if (idx === sorted.length - 1 && sorted.length > 1) { name = 'Soft'; color = '#e8332a'; }
    return '<div class="rc-tyre">' + tyreIconSvg(color) + '<b>' + comp + '</b><span>' + name + '</span></div>';
  }).join('');
}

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
  const tiresEl = document.getElementById('rcTires');
  if (tiresEl) tiresEl.innerHTML = renderTyreCompounds(info.tires || '');
  const tyresRow = document.getElementById('rcTyresRow');
  if (tyresRow) tyresRow.style.display = tiresEl && tiresEl.innerHTML ? '' : 'none';
  const winEl = document.getElementById('rcPrevWinners');
  if (winEl) winEl.textContent = info.prevWinners || '-';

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
let archiveShowAll = false;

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

// ---------- แท็บ RACE / QUALIFYING: รายชื่อแบบตารางคะแนน ส่วนหัวเป็นรถของผู้ชนะ/โพล ----------
function archiveRaceValue(r, i) {
  if (r.Time && r.Time.time) return { val: r.Time.time, lbl: i === 0 ? 'TIME' : 'GAP' };
  const st = String(r.status || '');
  if (/^Lapped$/i.test(st)) return { val: '+1 Lap', lbl: 'LAPPED' };
  if (/^\+\d+ Laps?$/i.test(st)) return { val: st, lbl: 'LAPPED' };
  if (/disqualified/i.test(st)) return { val: 'DSQ', lbl: 'STATUS' };
  if (/did not start|withdrew/i.test(st)) return { val: 'DNS', lbl: 'STATUS' };
  return { val: 'DNF', lbl: 'STATUS' };
}

// รถ F1 มุมมองจากด้านบน (หัวรถชี้ลง) สีตามทีม ใช้แทนรูปจริงจนกว่าจะมีรูปใน TEAM_CARS_TOP
function archiveTopCarSvg(color) {
  const c = color || '#888';
  return '<svg viewBox="0 0 200 460" aria-hidden="true">' +
    '<defs>' +
      '<linearGradient id="arBody" x1="0" x2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".55"/><stop offset=".5" stop-color="' + c + '"/><stop offset="1" stop-color="' + c + '" stop-opacity=".55"/></linearGradient>' +
      '<linearGradient id="arTyre" x1="0" x2="1"><stop offset="0" stop-color="#0a0a0a"/><stop offset=".5" stop-color="#2a2a2a"/><stop offset="1" stop-color="#0a0a0a"/></linearGradient>' +
    '</defs>' +
    // ปีกหลัง
    '<rect x="38" y="8" width="124" height="30" rx="4" fill="#151515"/>' +
    '<rect x="44" y="12" width="112" height="10" rx="2" fill="' + c + '"/>' +
    '<rect x="44" y="25" width="112" height="8" rx="2" fill="#2b2b2b"/>' +
    '<rect x="36" y="6" width="6" height="40" rx="2" fill="#0d0d0d"/><rect x="158" y="6" width="6" height="40" rx="2" fill="#0d0d0d"/>' +
    // ยางหลัง + ช่วงล่าง
    '<path d="M58 78 L88 90 M58 110 L88 100 M142 78 L112 90 M142 110 L112 100" stroke="#1d1d1d" stroke-width="4"/>' +
    '<rect x="18" y="50" width="42" height="86" rx="12" fill="url(#arTyre)"/><rect x="140" y="50" width="42" height="86" rx="12" fill="url(#arTyre)"/>' +
    '<path d="M22 62h34M22 74h34M22 86h34M22 98h34M22 110h34M22 122h34M144 62h34M144 74h34M144 86h34M144 98h34M144 110h34M144 122h34" stroke="#3a3a3a" stroke-width="1.2"/>' +
    // ตัวถัง (ฝาครอบเครื่อง → ไซด์พอด → ห้องคนขับ → จมูก)
    '<path d="M86 40 H114 L120 120 Q150 150 152 200 L150 262 Q146 286 126 296 L118 300 L112 392 Q108 420 100 432 Q92 420 88 392 L82 300 L74 296 Q54 286 50 262 L48 200 Q50 150 80 120 Z" fill="url(#arBody)"/>' +
    '<path d="M100 42 V250" stroke="rgba(255,255,255,.35)" stroke-width="2"/>' +
    '<path d="M60 200 Q62 160 84 140 M140 200 Q138 160 116 140" stroke="rgba(0,0,0,.35)" stroke-width="3" fill="none"/>' +
    '<path d="M56 250 Q70 270 86 274 M144 250 Q130 270 114 274" stroke="rgba(0,0,0,.4)" stroke-width="3" fill="none"/>' +
    // ช่องอากาศ + ห้องคนขับ + halo
    '<ellipse cx="100" cy="214" rx="9" ry="12" fill="#0b0b0b"/>' +
    '<path d="M84 238 Q100 228 116 238 L114 286 Q100 296 86 286 Z" fill="#0c0c0c"/>' +
    '<circle cx="100" cy="254" r="9" fill="' + c + '" stroke="#000" stroke-width="2"/>' +
    '<path d="M82 236 Q100 222 118 236 M100 226 V292" stroke="#1a1a1a" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    // ยางหน้า + ปีกหน้า
    '<path d="M60 350 L90 340 M60 372 L90 362 M140 350 L110 340 M140 372 L110 362" stroke="#1d1d1d" stroke-width="4"/>' +
    '<rect x="22" y="320" width="38" height="78" rx="11" fill="url(#arTyre)"/><rect x="140" y="320" width="38" height="78" rx="11" fill="url(#arTyre)"/>' +
    '<path d="M30 420 Q100 404 170 420 L170 440 Q100 428 30 440 Z" fill="' + c + '"/>' +
    '<rect x="26" y="414" width="8" height="34" rx="2" fill="#0d0d0d"/><rect x="166" y="414" width="8" height="34" rx="2" fill="#0d0d0d"/>' +
  '</svg>';
}

function renderArchiveList(data, mode) {
  const isQuali = mode === 'quali2025';
  const rows = isQuali ? (data.quali || []) : (data.results || []);
  if (rows.length === 0) return '';
  const lead = archiveDriverMeta(rows[0]);
  // QUALIFYING: รถมุมบนครึ่งคัน (รูปจาก TEAM_CARS_TOP ถ้ามี ไม่งั้นวาดเป็น SVG สีทีม) · RACE: รูปผู้ชนะ
  const topImg = (typeof TEAM_CARS_TOP !== 'undefined' && TEAM_CARS_TOP[lead.team]) || '';
  let visual = '';
  if (isQuali) {
    visual = '<div class="ar-head-car">' + (topImg ? '<img src="' + topImg + '" alt="" decoding="async">' : archiveTopCarSvg(lead.color)) + '</div>';
  } else if (lead.heroImg) {
    visual = '<div class="ar-race-hero"><img src="' + lead.heroImg + '" alt="" decoding="async"></div>';
  }
  const gpTitle = escapeHtml((data.gpName || data.raceName) + ' ' + ARCHIVE_YEAR);
  const shown = archiveShowAll ? rows : rows.slice(0, 10);

  const qBest = function(q) { return parseLapTimeSec(q.Q3) || parseLapTimeSec(q.Q2) || parseLapTimeSec(q.Q1); };
  const pole = isQuali ? qBest(rows[0]) : null;

  let html = '<div class="ar-race" style="--tc:' + lead.color + ';">' +
    '<div class="ar-race-head">' +
      '<div class="ar-race-title">' + gpTitle + '<small>' + (isQuali ? 'Qualifying · Pole ' : 'Race · Winner ') + escapeHtml(lead.code) + '</small></div>' +
      visual + '<div class="ar-race-fade"></div>' +
    '</div><div class="ar-rows">';
  shown.forEach(function(r, i) {
    const d = archiveDriverMeta(r);
    let v;
    if (isQuali) {
      const t = qBest(r);
      const sess = r.Q3 ? 'Q3' : (r.Q2 ? 'Q2' : 'Q1');
      v = i === 0 ? { val: r.Q3 || r.Q2 || r.Q1 || '-', lbl: 'POLE' } : { val: (t && pole) ? '+' + (t - pole).toFixed(3) : '-', lbl: sess };
    } else {
      v = archiveRaceValue(r, i);
    }
    html += '<div class="ar-row">' +
      '<span class="ar-pos">' + String(r.position || i + 1).padStart(2, '0') + '</span>' +
      '<span class="ar-name"><b>' + escapeHtml(d.fullName) + '</b><span style="color:' + d.color + ';">' + escapeHtml(d.teamLabel) + '</span></span>' +
      '<span class="ar-val"><b>' + escapeHtml(v.val) + '</b><small>' + v.lbl + '</small></span>' +
    '</div>';
  });
  html += '</div>';
  if (rows.length > 10) {
    html += '<button type="button" class="ar-more" onclick="toggleArchiveShowAll()">' +
      (archiveShowAll ? 'แสดงเฉพาะ 10 อันดับแรก <i class="fa-solid fa-chevron-up ms-1"></i>' : 'แสดงทั้งหมด ' + rows.length + ' คัน <i class="fa-solid fa-chevron-down ms-1"></i>') +
      '</button>';
  }
  return html + '</div>';
}

function toggleArchiveShowAll() {
  triggerHaptic();
  archiveShowAll = !archiveShowAll;
  renderArchiveView();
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
  const html = data ? renderArchiveList(data, currentArchiveMode) : '';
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
  archiveShowAll = false;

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
  if (currentArchiveMode !== mode) archiveShowAll = false;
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
