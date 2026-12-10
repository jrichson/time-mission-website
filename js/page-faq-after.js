    (function () {
        document.querySelectorAll('.faq-item .faq-question').forEach((btn) => {
            btn.addEventListener('click', () => {
                const item = btn.closest('.faq-item');
                if (!item) return;
                const was = item.classList.contains('active');
                document.querySelectorAll('.faq-item').forEach((el) => {
                    el.classList.remove('active');
                    const q = el.querySelector('.faq-question');
                    if (q) q.setAttribute('aria-expanded', 'false');
                });
                if (!was) {
                    item.classList.add('active');
                    btn.setAttribute('aria-expanded', 'true');
                }
            });
        });
    })();

    // Open and scroll to the answer named in the URL hash (links from the nav FAQ menu)
    (function () {
        function openFromHash() {
            var id = decodeURIComponent((window.location.hash || '').slice(1));
            if (!id) return;
            var item = document.getElementById(id);
            if (!item || !item.classList.contains('faq-item')) return;
            document.querySelectorAll('.faq-item').forEach(function (el) {
                el.classList.remove('active');
                var q = el.querySelector('.faq-question');
                if (q) q.setAttribute('aria-expanded', 'false');
            });
            item.classList.add('active');
            var btn = item.querySelector('.faq-question');
            if (btn) btn.setAttribute('aria-expanded', 'true');
            item.scrollIntoView({ block: 'center' });
            if (btn) btn.focus({ preventScroll: true });
        }
        openFromHash();
        window.addEventListener('hashchange', openFromHash);
    })();
