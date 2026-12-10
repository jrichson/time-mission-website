// Live Instagram grid for the homepage, fed by the Behold JSON feed.
// Keeps the built-in photos when the feed fails or comes back empty.
(function () {
    'use strict';

    var FEED_URL = 'https://feeds.behold.so/GHpn0kh00vrlzW8OgIAu';
    var grid = document.querySelector('[data-social-feed]');
    if (!grid || typeof fetch !== 'function') return;

    var REEL_ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';

    function isHttps(url, host) {
        if (typeof url !== 'string') return false;
        try {
            var parsed = new URL(url);
            if (parsed.protocol !== 'https:') return false;
            return host ? (parsed.hostname === host || parsed.hostname.slice(-host.length - 1) === '.' + host) : true;
        } catch (e) {
            return false;
        }
    }

    function formatFollowers(count) {
        if (typeof count !== 'number' || !isFinite(count) || count <= 0) return '';
        if (count >= 1000000) return (Math.round(count / 100000) / 10).toString().replace(/\.0$/, '') + 'M';
        if (count >= 10000) return Math.round(count / 1000) + 'K';
        if (count >= 1000) return (Math.round(count / 100) / 10).toString().replace(/\.0$/, '') + 'K';
        return String(count);
    }

    function buildTile(post) {
        var medium = post.sizes && post.sizes.medium;
        var image = medium && medium.mediaUrl;
        if (!isHttps(image) || !isHttps(post.permalink, 'instagram.com')) return null;

        var caption = typeof post.prunedCaption === 'string' ? post.prunedCaption.trim() : '';
        var link = document.createElement('a');
        link.href = post.permalink;
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'ugc-tile';
        link.setAttribute('aria-label', caption ? 'View on Instagram: ' + caption.slice(0, 120) : 'View on Instagram');

        var img = document.createElement('img');
        img.src = image;
        img.alt = caption ? caption.slice(0, 160) : 'Time Mission Instagram post';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.setAttribute('fetchpriority', 'low');
        if (medium.width && medium.height) {
            img.width = medium.width;
            img.height = medium.height;
        }
        link.appendChild(img);

        if (post.mediaType === 'VIDEO') {
            var reel = document.createElement('span');
            reel.className = 'ugc-reel-icon';
            reel.innerHTML = REEL_ICON;
            link.appendChild(reel);
        }

        if (caption) {
            var overlay = document.createElement('span');
            overlay.className = 'ugc-caption';
            overlay.setAttribute('aria-hidden', 'true');
            var text = document.createElement('span');
            text.className = 'ugc-caption-text';
            text.textContent = caption;
            overlay.appendChild(text);
            link.appendChild(overlay);
        }

        return link;
    }

    function render(data) {
        var posts = Array.isArray(data.posts) ? data.posts : [];
        var tiles = [];
        for (var i = 0; i < posts.length && tiles.length < 12; i++) {
            var tile = posts[i] && buildTile(posts[i]);
            if (tile) tiles.push(tile);
        }
        if (!tiles.length) return;

        var fragment = document.createDocumentFragment();
        tiles.forEach(function (tile) { fragment.appendChild(tile); });
        grid.textContent = '';
        grid.appendChild(fragment);
        grid.setAttribute('data-feed-count', String(tiles.length));
        grid.classList.add('is-live');

        var followers = formatFollowers(data.followersCount);
        var followersEl = document.querySelector('[data-ugc-followers]');
        if (followers && followersEl) followersEl.textContent = followers;
    }

    var started = false;
    function loadFeed() {
        if (started) return;
        started = true;
        fetch(FEED_URL, { headers: { accept: 'application/json' } })
            .then(function (res) { return res.ok ? res.json() : null; })
            .then(function (data) {
                if (data && typeof data === 'object') render(data);
            })
            .catch(function () { /* keep built-in photos */ });
    }

    // The feed and its images come from third parties (Behold, Instagram). Where a cookie
    // choice is required, wait for marketing consent and keep the built-in photos until then.
    function consentRequired() {
        try {
            return ((window.__TM_TAGGING_CONFIG__ || {}).consent_profile || 'global_strict') !== 'us_open';
        } catch (e) {
            return true;
        }
    }

    function marketingGranted(state) {
        return Boolean(state && state.ad_storage === 'granted');
    }

    if (!consentRequired() || marketingGranted(window.__TM_CONSENT_STATE__)) {
        loadFeed();
    } else {
        window.addEventListener('tm:consent-updated', function (event) {
            if (marketingGranted(event.detail)) loadFeed();
        });
    }
})();
