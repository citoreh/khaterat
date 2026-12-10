// EPUB Wiki — front end (no build step)
const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const KIND = { person: 'شخص', place: 'مکان', org: 'سازمان', subject: 'موضوع', date: 'تاریخ' };
const KINDS_PL = { person: 'اشخاص', place: 'مکان‌ها', org: 'سازمان‌ها', subject: 'موضوعات' };
const SRC = { gaz: 'فهرست پایه', disc: 'کشف خودکار', llm: 'هوش مصنوعی', user: 'دستی' };
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const snip = s => esc(s).replace(/\x01/g, '<mark>').replace(/\x02/g, '</mark>');
const kindBadge = k => `<span class="kind k-${k}">${KIND[k] || k}</span>`;
const chip = e => `<a class="chip k-${e.kind}${e.src === 'disc' ? ' disc' : ''}" href="#/e/${e.id}">${esc(e.name)}${e.n ? ` <i>${fa(e.n)}</i>` : ''}</a>`;

// ---------------------------------------------------------------- static (published) mode
const STATIC = !!window.WIKI_STATIC;
let SITE = {};
if (STATIC) document.body.classList.add('static');
const FOLD = { 'آ': 'ا', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ؤ': 'و', 'ئ': 'ی', 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'ه', '\u200c': ' ', '\u200d': ' ' };
'۰۱۲۳۴۵۶۷۸۹'.split('').forEach((c, i) => (FOLD[c] = String(i)));
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((c, i) => (FOLD[c] = String(i)));
const fold = t => Array.from(String(t), ch => FOLD[ch] || ch).join('');   // same length as input
const fkey = t => fold(t).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/\s+/g, '');
const _sj = {};
const sj = p => (_sj[p] = _sj[p] || fetch('data/' + p).then(r => { if (!r.ok) throw new Error('پیدا نشد'); return r.json(); }));
function snipAt(text, pos, len, w = 220) {
  let a = Math.max(0, pos - w), b = Math.min(text.length, pos + len + w);
  return (a > 0 ? '…' : '') + text.slice(a, pos) + '\x01' + text.slice(pos, pos + len) + '\x02' + text.slice(pos + len, b) + (b < text.length ? '…' : '');
}
async function staticEntities(q) {
  let list = await sj('entities.json');
  const kind = q.get('kind'), text = q.get('q'), book = q.get('book'), min = +(q.get('min') || 1);
  if (kind) list = list.filter(e => e.kind === kind);
  if (text) { const k = fkey(text); list = list.filter(e => e.keys.some(x => x.includes(k))); }
  list = list.map(e => (book ? { ...e, n: e.bk[book] || 0 } : e)).filter(e => e.n >= min);
  const sort = q.get('sort') || 'n';
  list = [...list].sort(sort === 'name' ? (a, b) => a.name.localeCompare(b.name, 'fa') : sort === 'new' ? (a, b) => b.created - a.created : (a, b) => b.n - a.n);
  const off = +(q.get('offset') || 0);
  return list.slice(off, off + +(q.get('limit') || 500));
}
async function staticTimeline(q) {
  let items = await sj('timeline.json');
  const book = q.get('book'), from = q.get('from'), to = q.get('to'), ent = q.get('entity');
  if (book) items = items.filter(i => i.book_id == book);
  if (from) items = items.filter(i => i.gy >= +from);
  if (to) items = items.filter(i => i.gy <= +to);
  if (q.get('src') === 'llm') items = items.filter(i => i.src === 'llm');
  if (ent) items = items.filter(i => i.eids.includes(+ent));
  const h = {}; items.forEach(i => (h[i.gy] = (h[i.gy] || 0) + 1));
  return { hist: Object.keys(h).map(Number).sort((a, b) => a - b).map(gy => ({ gy, n: h[gy] })), items: items.slice(0, +(q.get('limit') || 600)) };
}
async function staticSearch(q) {
  const text = (q.get('q') || '').trim(), off = +(q.get('offset') || 0);
  const entities = await staticEntities(new URLSearchParams({ q: text, limit: 30 }));
  if (!SITE.fulltext || !text) return { entities, paras: [], total: 0 };
  const words = fold(text).split(/\s+/).filter(Boolean);
  const books = await sj('books.json'), hits = [];
  for (const b of books) {
    const bd = await sj(`book/${b.id}.json`), chs = Object.fromEntries(bd.chapters.map(c => [c.id, c.title]));
    for (const [pid, cid, t] of await sj(`search/${b.id}.json`)) {
      const ft = fold(t), ns = ft.replace(/ /g, '');
      if (words.every(w => ns.includes(w.replace(/ /g, '')))) {
        const pos = ft.indexOf(words[0]);
        hits.push({ para_id: pid, chapter_id: cid, book_id: b.id, book: b.title, chapter: chs[cid] || '', snippet: pos >= 0 ? snipAt(t, pos, words[0].length) : t.slice(0, 440) });
      }
    }
  }
  return { entities, paras: hits.slice(off, off + 50), total: hits.length };
}
async function staticApi(path) {
  const [p, query] = path.split('?'), q = new URLSearchParams(query || ''), parts = p.split('/');
  switch (parts[0]) {
    case 'status': return sj('status.json');
    case 'books': return sj('books.json');
    case 'book': return sj(`book/${parts[1]}.json`);
    case 'chapter': return sj(`ch/${parts[1]}.json`);
    case 'entities': return staticEntities(q);
    case 'timeline': return staticTimeline(q);
    case 'search': return staticSearch(q);
    case 'entity': {
      const e = await sj(`e/${parts[1]}.json`), book = q.get('book');
      const ms = book ? e.all_mentions.filter(m => m.book_id == book) : e.all_mentions;
      if (parts[2] === 'mentions') { const off = +(q.get('offset') || 0); return ms.slice(off, off + 30); }
      return { ...e, mentions: ms.slice(0, 30) };
    }
  }
  throw new Error('در نسخهٔ عمومی در دسترس نیست');
}
const canRead = () => !STATIC || SITE.fulltext;
const readLink = (cid, pid, label) => canRead() ? `<a href="#/read/${cid}${pid ? '?p=' + pid : ''}">${label}</a>` : `<span>${label}</span>`;

async function api(path, body) {
  if (STATIC) { if (body !== undefined) throw new Error('نسخهٔ عمومی فقط‌خواندنی است'); return staticApi(path); }
  const opt = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const r = await fetch('/api/' + path, opt);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function qs(h) { const i = h.indexOf('?'); return new URLSearchParams(i >= 0 ? h.slice(i + 1) : ''); }
function setHash(path, params) {
  const p = new URLSearchParams(); for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) p.set(k, v);
  const s = p.toString(); location.hash = path + (s ? '?' + s : '');
}

// ---------------------------------------------------------------- markdown (tiny)
function md(s) {
  const lines = esc(s || '').split('\n'); let out = '', inList = false;
  for (let l of lines) {
    l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    const h = l.match(/^(#{1,4})\s+(.*)/);
    const li = l.match(/^\s*[-*•]\s+(.*)/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${li[1]}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    if (h) out += `<h${h[1].length + 1}>${h[2]}</h${h[1].length + 1}>`;
    else if (l.trim()) out += `<p>${l}</p>`;
  }
  return out + (inList ? '</ul>' : '');
}

// ---------------------------------------------------------------- status polling
let lastVersion = -1, counts = {}, engine = 'rules';
async function poll() {
  if (STATIC) {
    SITE = await api('status'); counts = SITE.counts;
    document.querySelectorAll('[data-c]').forEach(b => (b.textContent = counts[b.dataset.c] ? fa(counts[b.dataset.c]) : ''));
    document.querySelector('.brand span:last-child').textContent = SITE.title;
    $('#statusText').textContent = 'به‌روزرسانی: ' + SITE.updated;
    return;
  }
  try {
    const s = await api('status');
    counts = s.counts; engine = s.engine;
    document.querySelectorAll('[data-c]').forEach(b => (b.textContent = counts[b.dataset.c] ? fa(counts[b.dataset.c]) : ''));
    const st = $('#status');
    if (s.job) {
      st.classList.add('busy');
      $('#statusText').textContent = `${s.job}${s.msg ? ' — ' + s.msg : ''}${s.queued.length ? ` (+${fa(s.queued.length)} در صف)` : ''}`;
    } else {
      st.classList.remove('busy');
      $('#statusText').textContent = s.queued.length ? `${fa(s.queued.length)} کار در صف` : 'آماده · در حال پاییدن پوشه';
    }
    $('#log').innerHTML = s.log.slice(0, 12).map(l => `<div><time>${l.t}</time>${esc(l.msg)}</div>`).join('');
    if (lastVersion !== -1 && s.version !== lastVersion) {
      const r = route();
      if (['home', 'books', 'list', 'timeline', 'e', 'book'].includes(r.name) && !document.activeElement.matches('textarea,input')) render();
    }
    lastVersion = s.version;
  } catch (e) { $('#statusText').textContent = 'سرور در دسترس نیست'; }
  setTimeout(poll, 2000);
}

// ---------------------------------------------------------------- upload
async function upload(files) {
  for (const f of files) {
    if (!f.name.toLowerCase().endsWith('.epub')) { toast('فقط فایل EPUB: ' + f.name); continue; }
    toast('در حال ارسال ' + f.name);
    await fetch('/api/upload', { method: 'POST', headers: { 'X-Filename': encodeURIComponent(f.name) }, body: f });
  }
  toast('کتاب‌ها در صف پردازش قرار گرفتند');
}
$('#fileInput').addEventListener('change', e => { upload(e.target.files); e.target.value = ''; });
let dragN = 0;
if (!STATIC) window.addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) { dragN++; $('#drop').classList.add('on'); } });
window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').classList.remove('on'); } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => { e.preventDefault(); if (STATIC) return; dragN = 0; $('#drop').classList.remove('on'); upload(e.dataTransfer.files); });

// ---------------------------------------------------------------- search box
const qInput = $('#q'), sug = $('#suggest');
let sugT, sugIdx = -1;
qInput.addEventListener('input', () => {
  clearTimeout(sugT);
  sugT = setTimeout(async () => {
    const v = qInput.value.trim();
    if (!v) { sug.hidden = true; return; }
    const ents = await api('entities?limit=12&q=' + encodeURIComponent(v));
    sugIdx = -1;
    sug.innerHTML = ents.map(e => `<a href="#/e/${e.id}"><span>${esc(e.name)} ${kindBadge(e.kind)}</span><i class="muted">${fa(e.n)}</i></a>`).join('') +
      `<a href="#/search?q=${encodeURIComponent(v)}"><span>جستجوی «${esc(v)}» در متن کتاب‌ها</span><i>↵</i></a>`;
    sug.hidden = false;
  }, 160);
});
qInput.addEventListener('keydown', e => {
  const items = [...sug.querySelectorAll('a')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((a, i) => a.classList.toggle('on', i === sugIdx));
  }
  if (e.key === 'Escape') sug.hidden = true;
});
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  const items = [...sug.querySelectorAll('a')];
  if (sugIdx >= 0 && items[sugIdx]) location.hash = items[sugIdx].getAttribute('href');
  else location.hash = '#/search?q=' + encodeURIComponent(qInput.value.trim());
  sug.hidden = true; qInput.blur();
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) sug.hidden = true; });

// ---------------------------------------------------------------- router
function route() {
  const h = location.hash.slice(1) || '/';
  const path = h.split('?')[0].split('/').filter(Boolean);
  return { name: path[0] || 'home', a: path[1], b: path[2], q: qs(h) };
}
async function render() {
  const r = route();
  document.querySelectorAll('.side a').forEach(a => a.classList.toggle('on',
    a.dataset.r === (r.name === 'list' ? r.a : r.name === 'read' || r.name === 'book' ? 'books' : r.name)));
  const y = r.name === lastRouteName && r.a === lastRouteA ? scrollY : 0;
  try {
    if (r.name === 'home') await viewHome();
    else if (r.name === 'list') await viewList(r.a, r.q);
    else if (r.name === 'e') await viewEntity(+r.a, r.q);
    else if (r.name === 'timeline') await viewTimeline(r.q);
    else if (r.name === 'books') await viewBooks();
    else if (r.name === 'book') await viewBook(+r.a);
    else if (r.name === 'read') await viewRead(+r.a, r.q);
    else if (r.name === 'search') await viewSearch(r.q);
    else if (r.name === 'settings' && !STATIC) await viewSettings();
    else main.innerHTML = '<div class="empty">صفحه پیدا نشد</div>';
  } catch (e) { main.innerHTML = `<div class="empty">خطا: ${esc(e.message)}</div>`; }
  if (r.name !== 'read') scrollTo(0, y);
  lastRouteName = r.name; lastRouteA = r.a;
}
let lastRouteName, lastRouteA;
window.addEventListener('hashchange', () => { lastRouteName = null; render(); });

// ---------------------------------------------------------------- views
async function viewHome() {
  const [books, people, subjects, tl] = await Promise.all([
    api('books'), api('entities?kind=person&limit=40'), api('entities?kind=subject&limit=30'), api('timeline?limit=1')]);
  main.innerHTML = `
    <h1>${esc(STATIC ? SITE.title : 'ویکی کتاب‌ها')}</h1>
    <p class="muted">${STATIC ? 'اشخاص، مکان‌ها، سازمان‌ها، موضوعات و تاریخ‌هایی که در این کتاب‌ها آمده‌اند — با پیوند به متن.' : `هر EPUB که به پوشهٔ <code>inbox</code> بیفتد یا اینجا رها شود، خوانده می‌شود و اشخاص، مکان‌ها، سازمان‌ها، موضوعات و تاریخ‌هایش به این ویکی افزوده می‌شوند.`}</p>
    <div class="stats">
      ${[['books', 'کتاب', '#/books'], ['person', 'شخص', '#/list/person'], ['place', 'مکان', '#/list/place'], ['org', 'سازمان', '#/list/org'], ['subject', 'موضوع', '#/list/subject'], ['dates', 'تاریخ', '#/timeline']]
        .map(([k, l, h]) => `<a class="stat" href="${h}"><b>${fa(counts[k] || 0)}</b><span>${l}</span></a>`).join('')}
    </div>
    ${books.length || STATIC ? '' : `<label class="dropzone"><input type="file" accept=".epub" multiple hidden onchange="upload(this.files)">اولین کتاب EPUB را اینجا رها کنید یا کلیک کنید</label>`}
    <h2>پرتکرارترین اشخاص</h2><div class="chips">${people.map(chip).join('')}</div>
    <h2>موضوعات</h2><div class="chips">${subjects.map(chip).join('')}</div>
    <h2>پراکندگی تاریخ‌ها</h2>${histogram(tl.hist)}
    <h2>کتاب‌ها</h2><div class="grid">${books.map(bookCard).join('')}</div>`;
}
function bookCard(b) {
  return `<a class="card book" href="#/book/${b.id}"><h3>${esc(b.title)}</h3>
    <span class="muted">${esc(b.author || '')}</span>
    <span class="muted" style="font-size:13px">${fa(b.n_ch)} فصل · ${fa(b.n_ent)} مدخل · ${fa(b.n_dates)} تاریخ${b.llm_done ? ' · ✦ هوش مصنوعی' : ''}</span>
    ${b.status !== 'ready' ? '<span class="muted">در حال پردازش…</span>' : ''}</a>`;
}
function histogram(hist, onclickBase = '#/timeline') {
  if (!hist || !hist.length) return '<p class="muted">هنوز تاریخی پیدا نشده.</p>';
  const lo = hist[0].gy, hi = hist[hist.length - 1].gy, map = Object.fromEntries(hist.map(h => [h.gy, h.n]));
  const max = Math.max(...hist.map(h => h.n));
  let bars = '';
  for (let y = lo; y <= hi; y++) {
    const n = map[y] || 0;
    bars += `<div title="${y} — ${n}" style="height:${n ? Math.max(3, 100 * n / max) : 0}%" onclick="location.hash='${onclickBase}${onclickBase.includes('?') ? '&' : '?'}from=${y}&to=${y}'"></div>`;
  }
  return `<div class="hist">${bars}</div><div class="hist-axis"><span>${lo}</span><span>${Math.round((lo + hi) / 2)}</span><span>${hi}</span></div>`;
}

async function viewList(kind, q) {
  const params = { kind, q: q.get('q') || '', sort: q.get('sort') || 'n', min: q.get('min') || '1', book: q.get('book') || '', src: q.get('src') || '', hidden: q.get('hidden') || '' };
  const [ents, books] = await Promise.all([api('entities?limit=2000&' + new URLSearchParams(params)), api('books')]);
  main.innerHTML = `
    <div class="row"><h1>${KINDS_PL[kind]}</h1><span class="spacer"></span>
      <button class="btn small edit-only" id="newEnt">+ مدخل جدید</button></div>
    <div class="filters">
      <input id="fq" placeholder="فیلتر نام…" value="${esc(params.q)}">
      <select id="fsort"><option value="n">بیشترین اشاره</option><option value="name">الفبایی</option><option value="new">تازه‌ترین</option></select>
      <label>حداقل اشاره <input id="fmin" type="number" min="1" style="width:70px" value="${params.min}"></label>
      <select id="fbook"><option value="">همهٔ کتاب‌ها</option>${books.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}</select>
      <select id="fsrc" class="edit-only"><option value="">همهٔ منابع</option>${Object.entries(SRC).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <label class="edit-only"><input type="checkbox" id="fhid" ${params.hidden === '1' ? 'checked' : ''}> پنهان‌شده‌ها</label>
      <span class="muted">${fa(ents.length)} مدخل</span>
    </div>
    <p class="muted edit-only" style="font-size:13px">مدخل‌هایی که با علامت ؟ آمده‌اند به‌طور خودکار کشف شده‌اند؛ آن‌ها را تأیید، ادغام یا پنهان کنید.</p>
    <div class="list">${ents.map(e => `<a class="k-${e.kind}${e.src === 'disc' ? ' disc' : ''}" href="#/e/${e.id}"><span>${esc(e.name)}${e.has_text ? ' ✎' : ''}</span><i>${fa(e.n)}${e.nb > 1 ? ' · ' + fa(e.nb) + ' کتاب' : ''}</i></a>`).join('') || '<div class="empty">چیزی پیدا نشد</div>'}</div>`;
  $('#fsort').value = params.sort; $('#fbook').value = params.book; $('#fsrc').value = params.src;
  const go = () => setHash('/list/' + kind, { q: $('#fq').value, sort: $('#fsort').value, min: $('#fmin').value === '1' ? '' : $('#fmin').value, book: $('#fbook').value, src: $('#fsrc').value, hidden: $('#fhid').checked ? '1' : '' });
  let t; $('#fq').oninput = () => { clearTimeout(t); t = setTimeout(go, 350); };
  ['fsort', 'fmin', 'fbook', 'fsrc', 'fhid'].forEach(id => ($('#' + id).onchange = go));
  $('#fq').focus(); $('#fq').setSelectionRange(99, 99);
  $('#newEnt').onclick = async () => {
    const name = prompt('نام مدخل جدید (' + KIND[kind] + '):'); if (!name) return;
    const r = await api('new_entity', { name, kind });
    if (confirm('مدخل ساخته شد. نمایه بازسازی شود تا اشاره‌هایش در کتاب‌ها پیدا شود؟')) await api('rebuild', {});
    location.hash = '#/e/' + r.id;
  };
}

async function viewEntity(id, q) {
  const e = await api('entity/' + id + (q.get('book') ? '?book=' + q.get('book') : ''));
  if (e.redirect) { location.replace('#/e/' + e.redirect); return; }
  const rel = {}; e.related.forEach(r => (rel[r.kind] = rel[r.kind] || []).push(r));
  const aliases = e.aliases.filter(a => a.text !== e.name);
  main.innerHTML = `
    <div class="ent-head">
      <h1>${esc(e.name)} ${kindBadge(e.kind)}</h1>
      <div class="row edit-only">
        ${e.src === 'disc' ? '<button class="btn small" data-a="confirm" title="این نام را در همهٔ کتاب‌ها جستجو کن">✓ تأیید</button>' : ''}
        <button class="btn small" data-a="rename">تغییر نام</button>
        <button class="btn small" data-a="alias">+ نام دیگر</button>
        <button class="btn small" data-a="merge">ادغام در…</button>
        <select class="btn small" id="kindSel">${Object.entries(KIND).filter(([k]) => k !== 'date').map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <button class="btn small ${e.hidden ? '' : 'danger'}" data-a="hide">${e.hidden ? 'نمایش دوباره' : 'پنهان کن'}</button>
      </div>
    </div>
    <p class="muted">${fa(e.total)} اشاره در ${fa(e.books.length)} کتاب${STATIC ? '' : ' · منبع: ' + (SRC[e.src] || e.src)}
      ${aliases.length ? '<br>نام‌های دیگر: ' + aliases.map(a => `<span class="chip">${esc(a.text)} <i class="edit-only" data-unalias="${esc(a.key)}" title="حذف" style="cursor:pointer">✕</i></span>`).join(' ') : ''}</p>
    <div class="cols">
      <div>
        ${STATIC ? (e.notes ? `<h2>یادداشت</h2><div class="article">${md(e.notes)}</div>` : '') : `<h2>یادداشت</h2>
        <textarea id="notes" placeholder="یادداشت خودتان دربارهٔ این مدخل…">${esc(e.notes)}</textarea>`}
        <div ${STATIC && !e.article ? 'hidden' : ''}><h2 class="row">مقاله <span class="spacer"></span>
          <button class="btn small edit-only" id="aiArticle" ${engine === 'rules' ? 'disabled title="در تنظیمات Ollama یا Claude را انتخاب کنید"' : ''}>✦ نوشتن با هوش مصنوعی</button>
          <button class="btn small edit-only" id="editArticle">ویرایش</button></h2>
        <div class="article" id="article">${e.article ? md(e.article) : '<p class="muted">هنوز مقاله‌ای نیست. می‌توانید خودتان بنویسید یا از هوش مصنوعی بخواهید از روی اشاره‌های کتاب‌ها بنویسد.</p>'}</div></div>
        <h2 class="row">اشاره‌ها در کتاب‌ها <span class="spacer"></span>
          <select id="mbook" class="btn small"><option value="">همهٔ کتاب‌ها (${fa(e.total)})</option>${e.books.map(b => `<option value="${b.id}">${esc(b.title)} (${fa(b.n)})</option>`).join('')}</select></h2>
        <div id="mentions">${e.mentions.map(mentionHTML).join('')}</div>
        <button class="btn" id="more" ${e.mentions.length < 30 ? 'hidden' : ''}>بیشتر…</button>
      </div>
      <aside>
        ${Object.keys(KIND).filter(k => rel[k]).map(k => `<h3>${KINDS_PL[k]} مرتبط</h3><div class="chips">${rel[k].slice(0, 25).map(chip).join('')}</div>`).join('')}
        <h3 class="row">گاه‌شمار <span class="spacer"></span><a class="muted" href="#/timeline?entity=${e.id}" style="font-size:13px">همه ←</a></h3>
        ${e.timeline.length ? `<div class="tl">${tlItems(e.timeline.slice(0, 40), true)}</div>` : '<p class="muted">تاریخی همراه این مدخل نیامده.</p>'}
      </aside>
    </div>`;
  $('#kindSel').value = e.kind;
  $('#mbook').value = q.get('book') || '';
  $('#mbook').onchange = ev => setHash('/e/' + id, { book: ev.target.value });
  let off = e.mentions.length;
  $('#more').onclick = async () => {
    const m = await api(`entity/${id}/mentions?offset=${off}${q.get('book') ? '&book=' + q.get('book') : ''}`);
    $('#mentions').insertAdjacentHTML('beforeend', m.map(mentionHTML).join('')); off += m.length;
    if (m.length < 30) $('#more').hidden = true;
  };
  if (STATIC) return;
  let nt; $('#notes').oninput = ev => { clearTimeout(nt); nt = setTimeout(() => api('entity/' + id, { action: 'notes', notes: ev.target.value }).then(() => toast('یادداشت ذخیره شد', 1200)), 700); };
  $('#kindSel').onchange = async ev => { await api('entity/' + id, { action: 'kind', kind: ev.target.value }); render(); };
  $('#aiArticle').onclick = async () => { await api('entity/' + id, { action: 'article_ai' }); toast('در صف نوشتن مقاله — صفحه خودش به‌روز می‌شود'); };
  $('#editArticle').onclick = () => {
    $('#article').innerHTML = `<textarea id="artTxt" style="min-height:260px">${esc(e.article)}</textarea><div class="row"><button class="btn primary small" id="artSave">ذخیره</button></div>`;
    $('#artSave').onclick = async () => { await api('entity/' + id, { action: 'article', article: $('#artTxt').value }); render(); };
  };
  main.querySelectorAll('[data-unalias]').forEach(x => (x.onclick = async () => { await api('entity/' + id, { action: 'unalias', key: x.dataset.unalias }); render(); }));
  main.querySelectorAll('[data-a]').forEach(b => (b.onclick = async ev => {
    const a = b.dataset.a;
    if (a === 'rename') { const n = prompt('نام تازه:', e.name); if (n) { await api('entity/' + id, { action: 'rename', name: n }); render(); } }
    if (a === 'alias') { const n = prompt('نام یا املای دیگر برای «' + e.name + '»:'); if (n) { await api('entity/' + id, { action: 'alias', text: n }); toast('افزوده شد. برای یافتن اشاره‌ها «بازسازی» را از تنظیمات بزنید.'); render(); } }
    if (a === 'hide') { await api('entity/' + id, { action: 'hide', hidden: !e.hidden }); render(); }
    if (a === 'confirm') { await api('entity/' + id, { action: 'confirm' }); await api('rebuild', {}); toast('تأیید شد؛ نمایه بازسازی می‌شود'); }
    if (a === 'merge') mergePopup(b, id, e.kind);
  }));
}
function mentionHTML(m) {
  return `<div class="mention"><p>${snip(m.snippet)}</p>
    <div class="src">${readLink(m.chapter_id, m.para_id, esc(m.book) + ' · ' + esc(m.chapter))}${m.src === 'llm' ? ' · ✦' : ''}</div></div>`;
}
function mergePopup(anchor, id, kind) {
  document.querySelectorAll('.pop').forEach(p => p.remove());
  const r = anchor.getBoundingClientRect();
  const pop = document.createElement('div'); pop.className = 'pop';
  pop.style.top = (r.bottom + scrollY + 6) + 'px'; pop.style.left = Math.max(10, r.left + scrollX - 120) + 'px';
  pop.innerHTML = `<div class="muted" style="font-size:13px;margin-bottom:6px">این مدخل در کدام ادغام شود؟</div><input placeholder="نام مدخل مقصد…"><div class="res"></div>`;
  document.body.appendChild(pop);
  const inp = $('input', pop); inp.focus();
  let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
    const res = await api('entities?limit=12&q=' + encodeURIComponent(inp.value));
    $('.res', pop).innerHTML = res.filter(x => x.id !== id).map(x => `<a href="#" data-id="${x.id}"><span>${esc(x.name)} ${kindBadge(x.kind)}</span><i class="muted">${fa(x.n)}</i></a>`).join('');
    pop.querySelectorAll('[data-id]').forEach(a => (a.onclick = async ev => {
      ev.preventDefault();
      const out = await api('entity/' + id, { action: 'merge', target: +a.dataset.id });
      pop.remove(); toast('ادغام شد'); location.hash = '#/e/' + out.redirect;
    }));
  }, 180); };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('click', off); } }), 0);
}

function tlItems(items, compact) {
  let out = '', last = null;
  for (const it of items) {
    if (it.gy !== last) { out += `<div class="yr">${it.gy}<small>${fa(it.gy - 622)}–${fa(it.gy - 621)}</small></div>`; last = it.gy; }
    out += `<div class="ev${it.src === 'llm' ? ' llm' : ''}"><div class="d">${esc(it.label_date)}</div>
      <div class="s">${snip(it.snippet)}</div>
      ${!compact && it.entities && it.entities.length ? `<div class="chips" style="margin-bottom:4px">${it.entities.map(chip).join('')}</div>` : ''}
      <div class="src">${readLink(it.chapter_id, it.para_id, esc(it.book))}</div></div>`;
  }
  return out;
}
async function viewTimeline(q) {
  const params = { book: q.get('book') || '', entity: q.get('entity') || '', from: q.get('from') || '', to: q.get('to') || '', src: q.get('src') || '' };
  const [tl, books, ent] = await Promise.all([api('timeline?limit=800&' + new URLSearchParams(params)), api('books'),
    params.entity ? api('entity/' + params.entity) : null]);
  main.innerHTML = `
    <h1>گاه‌شمار ${ent ? '· ' + esc(ent.name) : ''}</h1>
    <p class="muted">هر تاریخی که در کتاب‌ها آمده، با جمله‌اش. تاریخ‌های شمسی و قمری به میلادی هم تبدیل شده‌اند تا همه کنار هم مرتب شوند.</p>
    <div class="filters">
      <select id="tbook"><option value="">همهٔ کتاب‌ها</option>${books.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}</select>
      <label>از سال <input id="tfrom" type="number" style="width:90px" value="${params.from}" placeholder="1900"></label>
      <label>تا <input id="tto" type="number" style="width:90px" value="${params.to}" placeholder="1990"></label>
      <label class="edit-only"><input type="checkbox" id="tllm" ${params.src === 'llm' ? 'checked' : ''}> فقط رویدادهای هوش مصنوعی</label>
      ${ent ? `<a class="btn small" href="#/timeline">✕ ${esc(ent.name)}</a>` : ''}
      ${params.from || params.to ? `<a class="btn small" href="#/timeline${params.entity ? '?entity=' + params.entity : ''}">همهٔ سال‌ها</a>` : ''}
    </div>
    ${histogram(tl.hist, '#/timeline' + (params.entity ? '?entity=' + params.entity : ''))}
    <div class="tl">${tlItems(tl.items) || '<div class="empty">تاریخی پیدا نشد</div>'}</div>
    ${tl.items.length >= 800 ? '<p class="muted">فقط ۸۰۰ مورد نخست نمایش داده شد؛ بازهٔ سال‌ها را محدود کنید.</p>' : ''}`;
  $('#tbook').value = params.book;
  const go = () => setHash('/timeline', { ...params, book: $('#tbook').value, from: $('#tfrom').value, to: $('#tto').value, src: $('#tllm').checked ? 'llm' : '' });
  ['tbook', 'tfrom', 'tto', 'tllm'].forEach(i => ($('#' + i).onchange = go));
}

async function viewBooks() {
  const books = await api('books');
  main.innerHTML = `<div class="row"><h1>کتاب‌ها</h1></div>
    <label class="dropzone edit-only" style="margin:14px 0"><input type="file" accept=".epub" multiple hidden onchange="upload(this.files)">EPUB تازه را اینجا رها کنید یا کلیک کنید — یا در پوشهٔ <code>inbox</code> بگذارید</label>
    <div class="grid">${books.map(bookCard).join('') || '<div class="empty">هنوز کتابی نیست</div>'}</div>`;
}
async function viewBook(id) {
  const b = await api('book/' + id);
  const by = {}; b.top.forEach(t => (by[t.kind] = by[t.kind] || []).push(t));
  main.innerHTML = `
    <div class="ent-head"><h1>${esc(b.title)}</h1>
      <div class="row edit-only">
        <button class="btn small" id="bLLM" ${engine === 'rules' ? 'disabled title="در تنظیمات Ollama یا Claude را انتخاب کنید"' : ''}>✦ استخراج دقیق‌تر با هوش مصنوعی</button>
        <button class="btn small" id="bRe">بازسازی</button>
        <button class="btn small danger" id="bDel">حذف</button></div></div>
    <p class="muted">${esc(b.author || '')} · ${fa(b.chapters.length)} فصل · ${fa(b.n_paras)} بند ${b.llm_done ? '· ✦ با هوش مصنوعی پردازش شده' : ''}${b.file ? `<br><span class="ltr edit-only" style="font-size:12px">${esc(b.file)}</span>` : ''}</p>
    <div class="cols"><div>
      <h2>فهرست</h2><div class="toc">${b.chapters.map(c => canRead() ? `<a href="#/read/${c.id}"><span>${esc(c.title)}</span><i class="muted">${fa(c.n)}</i></a>` : `<a><span>${esc(c.title)}</span></a>`).join('')}</div>
    </div><aside>
      ${Object.keys(KINDS_PL).filter(k => by[k]).map(k => `<h3>${KINDS_PL[k]}</h3><div class="chips">${by[k].slice(0, 20).map(chip).join('')}</div>`).join('')}
      <h3><a href="#/timeline?book=${b.id}">گاه‌شمار این کتاب ←</a></h3>${histogram(b.years.map(y => ({ gy: y.gy, n: y.n })), '#/timeline?book=' + b.id)}
    </aside></div>`;
  if (STATIC) return;
  $('#bLLM').onclick = async () => { await api('llm', { book_id: id }); toast('در صف استخراج با هوش مصنوعی'); };
  $('#bRe').onclick = async () => { await api('rebuild', { book_id: id }); toast('در صف بازسازی'); };
  $('#bDel').onclick = async () => { if (confirm('این کتاب و همهٔ اشاره‌هایش از ویکی حذف شود؟ (فایل EPUB پاک نمی‌شود)')) { await api('delete_book', { book_id: id }); location.hash = '#/books'; } };
}
async function viewRead(cid, q) {
  const ch = await api('chapter/' + cid);
  const target = +(q.get('p') || 0);
  const html = ch.paras.map(p => {
    const marks = p.marks.filter(m => m.l > 0).sort((a, b) => a.s - b.s || b.l - a.l);
    let out = '', i = 0;
    for (const m of marks) {
      if (m.s < i) continue;
      out += esc(p.text.slice(i, m.s));
      const t = esc(p.text.slice(m.s, m.s + m.l));
      out += m.k === 'date' ? `<a class="md" href="#/timeline?from=${m.y}&to=${m.y}" title="${m.y}">${t}</a>`
        : `<a class="m k-${m.k}" href="#/e/${m.id}" title="${esc(m.n)} · ${KIND[m.k]}">${t}</a>`;
      i = m.s + m.l;
    }
    out += esc(p.text.slice(i));
    return p.kind === 'h' ? `<h3 class="ph" id="p${p.id}">${out}</h3>` : `<p id="p${p.id}" class="${p.id === target ? 'target' : ''}">${out}</p>`;
  }).join('');
  main.innerHTML = `<div class="reader">
    <p class="muted"><a href="#/book/${ch.book_id}">${esc(ch.book)}</a></p>
    <h1>${esc(ch.title)}</h1>
    <div class="row" style="margin:10px 0 24px">${ch.prev ? `<a class="btn small" href="#/read/${ch.prev}">→ فصل قبل</a>` : ''}<span class="spacer"></span>${ch.next ? `<a class="btn small" href="#/read/${ch.next}">فصل بعد ←</a>` : ''}</div>
    ${html}
    <div class="row" style="margin-top:30px">${ch.prev ? `<a class="btn" href="#/read/${ch.prev}">→ فصل قبل</a>` : ''}<span class="spacer"></span>${ch.next ? `<a class="btn" href="#/read/${ch.next}">فصل بعد ←</a>` : ''}</div></div>`;
  if (target) { const el = document.getElementById('p' + target); if (el) el.scrollIntoView({ block: 'center' }); } else scrollTo(0, 0);
}
async function viewSearch(q) {
  const text = q.get('q') || '', off = +(q.get('offset') || 0);
  qInput.value = text;
  const r = await api(`search?q=${encodeURIComponent(text)}&offset=${off}`);
  main.innerHTML = `<h1>جستجو: «${esc(text)}»</h1>
    ${r.entities.length ? `<h2>مدخل‌ها</h2><div class="chips">${r.entities.map(chip).join('')}</div>` : ''}
    <h2>${fa(r.total || 0)} بند در متن کتاب‌ها</h2>
    ${r.paras.map(m => mentionHTML(m)).join('') || '<div class="empty">چیزی پیدا نشد</div>'}
    <div class="row" style="margin-top:16px">${off > 0 ? `<a class="btn" href="#/search?q=${encodeURIComponent(text)}&offset=${Math.max(0, off - 50)}">→ قبلی</a>` : ''}<span class="spacer"></span>
    ${off + 50 < r.total ? `<a class="btn" href="#/search?q=${encodeURIComponent(text)}&offset=${off + 50}">بعدی ←</a>` : ''}</div>
    ${STATIC && !SITE.fulltext ? '<p class="muted">جستجو در متن کامل کتاب‌ها در این نسخه فعال نیست.</p>' : ''}
    ${r.total && !STATIC ? `<p class="muted" style="margin-top:20px">این نام هنوز مدخل نیست؟ <a href="#" id="mk" style="color:var(--accent)">«${esc(text)}» را به‌عنوان مدخل بساز</a></p>` : ''}`;
  const mk = $('#mk');
  if (mk) mk.onclick = async ev => {
    ev.preventDefault();
    const kind = prompt('نوع مدخل: person / place / org / subject', 'person'); if (!KIND[kind]) return;
    const out = await api('new_entity', { name: text, kind }); await api('rebuild', {}); location.hash = '#/e/' + out.id;
  };
}

async function viewSettings() {
  const [s, ol] = await Promise.all([api('settings'), api('ollama')]);
  main.innerHTML = `<h1>تنظیمات</h1>
  <div class="card"><table class="kv">
    <tr><td>پوشه‌های زیر نظر<br><small>هر خط یک پوشه. <code>inbox</code> داخل همین برنامه است؛ می‌توانید پوشهٔ Epub2md را هم اضافه کنید.</small></td>
      <td><textarea id="s_watch" class="ltr" style="min-height:70px">${esc(s.watch_dirs.join('\n'))}</textarea></td></tr>
    <tr><td>جابه‌جایی فایل‌ها از inbox به library پس از پردازش</td><td><input type="checkbox" id="s_move" ${s.move_from_inbox ? 'checked' : ''}></td></tr>
    <tr><td>فاصلهٔ بررسی پوشه (ثانیه)</td><td><input type="number" id="s_poll" value="${s.poll_seconds}"></td></tr>
    <tr><td>حداقل تکرار برای نام‌های کشف‌شده</td><td><input type="number" id="s_min" value="${s.min_discovered_mentions}"></td></tr>
    <tr><td>موتور استخراج</td><td><select id="s_engine">
      <option value="rules">فقط قواعد و فهرست پایه (سریع، رایگان)</option>
      <option value="ollama">Ollama — مدل محلی روی همین کامپیوتر</option>
      <option value="claude">Claude API (دقیق‌تر، هزینه دارد)</option></select>
      <small class="muted">قواعد همیشه اجرا می‌شوند. هوش مصنوعی یک لایهٔ اضافه است که از صفحهٔ هر کتاب اجرا می‌کنید.</small></td></tr>
    <tr><td>اجرای خودکار هوش مصنوعی روی کتاب‌های تازه</td><td><input type="checkbox" id="s_auto" ${s.auto_llm ? 'checked' : ''}></td></tr>
    <tr><td>آدرس Ollama</td><td><input type="text" id="s_ourl" class="ltr" value="${esc(s.ollama_url)}">
      <small class="muted">${ol.ok ? '✓ وصل است — مدل‌ها: ' + esc(ol.models.join('، ') || 'هیچ') : '✕ در دسترس نیست'}</small></td></tr>
    <tr><td>مدل Ollama</td><td><input type="text" id="s_omodel" class="ltr" value="${esc(s.ollama_model)}" list="omodels"><datalist id="omodels">${(ol.models || []).map(m => `<option>${esc(m)}</option>`).join('')}</datalist></td></tr>
    <tr><td>کلید Claude API</td><td><input type="password" id="s_key" class="ltr" placeholder="sk-ant-…" value="${esc(s.claude_api_key)}"></td></tr>
    <tr><td>مدل Claude</td><td><input type="text" id="s_cmodel" class="ltr" value="${esc(s.claude_model)}"></td></tr>
  </table>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="save">ذخیره</button></div></div>
  <h2>نگهداری</h2>
  <div class="row">
    <button class="btn" id="rebuild">بازسازی همه (پس از ویرایش فهرست پایه یا نام‌ها)</button>
    <button class="btn" id="scan">بررسی دوبارهٔ پوشه‌ها</button>
    <button class="btn" id="export">خروجی Markdown برای Obsidian</button>
    <button class="btn" id="stop">توقف کار جاری هوش مصنوعی</button>
  </div>
  <p class="muted" style="font-size:13px">پوشهٔ برنامه: <code>${esc(s.root)}</code> · فهرست پایهٔ نام‌ها و موضوعات: <code>gazetteer.json</code> · خروجی Markdown در <code>export/</code></p>
  <h2>انتشار در GitHub</h2>
  <div class="card"><p class="muted" style="margin-top:0">یک نسخهٔ فقط‌خواندنی از ویکی (بدون ویرایش، هوش مصنوعی و افزودن کتاب) روی GitHub Pages منتشر می‌شود. هر بار که دکمه را بزنید، نسخهٔ عمومی به‌روز می‌شود.</p>
  <table class="kv">
    <tr><td>مخزن</td><td><input type="text" id="g_repo" class="ltr" value="${esc(s.github_repo)}" placeholder="citoreh/khaterat"></td></tr>
    <tr><td>شاخه</td><td><input type="text" id="g_branch" class="ltr" value="${esc(s.github_branch)}"></td></tr>
    <tr><td>عنوان سایت</td><td><input type="text" id="g_title" value="${esc(s.site_title)}"></td></tr>
    <tr><td>دسترسی GitHub</td><td>${s.has_gh ? '<small>✓ ابزار gh روی این کامپیوتر هست؛ اگر با <code>gh auth login</code> وارد شده‌اید، توکن لازم نیست.</small><br>' : '<small class="muted">gh پیدا نشد؛ یا توکن بگذارید یا git از قبل به GitHub دسترسی داشته باشد.</small><br>'}
      <input type="password" id="g_token" class="ltr" placeholder="توکن (اختیاری) — Fine-grained, Contents + Pages: Read & write" value="${esc(s.github_token)}"></td></tr>
    <tr><td>متن کامل کتاب‌ها</td><td><label><input type="checkbox" id="g_full" ${s.publish_fulltext ? 'checked' : ''}> متن کامل (خواندن فصل‌ها و جستجو در متن) هم منتشر شود</label>
      <br><small class="muted">خاموش: فقط برگزیده‌های کوتاه کنار هر مدخل منتشر می‌شوند.</small></td></tr>
    <tr><td>نام‌های تأییدنشده</td><td><label><input type="checkbox" id="g_disc" ${s.publish_discovered ? 'checked' : ''}> نام‌های کشف‌شدهٔ تأییدنشده (؟) هم منتشر شوند</label></td></tr>
  </table>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="publish">ذخیره و انتشار</button>
    ${s.last_publish_url ? `<a class="btn" href="${esc(s.last_publish_url)}" target="_blank" rel="noopener">مشاهدهٔ سایت ↗</a>` : ''}
    <span class="muted ltr">${esc(s.last_publish_url || ('https://' + (s.github_repo.split('/')[0] || '').toLowerCase() + '.github.io/' + (s.github_repo.split('/')[1] || '') + '/'))}</span></div></div>
  <h2>فهرست پایه (gazetteer)</h2>
  <p class="muted">هر خط یک مدخل؛ اولین نام عنوان صفحه است و بقیه، نام‌ها یا املاهای دیگر — با «|» جدا کنید.</p>
  <div class="grid" id="gz"></div>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="gzSave">ذخیرهٔ فهرست و بازسازی</button></div>`;
  $('#s_engine').value = s.engine;
  const gz = await api('gazetteer');
  const sections = { people: 'اشخاص', places: 'مکان‌ها', organizations: 'سازمان‌ها', subjects: 'موضوعات (کلیدواژه‌ها)' };
  $('#gz').innerHTML = Object.entries(sections).map(([k, l]) => `<div><h3>${l}</h3><textarea data-gz="${k}" style="min-height:260px;font-size:13px">${esc((gz[k] || []).map(e => e.join(' | ')).join('\n'))}</textarea></div>`).join('');
  $('#save').onclick = async () => {
    await api('settings', {
      watch_dirs: $('#s_watch').value.split('\n').map(x => x.trim()).filter(Boolean), move_from_inbox: $('#s_move').checked,
      poll_seconds: +$('#s_poll').value, min_discovered_mentions: +$('#s_min').value, engine: $('#s_engine').value, auto_llm: $('#s_auto').checked,
      ollama_url: $('#s_ourl').value, ollama_model: $('#s_omodel').value, claude_api_key: $('#s_key').value, claude_model: $('#s_cmodel').value
    });
    toast('ذخیره شد'); render();
  };
  $('#publish').onclick = async () => {
    await api('settings', { github_repo: $('#g_repo').value.trim(), github_branch: $('#g_branch').value.trim() || 'main', site_title: $('#g_title').value.trim(),
      github_token: $('#g_token').value, publish_fulltext: $('#g_full').checked, publish_discovered: $('#g_disc').checked });
    await api('publish', {}); toast('در صف انتشار — پیشرفت در نوار بالا دیده می‌شود');
  };
  $('#rebuild').onclick = async () => { await api('rebuild', {}); toast('در صف بازسازی'); };
  $('#scan').onclick = async () => { await api('scan', {}); toast('پوشه‌ها دوباره بررسی می‌شوند'); };
  $('#export').onclick = async () => { const r = await api('export', {}); toast('خروجی در ' + r.path); };
  $('#stop').onclick = async () => { await api('stop', {}); toast('درخواست توقف فرستاده شد'); };
  $('#gzSave').onclick = async () => {
    main.querySelectorAll('[data-gz]').forEach(t => (gz[t.dataset.gz] = t.value.split('\n').map(l => l.split('|').map(x => x.trim()).filter(Boolean)).filter(x => x.length)));
    await api('gazetteer', gz); await api('rebuild', {}); toast('فهرست ذخیره شد و نمایه بازسازی می‌شود');
  };
}

poll().then(render);
