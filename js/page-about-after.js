        // Reveal on scroll
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
    // What-Is photo carousel
    (function() {
        const wrap = document.getElementById('whatIsCarousel');
        if (!wrap) return;
        const track = wrap.querySelector('.what-is-carousel');
        const dots = wrap.querySelectorAll('.carousel-dot');
        const slides = track.querySelectorAll('picture');
        const total = dots.length;
        let current = 0;

        function goTo(i) {
            current = (i + total) % total;
            track.style.transform = 'translateX(-' + (current * 100) + '%)';
            dots.forEach((dot, index) => {
                const selected = index === current;
                dot.classList.toggle('active', selected);
                dot.setAttribute('aria-current', String(selected));
                slides[index].setAttribute('aria-hidden', String(!selected));
            });
        }

        dots.forEach((dot, index) => {
            dot.addEventListener('click', () => goTo(index));
        });

        // Swipe support
        let startX = 0;
        wrap.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
        wrap.addEventListener('touchend', e => {
            const diff = startX - e.changedTouches[0].clientX;
            if (Math.abs(diff) > 40) goTo(current + (diff > 0 ? 1 : -1));
        }, { passive: true });

        goTo(0);
    })();
