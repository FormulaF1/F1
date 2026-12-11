// ====================================================================
// 🧪 SMOKE TEST: เปิดแอปด้วยข้อมูลจำลอง แล้วเช็กว่าทุกหน้าแสดงผลได้ไม่มี error
// วิธีรัน:  npm install playwright && npx playwright install chromium && node tests/smoke.js
// ไม่ต่อ Google Sheet จริง (ข้อมูลทั้งหมดในไฟล์นี้เป็นข้อมูลปลอม)
// ====================================================================
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const NM = process.env.LOCAL_NODE_MODULES || ''; // ใช้ไฟล์ Bootstrap ในเครื่องแทน CDN (ถ้าเน็ตบล็อก CDN)
const names = ['Australia','China','Japan','Miami','Canada','Monaco','Barcelona','Austria','Great Britain','Belgium','Hungary','Netherlands','Italy','Spain Madrid','Azerbaijan','Bahrain','Singapore','United States','Mexico','Brazil','Las Vegas','Qatar','Abu Dhabi'];
const races = [];
names.forEach((n, i) => {
  const r = 'R' + String(i + 1).padStart(2, '0');
  const st = i < 21 ? 'CALCULATED' : (i === 21 ? 'OPEN' : 'UPCOMING');
  const mon = String(Math.min(12, 3 + Math.floor(i / 2.3))).padStart(2, '0');
  const dl = i === 21 ? '2026-12-13 18:00' : (i === 22 ? '2026-12-20 18:00' : '2026-' + mon + '-0' + (1 + i % 8) + ' 18:00');
  if (i === 5 || i === 21) races.push({ id: r + '-SPRINT', name: n + ' (Sprint)', type: 'Sprint', status: st, deadline: i === 21 ? '2026-12-12 15:00' : dl, trackInfo: {} });
  races.push({ id: r + '-MAIN', name: n, type: 'Main', status: st, deadline: dl, trackInfo: {} });
});
const D = { ANT: ['Andrea Kimi', 'Antonelli', 'mercedes'], RUS: ['George', 'Russell', 'mercedes'], PIA: ['Oscar', 'Piastri', 'mclaren'], NOR: ['Lando', 'Norris', 'mclaren'], VER: ['Max', 'Verstappen', 'red_bull'], LEC: ['Charles', 'Leclerc', 'ferrari'], HAM: ['Lewis', 'Hamilton', 'ferrari'] };
const pods = [['ANT', 'RUS', 'PIA'], ['VER', 'NOR', 'LEC'], ['LEC', 'HAM', 'NOR']];
const res = pos => ({ MRData: { total: '22', RaceTable: { Races: names.slice(0, 22).map((n, i) => { const c = pods[i % 3][pos - 1]; return { round: String(i + 1), raceName: n + ' Grand Prix', Results: [{ position: String(pos), Driver: { code: c, givenName: D[c][0], familyName: D[c][1] }, Constructor: { constructorId: D[c][2], name: D[c][2] } }] }; }) } } });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => localStorage.setItem('f1_player_name', 'Alice'));
  const p = await ctx.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith('http://app.test/')) { const f = path.join(ROOT, decodeURIComponent(new URL(url).pathname)); return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404, body: '' }); }
    if (NM && url.includes('bootstrap') && url.endsWith('.css')) return route.fulfill({ path: NM + '/bootstrap/dist/css/bootstrap.min.css', contentType: 'text/css' });
    if (NM && url.includes('bootstrap.bundle.min.js')) return route.fulfill({ path: NM + '/bootstrap/dist/js/bootstrap.bundle.min.js' });
    if (NM && url.includes('chart.js')) return route.fulfill({ path: NM + '/chart.js/dist/chart.umd.js' });
    if (!NM && /cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(url)) return route.continue();
    const J = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    if (url.includes('fonts.googleapis') || url.includes('fonts.gstatic')) return route.continue();
    if (url.includes('script.google.com')) { let body = {}; try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      if (body.action === 'getInitData') return J({ success: true, players: ['Alice','Bob','Cara'], races, leaderboard: [[1, 'Alice', 30, 5, 'Ferrari']] });
      if (body.action === 'getRaceBreakdown') { const sp = /SPRINT/.test(body.raceId); return J({ actual: { name: body.raceId, p1: 'Lando Norris', p2: 'Charles Leclerc', p3: 'Max Verstappen', p4: 'Lewis Hamilton', fl: sp ? '' : 'Lando Norris' }, userPred: { p1: 'Lando Norris', p2: 'Max Verstappen', p3: 'Charles Leclerc', p4: 'Lewis Hamilton', fl: sp ? '' : 'Lando Norris', score: sp ? 4 : 5 } }); }
      if (body.action === 'getCommunityPredictions') { if (/R05/.test(body.raceId)) return J({ locked: true, predictions: [] }); if (/R22/.test(body.raceId)) return J({ locked: false, msg: 'ซ่อนไว้', submitted: ['Pond','Tor','Beam','Jidapa'] }); return J({ locked: true, predictions: [
 { player: 'Pond', p1:'Lando Norris', p2:'Charles Leclerc', p3:'Max Verstappen', p4:'Lewis Hamilton', fl:'Lando Norris', score: 9 },
 { player: 'Jidapa', p1:'Lando Norris', p2:'Max Verstappen', p3:'Charles Leclerc', p4:'Lewis Hamilton', fl:'Lando Norris', score: 5 },
 { player: 'Tor', p1:'Max Verstappen', p2:'Lando Norris', p3:'Charles Leclerc', p4:'Lewis Hamilton', fl:'Lando Norris', score: 3 },
 { player: 'Beam', p1:'Charles Leclerc', p2:'Lewis Hamilton', p3:'George Russell', p4:'Oscar Piastri', fl:'George Russell', score: 0 }] }); }
      if (body.action === 'getUserSavedPrediction') return J(global.__saved ? { found: true, submittedAt: '10/12/2026 20:15:00', p1: 'Oscar Piastri', p2: 'Lando Norris', p3: '', p4: '', fl: '' } : { found: false });
      return J({ success: true, data: [] }); }
    if (url.includes('/2025.json')) return J({ MRData: { RaceTable: { Races: [{ round: '2', raceName: 'Chinese Grand Prix', Circuit: { circuitId: 'shanghai' } }, { round: '6', raceName: 'Miami Grand Prix', Circuit: { circuitId: 'miami' } }] } } });
    if (/2025\/2\/results/.test(url)) { const rows = [['Oscar','Piastri','PIA','mclaren','McLaren','1:30:55.026'],['Lando','Norris','NOR','mclaren','McLaren','+9.748'],['George','Russell','RUS','mercedes','Mercedes','+11.097'],['Max','Verstappen','VER','red_bull','Red Bull','+16.656'],['Esteban','Ocon','OCO','haas','Haas F1 Team','+49.969'],['Andrea Kimi','Antonelli','ANT','mercedes','Mercedes','+53.748'],['Alexander','Albon','ALB','williams','Williams','+56.321'],['Oliver','Bearman','BEA','haas','Haas F1 Team','+61.303'],['Lance','Stroll','STR','aston_martin','Aston Martin','+70.204'],['Carlos','Sainz','SAI','williams','Williams','+76.387'],['Isack','Hadjar','HAD','rb','RB F1 Team',null,'+1 Lap'],['Fernando','Alonso','ALO','aston_martin','Aston Martin',null,'Brakes']]; return J({ MRData: { RaceTable: { Races: [{ Results: rows.map((r,i)=>({ position: String(i+1), status: r[6]||'Finished', Time: r[5]?{time:r[5]}:undefined, Driver:{givenName:r[0],familyName:r[1],code:r[2]}, Constructor:{constructorId:r[3],name:r[4]} })) }] } } }); }
    if (/2025\/2\/qualifying/.test(url)) { const q=[['Oscar','Piastri','PIA','mclaren','McLaren','1:30.641'],['George','Russell','RUS','mercedes','Mercedes','1:30.723'],['Lando','Norris','NOR','mclaren','McLaren','1:30.793'],['Max','Verstappen','VER','red_bull','Red Bull','1:30.817'],['Lewis','Hamilton','HAM','ferrari','Ferrari','1:30.927'],['Charles','Leclerc','LEC','ferrari','Ferrari','1:30.970'],['Isack','Hadjar','HAD','rb','RB F1 Team','1:30.978'],['Andrea Kimi','Antonelli','ANT','mercedes','Mercedes','1:30.996'],['Yuki','Tsunoda','TSU','rb','RB F1 Team','1:31.030'],['Alexander','Albon','ALB','williams','Williams','1:31.088']]; return J({ MRData: { RaceTable: { Races: [{ QualifyingResults: q.map((r,i)=>({ position:String(i+1), Q3:r[5], Driver:{givenName:r[0],familyName:r[1],code:r[2]}, Constructor:{constructorId:r[3],name:r[4]} })) }] } } }); }
    if (/2026\.json/.test(url)) return J({ MRData: { RaceTable: { Races: names.map((n, i) => ({ round: String(i + 1), raceName: n + ' Grand Prix', date: '2026-0' + (3 + Math.floor(i / 4)) + '-1' + (i % 9), Circuit: { circuitId: i===1?'shanghai':(i===3?'miami':'c'+i), Location: { locality: n, country: n } } })) } } });
    if (url.includes('openf1.org/v1/sessions')) return J([{ session_name: 'Practice 3' }]);
    if (url.includes('openf1.org/v1/drivers')) return J([{driver_number:12,name_acronym:'ANT',team_colour:'27F4D2'},{driver_number:4,name_acronym:'NOR',team_colour:'FF8000'},{driver_number:1,name_acronym:'VER',team_colour:'3671C6'},{driver_number:16,name_acronym:'LEC',team_colour:'E8002D'}]);
    if (url.includes('openf1.org/v1/laps')) return J([{driver_number:12,duration_sector_1:24.812,duration_sector_2:27.9,duration_sector_3:39.5,st_speed:330},{driver_number:4,duration_sector_1:25.1,duration_sector_2:27.405,duration_sector_3:39.4,st_speed:331},{driver_number:1,duration_sector_1:25,duration_sector_2:27.6,duration_sector_3:39.117,st_speed:335},{driver_number:16,duration_sector_1:25.2,duration_sector_2:27.7,duration_sector_3:39.3,st_speed:338.4}]);
    let m = url.match(/2026\/results\/(\d)\.json/); if (m) return J(res(+m[1]));
    if (/2026\.json/.test(url)) return J({ MRData: { RaceTable: { Races: names.map((n, i) => ({ round: String(i + 1), raceName: n + ' Grand Prix', date: '2026-0' + (3 + Math.floor(i / 4)) + '-1' + (i % 9), Circuit: { Location: { locality: n, country: n } } })) } } });
    if (/openf1|jolpi/.test(url)) return J([]);
    return route.fulfill({ status: 404, body: '' });
  });
  const fail = [];
  const check = (ok, msg) => { console.log((ok ? '✅ ' : '❌ ') + msg); if (!ok) fail.push(msg); };
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(5000);
  await p.evaluate(() => { document.querySelectorAll('.modal.show').forEach(m => bootstrap.Modal.getInstance(m)?.hide()); });

  check(await p.locator('.lbx-card').count() > 0, 'STANDINGS: แสดงอันดับผู้เล่น');

  await p.evaluate(() => showTab('tab-pred', document.querySelectorAll('.f1-nav-link')[1])); await p.waitForTimeout(2000);
  check(await p.locator('#tab-pred .pd-slot').count() >= 4, 'PREDICT: มีช่อง P1-P4');

  await p.evaluate(() => showTab('tab-center', document.querySelectorAll('.f1-nav-link')[2])); await p.waitForTimeout(2500);
  check(await p.locator('#tab-center').isVisible(), 'TELEMETRY: เปิดได้');

  await p.evaluate(() => showTab('tab-schedule', document.querySelectorAll('.f1-nav-link')[3])); await p.waitForTimeout(2500);
  check(await p.locator('#scheduleListContainer > *').count() > 5, 'SCHEDULE: มีการ์ดสนาม');

  await p.evaluate(() => showTab('tab-community', document.querySelectorAll('.f1-nav-link')[4])); await p.waitForTimeout(800);
  await p.evaluate(() => setRaceContext('R06-MAIN')); await p.waitForTimeout(3000);
  check(await p.locator('#commContent .pred-ticket').count() === 4, 'COMMUNITY (ปิดรับแล้ว): แสดงโพยครบ 4 ใบ');
  await p.evaluate(() => setRaceContext('R22-MAIN')); await p.waitForTimeout(3000);
  check(await p.locator('#cmOpenArt .cm-chip').count() === 4, 'COMMUNITY (เปิดรับอยู่): แสดงชิปชื่อคนส่งแล้ว 4 คน');

  check(errs.length === 0, 'ไม่มี JavaScript error' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await b.close();
  if (fail.length) { console.log('\nไม่ผ่าน ' + fail.length + ' ข้อ'); process.exit(1); }
  console.log('\nผ่านทุกข้อ 🏁');
})();
