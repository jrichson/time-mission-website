/**
 * site-progressive.js — progressive enhancement loaded deferred on every page.
 * Handles:
 *   - Reveal-on-scroll: IntersectionObserver for .reveal elements with prefers-reduced-motion guard.
 *   - Footer location toggles: .footer-location-toggle expand/collapse.
 */
(function () {
    var revealEls = document.querySelectorAll('.reveal');
    if (!revealEls.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        revealEls.forEach(function (el) { el.classList.add('visible'); });
    } else {
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) entry.target.classList.add('visible');
            });
        }, { threshold: 0.1 });
        revealEls.forEach(function (el) { observer.observe(el); });
    }
})();

document.querySelectorAll('.footer-location-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
        btn.setAttribute('aria-expanded', String(btn.parentElement.classList.toggle('open')));
    });
});

/*
 * Page-header titles: shrink a title just enough that its longest word fits its column.
 * The title font grows with the viewport but the title card stops at 1040px, so a long word
 * (CORPORATE) would otherwise break mid-letter. A soft hyphen counts as a break point.
 */
(function () {
    var titles = document.querySelectorAll('.tm-page-header .hero-title, .tm-page-header h1');
    if (!titles.length) return;
    var canvas = document.createElement('canvas');
    var context = canvas.getContext && canvas.getContext('2d');
    if (!context) return;
    var MIN_SCALE = 0.55;

    function widestWordRatio(title) {
        var available = title.clientWidth;
        if (!available) return 1;
        var widest = 0;
        var walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
        for (var node = walker.nextNode(); node; node = walker.nextNode()) {
            var text = node.nodeValue;
            if (!text || !text.trim()) continue;
            var style = getComputedStyle(node.parentElement);
            context.font = style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
            var spacing = parseFloat(style.letterSpacing) || 0;
            if (style.textTransform === 'uppercase') text = text.toUpperCase();
            text.split(/\s+/).forEach(function (word) {
                // A soft hyphen is a break point; the part before it shows a hyphen when it breaks.
                var parts = word.split('\u00ad');
                parts.forEach(function (part, index) {
                    if (!part) return;
                    if (index < parts.length - 1) part += '-';
                    var width = context.measureText(part).width + spacing * part.length;
                    if (width > widest) widest = width;
                });
            });
        }
        return widest / available;
    }

    function fit() {
        titles.forEach(function (title) {
            title.style.removeProperty('font-size');
            var ratio = widestWordRatio(title);
            if (ratio <= 1) return;
            var base = parseFloat(getComputedStyle(title).fontSize);
            var scale = Math.max(MIN_SCALE, 0.98 / ratio);
            title.style.setProperty('font-size', (base * scale).toFixed(2) + 'px', 'important');
        });
    }

    var pending = 0;
    function schedule() {
        if (pending) return;
        pending = requestAnimationFrame(function () {
            pending = 0;
            fit();
        });
    }

    schedule();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('tm:language-changed', schedule);
})();
