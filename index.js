/* index.html — bosh sahifa. To'liq katalog alohida sahifada (simulyatsiyalar.html, catalog.js);
   bu yerda faqat tavsiya etilgan bir nechta model ko'rsatiladi. */
(function () {
    'use strict';
    // Tavsiya etilgan dars ishlanmalar: nashrdan olinganlari yashiriladi, yuklab olishlar hisoblanadi
    var lessons = document.getElementById('featuredLessons');
    if (lessons && window.FizikaLessons) {
        window.FizikaLessons.sync(lessons, {}, function (cards, list) {
            document.querySelectorAll('[data-lesson-total]').forEach(function (el) { el.textContent = el.textContent.replace(/\d+/, list.length); });
        });
    }
    var box = document.getElementById('featured');
    if (!box || !window.FizikaCatalog) return;
    var cards = Array.prototype.slice.call(box.querySelectorAll('.sim'));
    // Backend bo'lsa: admin panelda nofaol qilingan model yashiriladi, nom/tavsif yangilanadi,
    // «Barcha N ta simulyatsiya» soni serverdagi faol modellar soniga teng bo'ladi
    window.FizikaCatalog.sync(cards, function (active, list) {
        active.sort(function (a, b) { return a.dataset.order - b.dataset.order; })
            .forEach(function (s) { box.appendChild(s); });
        // Matnda bitta son bor (uz va ru) — faqat uni almashtiramiz
        document.querySelectorAll('[data-sim-total]').forEach(function (el) { el.textContent = el.textContent.replace(/\d+/, list.length); });
    });
})();
