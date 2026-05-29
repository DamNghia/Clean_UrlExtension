chrome.runtime.onInstalled.addListener(() => {
    console.log('Universal URL Cleaner installed');
});

let cleanedCount = 0;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'urlCleaned') {
        cleanedCount++;
        chrome.action.setBadgeText({
            text: cleanedCount.toString(),
            tabId: sender.tab?.id
        });
        chrome.action.setBadgeBackgroundColor({
            color: '#4267B2'
        });
        chrome.runtime.sendMessage({action: 'updatePopup'}).catch(() => {});
    }

    if (request.action === 'getCleanedCount') {
        sendResponse({ count: cleanedCount });
    }

    if (request.action === 'resetCount') {
        cleanedCount = 0;
        sendResponse({ success: true });
        chrome.tabs.query({}, function(tabs) {
            tabs.forEach(tab => {
                chrome.action.setBadgeText({ text: '', tabId: tab.id });
            });
        });
    }
});

// ============= HELPER FUNCTIONS =============

function isBooruSite(hostname) {
    return hostname.includes('danbooru.donmai.us') ||
        hostname.includes('gelbooru.com') ||
        hostname.includes('safebooru.org') ||
        hostname.includes('rule34.xxx') ||
        hostname.includes('e621.net') ||
        hostname.includes('e926.net');
}

function isYouTubeDomain(hostname) {
    return hostname.includes('youtube.com') ||
        hostname.includes('youtu.be') ||
        hostname.includes('youtube-nocookie.com') ||
        hostname.includes('googlevideo.com');
}

/**
 * Kiểm tra URL có phải trang Google OAuth/Login không
 * Nếu đúng → KHÔNG được can thiệp vào
 */
function isGoogleAuthUrl(url) {
    // accounts.google.com là trang login/oauth hoàn toàn
    if (url.hostname.includes('accounts.google.com')) return true;

    // Các path nhạy cảm trên google.com
    const authPaths = [
        '/accounts/',
        '/signin',
        '/o/oauth2/',
        '/v3/signin',
        '/ServiceLogin',
        '/ServiceLoginAuth',
        '/CheckCookie',
        '/logout',
        '/AddSession',
        '/challenge/',
        '/ManageAccount',
        '/select-account',
        '/consent'
    ];
    return authPaths.some(path => url.pathname.toLowerCase().includes(path.toLowerCase()));
}

/**
 * Kiểm tra URL có phải trang Google Search không
 */
function isGoogleSearchUrl(url) {
    return url.hostname.includes('google.') && url.pathname.includes('/search');
}

function advancedUrlNormalization(urlString) {
    try {
        let normalized = urlString.trim();

        const httpIndex = normalized.search(/https?:\/\//i);
        if (httpIndex > 0) {
            normalized = normalized.substring(httpIndex);
        } else if (httpIndex === -1) {
            normalized = normalized.replace(/^[^a-zA-Z0-9]+/, '');
        }

        normalized = normalized.replace(/^["'\s]+/, '');
        normalized = normalized.replace(/["'\s]+$/, '');
        normalized = normalized.replace(/\|/g, '.');
        normalized = normalized.replace(/(\w+)\s+(com|net|org|io|co|uk|vn|jp|edu|gov)\b/gi, '$1.$2');
        normalized = normalized.replace(/(\w+)\s+(\w+)\s+(io|com|net|org)\b/gi, '$1.$2.$3');
        normalized = normalized.replace(/(\w+)\s*[\(\[\{]\.?[\)\]\}]\s*(\w+)/gi, '$1.$2');
        normalized = normalized.replace(/^(https?)\s*:\s*\/\s*\/\s*/i, '$1://');
        normalized = normalized.replace(/([a-zA-Z0-9])\s*\.\s*([a-zA-Z]{2,})/g, '$1.$2');

        const protocolMatch = normalized.match(/^(https?:\/\/)/i);
        if (protocolMatch) {
            const protocol = protocolMatch[1];
            let rest = normalized.substring(protocol.length);
            const pathStart = rest.indexOf('/');
            if (pathStart > -1) {
                let domain = rest.substring(0, pathStart);
                let path = rest.substring(pathStart);
                domain = domain.replace(/\s+/g, '');
                rest = domain + path;
            } else {
                rest = rest.replace(/\s+/g, '');
            }
            normalized = protocol + rest;
        } else {
            const parts = normalized.split('/');
            parts[0] = parts[0].replace(/\s+/g, '');
            normalized = parts.join('/');
        }

        normalized = normalized.replace(/%20/g, '');
        normalized = normalized.replace(/&nbsp;/g, '');
        normalized = normalized.replace(/&#160;/g, '');

        return normalized;
    } catch (e) {
        console.error('Error normalizing URL:', e);
        return urlString;
    }
}

function normalizeUrl(urlString) {
    return advancedUrlNormalization(urlString);
}

const LEGIT_XDOT_DOMAINS = new Set([
    'fox', 'box', 'vox', 'nox', 'wax', 'tax', 'lax', 'max', 'pax', 'sax',
    'hex', 'dex', 'rex', 'sex', 'tex', 'mix', 'six', 'fix', 'nix', 'pix'
]);

function cleanObfuscatedUrl(urlString) {
    let cleaned = urlString;

    cleaned = advancedUrlNormalization(cleaned);

    // Strip label prefixes like "Source:", "Via:", "From:", "src:"
    cleaned = cleaned.replace(/^[a-zA-Z]{1,12}\s*:\s*/, '');

    cleaned = cleaned.replace(/[\(\[\{]([a-zA-Z0-9\-]+)\.[\)\]\}]/gi, '$1.');
    cleaned = cleaned.replace(/([a-zA-Z0-9\-]+)[\(\[\{]\.[\)\]\}]/gi, '$1.');
    cleaned = cleaned.replace(/[\(\[\{]\.[\)\]\}]/gi, '.');
    cleaned = cleaned.replace(/[\(\[\{][\)\]\}]/gi, '.');

    cleaned = cleaned.replace(/\)/g, '');
    cleaned = cleaned.replace(/\(/g, '');
    cleaned = cleaned.replace(/\]/g, '');
    cleaned = cleaned.replace(/\[/g, '');
    cleaned = cleaned.replace(/\}/g, '');
    cleaned = cleaned.replace(/\{/g, '');

    cleaned = cleaned.replace(/x\.\s+com/gi, 'x.com');
    cleaned = cleaned.replace(/twitter\.\s+com/gi, 'twitter.com');
    cleaned = cleaned.replace(/facebook\.\s+com/gi, 'facebook.com');
    cleaned = cleaned.replace(/instagram\.\s+com/gi, 'instagram.com');
    cleaned = cleaned.replace(/pixiv\.\s+net/gi, 'pixiv.net');

    // Noise-prefix before "xcom" (no dot): "scxcom" → "x.com"
    cleaned = cleaned.replace(/\b[a-zA-Z]{1,4}xcom\b/gi, 'x.com');

    // Noise-prefix before "x.com" WITH dot: "scx.com/path" → "x.com/path"
    cleaned = cleaned.replace(/\b([a-zA-Z]{1,3})(x\.(?:com|net|org|io))(\/[^\s]*)?/gi,
        (match, noise, tld, path) => {
            const word = (noise + 'x').toLowerCase();
            if (LEGIT_XDOT_DOMAINS.has(word)) return match;
            return 'x.' + tld.split('.')[1] + (path || '');
        }
    );

    cleaned = cleaned.replace(/\b(x|twitter|facebook|instagram)\s+(com)\b/gi, '$1.$2');
    cleaned = cleaned.replace(/\bpixiv\s+net\b/gi, 'pixiv.net');

    cleaned = cleaned.replace(/\|/g, '.');
    cleaned = cleaned.replace(/\.{2,}/g, '.');

    return cleaned;
}

const PLATFORM_TRACKING_PARAMS = {
    facebook: [
        'fbclid', 'fb_action_ids', 'fb_action_types', 'fb_source', 'fb_ref',
        'fbref', 'fref', 'hc_ref', 'hc_location', '__tn__', '__cft__', '__xts__',
        'ref', 'refid', 'refsrc', 'pnref', 'story_fbid', 'substory_index',
        'ft', 'hash', 'comment_id', 'reply_comment_id', 'notif_id', 'notif_t',
        '_fb_noscript', 'acontext'
    ],
    twitter: [
        't', 's', 'ref_src', 'ref_url', 'twclid', 'cn', 'refsrc', 'src',
        'original_referer', 'tw_i', 'tw_p'
    ],
    instagram: [
        'igshid', 'igsh', 'img_index', 'is_copy_url'
    ],
    universal: [
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
        'gclid', 'gclsrc', 'dclid', 'wbraid', 'gbraid', 'msclkid', 'mc_cid', 'mc_eid',
        '_ga', '_gl', 'ref', 'refid', 'refsrc', 'source', 'campaign', 'medium',
        'term', 'content', 'affiliate', 'partner', 'promo', 'discount',
        'fbclid', 'gclid', 'msclkid', 'twclid', 'igshid'
    ],
    booru: [
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
        'utm_id', 'gclid', 'gclsrc', 'dclid', 'wbraid', 'gbraid',
        'msclkid', 'mc_cid', 'mc_eid', '_ga', '_gl', 'ref', 'source'
    ]
};

function getTrackingParamsForDomain(hostname) {
    let params = [];

    if (hostname.includes('facebook.com') || hostname.includes('messenger.com') || hostname.includes('m.me')) {
        params = [...PLATFORM_TRACKING_PARAMS.facebook];
    } else if (hostname.includes('x.com') || hostname.includes('twitter.com')) {
        params = [...PLATFORM_TRACKING_PARAMS.twitter];
    } else if (hostname.includes('instagram.com')) {
        params = [...PLATFORM_TRACKING_PARAMS.instagram];
    }

    if (isBooruSite(hostname)) {
        params = [...params, ...PLATFORM_TRACKING_PARAMS.booru];
    } else {
        params = [...params, ...PLATFORM_TRACKING_PARAMS.universal];
    }

    return [...new Set(params)];
}

// ============= XỬ LÝ TAB UPDATE (cho Google Search) =============
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!changeInfo.url) return;

    try {
        const url = new URL(changeInfo.url);

        // ✅ QUAN TRỌNG: Bỏ qua hoàn toàn trang Google OAuth/Login
        if (isGoogleAuthUrl(url)) {
            console.log('⛔ Skipping Google auth URL:', changeInfo.url);
            return;
        }

        // Chỉ xử lý Google Search
        if (isGoogleSearchUrl(url)) {
            let query = url.searchParams.get('q');
            if (!query) return;

            try { query = decodeURIComponent(query); } catch (e) {}

            console.log('📝 Search query:', query);

            const needsCleaning =
                /\.\)?(com|net|org|io|co|uk|vn|jp|edu|gov)\b/i.test(query) ||
                /[\(\[\{]\s*\.?\s*[\)\]\}]/.test(query) ||
                query.includes('|') ||
                /\w+\s+(com|net|org|io|co|uk)\b/i.test(query) ||
                /(twitter|pixiv|facebook|instagram|x)\s*[\(\[\{]?\s*\.?\s*[\)\]\}]?\s*(com|net)/i.test(query);

            if (needsCleaning) {
                let cleaned = cleanObfuscatedUrl(query);
                console.log('✨ Cleaned query:', cleaned);

                if (cleaned !== query) {
                    const allowedDomains = [
                        'facebook.com', 'messenger.com', 'm.me',
                        'x.com', 'twitter.com', 'instagram.com', 'pixiv.net',
                        'danbooru.donmai.us', 'gelbooru.com', 'safebooru.org',
                        'rule34.xxx', 'e621.net', 'e926.net'
                    ];

                    let targetUrl = cleaned;
                    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
                        targetUrl = 'https://' + targetUrl;
                    }

                    try {
                        const targetUrlObj = new URL(targetUrl);
                        const isAllowed = allowedDomains.some(domain =>
                            targetUrlObj.hostname.includes(domain) ||
                            targetUrlObj.hostname === domain ||
                            targetUrlObj.hostname.endsWith('.' + domain)
                        );

                        if (isAllowed) {
                            console.log('✅ Redirecting to:', targetUrl);
                            chrome.tabs.update(tabId, { url: targetUrl });
                            cleanedCount++;
                        } else {
                            url.searchParams.set('q', cleaned);
                            chrome.tabs.update(tabId, { url: url.toString() });
                            cleanedCount++;
                        }
                    } catch (e) {
                        url.searchParams.set('q', cleaned);
                        chrome.tabs.update(tabId, { url: url.toString() });
                        cleanedCount++;
                    }
                }
            }
        }
    } catch (e) {
        console.error('Error in tabs.onUpdated:', e);
    }
});

// ============= webNavigation: Chỉ xóa tracking params khi NAVIGATE đến trang đích =============
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId !== 0) return;

    try {
        const normalizedUrlString = normalizeUrl(details.url);
        const url = new URL(normalizedUrlString);

        // ✅ Bỏ qua YouTube
        if (isYouTubeDomain(url.hostname)) return;

        // ✅ Bỏ qua Google Auth/Login
        if (isGoogleAuthUrl(url)) {
            console.log('⛔ Skipping Google auth in navigation:', url.href);
            return;
        }

        // ✅ Bỏ qua Google Search (đã xử lý ở tabs.onUpdated)
        if (isGoogleSearchUrl(url)) return;

        // ✅ Bỏ qua pixiv jump/redirect pages — query string là URL đích, không được xóa
        // VD: pixiv.net/jump.php?https%3A%2F%2Fx.com%2F...
        if (url.hostname.includes('pixiv.net') && (
            url.pathname.includes('/jump.php') ||
            url.pathname.includes('/jump') ||
            url.pathname.includes('/redirect')
        )) {
            return;
        }

        let modified = false;
        const urlModified = normalizedUrlString !== details.url;

        // Twitter/X: xóa params khỏi tweet URL
        if ((url.hostname.includes('x.com') || url.hostname.includes('twitter.com')) &&
            url.pathname.includes('/status/') && url.search) {
            chrome.tabs.update(details.tabId, { url: url.origin + url.pathname });
            cleanedCount++;
            return;
        }

        const trackingParams = getTrackingParamsForDomain(url.hostname);

        if (isBooruSite(url.hostname)) {
            const essentialBooruParams = [
                'page', 's', 'id', 'q', 'tags', 'pid', 'limit', 'cid', 'gid',
                'sort', 'order', 'rating', 'deleted', 'user', 'fav', 'pool',
                'set', 'md5', 'width', 'height', 'score', 'date'
            ];
            trackingParams.forEach(param => {
                if (url.searchParams.has(param) && !essentialBooruParams.includes(param)) {
                    url.searchParams.delete(param);
                    modified = true;
                }
            });
        } else {
            trackingParams.forEach(param => {
                if (url.searchParams.has(param)) {
                    url.searchParams.delete(param);
                    modified = true;
                }
            });
        }

        // Strip #fragment from X/Twitter and Pixiv URLs
        if (url.hash && (
            url.hostname.includes('x.com') ||
            url.hostname.includes('twitter.com') ||
            url.hostname.includes('pixiv.net')
        )) {
            url.hash = '';
            modified = true;
        }

        // ⚠️ Không xóa params rỗng — các trang redirect như pixiv/jump.php dùng
        // URL encoded làm key không có value, xóa sẽ làm hỏng redirect

        if (modified || urlModified) {
            chrome.tabs.update(details.tabId, { url: url.toString() });
            cleanedCount++;
        }
    } catch (e) {
        console.error('Error cleaning URL in navigation:', e);
    }
}, {
    url: [
        { hostContains: 'facebook.com' },
        { hostContains: 'messenger.com' },
        { hostContains: 'm.me' },
        { hostContains: 'x.com' },
        { hostContains: 'twitter.com' },
        { hostContains: 'instagram.com' },
        { hostContains: 'pixiv.net' },
        { hostContains: 'danbooru' },
        { hostContains: 'gelbooru' },
        { hostContains: 'safebooru' },
        { hostContains: 'rule34' },
        { hostContains: 'e621' },
        { hostContains: 'e926' }
        // ✅ Đã XÓA google.com khỏi đây — không để background can thiệp Google nữa
    ]
});