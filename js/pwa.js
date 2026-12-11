// ====================================================================
// 📲 PWA EXTRAS: ปุ่มติดตั้งแอป + เพิ่มเวลาปิดรับคำทายลงปฏิทิน (.ics)
// ====================================================================

const PWA_INSTALL_DISMISS_KEY = 'f1_install_dismissed_at';
const PWA_INSTALL_SNOOZE_DAYS = 7;
let pwaDeferredPrompt = null;

function pwaIsStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
}

function pwaIsIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function pwaInstallSnoozed() {
  const t = parseInt(localStorage.getItem(PWA_INSTALL_DISMISS_KEY) || '0', 10);
  return t && (Date.now() - t) < PWA_INSTALL_SNOOZE_DAYS * 86400000;
}

function pwaShowInstallBanner(mode) {
  const el = document.getElementById('installBanner');
  if (!el || pwaIsStandalone() || pwaInstallSnoozed()) return;
  el.dataset.mode = mode;
  el.classList.remove('d-none');
}

function pwaHideInstallBanner() {
  const el = document.getElementById('installBanner');
  if (el) el.classList.add('d-none');
}

function dismissInstallBanner() {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  localStorage.setItem(PWA_INSTALL_DISMISS_KEY, String(Date.now()));
  pwaHideInstallBanner();
}

function handleInstallClick() {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  if (pwaDeferredPrompt) {
    const p = pwaDeferredPrompt;
    pwaDeferredPrompt = null;
    p.prompt();
    (p.userChoice || Promise.resolve({})).then(function(choice) {
      if (choice && choice.outcome === 'accepted') pwaHideInstallBanner();
    });
    return;
  }
  openInstallGuide();
}

function openInstallGuide() {
  const m = document.getElementById('installGuide');
  if (!m) return;
  const ios = pwaIsIOS();
  m.querySelectorAll('[data-os]').forEach(function(s) {
    s.style.display = (s.dataset.os === (ios ? 'ios' : 'android')) ? '' : 'none';
  });
  m.classList.add('show');
}

function closeInstallGuide() {
  const m = document.getElementById('installGuide');
  if (m) m.classList.remove('show');
}

window.addEventListener('beforeinstallprompt', function(e) {
  e.preventDefault();
  pwaDeferredPrompt = e;
  pwaShowInstallBanner('prompt');
});

window.addEventListener('appinstalled', function() {
  pwaDeferredPrompt = null;
  pwaHideInstallBanner();
  if (typeof showToast === 'function') showToast('ติดตั้งแอปเรียบร้อย 🏁', 'success');
});

document.addEventListener('DOMContentLoaded', function() {
  // iPhone/iPad ไม่มีปุ่มติดตั้งอัตโนมัติ → แสดงแบนเนอร์พร้อมวิธีติดตั้ง
  if (pwaIsIOS()) pwaShowInstallBanner('ios');
});

// --------------------------------------------------------------------
// 📅 ปฏิทิน: สร้างไฟล์ .ics ของเวลาปิดรับคำทายทุกสนามที่ยังไม่ถึงกำหนด
// --------------------------------------------------------------------

function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function icsDate(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// ตัดบรรทัดยาวเกิน 75 ไบต์ตามมาตรฐาน iCalendar (ภาษาไทยใช้ 3 ไบต์ต่อตัวอักษร)
function icsFold(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = unescape(encodeURIComponent(ch)).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function buildDeadlineIcs(races) {
  const appUrl = location.href.split('#')[0].split('?')[0];
  const stamp = icsDate(new Date());
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//F1 Predictor//Deadlines//TH',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:F1 Predictor – ปิดรับคำทาย'
  ];
  races.forEach(function(item) {
    const end = item.dt;
    const start = new Date(end.getTime() - 15 * 60000);
    const isSprint = item.race.type === 'Sprint' || /-SPRINT$/i.test(item.race.id);
    const name = String(item.race.name || item.race.id);
    const title = '⏰ ปิดรับคำทาย: ' + name + (isSprint && !/sprint/i.test(name) ? ' (Sprint)' : '');
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + String(item.race.id).replace(/[^A-Za-z0-9-]/g, '') + '-deadline@f1predictor',
      'DTSTAMP:' + stamp,
      'DTSTART:' + icsDate(start),
      'DTEND:' + icsDate(end),
      'SUMMARY:' + icsEscape(title),
      'DESCRIPTION:' + icsEscape('ส่งโพยให้ทันก่อนหมดเวลา\n' + appUrl),
      'URL:' + appUrl,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape('พรุ่งนี้ปิดรับคำทาย ' + name), 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape('อีก 1 ชั่วโมงปิดรับคำทาย ' + name), 'TRIGGER:-PT45M', 'END:VALARM',
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

function getUpcomingDeadlines() {
  const now = Date.now();
  const list = (typeof globalRaces !== 'undefined' ? globalRaces : []) || [];
  return list
    .filter(function(r) { return r && r.deadline && String(r.status || '').toUpperCase() !== 'CALCULATED'; })
    .map(function(r) { return { race: r, dt: parseThaiDeadline(r.deadline) }; })
    .filter(function(x) { return x.dt && !isNaN(x.dt.getTime()) && x.dt.getTime() > now; })
    .sort(function(a, b) { return a.dt - b.dt; });
}

function addDeadlinesToCalendar() {
  if (typeof triggerHaptic === 'function') triggerHaptic();
  const items = getUpcomingDeadlines();
  if (!items.length) {
    showToast('ยังไม่มีสนามที่กำหนดเวลาปิดรับคำทาย', 'error');
    return;
  }
  const ics = buildDeadlineIcs(items);
  const fileName = 'f1-predictor-deadlines.ics';
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });

  if (pwaIsIOS()) {
    // iOS เปิดไฟล์ .ics แล้วขึ้นหน้าต่าง "เพิ่มทั้งหมด" ของแอปปฏิทินเอง
    const reader = new FileReader();
    reader.onload = function() { window.location.href = reader.result; };
    reader.readAsDataURL(blob);
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
  }
  showToast('เพิ่ม ' + items.length + ' สนามลงปฏิทิน · แตะเปิดไฟล์เพื่อบันทึก', 'success');
}
