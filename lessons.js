/* lessons.js — dars ishlanmalar.
   • dars_ishlanmalar/index.html: to'liq ro'yxat — qidiruv, sinf va xususiyat filtrlari, saralash, ko'rinish.
     Manzil parametrlari: ?sinf=10  ?f=model,docx  ?q=mayatnik
   • index.html: bosh sahifadagi bir nechta tavsiya etilgan ishlanma — FizikaLessons.sync() ularni backend bilan moslaydi.
   Backend bo'lsa: admin panelda nashrdan olingan ishlanma yashiriladi, yuklab olishlar hisoblanadi (FT-7.4, FT-7.5),
   o'qituvchilar yuklagan va tasdiqlangan ishlanmalar to'liq ro'yxatga qo'shiladi. */
(function () {
    'use strict';
    var COL = { 10: '#1c7ed6', 11: '#5f3dc4' };

    function norm(t) { return (t || '').toLowerCase().replace(/[ʻʼ‘’'`]/g, '').replace(/\s+/g, ' '); }
    function withApi(fn) {
        if (window.FizikaAPI) fn(window.FizikaAPI);
        else window.addEventListener('fizika:api', function (e) { fn(e.detail); }, { once: true });
    }
    // Havoladan saytdagi yo'l: «dars_ishlanmalar/10-sinf/x.pdf» (sahifa qaysi papkada bo'lishidan qat'i nazar)
    function sitePath(a) {
        var p = decodeURIComponent(new URL(a.getAttribute('href'), location.href).pathname);
        var i = p.indexOf('dars_ishlanmalar/');
        return i > -1 ? p.slice(i) : '';
    }

    function cardHtml(p, api, root) {
        var esc = window.Fizika.esc;   // theme.js
        var dl = function (kind) { return api.base() + 'lesson-plans/' + p.id + '/download/?type=' + kind; };
        return '<span class="lesson__icon" aria-hidden="true">' + esc(p.icon || '📄') + '</span>' +
            '<span class="lesson__body"><h3 class="lesson__title">' + esc(p.title) + '</h3>' +
            '<span class="lesson__meta"><span class="tag tag--grade">' + p.grade + '-sinf</span><span class="tag tag--type">' +
            esc(p.lesson_type || 'Dars ishlanma') + '</span></span>' +
            (p.simulation_page ? '<a class="lesson__model" href="' + root + esc(p.simulation_page) + '">🎮 Interaktiv model bor</a>' : '') +
            (p.author_name ? '<span class="lesson__author">✍️ ' + esc(p.author_name) + '</span>' : '') +
            '</span><span class="lesson__actions">' +
            (p.has_pdf ? '<a class="lbtn lbtn--pdf" href="' + dl('pdf') + '">📄 PDF</a>' : '') +
            (p.has_docx ? '<a class="lbtn" href="' + dl('docx') + '">✏️ DOCX</a>' : '') + '</span>';
    }

    /** Kartalarni serverdagi nashr etilgan ro'yxatga moslaydi. opts.addTo — yangi (o'qituvchi yuklagan) ishlanmalar
        qo'shiladigan konteyner (faqat to'liq ro'yxatda). done(cards) — server javob bergandagina. */
    function sync(box, opts, done) {
        withApi(function (api) {
            api.available().then(function (ok) {
                if (!ok) return;
                api.getAll('lesson-plans/').then(function (all) {
                    // Kirgan o'qituvchi/admin uchun API o'z qoralamalarini ham qaytaradi — saytda faqat nashr etilganlar
                    var list = all.filter(function (p) { return p.status === 'published'; });
                    var byPath = {};
                    list.forEach(function (p) { if (p.static_pdf) byPath[p.static_pdf] = p; });
                    // Ishlanmalar bazaga import qilingan bo'lsa: nashrdan olingan statik ishlanma saytda ham yashiriladi
                    var imported = Object.keys(byPath).length > 0;
                    box.querySelectorAll('.lesson').forEach(function (card) {
                        var pdf = card.querySelector('a[href$=".pdf"]');
                        var p = pdf && byPath[sitePath(pdf)];
                        if (!p) { if (imported && pdf) card.remove(); return; }
                        card.querySelectorAll('a[href$=".pdf"], a[href$=".docx"]').forEach(function (a) {
                            a.href = api.base() + 'lesson-plans/' + p.id + '/download/?type=' + (/\.docx$/.test(a.getAttribute('href')) ? 'docx' : 'pdf');
                            a.removeAttribute('download');
                        });
                    });
                    if (opts.addTo) {
                        var order = box.querySelectorAll('.lesson').length;
                        list.filter(function (p) { return !p.static_pdf; }).forEach(function (p) {
                            var el = document.createElement('article');
                            el.className = 'lesson';
                            el.dataset.grade = p.grade;
                            el.dataset.order = order++;
                            el.dataset.name = p.title;
                            if (p.simulation_page) el.dataset.model = '1';
                            if (p.has_docx) el.dataset.docx = '1';
                            el.style.setProperty('--c', COL[p.grade] || '#1c7ed6');
                            el.innerHTML = cardHtml(p, api, opts.root || '');
                            opts.addTo.appendChild(el);
                        });
                    }
                    if (done) done(Array.prototype.slice.call(box.querySelectorAll('.lesson')), list);
                }, function () {});
            });
        });
    }
    window.FizikaLessons = { sync: sync };

    // ===== To'liq ro'yxat (faqat dars_ishlanmalar/index.html) =====
    var grid = document.getElementById('lessons');
    var q = document.getElementById('q');
    if (!grid || !q) return;
    var cards = [];
    var gradeBoxes = document.querySelectorAll('input[name="grade"]');
    var featBoxes = document.querySelectorAll('input[name="feat"]');
    var mobileChips = document.querySelectorAll('.chip-m');
    var found = document.getElementById('found');
    var empty = document.getElementById('empty');

    function collect() {
        cards = Array.prototype.slice.call(grid.querySelectorAll('.lesson'));
        // Faqat sarlavha va dars turi bo'yicha (tugma yozuvlari «PDF», «DOCX» emas)
        cards.forEach(function (c) {
            c._text = norm(c.querySelector('.lesson__title').textContent + ' ' + c.querySelector('.tag--type').textContent);
        });
    }
    function checked(list) {
        return Array.prototype.filter.call(list, function (b) { return b.checked; }).map(function (b) { return b.value; });
    }
    function saveUrl(text, grades, feats) {
        var p = new URLSearchParams();
        if (grades.length) p.set('sinf', grades.join(','));
        if (feats.length) p.set('f', feats.join(','));
        if (text) p.set('q', text);
        var qs = p.toString();
        try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '')); } catch (e) {}
    }
    function apply() {
        var raw = q.value.trim(), text = norm(raw);
        var grades = checked(gradeBoxes), feats = checked(featBoxes);
        var n = 0;
        cards.forEach(function (c) {
            var ok = (!text || c._text.indexOf(text) > -1) &&
                     (!grades.length || grades.indexOf(c.dataset.grade) > -1) &&
                     feats.every(function (f) { return c.dataset[f] === '1'; });
            c.hidden = !ok;
            if (ok) n++;
        });
        found.textContent = n + ' ta dars ishlanma';
        empty.style.display = n ? 'none' : 'block';
        mobileChips.forEach(function (c) {
            c.setAttribute('aria-pressed', String(c.dataset.g === (grades.length === 1 ? grades[0] : '')));
        });
        saveUrl(raw, grades, feats);
    }
    function sortBy(mode) {
        cards.slice().sort(function (a, b) {
            if (mode === 'name') return a.dataset.name.localeCompare(b.dataset.name, 'uz');
            if (mode === 'grade') return (a.dataset.grade - b.dataset.grade) || (a.dataset.order - b.dataset.order);
            return a.dataset.order - b.dataset.order;
        }).forEach(function (c) { grid.appendChild(c); });
    }

    (function fromUrl() {
        var p;
        try { p = new URLSearchParams(location.search); } catch (e) { return; }
        var grades = (p.get('sinf') || '').split(','), feats = (p.get('f') || '').split(',');
        gradeBoxes.forEach(function (b) { b.checked = grades.indexOf(b.value) > -1; });
        featBoxes.forEach(function (b) { b.checked = feats.indexOf(b.value) > -1; });
        if (p.get('q')) q.value = p.get('q');
    })();

    q.addEventListener('input', apply);
    gradeBoxes.forEach(function (b) { b.addEventListener('change', apply); });
    featBoxes.forEach(function (b) { b.addEventListener('change', apply); });
    mobileChips.forEach(function (c) {
        c.addEventListener('click', function () {
            gradeBoxes.forEach(function (b) { b.checked = b.value === c.dataset.g; });
            apply();
        });
    });
    document.getElementById('clearFilters').addEventListener('click', function () {
        gradeBoxes.forEach(function (b) { b.checked = false; });
        featBoxes.forEach(function (b) { b.checked = false; });
        q.value = '';
        apply();
    });
    document.getElementById('sort').addEventListener('change', function () { sortBy(this.value); });
    document.querySelectorAll('.viewsw button').forEach(function (b) {
        b.addEventListener('click', function () {
            grid.classList.toggle('is-list', b.dataset.view === 'list');
            document.querySelectorAll('.viewsw button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            try { localStorage.setItem('fizika-lessons-view', b.dataset.view); } catch (e) {}
        });
    });
    try {
        if (localStorage.getItem('fizika-lessons-view') === 'list') document.querySelector('.viewsw [data-view="list"]').click();
    } catch (e) {}

    collect();
    sync(grid, { addTo: grid, root: '../' }, function () {
        collect();
        sortBy(document.getElementById('sort').value);
        apply();
    });
    apply();
})();
