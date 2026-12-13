// =========================================================
// 🏅 สรุปสนาม + Badge / Streak
// - ข้อมูล: getSeasonRecap (ผลจริง + โพยทุกคน + คะแนน ของทุกสนามที่ตัดคะแนนแล้ว)
// - เหรียญ/สตรีคคำนวณในเครื่องทั้งหมด ไม่ต้องเพิ่มชีต
// - การ์ดสรุปสนาม: วาดลง canvas 1080×1350 แล้วแชร์ผ่านเมนูแชร์ของมือถือ (LINE ฯลฯ)
// =========================================================

// เหรียญทั้งหมด (need = ต้องทำกี่ครั้งถึงได้ 1 เหรียญ)
const RC_BADGES = [
  { key: 'grand_slam', icon: '🏆', name: 'Grand Slam', desc: 'P1–P4 เป๊ะทั้ง 4', color: '#ffcc00', need: 1 },
  { key: 'king', icon: '👑', name: 'King of the Weekend', desc: 'คะแนนสูงสุดประจำสนาม', color: '#ffcc00', need: 1 },
  { key: 'sniper', icon: '🎯', name: 'Sniper', desc: 'ทาย P1 ถูก 5 ครั้ง', color: '#e10600', need: 5 },
  { key: 'fastest', icon: '⚡', name: 'Fastest Finger', desc: 'ทาย Fastest Lap ถูก 3 ครั้ง', color: '#a855f7', need: 3 },
  { key: 'lone_wolf', icon: '🐺', name: 'Lone Wolf', desc: 'คนเดียวที่ทายถูก', color: '#38bdf8', need: 1 },
  { key: 'on_fire', icon: '🔥', name: 'On Fire', desc: 'ได้คะแนน 5 สนามติด', color: '#ff6a00', need: 5 },
  { key: 'comeback', icon: '🚀', name: 'Comeback', desc: 'ขึ้น 3 อันดับในสนามเดียว', color: '#22c55e', need: 1 },
  { key: 'sprint_master', icon: '🏁', name: 'Sprint Master', desc: 'สปรินต์ได้เต็ม', color: '#f472b6', need: 1 }
];
const RC_BADGE_MAP = {};
RC_BADGES.forEach(function(b) { RC_BADGE_MAP[b.key] = b; });

let rcState = { data: null, stats: null, promise: null };

function rcKey(name) {
  return typeof scoreDriverKey === 'function' ? scoreDriverKey(name) : String(name || '').trim().toLowerCase().split(/\s+/).pop();
}
function rcIsSprint(race) { return /sprint/i.test(race.type || '') || /-SPRINT$/i.test(race.id); }
function rcEsc(v) { return typeof escapeHtml === 'function' ? escapeHtml(v) : String(v == null ? '' : v); }

// ชื่อนักแข่งในแอปจากชื่อในชีต (เทียบด้วยนามสกุล)
function rcAppDriver(name) {
  if (!name) return '';
  if (typeof DRIVER_INFO !== 'undefined' && DRIVER_INFO[name]) return name;
  const k = rcKey(name);
  const hit = typeof DRIVER_INFO !== 'undefined' ? Object.keys(DRIVER_INFO).find(function(n) { return rcKey(n) === k; }) : null;
  return hit || name;
}
function rcCode(name) {
  const last = String(rcAppDriver(name) || '').trim().split(/\s+/).pop() || '';
  return last.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase();
}

// อันดับแบบคะแนนเท่ากันได้อันดับเดียวกัน
function rcRanks(totals) {
  const out = {};
  Object.keys(totals).forEach(function(n) {
    out[n] = 1 + Object.keys(totals).filter(function(o) { return totals[o] > totals[n]; }).length;
  });
  return out;
}

// ---------- คำนวณเหรียญ / สตรีค / สรุปทุกสนาม ----------
function rcCompute(data) {
  const races = (data && data.races) || [];
  const board = Array.isArray(globalLeaderboard) ? globalLeaderboard : [];
  const players = {};
  (Array.isArray(globalPlayers) ? globalPlayers : []).forEach(function(p) { players[p] = true; });
  board.forEach(function(r) { players[String(r[1])] = true; });
  races.forEach(function(rc) { rc.picks.forEach(function(p) { players[p.player] = true; }); });
  const names = Object.keys(players);

  // คะแนนตั้งต้น (ยกมาจากชีต Players) = คะแนนรวมในตาราง - คะแนนทุกสนาม
  const sumRecap = {};
  races.forEach(function(rc) { rc.picks.forEach(function(p) { sumRecap[p.player] = (sumRecap[p.player] || 0) + (Number(p.score) || 0); }); });
  const totals = {};
  names.forEach(function(n) {
    const row = board.find(function(r) { return String(r[1]) === n; });
    totals[n] = row ? (Number(row[2]) || 0) - (sumRecap[n] || 0) : 0;
  });

  const st = {};
  names.forEach(function(n) {
    st[n] = { badges: {}, gains: [], counts: { p1: 0, fl: 0 }, fire: 0, p1Streak: 0, p1Best: 0, fireBest: 0 };
  });
  const give = function(n, key, raceId) {
    st[n].badges[key] = (st[n].badges[key] || 0) + 1;
    st[n].gains.push({ key: key, raceId: raceId });
  };

  const summaries = [];
  races.forEach(function(rc) {
    const sprint = rcIsSprint(rc);
    const act = [rc.p1, rc.p2, rc.p3, rc.p4].map(rcKey);
    const actFl = rcKey(rc.fl);
    const byPlayer = {};
    rc.picks.forEach(function(p) { byPlayer[p.player] = p; });
    const before = rcRanks(totals);
    const scores = {};
    names.forEach(function(n) { scores[n] = byPlayer[n] ? Number(byPlayer[n].score) || 0 : null; });
    names.forEach(function(n) { totals[n] += scores[n] || 0; });
    const after = rcRanks(totals);
    const events = [];

    // ตำแหน่งที่ทายถูก
    const exactBy = {};
    rc.picks.forEach(function(p) {
      exactBy[p.player] = [p.p1, p.p2, p.p3, p.p4].map(function(d, i) { return !!act[i] && rcKey(d) === act[i]; });
    });

    names.forEach(function(n) {
      const s = st[n];
      const p = byPlayer[n];
      const ex = exactBy[n] || [false, false, false, false];
      const exact = ex.filter(Boolean).length;
      if (p && exact === 4) {
        give(n, sprint ? 'sprint_master' : 'grand_slam', rc.id);
        events.push({ type: sprint ? 'sprint_master' : 'grand_slam', player: n });
      }
      if (p && ex[0]) {
        s.counts.p1++;
        if (s.counts.p1 % 5 === 0) give(n, 'sniper', rc.id);
      }
      if (!sprint) s.p1Streak = (p && ex[0]) ? s.p1Streak + 1 : 0;
      s.p1Best = Math.max(s.p1Best, s.p1Streak);
      if (p && !sprint && actFl && rcKey(p.fl) === actFl) {
        s.counts.fl++;
        if (s.counts.fl % 3 === 0) give(n, 'fastest', rc.id);
      }
      s.fire = (scores[n] || 0) > 0 ? s.fire + 1 : 0;
      s.fireBest = Math.max(s.fireBest, s.fire);
      if (s.fire > 0 && s.fire % 5 === 0) give(n, 'on_fire', rc.id);
      if (p && before[n] - after[n] >= 3) { give(n, 'comeback', rc.id); events.push({ type: 'comeback', player: n, up: before[n] - after[n] }); }
    });

    // Lone Wolf: คนเดียวในกลุ่ม (อย่างน้อย 3 คนส่ง) ที่ทายตำแหน่งนั้นถูก
    if (rc.picks.length >= 3) {
      const wolves = {};
      [0, 1, 2, 3].forEach(function(i) {
        const right = rc.picks.filter(function(p) { return exactBy[p.player][i]; });
        if (right.length === 1) wolves[right[0].player] = wolves[right[0].player] || { pos: i + 1, driver: [rc.p1, rc.p2, rc.p3, rc.p4][i] };
      });
      Object.keys(wolves).forEach(function(n) {
        give(n, 'lone_wolf', rc.id);
        events.push({ type: 'lone_wolf', player: n, pos: wolves[n].pos, driver: wolves[n].driver });
      });
    }

    // King of the Weekend: คะแนนสูงสุดของสนาม (เฉพาะสนามหลัก)
    const best = Math.max.apply(null, [0].concat(rc.picks.map(function(p) { return Number(p.score) || 0; })));
    const kings = best > 0 ? rc.picks.filter(function(p) { return (Number(p.score) || 0) === best; }).map(function(p) { return p.player; }) : [];
    if (!sprint) kings.forEach(function(n) { give(n, 'king', rc.id); });

    // สตรีคน่าสนใจหลังสนามนี้
    names.forEach(function(n) { if (st[n].fire >= 3) events.push({ type: 'fire', player: n, n: st[n].fire }); });

    summaries.push({
      race: rc, sprint: sprint, kings: kings, best: best, events: events,
      rows: rc.picks.map(function(p) {
        return { player: p.player, score: Number(p.score) || 0, total: totals[p.player], move: before[p.player] - after[p.player] };
      }).sort(function(a, b) { return b.score - a.score || b.total - a.total; })
    });
  });

  return { players: st, summaries: summaries };
}

function loadSeasonRecap(force) {
  if (rcState.promise && !force) return rcState.promise;
  rcState.promise = callGAS('getSeasonRecap', {}, { useCache: true, ttl: 300000 }).then(function(res) {
    if (!res || !Array.isArray(res.races)) throw new Error('no recap');
    rcState.data = res;
    rcState.stats = rcCompute(res);
    return rcState.stats;
  }).catch(function(e) { rcState.promise = null; throw e; });
  return rcState.promise;
}

// เรียกหลังโหลดข้อมูลแอปเสร็จ (renderUI): ใส่สตรีคในตาราง + เช็กเหรียญใหม่
function refreshSeasonRecap() {
  rcState.promise = null;
  loadSeasonRecap(true).then(function() {
    const lb = document.getElementById('lbListContainer'), pod = document.getElementById('podiumContainer');
    if (typeof renderLeagueStandings === 'function') renderLeagueStandings(lb, pod);
    rcCheckNewBadges();
    if (typeof loadCommunityPredictions === 'function') rcUpdateShareBtn();
  }).catch(function() {});
}

// ---------- ตารางคะแนน: 🔥สตรีค + เหรียญล่าสุดต่อท้ายชื่อ ----------
function recapNameExtras(name) {
  const s = rcState.stats && rcState.stats.players[name];
  if (!s) return '';
  let html = '';
  if (s.fire >= 3) html += '<span class="rc-fire">🔥' + s.fire + '</span>';
  const lastRace = rcState.stats.summaries.length ? rcState.stats.summaries[rcState.stats.summaries.length - 1].race.id : null;
  const recent = s.gains.filter(function(g) { return g.raceId === lastRace; }).pop();
  if (recent) html += '<span class="rc-mini" title="' + rcEsc(RC_BADGE_MAP[recent.key].name) + '">' + RC_BADGE_MAP[recent.key].icon + '</span>';
  return html;
}

// ---------- โปรไฟล์ผู้เล่น: สตรีค + เหรียญ ----------
function rcProfileHtml(name) {
  const s = rcState.stats.players[name] || { badges: {}, counts: { p1: 0, fl: 0 }, fire: 0, p1Streak: 0, p1Best: 0 };
  const dots = '<div class="rc-dots">' + [0, 1, 2, 3, 4].map(function(i) { return '<i class="' + (i < Math.min(5, s.fire) ? '' : 'o') + '"></i>'; }).join('') + '</div>';
  let got = 0;
  const cells = RC_BADGES.map(function(b) {
    const n = s.badges[b.key] || 0;
    if (n) got++;
    let prog = '';
    if (!n) {
      const cur = b.key === 'sniper' ? s.counts.p1 : b.key === 'fastest' ? s.counts.fl : b.key === 'on_fire' ? s.fire : 0;
      const pct = Math.min(100, Math.round(cur / b.need * 100));
      prog = '<div class="rc-pg"><i style="width:' + pct + '%"></i></div><small>' + Math.min(cur, b.need) + '/' + b.need + '</small>';
    }
    return '<div class="rc-bd' + (n ? '' : ' lk') + '">' + (n > 1 ? '<span class="rc-x">×' + n + '</span>' : '') +
      '<div class="rc-m" style="--bc:' + b.color + '">' + b.icon + '</div><b>' + rcEsc(b.name) + '</b><small>' + rcEsc(b.desc) + '</small>' + prog + '</div>';
  }).join('');
  return '<div class="rc-prof">' +
    '<div class="rc-sk">' +
      '<div class="' + (s.fire >= 3 ? 'hot' : '') + '"><div class="e">🔥</div><b>' + s.fire + '</b><small>ได้คะแนนติดกัน</small>' + dots + '</div>' +
      '<div><div class="e">🎯</div><b>' + s.p1Streak + '</b><small>P1 ถูกติดกัน<br>(สถิติ ' + s.p1Best + ')</small></div>' +
    '</div>' +
    '<div class="rc-bh">BADGES <span>' + got + ' / ' + RC_BADGES.length + ' ปลดล็อกแล้ว</span></div>' +
    '<div class="rc-grid">' + cells + '</div></div>';
}

function recapInsertProfile(name, afterEl) {
  if (!afterEl) return;
  const holder = document.createElement('div');
  holder.className = 'rc-prof-holder';
  holder.innerHTML = '<div class="text-secondary small py-2">กำลังโหลดเหรียญ...</div>';
  afterEl.insertAdjacentElement('afterend', holder);
  loadSeasonRecap().then(function() {
    if (holder.isConnected) holder.innerHTML = rcProfileHtml(name);
  }).catch(function() { if (holder.isConnected) holder.innerHTML = ''; });
}

// ---------- ป๊อปอัปเมื่อได้เหรียญใหม่ ----------
function rcCheckNewBadges() {
  const me = localStorage.getItem('f1_player_name');
  const s = me && rcState.stats && rcState.stats.players[me];
  if (!s) return;
  const key = 'f1_badges_seen_' + me;
  const seenRaw = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify(s.badges));
  if (seenRaw === null) return; // ครั้งแรก: จำไว้เฉยๆ ไม่เด้งเหรียญเก่าทั้งหมด
  let seen = {};
  try { seen = JSON.parse(seenRaw) || {}; } catch (e) {}
  const fresh = RC_BADGES.filter(function(b) { return (s.badges[b.key] || 0) > (seen[b.key] || 0); });
  if (!fresh.length) return;
  const b = fresh[0];
  const gain = s.gains.filter(function(g) { return g.key === b.key; }).pop();
  rcShowUnlock(b, gain ? gain.raceId : null, fresh.length - 1);
}

function rcShowUnlock(b, raceId, more) {
  const sum = raceId && rcState.stats.summaries.find(function(x) { return x.race.id === raceId; });
  const holders = Object.keys(rcState.stats.players).filter(function(n) { return rcState.stats.players[n].badges[b.key]; }).length;
  const el = document.createElement('div');
  el.className = 'rc-ov';
  el.innerHTML = '<div class="rc-pop"><div class="rc-pop-k">BADGE UNLOCKED</div><div class="rc-pop-big" style="--bc:' + b.color + '">' + b.icon + '</div>' +
    '<div class="rc-pop-t">' + rcEsc(b.name.toUpperCase()) + '</div><div class="rc-pop-d">' + rcEsc(b.desc) + (sum ? ' · ' + rcEsc(rcRaceTitle(sum.race)) : '') + '</div>' +
    '<div class="rc-pop-s">' + (holders <= 1 ? 'มีแค่คุณคนเดียวในกลุ่มที่ได้เหรียญนี้' : 'มี ' + holders + ' คนในกลุ่มที่ได้เหรียญนี้') + (more > 0 ? ' · และอีก ' + more + ' เหรียญ' : '') + '</div>' +
    (sum ? '<button type="button" class="rc-btn rc-btn-y" data-act="share">เยี่ยม! แชร์ให้เพื่อนดู</button>' : '') +
    '<button type="button" class="rc-btn rc-btn-g" data-act="close">ปิด</button></div>';
  el.addEventListener('click', function(e) {
    const act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (e.target === el || act === 'close') el.remove();
    if (act === 'share') { el.remove(); openRaceShare(raceId); }
  });
  document.body.appendChild(el);
}

// ---------- การ์ดสรุปสนาม ----------
function rcRaceTitle(race) {
  const n = String(race.name || race.id).replace(/\s*\(.*?\)\s*/g, '').trim();
  return /grand prix|gp$/i.test(n) ? n : n + ' GP';
}
function rcRoundOf(race) {
  const mainId = String(race.id).replace(/-SPRINT$/i, '-MAIN');
  const mains = (Array.isArray(globalRaces) ? globalRaces : []).filter(function(r) { return r.id.includes('-MAIN') || r.type === 'Main'; });
  const idx = mains.findIndex(function(r) { return r.id === mainId; });
  return idx >= 0 ? idx + 1 : (parseInt((mainId.match(/R(\d+)/i) || [])[1], 10) || '');
}
function rcNextRace() {
  const list = Array.isArray(globalRaces) ? globalRaces : [];
  return list.find(function(r) { return String(r.status).toUpperCase() === 'OPEN'; }) ||
    list.find(function(r) { return !/CALCULATED|CLOSED/i.test(String(r.status)); }) || null;
}
function rcThaiDeadline(race) {
  const d = race && race.deadline && typeof parseThaiDeadline === 'function' ? parseThaiDeadline(race.deadline) : null;
  if (!d || isNaN(d.getTime())) return '';
  const days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const mons = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return 'ปิดรับ ' + days[d.getDay()] + ' ' + d.getDate() + ' ' + mons[d.getMonth()] + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// ไฮไลต์สูงสุด 3 อย่าง
function rcHighlights(sum) {
  const out = [];
  const seen = {};
  const add = function(t, who) { if (out.length < 3 && !seen[who + t]) { seen[who + t] = 1; out.push(t); } };
  sum.events.filter(function(e) { return e.type === 'grand_slam' || e.type === 'sprint_master'; }).forEach(function(e) { add('🎯 ' + e.player + ' P1–P4 เป๊ะ', e.player); });
  sum.events.filter(function(e) { return e.type === 'lone_wolf'; }).forEach(function(e) { add('🐺 ' + e.player + ' คนเดียวทาย ' + rcCode(e.driver) + ' P' + e.pos, e.player); });
  sum.events.filter(function(e) { return e.type === 'comeback'; }).forEach(function(e) { add('🚀 ' + e.player + ' ขึ้น ' + e.up + ' อันดับ', e.player); });
  sum.events.filter(function(e) { return e.type === 'fire'; }).sort(function(a, b) { return b.n - a.n; }).slice(0, 1).forEach(function(e) { add('🔥 ' + e.player + ' ' + e.n + ' สนามติด', e.player); });
  return out;
}

function rcLoadImg(src) {
  return new Promise(function(res) {
    if (!src) return res(null);
    const im = new Image();
    im.onload = function() { res(im); };
    im.onerror = function() { res(null); };
    im.src = src;
  });
}
function rcRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function rcFit(ctx, text, maxW) {
  let t = String(text);
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
  return t === String(text) ? t : t.slice(0, -1) + '…';
}

// วาดการ์ด 1080×1350 (วาดบนพิกัด 390×488 แล้วขยาย)
async function rcDrawCard(sum) {
  const W = 390, H = 488, S = 1080 / W;
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);
  try {
    await Promise.all([
      document.fonts.load('900 30px "Titillium Web"'), document.fonts.load('700 12px "Titillium Web"'),
      document.fonts.load('600 16px Kanit'), document.fonts.load('400 12px Kanit'), document.fonts.load('300 12px Kanit')
    ]);
  } catch (e) {}
  const race = sum.race;
  const T = function(w, px) { return w + ' ' + px + 'px "Titillium Web", sans-serif'; };
  const K = function(w, px) { return w + ' ' + px + 'px Kanit, sans-serif'; };

  // พื้นหลัง
  ctx.fillStyle = '#0b0b0f'; ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, W * 0.9);
  g.addColorStop(0, '#8a1538'); g.addColorStop(1, 'rgba(138,21,56,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(0, H, 0, 0, H, W * 0.8);
  g.addColorStop(0, 'rgba(225,6,0,0.22)'); g.addColorStop(1, 'rgba(225,6,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const L = 20, R = W - 20;
  ctx.textBaseline = 'alphabetic';
  // หัว
  ctx.font = T(700, 10); ctx.fillStyle = '#e10600'; ctx.fillText('F1', L, 30);
  const f1w = ctx.measureText('F1 ').width;
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillText('PREDICT LEAGUE', L + f1w, 30);
  const dl = race.deadline || ((globalRaces || []).find(function(r) { return r.id === race.id; }) || {}).deadline;
  const rd = dl && typeof parseThaiDeadline === 'function' ? parseThaiDeadline(dl) : null;
  if (rd && !isNaN(rd.getTime())) {
    const m = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const sun = new Date(rd.getTime() + (rd.getDay() === 6 ? 1 : rd.getDay() === 5 ? 2 : 0) * 864e5);
    ctx.textAlign = 'right'; ctx.fillText(sun.getDate() + ' ' + m[sun.getMonth()] + ' ' + sun.getFullYear(), R, 30); ctx.textAlign = 'left';
  }
  ctx.font = K(600, 11); ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('ROUND ' + rcRoundOf(race) + (sum.sprint ? ' · SPRINT' : '') + ' · สรุปผลสนาม', L, 56);
  ctx.font = T(900, 30); ctx.fillStyle = '#fff';
  ctx.fillText(rcFit(ctx, rcRaceTitle(race).toUpperCase(), R - L), L, 86);

  // ผู้ชนะสนาม
  let y = 98;
  rcRound(ctx, L, y, R - L, 54, 14);
  g = ctx.createLinearGradient(L, 0, R, 0); g.addColorStop(0, 'rgba(255,204,0,0.16)'); g.addColorStop(1, 'rgba(255,204,0,0.02)');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(255,204,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.font = K(400, 24); ctx.fillText('👑', L + 10, y + 36);
  const kingName = sum.kings.length ? sum.kings.join(', ') : '–';
  ctx.font = T(900, 28); const scW = ctx.measureText('+' + sum.best).width;
  ctx.font = T(900, 11); const ptW = ctx.measureText(' PTS').width;
  ctx.font = K(600, 17); ctx.fillStyle = '#fff'; ctx.fillText(rcFit(ctx, kingName, R - L - 70 - scW - ptW), L + 48, y + 24);
  const loc = rcRaceTitle(race).replace(/\s*(grand prix|gp)$/i, '');
  const kingBadge = sum.kings.length ? rcState.stats.players[sum.kings[0]].gains.filter(function(x) { return x.raceId === race.id && x.key !== 'king'; })[0] : null;
  ctx.font = K(300, 11); ctx.fillStyle = '#ffcc00';
  ctx.fillText(rcFit(ctx, (sum.sprint ? 'Sprint Winner' : 'King of ' + loc) + (kingBadge ? ' · ' + RC_BADGE_MAP[kingBadge.key].icon + ' ปลดล็อก ' + RC_BADGE_MAP[kingBadge.key].name : ''), R - L - 70 - scW - ptW), L + 48, y + 42);
  ctx.textAlign = 'right'; ctx.font = T(900, 11); ctx.fillText('PTS', R - 12, y + 36);
  ctx.font = T(900, 28); ctx.fillText('+' + sum.best, R - 12 - ptW, y + 37); ctx.textAlign = 'left';

  // ผลจริง P1–P4 + FL
  y = 162;
  const slots = [['P1', race.p1], ['P2', race.p2], ['P3', race.p3], ['P4', race.p4]];
  if (!sum.sprint && race.fl) slots.push(['FL', race.fl]);
  const gap = 6, cw = (R - L - gap * (slots.length - 1)) / slots.length;
  const imgs = await Promise.all(slots.map(function(sl) {
    const info = typeof DRIVER_INFO !== 'undefined' ? DRIVER_INFO[rcAppDriver(sl[1])] : null;
    return rcLoadImg(info ? (info.pickImg || info.headshot) : '');
  }));
  slots.forEach(function(sl, i) {
    const x = L + i * (cw + gap);
    rcRound(ctx, x, y, cw, 64, 10);
    ctx.fillStyle = sl[0] === 'FL' ? 'rgba(160,32,240,0.15)' : 'rgba(255,255,255,0.06)'; ctx.fill();
    if (imgs[i]) {
      const ih = 42, iw = imgs[i].width / imgs[i].height * ih;
      ctx.drawImage(imgs[i], x + cw / 2 - iw / 2, y + 5, iw, ih);
    }
    ctx.font = 'italic ' + T(900, 11); ctx.fillStyle = sl[0] === 'FL' ? '#c77dff' : 'rgba(255,255,255,0.6)'; ctx.fillText(sl[0], x + 5, y + 13);
    ctx.font = T(900, 10); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(rcCode(sl[1]), x + cw / 2, y + 58); ctx.textAlign = 'left';
  });

  // ตารางคะแนนสนามนี้ Top 5
  y = 244;
  ctx.font = K(400, 9.5); ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText('อันดับสนามนี้', L, y);
  ctx.textAlign = 'right'; ctx.fillText('ขยับ', R - 88, y); ctx.fillText('สนามนี้', R - 44, y); ctx.fillText('รวม', R, y); ctx.textAlign = 'left';
  y += 6;
  sum.rows.slice(0, 5).forEach(function(r, i) {
    const cy = y + i * 27;
    ctx.font = T(900, 13); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillText(String(i + 1), L, cy + 18);
    ctx.font = K(400, 13); ctx.fillStyle = '#fff'; ctx.fillText(rcFit(ctx, r.player, R - L - 150), L + 24, cy + 18);
    ctx.font = T(700, 11); ctx.textAlign = 'right';
    if (r.move > 0) { ctx.fillStyle = '#22c55e'; ctx.fillText('▲' + r.move, R - 88, cy + 18); }
    else if (r.move < 0) { ctx.fillStyle = '#ef4444'; ctx.fillText('▼' + Math.abs(r.move), R - 88, cy + 18); }
    else { ctx.fillStyle = '#777'; ctx.fillText('–', R - 88, cy + 18); }
    ctx.font = T(900, 13); ctx.fillStyle = '#ffcc00'; ctx.fillText('+' + r.score, R - 44, cy + 18);
    ctx.font = T(700, 13); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(String(r.total), R, cy + 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(L, cy + 26, R - L, 1);
  });

  // ไฮไลต์ (ต่อท้ายตาราง)
  y = y + Math.min(5, sum.rows.length) * 27 + 14;
  let hx = L;
  ctx.font = K(400, 9.5);
  rcHighlights(sum).forEach(function(t) {
    const w = Math.min(R - hx, ctx.measureText(t).width + 18);
    if (w < 40) return;
    rcRound(ctx, hx, y, w, 20, 10); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(rcFit(ctx, t, w - 18), hx + 9, y + 14);
    hx += w + 4;
  });

  // แถบล่าง: สนามหน้า
  ctx.fillStyle = '#e10600'; ctx.fillRect(0, H - 34, W, 34);
  const nx = rcNextRace();
  ctx.font = K(600, 11); ctx.fillStyle = '#fff';
  ctx.fillText(nx ? 'สนามหน้า: ' + rcRaceTitle(nx) : 'จบฤดูกาลแล้ว · ขอบคุณที่ร่วมทายผล', L, H - 13);
  if (nx) { ctx.textAlign = 'right'; ctx.font = K(600, 10); ctx.fillText(rcThaiDeadline(nx), R, H - 13); ctx.textAlign = 'left'; }
  return cv;
}

function rcShareText(sum) {
  const lines = ['🏁 สรุปผล ' + rcRaceTitle(sum.race) + (sum.sprint ? ' (Sprint)' : '')];
  if (sum.kings.length) lines.push('👑 ' + sum.kings.join(', ') + ' +' + sum.best + ' PTS');
  lines.push('ผลจริง: ' + [sum.race.p1, sum.race.p2, sum.race.p3, sum.race.p4].map(rcCode).join(' · ') + (!sum.sprint && sum.race.fl ? ' · FL ' + rcCode(sum.race.fl) : ''));
  sum.rows.slice(0, 5).forEach(function(r, i) { lines.push((i + 1) + '. ' + r.player + ' +' + r.score + ' (รวม ' + r.total + ')'); });
  rcHighlights(sum).forEach(function(t) { lines.push(t); });
  const nx = rcNextRace();
  if (nx) lines.push('➡️ สนามหน้า ' + rcRaceTitle(nx) + ' ' + rcThaiDeadline(nx));
  return lines.join('\n');
}

let rcShareCtx = null;
async function openRaceShare(raceId) {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  const el = document.createElement('div');
  el.className = 'rc-ov rc-ov-sheet';
  el.innerHTML = '<div class="rc-sheet"><div class="rc-grab"></div><div class="rc-sheet-t">แชร์สรุปสนามลงกลุ่ม</div><div class="rc-sheet-s">สร้างเป็นรูป 1080×1350 พร้อมส่ง</div>' +
    '<div class="rc-prev"><div class="text-secondary small py-5 text-center">กำลังสร้างการ์ด...</div></div>' +
    '<button type="button" class="rc-btn rc-btn-line" data-act="share" disabled>💬 แชร์ไป LINE / แอปอื่น</button>' +
    '<div class="rc-row"><button type="button" class="rc-btn rc-btn-g" data-act="save" disabled>⬇️ บันทึกรูป</button><button type="button" class="rc-btn rc-btn-g" data-act="copy" disabled>📋 คัดลอกข้อความ</button></div></div>';
  document.body.appendChild(el);
  requestAnimationFrame(function() { el.classList.add('is-open'); });
  const close = function() { el.classList.remove('is-open'); setTimeout(function() { el.remove(); }, 250); };
  el.addEventListener('click', function(e) {
    if (e.target === el) return close();
    const act = e.target.closest && e.target.closest('[data-act]') && e.target.closest('[data-act]').getAttribute('data-act');
    if (act) rcShareAction(act);
  });
  try {
    const stats = await loadSeasonRecap();
    const sum = stats.summaries.find(function(s) { return s.race.id === raceId; });
    if (!sum) throw new Error('no race');
    const cv = await rcDrawCard(sum);
    const blob = await new Promise(function(r) { cv.toBlob(r, 'image/png'); });
    rcShareCtx = { blob: blob, text: rcShareText(sum), file: 'f1-recap-' + raceId.toLowerCase() + '.png' };
    const prev = el.querySelector('.rc-prev');
    prev.innerHTML = '';
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    img.alt = 'การ์ดสรุปสนาม';
    prev.appendChild(img);
    el.querySelectorAll('[data-act]').forEach(function(b) { b.disabled = false; });
  } catch (e) {
    el.querySelector('.rc-prev').innerHTML = '<div class="text-danger small py-5 text-center">สร้างการ์ดไม่สำเร็จ ลองใหม่อีกครั้ง</div>';
  }
}

async function rcShareAction(act) {
  const c = rcShareCtx;
  if (!c) return;
  if (act === 'share') {
    const file = new File([c.blob], c.file, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: c.text }); } catch (e) {}
      return;
    }
    act = 'save';
    if (typeof showToast === 'function') showToast('เครื่องนี้แชร์รูปตรงไม่ได้ บันทึกรูปให้แทน', 'success');
  }
  if (act === 'save') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(c.blob); a.download = c.file;
    document.body.appendChild(a); a.click(); a.remove();
  }
  if (act === 'copy') {
    try { await navigator.clipboard.writeText(c.text); if (typeof showToast === 'function') showToast('คัดลอกข้อความแล้ว', 'success'); }
    catch (e) { if (typeof showToast === 'function') showToast('คัดลอกไม่ได้', 'error'); }
  }
}

// ปุ่มแชร์ในหน้า COMMUNITY: แสดงเฉพาะสนามที่ประกาศผลแล้ว
function rcUpdateShareBtn() {
  const btn = document.getElementById('cmShareBtn');
  const sel = document.getElementById('selCommRace');
  if (!btn || !sel) return;
  const race = typeof getRaceById === 'function' ? getRaceById(sel.value) : null;
  btn.style.display = race && String(race.status).toUpperCase() === 'CALCULATED' ? '' : 'none';
}
function openRaceShareFromCommunity() {
  const sel = document.getElementById('selCommRace');
  if (sel && sel.value) openRaceShare(sel.value);
}
