/* catalog.js — simulyatsiyalar katalogi.
   • simulyatsiyalar.html: to'liq katalog — qidiruv, bo'lim/sinf filtrlari, saralash, ko'rinish.
     Manzil parametrlari: ?bolim=mexanika  ?sinf=10  ?q=mayatnik (bosh sahifadagi bo'lim plitalari va qidiruv shu yerga olib keladi).
   • index.html: faqat tavsiya etilgan kartalar — FizikaCatalog.sync() ularni backend bilan moslaydi.
   Backend bo'lsa: admin panelda nofaol qilingan model yashiriladi, tartib, nom va tavsif admin paneldagidek. */
(function () {
    'use strict';

    // Apostrof va katta-kichik harf farqsiz qidiruv
    function norm(t) { return (t || '').toLowerCase().replace(/[ʻʼ‘’'`]/g, '').replace(/\s+/g, ' '); }

    function withApi(fn) {
        if (window.FizikaAPI) fn(window.FizikaAPI);
        else window.addEventListener('fizika:api', function (e) { fn(e.detail); }, { once: true });
    }

    /** Kartalarni serverdagi ro'yxatga moslaydi. done(activeCards, list) — server javob bergandagina chaqiriladi. */
    function sync(cards, done) {
        withApi(function (api) {
            api.available().then(function (ok) { return ok ? api.get('simulations/') : null; }).then(function (list) {
                if (!Array.isArray(list) || !list.length) return;
                var byPath = {};
                list.forEach(function (m) { byPath[m.page_path] = m; });
                // i18n.js lang atributini keyinroq o'zgartirishi mumkin — tanlangan tilni theme.js dan olamiz
                var uz = (window.fizikaLang ? window.fizikaLang() : 'uz') === 'uz';
                var active = cards.filter(function (s) {
                    var m = byPath[s.getAttribute('href')];
                    if (!m) { s.remove(); return false; }
                    s.dataset.order = m.order;
                    // Ruscha rejimda matnlarni i18n lug'ati tarjima qiladi — faqat o'zbekchada almashtiramiz
                    if (uz && m.title) {
                        var tt = s.querySelector('.sim__title');
                        if (norm(tt.textContent) !== norm(m.title)) tt.textContent = m.title;
                        s.dataset.name = m.title;
                        // Tavsif o'zgarmagan bo'lsa tegilmaydi — sahifadagi formatlash (Eₖ, T½) saqlanadi
                        var desc = s.querySelector('.sim__desc');
                        if (m.description && norm(desc.textContent) !== norm(m.description)) desc.textContent = m.description;
                    }
                    return true;
                });
                done(active, list);
            }).catch(function () { /* statik katalog qoladi */ });
        });
    }
    window.FizikaCatalog = { sync: sync, norm: norm };

    // ===== To'liq katalog (faqat simulyatsiyalar.html) =====
    var grid = document.getElementById('sims');
    var q = document.getElementById('q');
    if (!grid || !q) return;
    var sims = Array.prototype.slice.call(grid.querySelectorAll('.sim'));
    var catBoxes = document.querySelectorAll('input[name="cat"]');
    var gradeBoxes = document.querySelectorAll('input[name="grade"]');
    var mobileChips = document.querySelectorAll('.chip-m');
    var found = document.getElementById('found');
    var empty = document.getElementById('empty');
    sims.forEach(function (s) { s._text = norm(s.textContent); });

    function checked(list) {
        return Array.prototype.filter.call(list, function (b) { return b.checked; }).map(function (b) { return b.value; });
    }
    // Filtr holati manzilda saqlanadi — havolani ulashsa yoki orqaga qaytsa, xuddi shu ro'yxat ochiladi
    function saveUrl(text, cats, grades) {
        var p = new URLSearchParams();
        if (cats.length) p.set('bolim', cats.join(','));
        if (grades.length) p.set('sinf', grades.join(','));
        if (text) p.set('q', text);
        var qs = p.toString();
        try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '')); } catch (e) {}
    }
    function apply() {
        var raw = q.value.trim(), text = norm(raw);
        var cats = checked(catBoxes), grades = checked(gradeBoxes);
        var n = 0;
        sims.forEach(function (s) {
            var ok = (!text || s._text.indexOf(text) > -1) &&
                     (!cats.length || cats.indexOf(s.dataset.cat) > -1) &&
                     (!grades.length || grades.indexOf(s.dataset.grade) > -1);
            s.hidden = !ok;
            if (ok) n++;
        });
        found.textContent = n + ' ta simulyatsiya';
        empty.style.display = n ? 'none' : 'block';
        mobileChips.forEach(function (c) {
            c.setAttribute('aria-pressed', String(c.dataset.g === (grades.length === 1 ? grades[0] : '')));
        });
        saveUrl(raw, cats, grades);
    }
    function sortBy(mode) {
        var arr = sims.slice();
        arr.sort(function (a, b) {
            if (mode === 'name') return a.dataset.name.localeCompare(b.dataset.name, 'uz');
            if (mode === 'grade') return (a.dataset.grade - b.dataset.grade) || (a.dataset.order - b.dataset.order);
            return a.dataset.order - b.dataset.order;
        });
        arr.forEach(function (s) { grid.appendChild(s); });
    }

    // Manzildagi parametrlar (bosh sahifadan kelgan bo'lim yoki qidiruv)
    (function fromUrl() {
        var p;
        try { p = new URLSearchParams(location.search); } catch (e) { return; }
        var cats = (p.get('bolim') || '').split(','), grades = (p.get('sinf') || '').split(',');
        catBoxes.forEach(function (b) { b.checked = cats.indexOf(b.value) > -1; });
        gradeBoxes.forEach(function (b) { b.checked = grades.indexOf(b.value) > -1; });
        if (p.get('q')) q.value = p.get('q');
    })();

    q.addEventListener('input', apply);
    catBoxes.forEach(function (b) { b.addEventListener('change', apply); });
    gradeBoxes.forEach(function (b) { b.addEventListener('change', apply); });
    mobileChips.forEach(function (c) {
        c.addEventListener('click', function () {
            gradeBoxes.forEach(function (b) { b.checked = b.value === c.dataset.g; });
            apply();
        });
    });
    document.getElementById('clearFilters').addEventListener('click', function () {
        catBoxes.forEach(function (b) { b.checked = false; });
        gradeBoxes.forEach(function (b) { b.checked = false; });
        q.value = '';
        apply();
    });
    document.getElementById('sort').addEventListener('change', function () { sortBy(this.value); });
    document.querySelectorAll('.viewsw button').forEach(function (b) {
        b.addEventListener('click', function () {
            var list = b.dataset.view === 'list';
            grid.classList.toggle('is-list', list);
            document.querySelectorAll('.viewsw button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            try { localStorage.setItem('fizika-view', b.dataset.view); } catch (e) {}
        });
    });
    try {
        if (localStorage.getItem('fizika-view') === 'list') document.querySelector('.viewsw [data-view="list"]').click();
    } catch (e) {}

    sync(sims, function (active) {
        sims = active;
        sims.forEach(function (s) { s._text = norm(s.textContent); });
        sortBy(document.getElementById('sort').value);
        apply();
    });
    apply();
})();
