/**
 * extension-handoff.js — homepage side of the extension's "Open in Video Downloader"
 * button. The URL arrives as a VF_BROWSE_INIT message from the extension's
 * content script (which got it from the extension for this exact tab); it is
 * never read from the address bar, so a link can't make the site browse
 * anything. The URL is only filled in: the user still clicks Fetch.
 */
(function () {
    'use strict';

    function apply(url, attempt) {
        var form = document.getElementById('url-fetch-form');
        var scope = form && window.angular && angular.element(form).scope();
        if (!scope) {
            // Angular not bootstrapped yet
            if (attempt < 20) setTimeout(function () { apply(url, attempt + 1); }, 100);
            return;
        }
        scope.$apply(function () { scope.url = url; });

        var hint = document.getElementById('vf-extension-handoff');
        if (hint) hint.classList.remove('d-none');
        var input = document.getElementById('website-url');
        var button = form.querySelector('button[type="submit"]');
        if (input) {
            input.scrollIntoView({ behavior: 'smooth', block: 'center' });
            input.focus({ preventScroll: true });
        }
        if (button) button.classList.add('vf-handoff-ready');
        try { if (typeof window.gtag === 'function') window.gtag('event', 'extension_handoff', {}); } catch (_) {}
    }

    var handled = false;
    window.addEventListener('message', function (event) {
        // Only the extension's content script, running in this page, may send this.
        if (event.source !== window || event.origin !== window.location.origin) return;
        var data = event.data;
        if (!data || data.type !== 'VF_BROWSE_INIT' || handled) return;
        var url = String(data.url || '');
        if (!/^https?:\/\//i.test(url) || url.length > 4096) return;
        handled = true;
        apply(url, 0);
    });
})();
