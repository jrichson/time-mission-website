(function () {
    var filterTabs = Array.prototype.slice.call(document.querySelectorAll('.filter-tab'));
    var portalCards = Array.prototype.slice.call(document.querySelectorAll('.portal-card'));
    var emptyState = document.querySelector('.portals-empty');
    var filterStatus = document.getElementById('mission-filter-status');

    function translate(key, fallback, values) {
        return window.TMI18n?.text(key, fallback, values)
            || fallback.replace(/\{(\w+)\}/g, function (_, name) { return values?.[name] ?? ''; });
    }
    function currentHiddenMissionIds() {
        var loc = window.TM && window.TM.current;
        var rows = loc && Array.isArray(loc.hiddenMissionIds) ? loc.hiddenMissionIds : [];
        return rows.reduce(function (ids, missionId) {
            ids[String(missionId)] = true;
            return ids;
        }, {});
    }

    function activeFilter() {
        var activeTab = filterTabs.find(function (tab) { return tab.classList.contains('active'); });
        return activeTab ? activeTab.dataset.filter : 'all';
    }

    function cardMatchesFilter(card, filter) {
        var categories = (card.dataset.category || '').split(/\s+/).filter(Boolean);
        return filter === 'all' || categories.indexOf(filter) !== -1;
    }

    function setCardVisible(card, isVisible) {
        card.hidden = !isVisible;
    }

    function updateFilterCounts(hiddenMissionIds) {
        filterTabs.forEach(function (tab) {
            var count = portalCards.filter(function (card) {
                return !hiddenMissionIds[card.dataset.missionId] && cardMatchesFilter(card, tab.dataset.filter);
            }).length;
            var countEl = tab.querySelector('.filter-count');
            if (countEl) countEl.textContent = String(count);
        });
    }

    function applyPortalFilters(announce) {
        var filter = activeFilter();
        var hiddenMissionIds = currentHiddenMissionIds();
        var visibleCount = 0;

        updateFilterCounts(hiddenMissionIds);
        var titleCount = document.querySelector('.missions-count');
        if (titleCount) {
            titleCount.textContent = String(portalCards.filter(function (card) {
                return !hiddenMissionIds[card.dataset.missionId];
            }).length);
        }

        portalCards.forEach(function (card) {
            var isVisible = !hiddenMissionIds[card.dataset.missionId] && cardMatchesFilter(card, filter);
            if (isVisible) visibleCount += 1;
            setCardVisible(card, isVisible);
        });

        if (emptyState) emptyState.style.display = visibleCount === 0 ? 'block' : 'none';
        if (announce === true && filterStatus) {
            filterStatus.textContent = visibleCount === 1
                ? translate('a11y.oneMissionShown', '1 mission shown')
                : translate('a11y.missionsShown', '{count} missions shown', { count: visibleCount });
        }
    }

    filterTabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            filterTabs.forEach(function (otherTab) {
                otherTab.classList.toggle('active', otherTab === tab);
                otherTab.setAttribute('aria-pressed', String(otherTab === tab));
            });
            applyPortalFilters(true);
        });
    });

    if (window.TM && window.TM.ready && typeof window.TM.ready.then === 'function') {
        window.TM.ready.then(applyPortalFilters);
    }
    if (window.TM && typeof window.TM.onChange === 'function') {
        window.TM.onChange(applyPortalFilters);
    }
    applyPortalFilters();

    var revealItems = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if ('IntersectionObserver' in window) {
        var revealObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) entry.target.classList.add('visible');
            });
        }, { threshold: 0.1 });
        revealItems.forEach(function (el) { revealObserver.observe(el); });
    } else {
        revealItems.forEach(function (el) { el.classList.add('visible'); });
    }

    var filterSection = document.querySelector('.filter-section');
    if (filterSection) {
        window.addEventListener('scroll', function () {
            filterSection.classList.toggle('stuck', filterSection.getBoundingClientRect().top <= 60);
        }, { passive: true });
    }

    // Deep link from the nav: /missions?filter=physical opens with that category selected
    try {
        var requestedFilter = new URLSearchParams(window.location.search).get('filter');
        var requestedTab = requestedFilter && filterTabs.find(function (tab) { return tab.dataset.filter === requestedFilter; });
        if (requestedTab) requestedTab.click();
    } catch (e) { /* ignore malformed query */ }

    portalCards.forEach(function (card) {
        var description = card.querySelector('.portal-desc');
        var book = card.querySelector('.portal-cta');
        var title = card.querySelector('.portal-title').textContent.trim();
        var details = document.createElement('button');
        description.id = 'mission-description-' + card.dataset.missionId;
        details.type = 'button';
        details.className = 'portal-details-button';
        details.setAttribute('aria-controls', description.id);
        book.before(details);

        function setExpanded(expanded) {
            card.classList.toggle('expanded', expanded);
            details.setAttribute('aria-expanded', String(expanded));
            details.textContent = expanded
                ? translate('a11y.missionLess', 'Read less')
                : translate('a11y.missionMore', 'Read more');
            details.setAttribute('aria-label', `${details.textContent}: ${title}`);
        }

        setExpanded(false);
        details.addEventListener('click', function () { setExpanded(!card.classList.contains('expanded')); });
        document.addEventListener('tm:language-changed', function () { setExpanded(card.classList.contains('expanded')); });
        card.addEventListener('click', function (event) {
            if (event.target.closest('.portal-cta, a, button, .portal-badge')) return;
            setExpanded(!card.classList.contains('expanded'));
        });
    });
})();
