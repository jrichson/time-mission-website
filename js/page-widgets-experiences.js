(function () {
    'use strict';

    var widgets = window.TMPageWidgets = window.TMPageWidgets || {};
    var prefersReducedMotion = widgets.prefersReducedMotion;
    var runWhenVisible = widgets.runWhenVisible;

    // ==========================================
    // INFINITE EXPERIENCES CAROUSEL WITH DRAG SCROLL + 3D TILT
    // Returns nothing — wires DOM listeners on #experiencesScroll, prev/next,
    // and tilt on .experience-card. Inlines the click-to-missions handler
    // because it depends on closure-shared isHovering/wasDragged state.
    //
    // Ships the index-style smoothSlide (handles backward-from-zero by jumping
    // forward by halfW first) — strict superset of the city version, safer at
    // boundaries.
    // ==========================================
    function initExperiencesCarousel() {
        var scrollEl = document.getElementById('experiencesScroll');
        var prevBtn = document.getElementById('prevBtn');
        var nextBtn = document.getElementById('nextBtn');
        var reduceMotion = prefersReducedMotion();

        // closure-shared state used by both carousel and tilt-click
        var isHovering = false;
        var wasDragged = false;

        if (scrollEl) {
            var scrollPos = 0;
            var autoScrollSpeed = 0.8;
            var isDragging = false;
            var dragStartX = 0;
            var dragScrollStart = 0;
            var animationId = null;
            var isTouching = false;
            var touchStartX = 0;
            var touchScrollStart = 0;
            var touchVelocity = 0;
            var lastTouchX = 0;
            var lastTouchTime = 0;
            // data-marquee="continuous": glide at every width (no phone step mode).
            // data-marquee-direction="right": cards travel left to right.
            var continuous = scrollEl.getAttribute('data-marquee') === 'continuous';
            var direction = scrollEl.getAttribute('data-marquee-direction') === 'right' ? -1 : 1;
            // Phones: the continuous row is a plain swipeable scroller (see the stylesheet), with no
            // automatic glide. Sliding one very wide layer by transform goes blank in iPhone Safari.
            var nativeScroll = continuous && window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
            if (nativeScroll) {
                // A scrolling row must be reachable by keyboard and named for screen readers.
                scrollEl.setAttribute('tabindex', '0');
                scrollEl.setAttribute('role', 'group');
                scrollEl.setAttribute('aria-label', 'Missions');
                scrollEl.setAttribute('data-i18n-aria-label', 'nav.missions');
            }
            // Phones (unless continuous): step one card at a time with a pause, so it reads as swipeable
            var stepMode = !continuous && window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
            var stepTimer = null;
            var lastTouchEnd = 0;
            var touchMoved = false;
            var touchStartY = 0;
            // After a swipe, wait this long before gliding again
            var touchResumeDelay = 2500;

            // Measure actual rendered width of original cards
            var originalCards = scrollEl.querySelectorAll('.experience-card:not([aria-hidden])');

            function getHalfWidth() {
                var total = 0;
                var gap = parseFloat(getComputedStyle(scrollEl).gap) || 24;
                originalCards.forEach(function (card) {
                    total += card.offsetWidth + gap;
                });
                return total;
            }

            var halfWidth = getHalfWidth();

            // The loop needs one full set beyond the viewport, or wide screens run out of
            // cards and show a blank strip. Add extra hidden copies of the set as needed.
            function ensureLoopCoverage() {
                if (nativeScroll || halfWidth <= 0) return;
                var needed = halfWidth + window.innerWidth;
                var guard = 0;
                while (scrollEl.scrollWidth < needed && guard < 6) {
                    originalCards.forEach(function (card) {
                        var copy = card.cloneNode(true);
                        copy.setAttribute('aria-hidden', 'true');
                        copy.setAttribute('data-loop-copy', '');
                        copy.querySelectorAll('a, button, [tabindex]').forEach(function (el) {
                            el.setAttribute('tabindex', '-1');
                        });
                        copy.querySelectorAll('img').forEach(function (img) {
                            img.setAttribute('loading', 'lazy');
                            img.removeAttribute('fetchpriority');
                        });
                        scrollEl.appendChild(copy);
                    });
                    guard += 1;
                }
            }

            // A strip that glides by transform never scrolls, and Safari on iPhone only loads a
            // lazy image when scrolling brings it near the screen. Without this, the first cards
            // glide away and the rest stay blank. Load every card's image once the strip is close.
            var cardImagesWanted = false;
            function loadCardImages() {
                if (!cardImagesWanted) return;
                scrollEl.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
                    img.loading = 'eager';
                });
            }
            if (continuous) {
                if ('IntersectionObserver' in window) {
                    var imageObserver = new IntersectionObserver(function (entries) {
                        if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
                        cardImagesWanted = true;
                        loadCardImages();
                        imageObserver.disconnect();
                    }, { rootMargin: '600px 0px' });
                    imageObserver.observe(scrollEl);
                } else {
                    cardImagesWanted = true;
                }
            }

            ensureLoopCoverage();
            loadCardImages();
            window.addEventListener('resize', function () {
                halfWidth = getHalfWidth();
                ensureLoopCoverage();
                loadCardImages();
            });
            // Card widths can change once fonts and images settle; re-measure then.
            window.addEventListener('load', function () {
                halfWidth = getHalfWidth();
                ensureLoopCoverage();
                loadCardImages();
            });

            function wrapPos(pos) {
                if (halfWidth <= 0) return pos;
                while (pos >= halfWidth) pos -= halfWidth;
                while (pos < 0) pos += halfWidth;
                return pos;
            }

            function applyPos() {
                if (nativeScroll) {
                    scrollEl.style.removeProperty('transform');
                    return;
                }
                var value = 'translateX(' + (-scrollPos) + 'px)';
                // Continuous mode outranks the small-viewport "transform: none !important" rule
                if (continuous) scrollEl.style.setProperty('transform', value, 'important');
                else scrollEl.style.transform = value;
            }

            // Auto-scroll loop
            function autoScroll() {
                if (!stepMode && !widgets.motionIsPaused() && !isHovering && !isDragging && !isTouching
                    && Date.now() - lastTouchEnd > touchResumeDelay) {
                    scrollPos += autoScrollSpeed * direction;
                    scrollPos = wrapPos(scrollPos);
                    applyPos();
                }
                animationId = requestAnimationFrame(autoScroll);
            }

            function startAutoScroll() {
                if (nativeScroll || animationId || stepTimer || reduceMotion) return;
                if (stepMode) {
                    stepTimer = window.setInterval(function () {
                        if (isTouching || Date.now() - lastTouchEnd < 5000) return;
                        smoothSlide(1);
                    }, 2800);
                } else {
                    animationId = requestAnimationFrame(autoScroll);
                }
            }

            function stopAutoScroll() {
                if (stepTimer) {
                    window.clearInterval(stepTimer);
                    stepTimer = null;
                }
                if (!animationId) return;
                cancelAnimationFrame(animationId);
                animationId = null;
            }

            if (!reduceMotion) {
                runWhenVisible(scrollEl, startAutoScroll, stopAutoScroll, '250px 0px');
            }

            // Hover: pause auto-scroll (desktop)
            scrollEl.addEventListener('mouseenter', function () { isHovering = true; });
            scrollEl.addEventListener('mouseleave', function () {
                isHovering = false;
                isDragging = false;
                scrollEl.classList.remove('dragging');
            });

            // Mouse drag to scroll (desktop)
            scrollEl.addEventListener('mousedown', function (e) {
                isDragging = true;
                wasDragged = false;
                dragStartX = e.clientX;
                dragScrollStart = scrollPos;
                scrollEl.classList.add('dragging');
                e.preventDefault();
            });

            window.addEventListener('mousemove', function (e) {
                if (!isDragging) return;
                var dx = e.clientX - dragStartX;
                if (Math.abs(dx) > 5) wasDragged = true;
                scrollPos = wrapPos(dragScrollStart - dx);
                applyPos();
            });

            window.addEventListener('mouseup', function () {
                if (isDragging) {
                    isDragging = false;
                    scrollEl.classList.remove('dragging');
                }
            });

            // Touch swipe (mobile)
            scrollEl.addEventListener('touchstart', function (e) {
                isTouching = true;
                touchMoved = false;
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                touchScrollStart = scrollPos;
                touchVelocity = 0;
                lastTouchX = touchStartX;
                lastTouchTime = Date.now();
            }, { passive: true });

            scrollEl.addEventListener('touchmove', function (e) {
                if (!isTouching) return;
                var x = e.touches[0].clientX;
                var dx = touchStartX - x;
                if (Math.abs(dx) > 10 || Math.abs(e.touches[0].clientY - touchStartY) > 10) touchMoved = true;
                scrollPos = wrapPos(touchScrollStart + dx);
                applyPos();

                // Track velocity for momentum
                var now = Date.now();
                var dt = now - lastTouchTime;
                if (dt > 0) {
                    touchVelocity = (lastTouchX - x) / dt;
                }
                lastTouchX = x;
                lastTouchTime = now;
            }, { passive: true });

            scrollEl.addEventListener('touchcancel', function () {
                isTouching = false;
                lastTouchEnd = Date.now();
            }, { passive: true });

            scrollEl.addEventListener('touchend', function (e) {
                isTouching = false;
                lastTouchEnd = Date.now();
                // A tap (no swipe) on a card opens Missions, like a click on desktop
                if (!touchMoved && e.target && e.target.closest && e.target.closest('.experience-card')) {
                    window.location.href = window.TMNavigation ? window.TMNavigation.href('/missions') : '/missions';
                    return;
                }
                // Momentum coast
                var velocity = touchVelocity * 15;
                function coast() {
                    if (Math.abs(velocity) < 0.3) return;
                    scrollPos = wrapPos(scrollPos + velocity);
                    applyPos();
                    velocity *= 0.95;
                    requestAnimationFrame(coast);
                }
                if (!reduceMotion) coast();
            }, { passive: true });

            // Wheel scroll on hover, disabled on desktop to avoid hijacking page scroll
            // Only enable on touch devices where horizontal swipe is natural
            if ('ontouchstart' in window && !nativeScroll) {
                scrollEl.addEventListener('wheel', function (e) {
                    e.preventDefault();
                    scrollPos = wrapPos(scrollPos + e.deltaY * 0.5);
                    applyPos();
                }, { passive: false });
            }

            // Prev/Next buttons, smooth slide with seamless wrap.
            // Strategy: always animate in the requested direction toward an UNWRAPPED
            // target (which may exceed [0, halfW)). Because we have a duplicate set
            // of cards, positions like halfW look identical to 0, so crossing the
            // boundary is visually seamless. Once the transition finishes, we quietly
            // normalize scrollPos back into [0, halfW) so future arithmetic stays clean.
            function smoothSlide(delta) {
                var gap = parseFloat(getComputedStyle(scrollEl).gap) || 24;
                var cw = (originalCards[0] ? originalCards[0].offsetWidth : 350) + gap;
                if (nativeScroll) {
                    scrollEl.scrollBy({ left: delta * cw, behavior: reduceMotion ? 'auto' : 'smooth' });
                    return;
                }
                var halfW = getHalfWidth();

                // If going backward from near 0, first jump forward by halfW so we have
                // room to animate LEFT to 0 visually.
                if (delta < 0 && scrollPos - cw < 0) {
                    scrollEl.style.transition = 'none';
                    scrollPos += halfW;
                    applyPos();
                    void scrollEl.offsetWidth;
                }

                var target = scrollPos + delta * cw;

                if (reduceMotion) {
                    scrollEl.style.transition = 'none';
                    scrollPos = wrapPos(target);
                    applyPos();
                    void scrollEl.offsetWidth;
                    scrollEl.style.transition = '';
                    return;
                }

                scrollEl.style.transition = stepMode ? 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)' : 'transform 0.4s ease';
                scrollPos = target;
                applyPos();

                scrollEl.addEventListener('transitionend', function handler() {
                    scrollEl.removeEventListener('transitionend', handler);
                    // Silently normalize into [0, halfW), no transition, no visible change
                    var wrapped = wrapPos(scrollPos);
                    if (wrapped !== scrollPos) {
                        scrollEl.style.transition = 'none';
                        scrollPos = wrapped;
                        applyPos();
                        void scrollEl.offsetWidth;
                    }
                    scrollEl.style.transition = '';
                }, { once: true });
            }

            if (prevBtn) {
                prevBtn.addEventListener('click', function () { smoothSlide(-1); });
            }

            if (nextBtn) {
                nextBtn.addEventListener('click', function () { smoothSlide(1); });
            }
        }

        // 3D Tilt Effect for Experience Cards
        var cards = document.querySelectorAll('.experience-card');

        cards.forEach(function (card) {
            if (reduceMotion) {
                card.style.transition = 'none';
            } else {
                var tiltFrame = null;
                var tiltEvent = null;

                function applyTilt() {
                    tiltFrame = null;
                    if (!tiltEvent) return;
                    var rect = card.getBoundingClientRect();
                    var x = tiltEvent.clientX - rect.left;
                    var y = tiltEvent.clientY - rect.top;

                    var centerX = rect.width / 2;
                    var centerY = rect.height / 2;

                    var rotateX = (y - centerY) / centerY * -8;
                    var rotateY = (x - centerX) / centerX * 8;

                    card.style.transform = 'perspective(1000px) rotateX(' + rotateX + 'deg) rotateY(' + rotateY + 'deg) translateY(-8px)';
                }

                card.addEventListener('mousemove', function (e) {
                    tiltEvent = e;
                    if (!tiltFrame) tiltFrame = requestAnimationFrame(applyTilt);
                });

                card.addEventListener('mouseleave', function () {
                    if (tiltFrame) {
                        cancelAnimationFrame(tiltFrame);
                        tiltFrame = null;
                    }
                    tiltEvent = null;
                    card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) translateY(0)';
                });
            }

            card.addEventListener('click', function () {
                if (isHovering && !wasDragged) {
                    window.location.href = window.TMNavigation ? window.TMNavigation.href('/missions') : '/missions';
                }
            });
        });
    }

    widgets.initExperiencesCarousel = initExperiencesCarousel;
})();
