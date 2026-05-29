(function() {
    'use strict';

    // ✅ Chỉ chạy trên trang Google Search, KHÔNG chạy trên OAuth/Login
    const hostname = window.location.hostname;
    const pathname = window.location.pathname;

    // Danh sách path Google Auth — thoát ngay nếu match
    const GOOGLE_AUTH_PATHS = [
        '/accounts/', '/signin', '/o/oauth2/', '/v3/signin',
        '/ServiceLogin', '/ServiceLoginAuth', '/CheckCookie',
        '/logout', '/AddSession', '/challenge/', '/ManageAccount',
        '/select-account', '/consent'
    ];

    if (hostname.includes('accounts.google.com')) {
        // Toàn bộ accounts.google.com là auth
        return;
    }

    if (GOOGLE_AUTH_PATHS.some(p => pathname.toLowerCase().includes(p.toLowerCase()))) {
        console.log('[URL Cleaner] Skipping Google auth path:', pathname);
        return;
    }

    // Chỉ tiếp tục nếu là trang /search
    if (!pathname.includes('/search')) {
        return;
    }

    // ============= Từ đây chỉ chạy trên google.com/search =============

    // Legit short domains ending in 'x' that should NOT be treated as noise+x.com
    const LEGIT_XDOT_DOMAINS = new Set([
        'fox', 'box', 'vox', 'nox', 'wax', 'tax', 'lax', 'max', 'pax', 'sax',
        'hex', 'dex', 'rex', 'sex', 'tex', 'mix', 'six', 'fix', 'nix', 'pix'
    ]);

    function cleanObfuscatedUrl(urlString) {
        let cleaned = urlString;

        // Strip label prefixes like "Source:", "Via:", "From:", "src:", "ref:" etc.
        // These appear when someone copies "Source: scx.com/..." into the search bar
        cleaned = cleaned.replace(/^[a-zA-Z]{1,12}\s*:\s*/, '');

        const httpIndex = cleaned.search(/https?:\/\//i);
        if (httpIndex > 0) {
            cleaned = cleaned.substring(httpIndex);
        } else if (httpIndex === -1) {
            cleaned = cleaned.replace(/^[^a-zA-Z0-9]+/, '');
        }

        cleaned = cleaned.replace(/^["'\s]+/, '');
        cleaned = cleaned.replace(/["'\s]+$/, '');
        cleaned = cleaned.replace(/\|/g, '.');
        cleaned = cleaned.replace(/(\w+)\s+(com|net|org|io|co|uk|vn|jp|edu|gov)\b/gi, '$1.$2');
        cleaned = cleaned.replace(/(\w+)\s+(\w+)\s+(io|com|net|org)\b/gi, '$1.$2.$3');
        cleaned = cleaned.replace(/(\w+)\s*[\(\[\{]\.?[\)\]\}]\s*(\w+)/gi, '$1.$2');
        cleaned = cleaned.replace(/([a-zA-Z0-9])\s*\.\s*([a-zA-Z]{2,})/g, '$1.$2');

        const urlParts = cleaned.split('/');
        if (urlParts.length > 0) {
            if (urlParts[0].includes('://')) {
                const protocolSplit = urlParts[0].split('://');
                const protocol = protocolSplit[0];
                let domain = protocolSplit[1] || '';
                domain = domain.replace(/\s+/g, '');
                urlParts[0] = protocol + '://' + domain;
            } else {
                urlParts[0] = urlParts[0].replace(/\s+/g, '');
            }
            cleaned = urlParts.join('/');
        }

        // Xóa ngoặc
        cleaned = cleaned.replace(/[\(\[\{]([a-zA-Z0-9\-]+)\.[\)\]\}]/gi, '$1.');
        cleaned = cleaned.replace(/([a-zA-Z0-9\-]+)[\(\[\{]\.[\)\]\}]/gi, '$1.');
        cleaned = cleaned.replace(/[\(\[\{]\.[\)\]\}]/gi, '.');
        cleaned = cleaned.replace(/[\(\[\{][\)\]\}]/gi, '.');
        cleaned = cleaned.replace(/[()[\]{}]/g, '');

        // Noise-prefix before "xcom" (no dot): "scxcom" → "x.com"
        cleaned = cleaned.replace(/\b[a-zA-Z]{1,4}xcom\b/gi, 'x.com');

        // Noise-prefix before "x.com" WITH dot: "scx.com/path" → "x.com/path"
        // Only strip 1-3 char prefix that isn't a known legit domain word
        cleaned = cleaned.replace(/\b([a-zA-Z]{1,3})(x\.(?:com|net|org|io))(\/[^\s]*)?/gi,
            (match, noise, tld, path) => {
                const word = (noise + 'x').toLowerCase();
                if (LEGIT_XDOT_DOMAINS.has(word)) return match;
                return 'x.' + tld.split('.')[1] + (path || '');
            }
        );

        // Strip #fragment from X/Twitter and Pixiv
        cleaned = cleaned.replace(/((?:https?:\/\/)?(?:x\.com|twitter\.com|pixiv\.net)[^#\s]*)(#[^\s]*)/gi, '$1');

        if (!cleaned.match(/^https?:\/\//i)) {
            cleaned = 'https://' + cleaned;
        }

        return cleaned;
    }

    function checkAndRedirect() {
        const url = new URL(window.location.href);
        let query = url.searchParams.get('q');
        if (!query) return;

        try { query = decodeURIComponent(query); } catch (e) {}

        console.log('[URL Cleaner] Search query:', query);

        // Kiểm tra có pattern obfuscation không
        const needsCleaning =
            query.includes('(.)') || query.includes('()') ||
            query.includes('[.]') || query.includes('[]') ||
            query.includes('{.}') || query.includes('{}') ||
            query.includes('|') ||
            /\w+\s+(com|net|org|io|co|uk)\b/i.test(query) ||
            /(twitter|pixiv|facebook|instagram|x)\s*[\(\[\{]?\s*\.?\s*[\)\]\}]?\s*(com|net)/i.test(query) ||
            /\.\)?(com|net|org|io|co)\b/i.test(query) ||
            /\b[a-zA-Z]{1,4}xcom\b/i.test(query) ||
            // Label prefix + domain: "Source:scx.com/..." or "Source: x.com/..."
            /^[a-zA-Z]{1,12}\s*:\s*[a-zA-Z0-9]/i.test(query) ||
            // Noise-prefix before x.com: "scx.com", "nx.com"
            /\b[a-zA-Z]{1,3}x\.(com|net|org|io)\b/i.test(query);

        if (!needsCleaning) return;

        let cleaned = cleanObfuscatedUrl(query);
        console.log('[URL Cleaner] Cleaned:', cleaned);

        if (cleaned === query) return;

        const allowedDomains = [
            'facebook.com', 'messenger.com', 'm.me',
            'x.com', 'twitter.com', 'instagram.com', 'pixiv.net',
            'danbooru.donmai.us', 'gelbooru.com', 'safebooru.org',
            'rule34.xxx', 'e621.net', 'e926.net'
        ];

        try {
            const targetUrlObj = new URL(cleaned);
            const isAllowed = allowedDomains.some(domain =>
                targetUrlObj.hostname.includes(domain) ||
                targetUrlObj.hostname === domain ||
                targetUrlObj.hostname.endsWith('.' + domain)
            );

            console.log('[URL Cleaner] Target:', cleaned, '| Allowed:', isAllowed);

            if (isAllowed) {
                console.log('[URL Cleaner] Redirecting to:', cleaned);
                window.location.replace(cleaned);
            } else {
                url.searchParams.set('q', cleaned);
                window.location.replace(url.toString());
            }
        } catch (e) {
            console.error('[URL Cleaner] Error:', e);
        }
    }

    checkAndRedirect();
})();