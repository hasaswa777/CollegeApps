/* Расписание НПК — app.js v6.0: зима, роли, преподаватель, единые настройки */

const SITE_URL = 'https://politech-nsk.ru/raspisanie/';
const BASE_URL = 'https://politech-nsk.ru';
const FILES_BASE = BASE_URL + '/raspisanie/schedules/';
const COURSE_URLS = [1, 2, 3, 4].map(n => FILES_BASE + 'course' + n + '.xlsx');
const PROXY = 'https://schedule-proxy.ivanushca99.workers.dev/?url=';
const APP_VERSION = '6.0';
const DAY_MS = 86400000;

const DAYS = ['ВОСКРЕСЕНЬЕ', 'ПОНЕДЕЛЬНИК', 'ВТОРНИК', 'СРЕДА', 'ЧЕТВЕРГ', 'ПЯТНИЦА', 'СУББОТА'];
const WEEK_DAYS = ['ПОНЕДЕЛЬНИК', 'ВТОРНИК', 'СРЕДА', 'ЧЕТВЕРГ', 'ПЯТНИЦА', 'СУББОТА'];
const BELLS = [
    { num: 1, halves: ['8:30 - 9:15', '9:25 - 10:10'] },
    { num: 2, halves: ['10:30 - 11:15', '11:25 - 12:10'] },
    { num: 3, halves: ['12:40 - 13:25', '13:35 - 14:20'] },
    { num: 4, halves: ['14:30 - 15:15', '15:25 - 16:10'] },
    { num: 5, halves: ['16:20 - 17:05', '17:15 - 18:00'] },
    { num: 6, halves: ['18:10 - 18:55', '19:05 - 19:50'] }
];

/* ---------- Хранилище ---------- */
const LS = localStorage;
function pStr(k, d) { const v = LS.getItem(k); return v == null ? d : v; }
function pBool(k, d) { const v = LS.getItem(k); return v == null ? d : v === '1'; }
function pSetBool(k, v) { LS.setItem(k, v ? '1' : '0'); }
function pInt(k, d) { const v = parseInt(LS.getItem(k), 10); return Number.isFinite(v) ? v : d; }
function pFloat(k, d) { const v = parseFloat(LS.getItem(k)); return Number.isFinite(v) ? v : d; }
function loadJSON(key, fallback) {
    try {
        const raw = LS.getItem(key);
        if (!raw) return fallback;
        const val = JSON.parse(raw);
        return (val && typeof val === 'object' && !Array.isArray(val)) ? val : fallback;
    } catch (e) { return fallback; }
}

/* ---------- Состояние ---------- */
let weeks = [], activeWeekKey = null, sheets = [], groupsDatabase = {}, groupsList = [], selectedGroupIndex = 0;
let currentViewMode = pStr('viewMode', 'day') === 'week' ? 'week' : 'day';
let currentTab = 'schedule';
let attendanceData = loadJSON('attendance', {});
let attendanceThreshold = Math.min(100, Math.max(0, pInt('attThreshold', 70)));
let lastUpdated = null, demoMode = false, statusBanner = null, isRefreshing = false, showTodayOverride = false;
let lastDateStr = getTodayString();
let courseFilter = pStr('courseFilter', 'all');
let searchQuery = '';
let role = pStr('role', 'student');
let onboardingDone = pBool('onboarding_done', false);
let teacherId = pStr('teacher_id', '');
let teacherTodayOnly = false, teacherQuery = '', classicOverride = false;
let showTodayButton = pBool('show_today_button', true);
let openOnStart = pBool('show_schedule_on_start', true);
let teachersCache = null, teachersCacheKey = null;

if (!onboardingDone && (LS.getItem('scheduleCache') || LS.getItem('theme'))) {
    role = 'student'; onboardingDone = true;
    LS.setItem('role', role); pSetBool('onboarding_done', true);
}

/* ---------- Утилиты ---------- */
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function pad2(n) { return String(n).padStart(2, '0'); }
function dateToStr(d) { return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear(); }
function shortDate(d) { return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1); }
function dateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
function fallbackMonday() { const n = new Date(); return n.getDay() === 0 ? addDays(mondayOf(n), 7) : mondayOf(n); }
function getTodayString() { return dateToStr(new Date()); }
function todayIdx() { return (new Date().getDay() + 6) % 7; }
function formatDateShort(ts) { const d = new Date(ts); return shortDate(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function formatAgo(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000) return 'только что';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' мин назад';
    return formatDateShort(ts);
}
function formatMins(m) { if (m < 60) return m + ' мин'; const h = Math.floor(m / 60), mm = m % 60; return h + ' ч' + (mm ? ' ' + mm + ' мин' : ''); }
function agoText() { if (demoMode) return 'демо-данные'; if (lastUpdated) return formatAgo(lastUpdated); return groupsList.length ? 'из кэша' : '—'; }
function mulberry(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- Недели ---------- */
function currentWeek() {
    const w = weeks.find(x => x.key === activeWeekKey);
    if (w) return w;
    const s = fallbackMonday();
    return { key: 'fallback', start: s.getTime(), end: addDays(s, 5).getTime(), label: '' };
}
function autoWeekKey() {
    const t = dateOnly(new Date());
    let w = weeks.find(x => t >= x.start && t <= x.end);
    if (!w) w = weeks.find(x => x.start > t);
    if (!w) w = weeks[weeks.length - 1];
    return w ? w.key : null;
}
function setActiveWeek(key) {
    const w = weeks.find(x => x.key === key);
    if (!w) return;
    activeWeekKey = w.key; sheets = w.sheets; groupsDatabase = w.db; groupsList = w.groups;
    const saved = pStr('selectedGroupName', '');
    let idx = groupsList.findIndex(g => g.name === saved);
    if (idx === -1) idx = 0;
    selectedGroupIndex = idx;
    if (groupsList[idx]) LS.setItem('selectedGroupName', groupsList[idx].name);
    const cur = groupsList[idx];
    if (cur && courseFilter !== 'all' && String(cur.course) !== courseFilter) courseFilter = String(cur.course);
    if (courseFilter !== 'all' && !groupsList.some(g => String(g.course) === courseFilter)) courseFilter = 'all';
    teachersCache = null; teachersCacheKey = null;
}

/* ---------- Темы ---------- */
function currentTheme() { const t = pStr('theme', 'dark'); return (t === 'light' || t === 'oled') ? t : 'dark'; }
function applyTheme(theme) {
    theme = theme || currentTheme();
    document.body.classList.toggle('light', theme === 'light');
    document.body.classList.toggle('oled', theme === 'oled');
    const meta = document.getElementById('meta-theme');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#EDF4FB' : (theme === 'oled' ? '#000000' : '#0B1D33'));
    WinterFX.apply();
}

/* ---------- Зимние эффекты ---------- */
const WinterFX = (function () {
    let treeC, snowC, tctx, sctx, W = 0, H = 0, dpr = 1, raf = 0, t0 = 0, elapsed = 0, running = false;
    let flakes = [], flakeCount = -1;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function params() {
        return {
            enabled: pBool('winter_enabled', true),
            snow: pBool('snow_enabled', true),
            tree: pBool('tree_enabled', true),
            intensity: Math.min(140, Math.max(15, pInt('winter_intensity', 60))),
            snowBlur: Math.min(6, Math.max(0, pFloat('winter_blur', 2.2))),
            treeBlur: Math.min(48, Math.max(0, pFloat('bg_tree_blur', 24))),
            treeDim: Math.min(.9, Math.max(0, pFloat('bg_tree_dim', .58))),
            twinkle: pBool('bg_tree_twinkle', true),
            theme: currentTheme()
        };
    }
    function ensure() {
        if (treeC) return;
        treeC = document.createElement('canvas'); treeC.className = 'fx-layer'; treeC.id = 'fx-tree';
        snowC = document.createElement('canvas'); snowC.className = 'fx-layer'; snowC.id = 'fx-snow';
        document.body.prepend(snowC); document.body.prepend(treeC);
        tctx = treeC.getContext('2d'); sctx = snowC.getContext('2d');
        resize();
        window.addEventListener('resize', resize);
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    }
    function resize() {
        dpr = Math.min(1.75, window.devicePixelRatio || 1);
        W = window.innerWidth; H = window.innerHeight;
        [treeC, snowC].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; });
        tctx.setTransform(dpr, 0, 0, dpr, 0, 0); sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (reduce) drawFrame(elapsed);
    }
    function buildFlakes(n) {
        const rnd = mulberry(20261203); const out = [];
        for (let i = 0; i < n; i++) {
            const roll = rnd(); const depth = roll < .5 ? 0 : roll < .82 ? 1 : 2;
            out.push({
                x0: rnd(), y0: rnd(),
                size: depth === 0 ? 1.1 + rnd() * 1.6 : depth === 1 ? 2.2 + rnd() * 1.9 : 3.8 + rnd() * 3.8,
                speed: depth === 0 ? 9 + rnd() * 10 : depth === 1 ? 20 + rnd() * 16 : 38 + rnd() * 28,
                amp: 3 + rnd() * (4 + depth * 7), sway: .2 + rnd() * .55, phase: rnd() * 6.283,
                spin: -18 + rnd() * 36, alpha: depth === 0 ? .22 + rnd() * .2 : depth === 1 ? .38 + rnd() * .24 : .62 + rnd() * .32,
                depth, par: .3 + depth * .45, crystal: depth === 2 || (depth === 1 && rnd() < .4), tw: .6 + rnd() * 1.8
            });
        }
        return out;
    }
    function drawTree(ctx, w, h, t, p) {
        const rnd = mulberry(772026);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0A1C30'); g.addColorStop(.6, '#12304C'); g.addColorStop(1, '#1D4059');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const treeH = h * .78, treeW = treeH * .66, cx = w * .5, baseY = h * .99, topY = baseY - treeH;
        ctx.fillStyle = 'rgba(217,236,251,.3)';
        ctx.beginPath(); ctx.ellipse(cx, baseY - treeH * .02, w * .7, treeH * .1, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#3A2A1C'; ctx.fillRect(cx - treeW * .05, baseY - treeH * .06, treeW * .1, treeH * .07);
        const pal = ['#FF4D5E', '#FFC24D', '#4FD8FF', '#FF6FD8', '#5CE6A8', '#B79CFF'];
        for (let i = 0; i < 6; i++) {
            const apexY = topY + treeH * .135 * i, bottomY = apexY + treeH * .30;
            const half = treeW * .5 * (.2 + .8 * (i + 1) / 6);
            const tg = ctx.createLinearGradient(cx - half, apexY, cx + half, bottomY);
            tg.addColorStop(0, '#17564A'); tg.addColorStop(.5, '#0E3A34'); tg.addColorStop(1, '#07231F');
            ctx.fillStyle = tg;
            ctx.beginPath(); ctx.moveTo(cx, apexY); ctx.lineTo(cx + half, bottomY); ctx.lineTo(cx - half, bottomY); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(243,250,255,.55)';
            const ch = (bottomY - apexY) * .4, chw = half * .44;
            ctx.beginPath(); ctx.moveTo(cx, apexY); ctx.lineTo(cx + chw, apexY + ch); ctx.lineTo(cx + chw * .4, apexY + ch * .74);
            ctx.lineTo(cx, apexY + ch * 1.06); ctx.lineTo(cx - chw * .4, apexY + ch * .74); ctx.lineTo(cx - chw, apexY + ch); ctx.closePath(); ctx.fill();
            for (let k = 0; k < 2 + i; k++) {
                const tt = .3 + .62 * rnd(), spread = (rnd() * 2 - 1) * half * tt * .82;
                const ox = cx + spread, oy = apexY + (bottomY - apexY) * tt, or = treeH * (.012 + rnd() * .01);
                const col = pal[Math.floor(rnd() * pal.length)], ph = rnd() * 6.283;
                const sh = p.twinkle ? .85 + .15 * Math.sin(t * 1.1 + ph) : 1;
                ctx.globalAlpha = .18; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox, oy, or * 2.1, 0, 7); ctx.fill();
                ctx.globalAlpha = sh; ctx.beginPath(); ctx.arc(ox, oy, or, 0, 7); ctx.fill();
                ctx.globalAlpha = .7; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ox - or * .32, oy - or * .34, or * .3, 0, 7); ctx.fill();
                ctx.globalAlpha = 1;
            }
            if (i >= 1 && i <= 4) {
                const y0 = apexY + (bottomY - apexY) * .62, half0 = half * .92;
                ctx.strokeStyle = '#2C5C4E'; ctx.lineWidth = treeH * .006; ctx.beginPath();
                for (let s = 0; s <= 22; s++) { const k = s / 22, x = cx - half0 + 2 * half0 * k, sag = treeH * .035 * (1 - (2 * k - 1) ** 2); s ? ctx.lineTo(x, y0 + sag) : ctx.moveTo(x, y0 + sag); }
                ctx.stroke();
                const nb = 5 + i * 2;
                for (let b = 0; b < nb; b++) {
                    const k = (b + .5) / nb, x = cx - half0 + 2 * half0 * k, sag = treeH * .035 * (1 - (2 * k - 1) ** 2);
                    const y = y0 + sag + treeH * .012, col = pal[(b + i) % pal.length];
                    const pulse = p.twinkle ? .45 + .55 * Math.sin(t * 1.7 + b * .7 + i) : .85, r = treeH * .011;
                    ctx.globalAlpha = .16 * pulse; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * 4.2, 0, 7); ctx.fill();
                    ctx.globalAlpha = .4 * pulse; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, 7); ctx.fill();
                    ctx.globalAlpha = .55 + .45 * pulse; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
                    ctx.globalAlpha = 1;
                }
            }
        }
        const sr = treeH * .055, sy = topY - sr * .35;
        const sp = p.twinkle ? .8 + .2 * Math.sin(t * 1.3) : 1;
        ctx.globalAlpha = .14 * sp; ctx.fillStyle = '#FFD36B'; ctx.beginPath(); ctx.arc(cx, sy, sr * 5, 0, 7); ctx.fill();
        ctx.globalAlpha = .26 * sp; ctx.beginPath(); ctx.arc(cx, sy, sr * 2.4, 0, 7); ctx.fill();
        ctx.globalAlpha = sp; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? sr * .44 : sr; const x = cx + Math.cos(a) * rr, y = sy + Math.sin(a) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        const gift = ['#C0392B', '#1F6F8B', '#B8860B'];
        for (let i = 0; i < 3; i++) {
            const gw = treeH * (.075 + rnd() * .035), gh = gw * (.72 + rnd() * .3);
            const gx = cx + (i - 1) * treeH * .13 - gw / 2, gy = baseY - gh;
            ctx.fillStyle = gift[i]; ctx.fillRect(gx, gy, gw, gh);
            ctx.fillStyle = 'rgba(255,211,107,.85)'; ctx.fillRect(gx + gw * .42, gy, gw * .16, gh); ctx.fillRect(gx, gy + gh * .4, gw, gh * .14);
        }
        ctx.fillStyle = 'rgba(3,8,15,' + (p.theme === 'light' ? p.treeDim * .3 : p.treeDim) + ')';
        ctx.fillRect(0, 0, w, h);
    }
    function drawSnow(ctx, w, h, t, p) {
        ctx.clearRect(0, 0, w, h);
        const col = p.theme === 'light' ? '127,176,216' : '244,251,255';
        const gust = (Math.sin(t * .11) * 11 + Math.sin(t * .043 + 1.7) * 6.5);
        for (const f of flakes) {
            const r = f.size, travel = h + r * 6;
            let y = (f.y0 * travel + f.speed * t) % travel; if (y < 0) y += travel; y -= r * 3;
            const sway = Math.sin(t * f.sway + f.phase) * f.amp, span = w + r * 6;
            let x = (f.x0 * span + sway + gust * f.par) % span; if (x < 0) x += span; x -= r * 3;
            const a = f.alpha * (.78 + .22 * Math.sin(t * f.tw + f.phase));
            const c = 'rgba(' + col + ',';
            if (f.crystal && r >= 5) {
                ctx.strokeStyle = c + a + ')'; ctx.lineWidth = Math.max(.9, r * .17); ctx.lineCap = 'round';
                const rot = (f.spin * t) * Math.PI / 180;
                ctx.beginPath();
                for (let i = 0; i < 6; i++) {
                    const ang = rot + i * Math.PI / 3, dx = Math.cos(ang), dy = Math.sin(ang);
                    ctx.moveTo(x, y); ctx.lineTo(x + dx * r, y + dy * r);
                    for (const tt of [.46, .75]) {
                        const bx = x + dx * r * tt, by = y + dy * r * tt, bl = r * (tt === .46 ? .34 : .22);
                        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang + Math.PI / 4) * bl, by + Math.sin(ang + Math.PI / 4) * bl);
                        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang - Math.PI / 4) * bl, by + Math.sin(ang - Math.PI / 4) * bl);
                    }
                }
                ctx.stroke();
            } else {
                ctx.fillStyle = c + (a * .12) + ')'; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7); ctx.fill();
                ctx.fillStyle = c + a + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
            }
        }
    }
    function drawFrame(t) {
        const p = params();
        if (!treeC) return;
        if (p.enabled && p.tree) { tctx.clearRect(0, 0, W, H); drawTree(tctx, W, H, t, p); }
        else tctx.clearRect(0, 0, W, H);
        if (p.enabled && p.snow) drawSnow(sctx, W, H, t, p);
        else sctx.clearRect(0, 0, W, H);
    }
    function loop(now) {
        raf = requestAnimationFrame(loop);
        if (!t0) t0 = now;
        const dt = Math.min(.05, (now - t0) / 1000); t0 = now; elapsed += dt;
        drawFrame(elapsed);
    }
    function start() { if (running || reduce) { if (reduce) drawFrame(elapsed); return; } running = true; t0 = 0; raf = requestAnimationFrame(loop); }
    function stop() { running = false; cancelAnimationFrame(raf); }
    function apply() {
        ensure();
        const p = params();
        treeC.style.display = (p.enabled && p.tree) ? 'block' : 'none';
        snowC.style.display = (p.enabled && p.snow) ? 'block' : 'none';
        treeC.style.filter = p.treeBlur > 0 ? 'blur(' + p.treeBlur + 'px)' : 'none';
        treeC.style.opacity = p.theme === 'light' ? '.5' : '1';
        snowC.style.filter = p.snowBlur > 0 ? 'blur(' + p.snowBlur + 'px)' : 'none';
        if (flakeCount !== p.intensity) { flakeCount = p.intensity; flakes = buildFlakes(p.intensity); }
        if (p.enabled && (p.snow || p.tree)) start(); else stop();
        if (reduce) drawFrame(elapsed);
    }
    function glade(canvas, seed) {
        const d = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth || 104, h = canvas.clientHeight || 62;
        canvas.width = w * d; canvas.height = h * d;
        const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
        const rnd = mulberry(seed * 7919 + 101);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0A1C30'); g.addColorStop(.6, '#132D48'); g.addColorStop(1, '#1D4059');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const mx = w * (.72 + rnd() * .16), my = h * .24, mr = h * .085;
        ctx.fillStyle = 'rgba(207,230,255,.16)'; ctx.beginPath(); ctx.arc(mx, my, mr * 2, 0, 7); ctx.fill();
        ctx.fillStyle = '#F4FAFF'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
        for (let i = 0; i < 10; i++) { ctx.fillStyle = 'rgba(234,244,255,' + (.3 + rnd() * .5) + ')'; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * .5, .6 + rnd() * .8, 0, 7); ctx.fill(); }
        function fir(x, baseY, fh, body, snowA) {
            const fw = fh * .62;
            ctx.fillStyle = '#2A2018'; ctx.fillRect(x - fw * .05, baseY - fh * .1, fw * .1, fh * .12);
            for (let i = 0; i < 4; i++) {
                const ay = baseY - fh + fh * .2 * i, by = ay + fh * .36, half = fw * .5 * (.34 + .66 * (i + 1) / 4);
                ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x + half, by); ctx.lineTo(x - half, by); ctx.closePath(); ctx.fill();
                ctx.fillStyle = 'rgba(228,243,255,' + snowA + ')';
                const ch = (by - ay) * .46, cw = half * .46;
                ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x + cw, ay + ch); ctx.lineTo(x, ay + ch * 1.05); ctx.lineTo(x - cw, ay + ch); ctx.closePath(); ctx.fill();
            }
        }
        for (let i = 0; i < 4; i++) fir(w * (.08 + .84 * (i + rnd() * .5) / 4), h * .8, h * (.2 + rnd() * .08), '#17384A', .35);
        ctx.fillStyle = '#D7EBFB'; ctx.beginPath(); ctx.ellipse(w * .2, h * 1.05, w * .6, h * .3, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#F2F9FF'; ctx.beginPath(); ctx.ellipse(w * .8, h * 1.1, w * .6, h * .3, 0, 0, 7); ctx.fill();
        fir(w * (.12 + rnd() * .08), h * 1.02, h * (.5 + rnd() * .14), '#0E3A34', .85);
        fir(w * (.82 + rnd() * .08), h * 1.02, h * (.46 + rnd() * .14), '#12463F', .7);
        for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(240,248,255,.55)'; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, .7 + rnd(), 0, 7); ctx.fill(); }
        const dg = ctx.createRadialGradient(w * .5, h * .52, 0, w * .5, h * .52, w * .55);
        dg.addColorStop(0, 'rgba(4,16,28,.42)'); dg.addColorStop(1, 'rgba(4,16,28,0)');
        ctx.fillStyle = dg; ctx.fillRect(0, 0, w, h);
    }
    return { apply, glade, params };
})();

/* ---------- Шестерёнка ---------- */
function gearD(cx, cy, r, teeth) {
    const root = r * .8, steps = teeth * 4; let d = '';
    for (let i = 0; i < steps; i++) {
        const a = i / steps * Math.PI * 2, rad = (i % 4 < 2) ? r : root;
        const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
        d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
    }
    return d + 'Z';
}
function gearSVG(size) {
    size = size || 22;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true">' +
        '<defs><radialGradient id="gm" cx="35%" cy="35%"><stop offset="0%" stop-color="#EDF1F7"/><stop offset="55%" stop-color="#AEB6C2"/><stop offset="100%" stop-color="#6E7684"/></radialGradient></defs>' +
        '<path d="' + gearD(12, 15.5, 7, 12) + '" fill="url(#gm)" stroke="#4A5260" stroke-width=".7"/>' +
        '<circle cx="12" cy="15.5" r="4.2" fill="none" stroke="#6E7684" stroke-width="1.4"/>' +
        '<circle cx="12" cy="15.5" r="1.7" fill="#AEB6C2" stroke="#4A5260" stroke-width=".6"/>' +
        '<path d="' + gearD(12.4, 7.6, 4.4, 10) + '" fill="url(#gm)" stroke="#4A5260" stroke-width=".6"/>' +
        '<circle cx="12.4" cy="7.6" r="1.5" fill="#E86A8A"/>' +
        '<path d="' + gearD(4.6, 9.4, 2.1, 8) + '" fill="url(#gm)" stroke="#4A5260" stroke-width=".5"/>' +
        '<path d="' + gearD(19.6, 8.6, 2.1, 8) + '" fill="url(#gm)" stroke="#4A5260" stroke-width=".5"/>' +
        '<circle cx="12.4" cy="7.6" r=".7" fill="#E8A33D"/>' +
        '<line x1="12.4" y1="7.6" x2="14" y2="6.2" stroke="#E86A8A" stroke-width=".9" stroke-linecap="round"/></svg>';
}

/* ---------- iOS ---------- */
function initIOSHint() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    const hint = document.getElementById('ios-hint');
    if (isIOS && !standalone && pStr('iosHintDismissed', '') !== '1') hint.classList.add('show');
    document.getElementById('ios-hint-close').addEventListener('click', () => { hint.classList.remove('show'); LS.setItem('iosHintDismissed', '1'); });
}

/* ---------- Вкладки ---------- */
function switchTab(tab) {
    currentTab = tab;
    LS.setItem('lastTab', tab);
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.tab === tab));
    document.getElementById('view-toggle').style.display = tab === 'schedule' ? 'inline-block' : 'none';
    renderCurrentTab(); updateFab();
}
function toggleView() {
    if (currentTab !== 'schedule') return;
    currentViewMode = currentViewMode === 'day' ? 'week' : 'day';
    LS.setItem('viewMode', currentViewMode);
    renderSchedule();
}
function renderCurrentTab() {
    if (currentTab === 'schedule') renderScheduleTab();
    else if (currentTab === 'attendance') renderAttendance();
    else if (currentTab === 'settings') renderSettings();
}
function detectCourse(groupName, now) {
    now = now || new Date();
    const m = groupName.match(/\d+/); if (!m) return 0;
    const last = parseInt(m[0].charAt(m[0].length - 1), 10);
    const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    let course = (startYear % 10) - last + 1;
    if (course <= 0) course += 10;
    return (course >= 1 && course <= 4) ? course : 0;
}

/* ---------- Загрузка ---------- */
function parseWorkbook(arrayBuffer, target) {
    const wb = XLSX.read(arrayBuffer, { type: 'array' });
    for (const sheetName of wb.SheetNames) {
        const rawData = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        let sheetId = -1;
        rawData.forEach((row, rowIndex) => {
            row.forEach((cell, colIndex) => {
                if (typeof cell !== 'string') return;
                const name = cell.trim();
                if (name.length > 2 && /^\d{3,4}\s+[А-ЯЁA-Z]{2,4}/.test(name) && !target.db[name]) {
                    if (sheetId === -1) sheetId = target.sheets.push(rawData) - 1;
                    target.db[name] = { sheetId, rowIndex, colIndex };
                    target.list.push({ name, course: detectCourse(name) });
                }
            });
        });
    }
}
function collectWeekDates(target) {
    const dates = [];
    target.sheets.forEach(rows => rows.forEach(row => {
        const t = typeof row[0] === 'string' ? row[0] : '';
        const re = /(\d{2})\.(\d{2})\.(\d{4})/g; let m;
        while ((m = re.exec(t)) !== null) { const ts = new Date(+m[3], +m[2] - 1, +m[1]).getTime(); if (!dates.includes(ts)) dates.push(ts); }
    }));
    return dates;
}
const TIME_CELL_RE = /\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}/;
const WEEKDAY_RE = /понедельник|вторник|среда|четверг|пятница|суббота|воскресенье/i;
function analyzeLayout(rawData) {
    let groupRowIndex = -1;
    for (let r = 0; r < Math.min(rawData.length, 30); r++) {
        const row = rawData[r] || [];
        for (let c = 0; c < 4; c++) if (/^группа\s*:?\s*$/i.test(cleanCell(row[c]))) { groupRowIndex = r; break; }
        if (groupRowIndex !== -1) break;
    }
    if (groupRowIndex === -1) return null;
    const subRow = groupRowIndex + 1, roomCols = [];
    for (let r = Math.max(0, groupRowIndex - 3); r < groupRowIndex; r++) {
        const cols = []; (rawData[r] || []).forEach((cell, c) => { if (/^ауд\.?$/i.test(cleanCell(cell))) cols.push(c); });
        if (cols.length > roomCols.length) { roomCols.length = 0; roomCols.push(...cols); }
    }
    let bodyStart = -1;
    for (let r = subRow + 1; r < rawData.length; r++) {
        const row = rawData[r] || [];
        for (let c = 0; c < 6; c++) if (TIME_CELL_RE.test(String(row[c] == null ? '' : row[c]))) { bodyStart = r; break; }
        if (bodyStart !== -1) break;
    }
    if (bodyStart === -1) return null;
    const gRow = rawData[groupRowIndex] || [], sRow = rawData[subRow] || [], starts = [];
    gRow.forEach((cell, c) => { if (c >= 4 && /^\d{3,4}\s+[А-ЯЁA-Z]{2,4}/.test(cleanCell(cell))) starts.push(c); });
    const groups = starts.map((start, i) => {
        const end = i + 1 < starts.length ? starts[i + 1] - 1 : gRow.length - 1;
        let sub2 = -1;
        for (let c = start + 1; c <= end; c++) if (cleanCell(sRow[c]) === '2') { sub2 = c; break; }
        if (sub2 === -1) sub2 = start + 2;
        const r1 = roomCols.filter(c => c >= start + 1 && c <= sub2 - 1), r2 = roomCols.filter(c => c >= sub2 && c <= end);
        return { startCol: start, endCol: end, sub2Start: sub2, room1Col: r1.length ? r1[r1.length - 1] : sub2 - 1, room2Col: r2.length ? r2[r2.length - 1] : end };
    });
    return { bodyStart, groups };
}
function setCell(rows, r, c, val) { if (!rows[r]) rows[r] = []; while (rows[r].length <= c) rows[r].push(''); rows[r][c] = val; }
function writeChange(sheet, r, grp, subgroup, subject, teacher, room) {
    if (!sheet[r]) return;
    const merged = !!cleanCell(sheet[r][grp.startCol]) && !cleanCell(sheet[r][grp.sub2Start]);
    const targets = subgroup === '1' ? [1] : subgroup === '2' ? [2] : [1, 2];
    if (merged && targets.length === 1) {
        const other = targets[0] === 1 ? 2 : 1;
        const oSubj = other === 1 ? grp.startCol : grp.sub2Start, oRoom = other === 1 ? grp.room1Col : grp.room2Col;
        if (!cleanCell(sheet[r][oSubj])) setCell(sheet, r, oSubj, sheet[r][grp.startCol]);
        if (!cleanCell((sheet[r + 1] || [])[oSubj])) setCell(sheet, r + 1, oSubj, (sheet[r + 1] || [])[grp.startCol] || '');
        if (!cleanCell(sheet[r][oRoom])) setCell(sheet, r, oRoom, cleanCell(sheet[r][grp.room1Col]) ? sheet[r][grp.room1Col] : sheet[r][grp.room2Col] || '');
    }
    targets.forEach(t => {
        const sc = t === 1 ? grp.startCol : grp.sub2Start, rc = t === 1 ? grp.room1Col : grp.room2Col;
        if (subject) setCell(sheet, r, sc, subject);
        if (teacher) setCell(sheet, r + 1, sc, teacher);
        if (room) setCell(sheet, r, rc, room);
    });
}
function applyChangeWorkbook(week, layouts, wb) {
    let applied = 0;
    for (const sheetName of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        let currentDay = '', lastGroup = '';
        rows.forEach(row => {
            const c0 = cleanCell(row[0]), c1 = cleanCell(row[1]), c2 = cleanCell(row[2]);
            if (!c0 && !c1 && !c2) return;
            if (!c1 && !c2 && (/\d{2}\.\d{2}\.\d{4}/.test(c0) || WEEKDAY_RE.test(c0))) { currentDay = c0; lastGroup = ''; return; }
            if (/^группа$/i.test(c0) || /^подгруппа$/i.test(c1) || /^пара$/i.test(c2)) return;
            const hasSub = /^[12]$/.test(c1) || (c0 === '' && c1 !== '' && c2 !== '') || cleanCell(row[7]) !== '';
            const groupName = c0 || lastGroup; if (c0) lastGroup = c0;
            const subgroup = hasSub ? c1 : '', pairNum = hasSub ? c2 : c1;
            const ns = cleanCell(row[hasSub ? 5 : 4]), nt = cleanCell(row[hasSub ? 6 : 5]), nr = cleanCell(row[hasSub ? 7 : 6]);
            if (!pairNum || !groupName) return;
            const ref = week.db[groupName]; if (!ref) return;
            const layout = layouts[ref.sheetId]; if (!layout) return;
            const grp = layout.groups.find(g => g.startCol === ref.colIndex); if (!grp) return;
            const sheet = week.sheets[ref.sheetId];
            const wantDay = (currentDay.match(WEEKDAY_RE) || [''])[0].toLowerCase();
            let dayText = '';
            for (let r = layout.bodyStart; r < sheet.length; r += 2) {
                const d0 = cleanCell((sheet[r] || [])[0]);
                if (d0 && WEEKDAY_RE.test(d0)) dayText = d0;
                if (wantDay && !dayText.toLowerCase().includes(wantDay)) continue;
                if (cleanCell((sheet[r] || [])[1]) !== pairNum) continue;
                writeChange(sheet, r, grp, subgroup, ns, nt, nr); applied++; break;
            }
        });
    }
    return applied;
}
async function fetchScheduleBuffer(url) {
    const attempts = [url, url + (url.includes('?') ? '&' : '?') + 'r=' + Date.now()];
    let lastErr = null;
    for (const u of attempts) {
        try {
            const r = await fetch(PROXY + encodeURIComponent(u));
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const buf = await r.arrayBuffer();
            if (!buf || buf.byteLength < 500) throw new Error('Пустой ответ');
            return { buf, fromCache: r.headers.get('X-From-Cache') === '1' };
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('Не удалось загрузить ' + url);
}
async function loadChangeFiles(week) {
    const layouts = week.sheets.map(analyzeLayout);
    for (let n = 1; n <= 20; n++) {
        let buf;
        try {
            const r = await fetch(PROXY + encodeURIComponent(FILES_BASE + 'change' + n + '.xlsx'));
            if (!r.ok) break;
            buf = await r.arrayBuffer();
        } catch (e) { break; }
        try { applyChangeWorkbook(week, layouts, XLSX.read(buf, { type: 'array' })); } catch (e) { console.warn('change' + n, e); }
    }
}
async function refreshSchedules() {
    if (isRefreshing) return;
    isRefreshing = true; updateRefreshUI();
    try {
        let fromCache = false;
        const target = { sheets: [], db: {}, list: [] };
        let loaded = 0;
        for (const url of COURSE_URLS) {
            try {
                const res = await fetchScheduleBuffer(url);
                if (res.fromCache) fromCache = true;
                parseWorkbook(res.buf, target); loaded++;
            } catch (e) { console.warn('Ошибка загрузки', url, e); }
        }
        if (!loaded || !target.list.length) throw new Error('Не удалось распознать ни одной группы');
        const dates = collectWeekDates(target), m = fallbackMonday();
        const start = dates.length ? Math.min.apply(null, dates) : m.getTime();
        const end = dates.length ? Math.max.apply(null, dates) : addDays(m, 5).getTime();
        const week = { key: String(start), start, end, sheets: target.sheets, db: target.db, list: target.list };
        await loadChangeFiles(week);
        week.groups = week.list.sort((a, b) => (a.course || 99) - (b.course || 99) || a.name.localeCompare(b.name, 'ru', { numeric: true }));
        delete week.list;
        week.label = shortDate(new Date(start)) + ' – ' + shortDate(new Date(end));
        weeks = [week]; demoMode = false; showTodayOverride = false;
        if (fromCache) statusBanner = { type: 'warn', text: 'Нет сети — показано расписание из кэша браузера.' };
        else { lastUpdated = Date.now(); statusBanner = null; saveSnapshot(); }
        setActiveWeek(autoWeekKey());
        switchTab(currentTab);
    } catch (e) {
        console.warn('Обновление не удалось:', e);
        if (groupsList.length && !demoMode) {
            statusBanner = { type: 'warn', text: 'Не удалось обновить расписание. Показаны сохранённые данные' + (lastUpdated ? ' от ' + formatDateShort(lastUpdated) : '') + '.' };
            renderCurrentTab();
        } else enableDemoMode();
    } finally { isRefreshing = false; updateRefreshUI(); updateUpdatedLabel(); }
}
function enableDemoMode() {
    demoMode = true;
    const m = fallbackMonday();
    weeks = [{
        key: 'demo', start: m.getTime(), end: addDays(m, 5).getTime(), label: 'Демо',
        sheets: [[['День', 'Пара', 'Время', 'Группа'], ['ПОНЕДЕЛЬНИК', '1', '8:30 - 9:15', 'Демо-предмет', 'Боцман А.Д.', '305'], ['ВТОРНИК', '2', '10:30 - 11:15', 'Демо-предмет', 'Сологуб И.М.', '406']]],
        db: { '224 СА (Демо)': { sheetId: 0, rowIndex: 1, colIndex: 3 } },
        groups: [{ name: '224 СА (Демо)', course: 2 }]
    }];
    statusBanner = { type: 'error', text: 'Сайт колледжа временно недоступен. Показано демо-расписание.' };
    setActiveWeek('demo'); switchTab(currentTab);
}

/* ---------- Снапшот ---------- */
function packWeek(w) {
    return { key: w.key, start: w.start, end: w.end, label: w.label, sheets: w.sheets, groups: w.groups.map(g => { const r = w.db[g.name]; return { name: g.name, course: g.course, sheetId: r.sheetId, rowIndex: r.rowIndex, colIndex: r.colIndex }; }) };
}
function saveSnapshot() {
    try { LS.setItem('scheduleCache', JSON.stringify({ v: 6, t: lastUpdated, activeWeekKey, weeks: weeks.map(packWeek) })); }
    catch (e) {
        try { const w = weeks.find(x => x.key === activeWeekKey); LS.setItem('scheduleCache', JSON.stringify({ v: 6, t: lastUpdated, activeWeekKey, weeks: w ? [packWeek(w)] : [] })); }
        catch (e2) { console.warn('Кэш не сохранён', e2); }
    }
}
function loadSnapshot() {
    try {
        const data = JSON.parse(LS.getItem('scheduleCache') || 'null');
        if (!data || !Array.isArray(data.weeks) || !data.weeks.length) return false;
        weeks = [];
        data.weeks.forEach(w => {
            if (!w || !Array.isArray(w.sheets) || !Array.isArray(w.groups)) return;
            const db = {}, groups = [];
            w.groups.forEach(g => { if (!g || typeof g.name !== 'string' || !w.sheets[g.sheetId]) return; db[g.name] = { sheetId: g.sheetId, rowIndex: g.rowIndex, colIndex: g.colIndex }; groups.push({ name: g.name, course: g.course || 0 }); });
            if (groups.length) weeks.push({ key: String(w.key), start: w.start, end: w.end, label: w.label || '', sheets: w.sheets, db, groups });
        });
        if (!weeks.length) return false;
        lastUpdated = typeof data.t === 'number' ? data.t : null;
        setActiveWeek(data.activeWeekKey && weeks.some(w => w.key === String(data.activeWeekKey)) ? String(data.activeWeekKey) : autoWeekKey());
        return true;
    } catch (e) { return false; }
}

/* ---------- Группы / чипы ---------- */
function selectGroup(i) {
    if (!groupsList[i]) return;
    selectedGroupIndex = i;
    LS.setItem('selectedGroupName', groupsList[i].name);
    const byCourse = loadJSON('lastGroupByCourse', {});
    byCourse[String(groupsList[i].course)] = groupsList[i].name;
    try { LS.setItem('lastGroupByCourse', JSON.stringify(byCourse)); } catch (e) {}
    const old = document.getElementById('groups-row');
    if (old) { old.replaceWith(renderGroupsRow()); scrollActiveGroupIntoView(); }
    renderScheduleResults();
}
function renderGroupsRow() {
    const row = document.createElement('div'); row.className = 'groups-row'; row.id = 'groups-row';
    const list = groupsList.map((g, i) => ({ g, i })).filter(x => courseFilter === 'all' || String(x.g.course) === courseFilter);
    if (!list.length) { row.innerHTML = '<div class="groups-empty">Нет групп этого курса</div>'; return row; }
    list.forEach(x => {
        const b = document.createElement('button');
        b.className = 'group-pill' + (x.i === selectedGroupIndex ? ' active' : '');
        b.textContent = x.g.name;
        b.addEventListener('click', () => selectGroup(x.i));
        row.appendChild(b);
    });
    return row;
}
function scrollActiveGroupIntoView() {
    const row = document.getElementById('groups-row'); if (!row) return;
    const a = row.querySelector('.group-pill.active'); if (!a) return;
    row.scrollLeft = Math.max(0, a.offsetLeft - (row.clientWidth - a.clientWidth) / 2);
}
function makeBanner(b) {
    const div = document.createElement('div'); div.className = 'banner ' + b.type;
    div.innerHTML = '<span>' + esc(b.text) + '</span><button class="btn banner-retry">Повторить</button>';
    div.querySelector('.banner-retry').addEventListener('click', () => refreshSchedules());
    return div;
}
function renderWeeksRow() {
    const row = document.createElement('div'); row.className = 'weeks-row'; row.id = 'weeks-row';
    const t = dateOnly(new Date());
    weeks.forEach(w => {
        const b = document.createElement('button');
        const isCur = t >= w.start && t <= w.end;
        b.className = 'week-chip' + (w.key === activeWeekKey ? ' active' : '') + (w.end < t ? ' past' : '');
        b.innerHTML = '<span class="week-range">' + esc(w.label) + '</span>' + (isCur ? '<span class="week-badge">Актуально</span>' : '');
        b.addEventListener('click', () => { if (w.key === activeWeekKey) return; setActiveWeek(w.key); showTodayOverride = false; renderSchedule(); });
        row.appendChild(b);
    });
    return row;
}
function scrollActiveWeekIntoView() {
    const row = document.getElementById('weeks-row'); if (!row) return;
    const a = row.querySelector('.week-chip.active'); if (!a) return;
    row.scrollLeft = Math.max(0, a.offsetLeft - (row.clientWidth - a.clientWidth) / 2);
}
function visibleLessons(lessons) {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter(l => l.subject.toLowerCase().includes(q) || l.teacher.toLowerCase().includes(q) || l.room.toLowerCase().includes(q));
}
function renderCourseChips() {
    const wrap = document.createElement('div'); wrap.className = 'chips-row';
    const winter = WinterFX.params().enabled;
    const items = [['1', '1 курс'], ['2', '2 курс'], ['3', '3 курс'], ['4', '4 курс'], ['bells', 'Звонки'], ['all', 'Все']];
    items.forEach((item, idx) => {
        const val = item[0], label = item[1];
        const chip = document.createElement('button');
        chip.className = 'course-chip' + (courseFilter === val ? ' active' : '') + (winter && val !== 'bells' ? ' winter' : '');
        if (winter && val !== 'bells') {
            const cv = document.createElement('canvas'); cv.className = 'chip-art';
            chip.appendChild(cv);
            const lb = document.createElement('span'); lb.className = 'chip-label'; lb.textContent = label;
            chip.appendChild(lb);
            requestAnimationFrame(() => WinterFX.glade(cv, idx + 1));
        } else chip.textContent = label;
        chip.addEventListener('click', () => {
            if (val === 'bells') { openBells(); return; }
            courseFilter = val; LS.setItem('courseFilter', val);
            if (val !== 'all') {
                const cur = groupsList[selectedGroupIndex];
                if (!cur || String(cur.course) !== val) {
                    const byCourse = loadJSON('lastGroupByCourse', {});
                    let idx2 = -1;
                    if (byCourse[val]) idx2 = groupsList.findIndex(g => g.name === byCourse[val] && String(g.course) === val);
                    if (idx2 === -1) idx2 = groupsList.findIndex(g => String(g.course) === val);
                    if (idx2 !== -1) { selectedGroupIndex = idx2; LS.setItem('selectedGroupName', groupsList[idx2].name); }
                }
            }
            renderSchedule();
        });
        wrap.appendChild(chip);
    });
    return wrap;
}
function renderSearchRow() {
    const row = document.createElement('div'); row.className = 'search-row';
    row.innerHTML = '<input type="search" id="schedule-search" class="search-input" placeholder="Поиск: предмет, преподаватель, аудитория">';
    const input = row.querySelector('input');
    input.value = searchQuery;
    input.addEventListener('input', () => { searchQuery = input.value; renderScheduleResults(); });
    return row;
}

/* ---------- Расписание студента ---------- */
function renderScheduleTab() {
    if (role === 'teacher' && !classicOverride) {
        if (!teacherId) renderTeacherPicker();
        else renderTeacherSchedule();
        return;
    }
    renderSchedule();
}
function renderSchedule() {
    if (!groupsList.length) return;
    const content = document.getElementById('content');
    content.innerHTML = '';
    if (role === 'teacher' && classicOverride) {
        const back = document.createElement('div'); back.className = 'banner warn';
        back.innerHTML = '<span>Режим «Все расписания». Вернуться к парам преподавателя?</span><button class="btn">← К преподавателю</button>';
        back.querySelector('button').addEventListener('click', () => { classicOverride = false; renderScheduleTab(); updateFab(); });
        content.appendChild(back);
    }
    if (statusBanner) content.appendChild(makeBanner(statusBanner));
    if (weeks.length) {
        content.appendChild(renderWeeksRow());
        const aw = weeks.find(w => w.key === activeWeekKey);
        if (aw && aw.end < dateOnly(new Date()) && !demoMode) {
            const note = document.createElement('div'); note.className = 'week-note';
            note.textContent = 'Показана прошедшая неделя — новая ещё не опубликована на сайте колледжа.';
            content.appendChild(note);
        }
    }
    content.appendChild(renderCourseChips());
    content.appendChild(renderGroupsRow());
    content.appendChild(renderSearchRow());
    const results = document.createElement('div'); results.id = 'schedule-results';
    content.appendChild(results);
    renderScheduleResults();
    requestAnimationFrame(() => { scrollActiveWeekIntoView(); scrollActiveGroupIntoView(); });
}
function renderScheduleResults() {
    closeMenus();
    const results = document.getElementById('schedule-results'); if (!results) return;
    const group = groupsList[selectedGroupIndex];
    const g = group ? groupsDatabase[group.name] : null;
    const rawData = g ? sheets[g.sheetId] : null;
    if (!rawData) return;
    results.innerHTML = '';
    if (currentViewMode === 'day') renderDayView(results, rawData, g);
    else renderWeekView(results, rawData, g);
}
function parseTimeRanges(timeStr) {
    const re = /(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/g;
    const ranges = []; let m;
    while ((m = re.exec(String(timeStr))) !== null) ranges.push({ start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4] });
    return ranges;
}
function renderDayView(content, rawData, g) {
    const start = new Date(currentWeek().start);
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), today0 = dateOnly(now);
    const searching = searchQuery.trim().length > 0;
    const days = [];
    for (let i = 0; i < 6; i++) {
        const date = addDays(start, i);
        const lessons = findLessons(rawData, g.rowIndex, g.colIndex, WEEK_DAYS[i]);
        if (lessons.length) days.push({ date, t: date.getTime(), lessons, label: WEEK_DAYS[i] });
    }
    if (!days.length) { content.insertAdjacentHTML('beforeend', '<div class="empty-msg">На этой неделе пар нет</div>'); return; }
    const todayEntry = days.find(d => d.t === today0);
    let chosen = null, suffix = '';
    if (todayEntry) {
        const allEnded = todayEntry.lessons.every(l => { const r = parseTimeRanges(l.time); return r.length > 0 && r.every(x => x.end <= nowMin); });
        if (!allEnded || showTodayOverride || searching) chosen = todayEntry;
        else {
            const link = document.createElement('button'); link.className = 'show-today';
            link.textContent = 'Пары на сегодня закончились — показать сегодня';
            link.addEventListener('click', () => { showTodayOverride = true; renderScheduleResults(); });
            content.appendChild(link);
            chosen = days.find(d => d.t > today0) || null;
            if (!chosen) { content.insertAdjacentHTML('beforeend', '<div class="empty-msg">На этой неделе пар больше нет 🎉</div>'); return; }
            if (chosen.t === today0 + DAY_MS) suffix = ' (завтра)';
        }
    } else {
        chosen = days.find(d => d.t >= today0) || days[0];
        if (chosen.t === today0 + DAY_MS) suffix = ' (завтра)';
    }
    appendDayBlock(content, chosen.label + suffix, chosen.lessons, chosen.date, chosen.t === today0, nowMin);
}
function renderWeekView(content, rawData, g) {
    const start = new Date(currentWeek().start);
    const todayStr = getTodayString(), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    let hasAny = false;
    WEEK_DAYS.forEach((dayName, i) => {
        const date = addDays(start, i);
        const lessons = findLessons(rawData, g.rowIndex, g.colIndex, dayName);
        if (lessons.length) { hasAny = true; appendDayBlock(content, dayName, lessons, date, dateToStr(date) === todayStr, nowMin); }
    });
    if (!hasAny) content.insertAdjacentHTML('beforeend', '<div class="empty-msg">На этой неделе пар нет</div>');
}
function appendDayBlock(content, label, lessons, dateObj, isToday, nowMin) {
    const shown = visibleLessons(lessons);
    if (!shown.length) return;
    const block = document.createElement('div'); block.className = 'day-block';
    if (isToday) block.id = 'day-block-today';
    block.innerHTML = '<div class="day-title ' + (isToday ? 'today' : '') + '">' + esc(label) + ' <span class="day-date">· ' + shortDate(dateObj) + '</span></div>';
    let nextMarked = false;
    lessons.forEach(l => {
        let st = null;
        if (isToday) {
            const ranges = parseTimeRanges(l.time);
            if (ranges.length) {
                const s = Math.min.apply(null, ranges.map(r => r.start)), e = Math.max.apply(null, ranges.map(r => r.end));
                if (nowMin >= s && nowMin < e) st = { state: 'now' };
                else if (s > nowMin && !nextMarked) { st = { state: 'next', mins: s - nowMin }; nextMarked = true; }
            }
        }
        if (shown.includes(l)) block.appendChild(createLessonCard(l, dateObj, isToday, st));
    });
    content.appendChild(block);
}
function createLessonCard(l, dateObj, isToday, st) {
    const card = document.createElement('div');
    card.className = 'lesson-card' + (isToday ? ' today' : '') + (st && st.state === 'now' ? ' now' : '');
    const uniqueId = dateToStr(dateObj) + '_' + l.subject + '_' + l.time + '_' + l.num;
    const record = attendanceData[uniqueId];
    let statusIcon = '⚪', statusColor = 'var(--text-muted)';
    if (record === 'present') { statusIcon = '✅'; statusColor = 'var(--success)'; }
    else if (record === 'half') { statusIcon = '🟡'; statusColor = 'var(--warning)'; }
    else if (record === 'absent') { statusIcon = '❌'; statusColor = 'var(--danger)'; }
    let chip = '';
    if (st && st.state === 'now') chip = '<span class="chip chip-now">идёт сейчас</span>';
    else if (st && st.state === 'next') chip = '<span class="chip chip-next">через ' + formatMins(st.mins) + '</span>';
    const timeHtml = String(l.time).split('/').map(s => s.trim()).filter(Boolean).map(t => '<span>' + esc(t) + '</span>').join('');
    const numLabel = /^\d+$/.test(String(l.num)) ? 'Пара ' + l.num : '•';
    const metaHtml = l.teacher ? '<div class="lesson-meta"><span class="lesson-teacher">' + esc(l.teacher) + '</span></div>' : '';
    card.innerHTML =
        '<div class="lesson-time-block"><div class="lesson-num">' + esc(numLabel) + '</div><div class="lesson-time">' + timeHtml + '</div></div>' +
        '<div class="lesson-info"><div class="lesson-subject">' + esc(l.subject) + ' ' + chip + '</div>' + metaHtml + '</div>' +
        '<div class="lesson-side">' + (l.room ? '<span class="room-badge">' + esc(l.room) + '</span>' : '') +
        '<button class="attendance-btn" style="color: ' + statusColor + '" aria-label="Отметить посещение за ' + dateToStr(dateObj) + '">' + statusIcon + '</button></div>';
    card.querySelector('.attendance-btn').addEventListener('click', e => openStatusMenu(e.currentTarget, uniqueId, dateObj, isToday, l.subject));
    return card;
}

/* ---------- Меню статуса ---------- */
function closeMenus() { document.querySelectorAll('.menu-backdrop').forEach(el => el.remove()); }
function applyStatus(uniqueId, val) {
    if (val) attendanceData[uniqueId] = val; else delete attendanceData[uniqueId];
    saveAttendance();
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
    renderScheduleResults();
}
function confirmStatusChange(uniqueId, val, dateObj, subject) {
    const labels = { present: ['✅', 'Посещено'], half: ['🟡', 'Половина'], absent: ['❌', 'Пропущено'] };
    const info = val ? labels[val] : ['⚪', 'Убрать отметку'];
    openModal('Подтверждение изменения',
        '<div class="confirm-card"><div class="confirm-date">' + dateToStr(dateObj) + ' · ' + DAYS[dateObj.getDay()] + '</div>' +
        '<div class="confirm-lesson">' + esc(subject) + '</div><div class="confirm-status">' + info[0] + ' ' + info[1] + '</div></div>' +
        '<div class="modal-note">Это не сегодняшний день — подтвердите изменение отметки.</div>');
    modalButton('Отмена', false, closeModal);
    modalButton('Подтвердить', true, () => { applyStatus(uniqueId, val); closeModal(); });
}
function openStatusMenu(anchor, uniqueId, dateObj, isToday, subject) {
    closeMenus();
    const backdrop = document.createElement('div'); backdrop.className = 'menu-backdrop';
    const menu = document.createElement('div'); menu.className = 'status-menu';
    [['present', '✔️', 'Посещено'], ['half', '🟡', 'Половина'], ['absent', '❌', 'Пропущено'], [null, '⚪', 'Убрать отметку']].forEach(item => {
        const row = document.createElement('button');
        row.className = 'status-item' + (attendanceData[uniqueId] === item[0] && item[0] !== null ? ' selected' : '');
        row.innerHTML = '<span class="status-ico">' + item[1] + '</span><span>' + item[2] + '</span>';
        row.addEventListener('click', ev => {
            ev.stopPropagation(); closeMenus();
            if (isToday) applyStatus(uniqueId, item[0]); else confirmStatusChange(uniqueId, item[0], dateObj, subject);
        });
        menu.appendChild(row);
    });
    backdrop.appendChild(menu);
    backdrop.addEventListener('click', closeMenus);
    menu.addEventListener('click', ev => ev.stopPropagation());
    document.body.appendChild(backdrop);
    const r = anchor.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8)) + 'px';
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    menu.style.top = top + 'px';
}

/* ---------- Посещаемость ---------- */
function saveAttendance() { try { LS.setItem('attendance', JSON.stringify(attendanceData)); } catch (e) { console.warn(e); } }
function renderAttendance() {
    const content = document.getElementById('content');
    content.innerHTML = '<h2 class="page-title">Посещаемость</h2>';
    const stats = {}; let totalPresent = 0, totalAll = 0;
    for (const [key, status] of Object.entries(attendanceData)) {
        const parts = key.split('_'); if (parts.length < 4) continue;
        const subject = parts.slice(1, -2).join('_');
        if (!stats[subject]) stats[subject] = { present: 0, total: 0 };
        stats[subject].total++; totalAll++;
        if (status === 'present') { stats[subject].present += 1; totalPresent += 1; }
        else if (status === 'half') { stats[subject].present += .5; totalPresent += .5; }
    }
    const subjects = Object.keys(stats).sort((a, b) => a.localeCompare(b, 'ru'));
    if (!subjects.length) { content.insertAdjacentHTML('beforeend', '<div class="empty-msg">Нет данных. Отметьте пары в расписании — на любой день недели.</div>'); return; }
    content.appendChild(makeStatsCard('Все предметы', totalPresent, totalAll));
    subjects.forEach(s => content.appendChild(makeStatsCard(s, stats[s].present, stats[s].total)));
}
function makeStatsCard(title, present, total) {
    const percent = total ? Math.round(present / total * 100) : 0;
    const color = percent >= attendanceThreshold ? 'var(--success)' : 'var(--danger)';
    const card = document.createElement('div'); card.className = 'stats-card'; card.style.borderLeftColor = color;
    card.innerHTML = '<div class="stats-head"><div class="stats-title">' + esc(title) + '</div><div class="stats-percent" style="color: ' + color + '">' + percent + '%</div></div>' +
        '<div class="stats-bar"><div class="stats-fill" style="background: ' + color + '; width: ' + percent + '%"></div></div>' +
        '<div class="stats-meta">Посещено: ' + present + ' из ' + total + '</div>';
    return card;
}
function resetAttendance() {
    if (!confirm('Удалить всю историю посещаемости? Это действие нельзя отменить.')) return;
    attendanceData = {}; saveAttendance(); renderCurrentTab();
}

/* ---------- Модальные окна / звонки ---------- */
function openModal(title, bodyHtml) {
    closeModal();
    const overlay = document.createElement('div'); overlay.className = 'modal-overlay'; overlay.id = 'modal-overlay';
    overlay.innerHTML = '<div class="modal"><h2 class="modal-title">' + esc(title) + '</h2><div class="modal-body">' + bodyHtml + '</div><div class="modal-actions" id="modal-actions"></div></div>';
    overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
    document.body.appendChild(overlay);
    return overlay;
}
function closeModal() { const o = document.getElementById('modal-overlay'); if (o) o.remove(); }
function modalButton(label, primary, onClick) {
    const b = document.createElement('button');
    b.className = 'modal-btn' + (primary ? ' primary' : '');
    b.textContent = label; b.addEventListener('click', onClick);
    document.getElementById('modal-actions').appendChild(b);
    return b;
}
function openBells() {
    let rows = '';
    BELLS.forEach(b => { rows += '<div class="bell-row"><div class="bell-num">' + b.num + '</div><div class="bell-times"><span>' + b.halves[0] + '</span><span>' + b.halves[1] + '</span></div></div>'; });
    openModal('Расписание звонков', rows + '<div class="modal-note">5–6 пары указаны ориентировочно — сверяйтесь с таблицей колледжа.</div>');
    modalButton('Закрыть', true, closeModal);
}

/* ---------- Преподаватель ---------- */
function buildTeachers() {
    if (teachersCache && teachersCacheKey === activeWeekKey) return teachersCache;
    const map = new Map();
    groupsList.forEach(g => {
        const ref = groupsDatabase[g.name]; if (!ref) return;
        const raw = sheets[ref.sheetId]; if (!raw) return;
        WEEK_DAYS.forEach((dayName, di) => {
            findLessons(raw, ref.rowIndex, ref.colIndex, dayName).forEach(l => {
                if (!l.teacher) return;
                const id = l.teacher.trim();
                if (!map.has(id)) map.set(id, []);
                map.get(id).push({ day: di, num: parseInt(l.num, 10) || 99, time: l.time, subject: l.subject, room: l.room, group: g.name.replace(/\s+/g, '').toLowerCase() });
            });
        });
    });
    const list = [...map.entries()].map(([id, lessons]) => ({
        id, surname: id.split(' ')[0],
        lessons: lessons.sort((a, b) => a.day - b.day || a.num - b.num || a.group.localeCompare(b.group, 'ru', { numeric: true }))
    })).sort((a, b) => a.surname.localeCompare(b.surname, 'ru'));
    teachersCache = list; teachersCacheKey = activeWeekKey;
    return list;
}
function renderTeacherPicker() {
    const content = document.getElementById('content');
    content.innerHTML = '';
    const head = document.createElement('div'); head.className = 'teacher-head';
    head.innerHTML = '<div class="t-name"><h2>Преподаватель</h2><div class="t-sub">Выберите фамилию — покажем только её пары</div></div>' +
        '<button class="icon-btn" id="tp-refresh" title="Обновить">🔄</button>' +
        '<button class="icon-btn" id="tp-gear" title="Настройки">' + gearSVG(20) + '</button>';
    content.appendChild(head);
    head.querySelector('#tp-refresh').addEventListener('click', () => refreshSchedules());
    head.querySelector('#tp-gear').addEventListener('click', () => switchTab('settings'));
    const row = document.createElement('div'); row.className = 'search-row';
    row.innerHTML = '<input type="search" class="search-input" id="teacher-search" placeholder="Поиск по фамилии">';
    content.appendChild(row);
    const input = row.querySelector('input'); input.value = teacherQuery;
    const listWrap = document.createElement('div'); listWrap.className = 'teacher-list';
    content.appendChild(listWrap);
    function draw() {
        const all = buildTeachers();
        const q = teacherQuery.trim().toLowerCase();
        const filtered = q ? all.filter(t => t.id.toLowerCase().includes(q)) : all;
        listWrap.innerHTML = '';
        const count = document.createElement('div'); count.className = 't-sub'; count.style.margin = '0 2px 8px';
        count.textContent = 'Найдено: ' + filtered.length;
        listWrap.appendChild(count);
        if (!all.length) { listWrap.insertAdjacentHTML('beforeend', '<div class="empty-msg">Расписание ещё не загружено. Нажмите 🔄.</div>'); return; }
        if (!filtered.length) { listWrap.insertAdjacentHTML('beforeend', '<div class="empty-msg">Никого не нашли. Попробуйте другую фамилию.</div>'); return; }
        filtered.forEach(t => {
            const item = document.createElement('button'); item.className = 'teacher-item';
            const groups = new Set(t.lessons.map(l => l.group)).size;
            item.innerHTML = '<span class="t-avatar">' + esc(t.surname.charAt(0)) + '</span>' +
                '<span class="t-info"><span class="n">' + esc(t.id) + '</span><br><span class="c">' + t.lessons.length + ' пар · ' + groups + ' групп</span></span><span style="color:var(--ice)">→</span>';
            item.addEventListener('click', () => { teacherId = t.id; LS.setItem('teacher_id', t.id); renderTeacherSchedule(); updateFab(); });
            listWrap.appendChild(item);
        });
    }
    input.addEventListener('input', () => { teacherQuery = input.value; draw(); });
    draw();
}
function renderTeacherSchedule() {
    const content = document.getElementById('content');
    content.innerHTML = '';
    const all = buildTeachers();
    const teacher = all.find(t => t.id === teacherId);
    if (!teacher) { teacherId = ''; LS.setItem('teacher_id', ''); renderTeacherPicker(); return; }
    const head = document.createElement('div'); head.className = 'teacher-head';
    head.innerHTML = '<div class="t-name"><h2>' + esc(teacher.id) + '</h2><div class="t-sub">' + teacher.lessons.length + ' пар · ' + new Set(teacher.lessons.map(l => l.group)).size + ' групп</div></div>' +
        '<button class="icon-btn" id="ts-change" title="Сменить преподавателя">🔎</button>' +
        '<button class="icon-btn" id="ts-classic" title="Все расписания">📚</button>' +
        '<button class="icon-btn" id="ts-refresh" title="Обновить">🔄</button>' +
        '<button class="icon-btn" id="ts-gear" title="Настройки">' + gearSVG(20) + '</button>';
    content.appendChild(head);
    head.querySelector('#ts-change').addEventListener('click', () => { teacherId = ''; LS.setItem('teacher_id', ''); renderTeacherPicker(); updateFab(); });
    head.querySelector('#ts-classic').addEventListener('click', () => { classicOverride = true; renderSchedule(); updateFab(); });
    head.querySelector('#ts-refresh').addEventListener('click', () => refreshSchedules());
    head.querySelector('#ts-gear').addEventListener('click', () => switchTab('settings'));
    const chip = document.createElement('button');
    chip.className = 'filter-chip' + (teacherTodayOnly ? ' on' : '');
    chip.innerHTML = '❄ ' + (teacherTodayOnly ? 'Показан только сегодня' : 'Показать только сегодня');
    chip.addEventListener('click', () => { teacherTodayOnly = !teacherTodayOnly; renderTeacherSchedule(); });
    content.appendChild(chip);
    const ti = todayIdx();
    const days = [...new Set(teacher.lessons.map(l => l.day))].sort((a, b) => a - b).filter(d => !teacherTodayOnly || d === ti);
    if (!days.length) {
        const empty = document.createElement('div'); empty.className = 'empty-msg';
        empty.innerHTML = teacherTodayOnly ? 'Сегодня пар нет 🎉<br><button class="btn" id="ts-allweek" style="margin-top:12px">Вся неделя</button>' : 'Для этого преподавателя пар не найдено.';
        content.appendChild(empty);
        const b = empty.querySelector('#ts-allweek');
        if (b) b.addEventListener('click', () => { teacherTodayOnly = false; renderTeacherSchedule(); });
        return;
    }
    days.forEach(d => {
        const lessons = teacher.lessons.filter(l => l.day === d);
        const card = document.createElement('div');
        card.className = 'teacher-day' + (d === ti ? ' today' : '');
        if (d === ti) card.id = 'teacher-day-today';
        const date = addDays(new Date(currentWeek().start), d);
        const summary = teacher.surname + lessons.map(l => ' — ' + l.num + ' пара — ' + l.group).join('');
        let rows = '';
        lessons.forEach(l => {
                rows += '<div class="td-row"><div class="td-time"><div class="p">Пара ' + l.num + '</div><div class="t">' + String(l.time).split('/').map(s => s.trim()).filter(Boolean).map(t => '<span>' + esc(t) + '</span>').join('') + '</div></div>' +
                '<div class="td-main"><div class="s">' + esc(l.subject || 'Дисциплина не указана') + '</div><div class="g">' + esc(l.group) + '</div></div>' +
                (l.room ? '<div class="td-room">' + esc(l.room) + '</div>' : '') + '</div>';
        });
        card.innerHTML = '<div class="td-head">' + shortDate(date) + ' ' + WEEK_DAYS[d] + (d === ti ? '<span class="td-badge">сегодня</span>' : '') + '</div>' +
            '<div class="td-summary">' + esc(summary) + '</div>' + rows;
        content.appendChild(card);
    });
    const upd = document.createElement('div'); upd.className = 't-sub'; upd.style.textAlign = 'center'; upd.style.marginTop = '6px';
    upd.textContent = 'Обновлено: ' + (lastUpdated ? formatDateShort(lastUpdated) : '—');
    content.appendChild(upd);
}

/* ---------- Кнопка Сегодня ---------- */
function updateFab() {
    const fab = document.getElementById('today-fab');
    const picker = role === 'teacher' && !classicOverride && !teacherId;
    fab.hidden = !(showTodayButton && onboardingDone && currentTab === 'schedule' && !picker);
}
function goToday() {
    if (role === 'teacher' && !classicOverride) {
        teacherTodayOnly = true;
        renderTeacherSchedule();
        requestAnimationFrame(() => { const el = document.getElementById('teacher-day-today'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        return;
    }
    const key = autoWeekKey();
    if (key && key !== activeWeekKey) setActiveWeek(key);
    showTodayOverride = true;
    if (currentViewMode === 'week') {
        renderSchedule();
        requestAnimationFrame(() => { const el = document.getElementById('day-block-today'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    } else renderScheduleResults();
}

/* ---------- Единые настройки ---------- */
function sectionTitle(text, switchEl) {
    const t = document.createElement('div'); t.className = 'settings-title';
    t.innerHTML = '<span>' + esc(text) + '</span>';
    if (switchEl) t.appendChild(switchEl);
    return t;
}
function makeSwitch(checked, onChange) {
    const b = document.createElement('button');
    b.className = 'switch'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', checked ? 'true' : 'false');
    b.addEventListener('click', () => {
        const next = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', next ? 'true' : 'false');
        onChange(next);
    });
    return b;
}
function switchRow(label, checked, onChange) {
    const row = document.createElement('div'); row.className = 'settings-row';
    row.innerHTML = '<span>' + esc(label) + '</span>';
    row.appendChild(makeSwitch(checked, onChange));
    return row;
}
function radioRow(label, checked, onPick) {
    const row = document.createElement('label'); row.className = 'radio-row';
    const input = document.createElement('input'); input.type = 'radio'; input.checked = checked;
    input.addEventListener('change', () => { if (input.checked) onPick(); });
    row.appendChild(input); row.appendChild(document.createTextNode(label));
    return row;
}
function sliderRow(label, value, min, max, step, onInput) {
    const row = document.createElement('div'); row.className = 'slider-row';
    const lb = document.createElement('label'); lb.textContent = label;
    const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
    input.addEventListener('input', () => { lb.textContent = label.replace(/—.*$/, '— ' + input.value); onInput(parseFloat(input.value)); });
    row.appendChild(lb); row.appendChild(input);
    return row;
}
function renderSettings() {
    const content = document.getElementById('content');
    content.innerHTML = '<h2 class="page-title">Настройки</h2>';
    const theme = currentTheme();

    const gRole = document.createElement('div'); gRole.className = 'settings-group';
    gRole.appendChild(sectionTitle('Роль'));
    gRole.appendChild(radioRow('Студент', role === 'student', () => { role = 'student'; LS.setItem('role', role); classicOverride = false; renderSettings(); }));
    gRole.appendChild(radioRow('Преподаватель', role === 'teacher', () => { role = 'teacher'; LS.setItem('role', role); classicOverride = false; renderSettings(); }));
    if (role === 'teacher') {
        const row = document.createElement('div'); row.className = 'settings-row settings-clickable';
        row.innerHTML = '<span>🔎 Преподаватель</span><span class="settings-value">' + esc(teacherId || 'не выбран') + ' →</span>';
        row.addEventListener('click', () => { teacherId = ''; LS.setItem('teacher_id', ''); classicOverride = false; switchTab('schedule'); });
        gRole.appendChild(row);
    }
    content.appendChild(gRole);

    const gLook = document.createElement('div'); gLook.className = 'settings-group';
    gLook.appendChild(sectionTitle('Внешний вид'));
    [['light', 'Светлая'], ['dark', 'Тёмная'], ['oled', 'OLED (чёрный)']].forEach(t => {
        gLook.appendChild(radioRow(t[1], theme === t[0], () => { LS.setItem('theme', t[0]); applyTheme(t[0]); renderSettings(); }));
    });
    content.appendChild(gLook);

    const gBg = document.createElement('div'); gBg.className = 'settings-group';
    const winterOn = pBool('winter_enabled', true);
    gBg.appendChild(sectionTitle('Настройки фона', makeSwitch(winterOn, v => { pSetBool('winter_enabled', v); WinterFX.apply(); renderSettings(); })));
    if (winterOn) {
        const sub = document.createElement('div'); sub.className = 'sub-block';
        const snowOn = pBool('snow_enabled', true), treeOn = pBool('tree_enabled', true);
        sub.appendChild(switchRow('Снег', snowOn, v => { pSetBool('snow_enabled', v); WinterFX.apply(); renderSettings(); }));
        sub.appendChild(switchRow('Ёлка / зимний фон', treeOn, v => { pSetBool('tree_enabled', v); WinterFX.apply(); renderSettings(); }));
        if (snowOn) {
            sub.appendChild(sliderRow('Плотность снега — ' + pInt('winter_intensity', 60), pInt('winter_intensity', 60), 15, 140, 1, v => { LS.setItem('winter_intensity', String(Math.round(v))); WinterFX.apply(); }));
            sub.appendChild(sliderRow('Мягкость снега — ' + pFloat('winter_blur', 2.2), pFloat('winter_blur', 2.2), 0, 6, .1, v => { LS.setItem('winter_blur', String(v)); WinterFX.apply(); }));
        }
        if (treeOn) {
            sub.appendChild(sliderRow('Размытие ёлки — ' + Math.round(pFloat('bg_tree_blur', 24)), pFloat('bg_tree_blur', 24), 0, 48, 1, v => { LS.setItem('bg_tree_blur', String(v)); WinterFX.apply(); }));
            sub.appendChild(sliderRow('Затемнение фона — ' + Math.round(pFloat('bg_tree_dim', .58) * 100) + '%', pFloat('bg_tree_dim', .58) * 100, 0, 90, 1, v => { LS.setItem('bg_tree_dim', String(v / 100)); WinterFX.apply(); }));
            sub.appendChild(switchRow('Мерцание гирлянды', pBool('bg_tree_twinkle', true), v => { pSetBool('bg_tree_twinkle', v); WinterFX.apply(); }));
        }
        gBg.appendChild(sub);
    }
    content.appendChild(gBg);

    const gBeh = document.createElement('div'); gBeh.className = 'settings-group';
    gBeh.appendChild(sectionTitle('Поведение'));
    gBeh.appendChild(switchRow('Показывать расписание сразу', openOnStart, v => { openOnStart = v; pSetBool('show_schedule_on_start', v); }));
    gBeh.appendChild(switchRow('Показывать кнопку «Сегодня»', showTodayButton, v => { showTodayButton = v; pSetBool('show_today_button', v); updateFab(); }));
    const thr = document.createElement('div'); thr.className = 'settings-row';
    thr.innerHTML = '<span>Порог «хорошей» посещаемости, %</span>';
    const num = document.createElement('input'); num.type = 'number'; num.className = 'num-input'; num.min = 0; num.max = 100; num.value = attendanceThreshold;
    num.addEventListener('change', () => { let v = parseInt(num.value, 10); if (!Number.isFinite(v)) v = 70; attendanceThreshold = Math.min(100, Math.max(0, v)); num.value = attendanceThreshold; LS.setItem('attThreshold', String(attendanceThreshold)); });
    thr.appendChild(num); gBeh.appendChild(thr);
    content.appendChild(gBeh);

    const gAct = document.createElement('div'); gAct.className = 'settings-group';
    gAct.appendChild(sectionTitle('Действия'));
    const bRefresh = document.createElement('button'); bRefresh.className = 'action-btn'; bRefresh.textContent = '🔄 Обновить расписание';
    bRefresh.addEventListener('click', () => refreshSchedules());
    const bBells = document.createElement('button'); bBells.className = 'action-btn'; bBells.textContent = '🔔 Расписание звонков';
    bBells.addEventListener('click', openBells);
    const bClear = document.createElement('button'); bClear.className = 'action-btn'; bClear.textContent = '🧹 Очистить сохранённое расписание';
    bClear.addEventListener('click', () => { LS.removeItem('scheduleCache'); weeks = []; groupsList = []; statusBanner = { type: 'warn', text: 'Кэш очищен — загружаю заново…' }; refreshSchedules(); });
    const bReset = document.createElement('button'); bReset.className = 'action-btn danger'; bReset.textContent = '🗑️ Сбросить историю посещаемости';
    bReset.addEventListener('click', resetAttendance);
    gAct.appendChild(bRefresh); gAct.appendChild(bBells); gAct.appendChild(bClear); gAct.appendChild(bReset);
    const info = document.createElement('div'); info.className = 'settings-row';
    info.innerHTML = '<span>Версия</span><span class="settings-value">' + APP_VERSION + '</span>';
    const src = document.createElement('div'); src.className = 'settings-row';
    src.innerHTML = '<span>Источник расписания</span><a class="settings-link" href="' + SITE_URL + '" target="_blank" rel="noopener">politech-nsk.ru</a>';
    gAct.appendChild(info); gAct.appendChild(src);
    content.appendChild(gAct);
}

/* ---------- Онбординг ---------- */
function showOnboarding() {
    const ob = document.createElement('div'); ob.className = 'onboarding'; ob.id = 'onboarding';
    const cv = document.createElement('canvas');
    const dim = document.createElement('div'); dim.className = 'ob-dim';
    const inner = document.createElement('div'); inner.className = 'ob-inner';
    inner.innerHTML = '<div class="ob-flake">❄</div><h2 class="ob-title">Кто я?</h2>' +
        '<p class="ob-sub">От роли зависит, какое расписание откроется первым. Выбор можно поменять в настройках.</p>' +
        '<button class="role-card" data-role="student"><span class="e">🎓</span><span><span class="n">Студент</span><br><span class="d">Расписание своей группы, посещаемость, звонки</span></span><span class="arrow">→</span></button>' +
        '<button class="role-card gold" data-role="teacher"><span class="e">📚</span><span><span class="n">Преподаватель</span><br><span class="d">Пары по группам для выбранной фамилии</span></span><span class="arrow">→</span></button>';
    ob.appendChild(cv); ob.appendChild(dim); ob.appendChild(inner);
    document.body.appendChild(ob);
    requestAnimationFrame(() => { cv.style.width = '100%'; cv.style.height = '100%'; WinterFX.glade(cv, 4); });
    inner.querySelectorAll('.role-card').forEach(card => {
        card.addEventListener('click', () => {
            role = card.dataset.role; LS.setItem('role', role);
            onboardingDone = true; pSetBool('onboarding_done', true);
            ob.remove();
            if (role === 'teacher') { teacherId = ''; LS.setItem('teacher_id', ''); }
            switchTab('schedule'); updateFab();
        });
    });
}

/* ---------- Служебное ---------- */
function updateRefreshUI() {
    const btn = document.getElementById('refresh-btn');
    if (btn) { btn.classList.toggle('spinning', isRefreshing); btn.disabled = isRefreshing; }
}
function updateUpdatedLabel() {
    const el = document.getElementById('updated-label');
    if (el) el.textContent = demoMode ? 'Демо-режим' : (lastUpdated ? 'Обновлено ' + formatAgo(lastUpdated) : (groupsList.length ? 'Данные из кэша' : 'Загрузка…'));
}
function tick() {
    const today = getTodayString();
    if (today !== lastDateStr) { lastDateStr = today; showTodayOverride = false; }
    if (currentTab === 'schedule' && groupsList.length && role === 'student') renderScheduleResults();
    updateUpdatedLabel();
}

/* ---------- Парсер расписания ---------- */
function cleanCell(v) {
    return String(v == null ? '' : v).replace(/\u00A0/g, ' ').replace(/([А-ЯЁA-Z])\.\s+(?=[А-ЯЁA-Z]\.)/g, '$1.').replace(/\s+/g, ' ').trim();
}
const TEACHER_FULL = /^[А-ЯЁа-яё][а-яё\-]*(?:-[А-ЯЁ][а-яё\-]*)?\.?\s*[А-ЯЁ]\.[А-ЯЁ]\.?(?:\s*[,/]\s*[А-ЯЁа-яё][а-яё\-]*(?:-[А-ЯЁ][а-яё\-]*)?\.?\s*[А-ЯЁ]\.[А-ЯЁ]\.?)*$/;
const TEACHER_INI_FIRST = /^[А-ЯЁ]\.[А-ЯЁ]\.?\s*[А-ЯЁа-яё][а-яё\-]*(?:-[А-ЯЁ][а-яё\-]*)?(?:\s*[,/]\s*[А-ЯЁ]\.[А-ЯЁ]\.?\s*[А-ЯЁа-яё][а-яё\-]*(?:-[А-ЯЁ][а-яё\-]*)?)*$/;
const TEACHER_FULLNAME = /^[А-ЯЁ][а-яё]+\s+[А-ЯЁ][а-яё]{2,}\s+[А-ЯЁ][а-яё]{2,}$/;
const SUBJECT_WORDS = /безопасност|культур|физическ|математ|истор|информат|философ|эконом|правов|психолог|педагог|хими|биолог|географ|литератур|русск|англ|язык|обеспеч|администр|сетев|маршрут|мдк|разговор|основы|управлен|охран|труд|электив/i;
const TEACHER_PART = /[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)?\.?\s*[А-ЯЁ]\.[А-ЯЁ]\.?/;
const TEACHER_PART_INI = /[А-ЯЁ]\.[А-ЯЁ]\.?\s*[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)?/;
function isTeacherText(t) { if (TEACHER_FULL.test(t) || TEACHER_INI_FIRST.test(t)) return true; return TEACHER_FULLNAME.test(t) && !SUBJECT_WORDS.test(t); }
function isRoomText(t) {
    return /^[0-9]{1,4}[а-яА-Яa-zA-Z]?$/.test(t) || /^[0-9]{1,3}\/[0-9]$/.test(t) || /^[А-ЯЁA-Z]\/[А-ЯЁA-Z]$/.test(t) || (t.length <= 14 && /зал|ауд|спорт/i.test(t));
}
function looksLikePerson(t) { return /[А-ЯЁ]\.\s*[А-ЯЁ]\.?/.test(t) || /^[А-ЯЁ]\./.test(t) || /^[А-ЯЁ][а-яё]+\s+[А-ЯЁ][а-яё]/.test(t); }
function findLessons(rawData, startRow, groupCol, targetDayName) {
    const lessons = [];
    let isCurrentDay = false;
    const timeRegex = /\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}/g;
    const rowDay = row => DAYS.find(d => row.slice(0, 5).map(c => typeof c === 'string' ? c : '').join(' ').toUpperCase().includes(d));
    const windowTexts = row => {
        const out = []; const end = Math.min(groupCol + 4, row.length - 1);
        for (let c = groupCol; c <= end; c++) { const t = cleanCell(row[c]); if (t) out.push(t); }
        return [...new Set(out)];
    };
    const classify = texts => {
        let teacher = '', room = ''; const leftovers = [];
        for (const text of texts) {
            if (isTeacherText(text)) { if (!teacher) teacher = text; continue; }
            let rest = text;
            const tm = text.match(TEACHER_PART) || text.match(TEACHER_PART_INI);
            if (tm) {
                if (!teacher) teacher = tm[0];
                rest = cleanCell(text.replace(tm[0], ' ')).replace(/^[\s,;.\-–—\/]+/, '').replace(/[\s,;\/\-–—]+$/, '');
            }
            if (!rest) continue;
            if (/\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}/.test(rest)) continue;
            if (isRoomText(rest)) { if (!room) room = rest; continue; }
            if (!room) {
                const rm = rest.match(/([а-яёa-z])\s(\d{1,3}[А-ЯA-Zа-я]?)$/i);
                if (rm) { room = rm[2]; rest = rest.slice(0, rest.length - rm[2].length - 1).trim(); }
            }
            if (rest.length >= 2) leftovers.push(rest);
        }
        if (!teacher) { const ti = leftovers.findIndex(looksLikePerson); if (ti !== -1) teacher = leftovers.splice(ti, 1)[0]; }
        leftovers.sort((a, b) => b.length - a.length);
        return { subject: leftovers[0] || '', teacher, room };
    };
    for (let r = startRow; r < rawData.length; r++) {
        const row = rawData[r]; if (!row) continue;
        const foundDay = rowDay(row);
        if (foundDay) { if (isCurrentDay) break; isCurrentDay = (foundDay === targetDayName); }
        if (!isCurrentDay) continue;
        let allTimes = [], numCellStr = '';
        for (let c = 0; c < 6; c++) {
            const cell = row[c];
            if (typeof cell === 'string') {
                const matches = cell.match(timeRegex);
                if (matches) allTimes.push(...matches);
                const trimmed = cell.trim();
                if (!numCellStr && (/^[1-9]$/.test(trimmed) || /^[1-9]\s*пара$/i.test(trimmed))) numCellStr = trimmed.replace(/\D/g, '');
            }
        }
        if (!allTimes.length) continue;
        const finalTimes = [...new Set(allTimes)].join(' / ');
        const texts = windowTexts(row).filter(t => t !== numCellStr);
        const res = classify(texts);
        if (!res.subject) continue;
        let teacher = res.teacher, room = res.room;
        if (!teacher || !room) {
            const nrow = rawData[r + 1];
            if (nrow && !rowDay(nrow)) {
                const nres = classify(windowTexts(nrow));
                if (!nres.subject) { if (!teacher && nres.teacher) teacher = nres.teacher; if (!room && nres.room) room = nres.room; }
            }
        }
        lessons.push({ num: numCellStr || '•', time: finalTimes, subject: res.subject, teacher, room });
    }
    return lessons;
}

/* ---------- Старт ---------- */
document.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW:', e));
    applyTheme();
    WinterFX.apply();
    initIOSHint();
    document.getElementById('nav-settings-icon').innerHTML = gearSVG(20);
    document.getElementById('view-toggle').addEventListener('click', toggleView);
    document.getElementById('refresh-btn').addEventListener('click', () => refreshSchedules());
    document.getElementById('today-fab').addEventListener('click', goToday);
    document.querySelectorAll('.nav-item').forEach(el => el.addEventListener('click', () => switchTab(el.dataset.tab)));
    if (loadSnapshot()) switchTab(openOnStart ? 'schedule' : pStr('lastTab', 'schedule'));
    else switchTab('schedule');
    updateUpdatedLabel(); updateFab();
    if (!onboardingDone) showOnboarding();
    refreshSchedules();
    setInterval(tick, 60000);
    window.addEventListener('online', () => refreshSchedules());
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { tick(); if (!demoMode && lastUpdated && Date.now() - lastUpdated > 15 * 60 * 1000) refreshSchedules(); }
    });
});
