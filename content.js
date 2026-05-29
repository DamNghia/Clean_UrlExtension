(function() {
    'use strict';
    
    const DOMAIN_CORRECTIONS = {
        'x com': 'x.com', 'x. com': 'x.com', 'x .com': 'x.com', 'xcom': 'x.com',
        'x(.)com': 'x.com', 'x()com': 'x.com', 'x[.]com': 'x.com', 'x[]com': 'x.com',
        'x{.}com': 'x.com', 'x{}com': 'x.com', 'xdotcom': 'x.com', 'x-com': 'x.com',
        'x_com': 'x.com', 'x／com': 'x.com', 'x\\com': 'x.com', 'х.com': 'x.com',
        // Noise-prefix + xcom patterns (e.g. "scxcom", "nxcom", "ttxcom")
        'scxcom': 'x.com', 'nxcom': 'x.com', 'ttxcom': 'x.com',
        
        'twitter com': 'twitter.com', 'twitter. com': 'twitter.com', 'twitter .com': 'twitter.com',
        'twittercom': 'twitter.com', 'twitter(.)com': 'twitter.com', 'twitter()com': 'twitter.com',
        'twitter[.]com': 'twitter.com', 'twitter[]com': 'twitter.com', 'twitter{.}com': 'twitter.com',
        'twitter{}com': 'twitter.com', 'twiter.com': 'twitter.com', 'twtter.com': 'twitter.com',
        
        'pixiv net': 'pixiv.net', 'pixiv. net': 'pixiv.net', 'pixiv .net': 'pixiv.net',
        'pixivnet': 'pixiv.net', 'pixiv(.)net': 'pixiv.net', 'pixiv()net': 'pixiv.net',
        
        'facebook com': 'facebook.com', 'facebook. com': 'facebook.com', 'facebookcom': 'facebook.com',
        'fb.com': 'facebook.com', 'fb com': 'facebook.com',
        
        'instagram com': 'instagram.com', 'instagramcom': 'instagram.com', 'insta.com': 'instagram.com',
        'instagram. com': 'instagram.com', 'instagram .com': 'instagram.com'
    };
    
    const TRACKING_PARAMS = [
        'fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
        'gclid', 'ref', 'source', 'igshid', 'twclid', '_ga', '_gl', 'mc_cid', 'mc_eid'
    ];
    
    let processTimer = null;
    let processed = new WeakSet();
    
    function advancedUrlNormalization(url) {
        let normalized = url;
        
        // Loại bỏ mọi ký tự không liên quan trước http/https
        // Tìm vị trí đầu tiên của http:// hoặc https://
        const httpIndex = normalized.search(/https?:\/\//i);
        if (httpIndex > 0) {
            // Nếu có ký tự trước http/https, loại bỏ hết
            normalized = normalized.substring(httpIndex);
        } else if (httpIndex === -1) {
            // Nếu không có http/https, loại bỏ các ký tự đặc biệt ở đầu
            normalized = normalized.replace(/^[^a-zA-Z0-9]+/, '');
        }
        
        // Loại bỏ dấu ngoặc kép và khoảng trắng ở đầu/cuối
        normalized = normalized.replace(/^["'\s]+/, '');
        normalized = normalized.replace(/["'\s]+$/, '');
        
        // Xử lý các ký tự pipe bị lỗi thành dấu chấm
        normalized = normalized.replace(/\|/g, '.');
        
        // Xử lý trường hợp thiếu dấu chấm giữa domain và TLD
        // VD: "pixiv net" -> "pixiv.net"
        normalized = normalized.replace(/(\w+)\s+(com|net|org|io|co|uk|vn|jp|edu|gov)\b/gi, '$1.$2');
        
        // Xử lý dấu chấm bị thiếu ở subdomain
        // VD: "theyoostink github io" -> "theyoostink.github.io"
        normalized = normalized.replace(/(\w+)\s+(\w+)\s+(io|com|net|org)\b/gi, '$1.$2.$3');
        
        // Xử lý các ký tự đặc biệt thay thế cho dấu chấm
        normalized = normalized.replace(/(\w+)\s*[\(\[\{]\.?[\)\]\}]\s*(\w+)/gi, '$1.$2');
        
        // Loại bỏ khoảng trắng thừa
        normalized = normalized.trim();
        
        // Xử lý khoảng cách trong domain
        const urlParts = normalized.split('/');
        if (urlParts.length > 0) {
            // Xử lý phần domain (trước dấu / đầu tiên)
            let domainPart = urlParts[0];
            
            // Nếu có protocol
            if (domainPart.includes('://')) {
                const protocolSplit = domainPart.split('://');
                const protocol = protocolSplit[0];
                let domain = protocolSplit[1] || '';
                
                // Loại bỏ khoảng trắng trong domain
                domain = domain.replace(/\s+/g, '');
                domainPart = protocol + '://' + domain;
                urlParts[0] = domainPart;
            } else {
                // Không có protocol, loại bỏ khoảng trắng
                urlParts[0] = domainPart.replace(/\s+/g, '');
            }
            
            normalized = urlParts.join('/');
        }
        
        // Thêm https:// nếu chưa có protocol
        if (!normalized.match(/^https?:\/\//i)) {
            normalized = 'https://' + normalized;
        }
        
        return normalized;
    }
    
    const LEGIT_XDOT_DOMAINS = new Set([
        'fox', 'box', 'vox', 'nox', 'wax', 'tax', 'lax', 'max', 'pax', 'sax',
        'hex', 'dex', 'rex', 'sex', 'tex', 'mix', 'six', 'fix', 'nix', 'pix'
    ]);

    function correctDomain(url) {
        // First pass: exact key matches from DOMAIN_CORRECTIONS
        for (const [incorrect, correct] of Object.entries(DOMAIN_CORRECTIONS)) {
            if (url.toLowerCase().includes(incorrect.toLowerCase())) {
                url = url.replace(new RegExp(incorrect.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), correct);
            }
        }

        // Strip label prefixes like "Source:", "Via:", "src:" at the start
        url = url.replace(/^[a-zA-Z]{1,12}\s*:\s*/, '');

        // Noise-prefix before "xcom" (no dot): "scxcom" → "x.com"
        url = url.replace(/\b[a-zA-Z]{1,4}xcom\b/gi, 'x.com');

        // Noise-prefix before "x.com" WITH dot: "scx.com/path" → "x.com/path"
        url = url.replace(/\b([a-zA-Z]{1,3})(x\.(?:com|net|org|io))(\/[^\s]*)?/gi,
            (match, noise, tld, path) => {
                const word = (noise + 'x').toLowerCase();
                if (LEGIT_XDOT_DOMAINS.has(word)) return match;
                return 'x.' + tld.split('.')[1] + (path || '');
            }
        );

        return url;
    }
    
    function cleanUrl(url) {
        try {
            // Chuẩn hóa URL trước
            url = advancedUrlNormalization(url);
            url = correctDomain(url);
            
            if (url.includes('youtube.com') || url.includes('youtu.be')) {
                return url;
            }
            
            const urlObj = new URL(url);
            let modified = false;

            // Strip #fragment for X/Twitter and Pixiv (not meaningful, often leaked tracking)
            if (urlObj.hash && (
                urlObj.hostname.includes('x.com') ||
                urlObj.hostname.includes('twitter.com') ||
                urlObj.hostname.includes('pixiv.net')
            )) {
                urlObj.hash = '';
                modified = true;
            }
            
            TRACKING_PARAMS.forEach(param => {
                if (urlObj.searchParams.has(param)) {
                    urlObj.searchParams.delete(param);
                    modified = true;
                }
            });
            
            if ((urlObj.hostname.includes('x.com') || urlObj.hostname.includes('twitter.com')) && 
                urlObj.pathname.includes('/status/') && urlObj.search) {
                urlObj.search = '';
                modified = true;
            }
            
            return modified ? urlObj.toString() : url;
        } catch (e) {
            return url;
        }
    }
    
    function processLinks() {
        const links = document.querySelectorAll('a[href]');
        let count = 0;
        
        for (const link of links) {
            if (processed.has(link) || count >= 5) break;
            
            const cleaned = cleanUrl(link.href);
            if (cleaned !== link.href) {
                link.href = cleaned;
            }
            processed.add(link);
            count++;
        }
    }
    
    function scheduleProcess() {
        if (processTimer) return;
        processTimer = setTimeout(() => {
            processTimer = null;
            processLinks();
        }, 1000);
    }
    
    if (window.location.hostname.includes('youtube.com')) return;

    // Không xử lý file:// (vd: file bookmark HTML xuất ra)
    if (window.location.protocol === 'file:') return;

    const currentUrl = cleanUrl(window.location.href);
    if (currentUrl !== window.location.href) {
        try {
            history.replaceState({}, '', currentUrl);
        } catch (e) {
            // Bỏ qua nếu không có quyền (file://, extension pages, v.v.)
        }
    }
    
    processLinks();
    
    const observer = new MutationObserver(() => scheduleProcess());
    observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true
    });
    
    setInterval(processLinks, 30000);
    
    document.addEventListener('copy', function(e) {
        try {
            let selection = window.getSelection().toString();
            
            if (!selection) return;
            
            let cleaned = selection;
            
            if (cleaned.includes('.com') || cleaned.includes('.net') || cleaned.includes('.org') || 
                cleaned.includes('.io') || cleaned.includes('.co') || cleaned.includes('http://') || 
                cleaned.includes('https://') || cleaned.includes('|')) {
                
                // Áp dụng chuẩn hóa nâng cao
                cleaned = advancedUrlNormalization(cleaned);
                
                // Áp dụng các correction cơ bản
                cleaned = cleaned.replace(/x\.\s+com/gi, 'x.com');
                cleaned = cleaned.replace(/twitter\.\s+com/gi, 'twitter.com');
                cleaned = cleaned.replace(/facebook\.\s+com/gi, 'facebook.com');
                cleaned = cleaned.replace(/instagram\.\s+com/gi, 'instagram.com');
                cleaned = cleaned.replace(/pixiv\.\s+net/gi, 'pixiv.net');

                // Strip label prefix "Source:", "Via:", "src:", etc.
                cleaned = cleaned.replace(/^[a-zA-Z]{1,12}\s*:\s*/, '');

                // Noise-prefix before "xcom" (no dot): "scxcom" → "x.com"
                cleaned = cleaned.replace(/\b[a-zA-Z]{1,4}xcom\b/gi, 'x.com');

                // Noise-prefix before "x.com" WITH dot: "scx.com/path" → "x.com/path"
                cleaned = cleaned.replace(/\b([a-zA-Z]{1,3})(x\.(?:com|net|org|io))(\/[^\s]*)?/gi,
                    (match, noise, tld, path) => {
                        const word = (noise + 'x').toLowerCase();
                        const legit = new Set(['fox','box','vox','nox','wax','tax','lax','max','pax','sax','hex','dex','rex','sex','tex','mix','six','fix','nix','pix']);
                        if (legit.has(word)) return match;
                        return 'x.' + tld.split('.')[1] + (path || '');
                    }
                );

                // Strip trailing #fragment from X/Twitter and Pixiv URLs
                cleaned = cleaned.replace(/((?:https?:\/\/)?(?:x\.com|twitter\.com|pixiv\.net)[^\s#]*)(#[^\s]*)/gi, '$1');
                
                cleaned = cleaned.replace(/x\s*\(\.\)\s*com/gi, 'x.com');
                cleaned = cleaned.replace(/x\s*\(\)\s*com/gi, 'x.com');
                cleaned = cleaned.replace(/x\s*\[\.\]\s*com/gi, 'x.com');
                cleaned = cleaned.replace(/x\s*\[\]\s*com/gi, 'x.com');
                cleaned = cleaned.replace(/x\s*\{\.\}\s*com/gi, 'x.com');
                cleaned = cleaned.replace(/x\s*\{\}\s*com/gi, 'x.com');
                
                cleaned = cleaned.replace(/twitter\s*\(\.\)\s*com/gi, 'twitter.com');
                cleaned = cleaned.replace(/pixiv\s*\(\.\)\s*net/gi, 'pixiv.net');
                cleaned = cleaned.replace(/facebook\s*\(\.\)\s*com/gi, 'facebook.com');
                cleaned = cleaned.replace(/instagram\s*\(\.\)\s*com/gi, 'instagram.com');
                
                // Loại bỏ các ký tự pipe
                cleaned = cleaned.replace(/\|/g, '.');
                
                if (cleaned !== selection) {
                    e.preventDefault();
                    e.clipboardData.setData('text/plain', cleaned);
                }
            }
        } catch (err) {
            console.error('Error cleaning copied URL:', err);
        }
    });
})();