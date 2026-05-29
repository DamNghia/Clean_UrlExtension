document.addEventListener('DOMContentLoaded', function() {
    const cleanedCountElement = document.getElementById('cleanedCount');
    const currentSiteElement = document.getElementById('currentSite');
    const statusElement = document.getElementById('status');
    const statusMessageElement = document.getElementById('statusMessage');
    const resetBtn = document.getElementById('resetBtn');
    const refreshBtn = document.getElementById('refreshBtn');

    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
            const tab = tabs[0];
            const url = new URL(tab.url);
            const hostname = url.hostname;
            
            currentSiteElement.textContent = hostname;
            
            const supportedSites = [
                'facebook.com', 'messenger.com', 'm.me',
                'x.com', 'twitter.com', 'instagram.com', 'pixiv.net',
                'danbooru.donmai.us', 'gelbooru.com', 'safebooru.org',
                'rule34.xxx', 'e621.net', 'e926.net'
            ];
            
            const isSupported = supportedSites.some(site => hostname.includes(site));
            const isYoutube = hostname.includes('youtube.com') || 
                             hostname.includes('youtu.be') || 
                             hostname.includes('youtube-nocookie.com');
            
            if (isYoutube) {
                statusElement.textContent = 'Disabled';
                statusElement.style.color = '#FFA500';
                statusMessageElement.textContent = 'YouTube is excluded from cleaning to preserve functionality';
                statusMessageElement.style.background = 'rgba(255, 165, 0, 0.2)';
            } else if (isSupported) {
                statusElement.textContent = 'Active';
                statusElement.style.color = '#90EE90';
                statusMessageElement.textContent = 'Extension is actively cleaning URLs on this site';
                statusMessageElement.style.background = 'rgba(144, 238, 144, 0.2)';
            } else {
                statusElement.textContent = 'Partial';
                statusElement.style.color = '#FFD700';
                statusMessageElement.textContent = 'Universal tracking parameters will be cleaned';
                statusMessageElement.style.background = 'rgba(255, 215, 0, 0.2)';
            }
        }
    });

    function updateCleanedCount() {
        chrome.runtime.sendMessage({action: 'getCleanedCount'}, function(response) {
            if (response && typeof response.count !== 'undefined') {
                cleanedCountElement.textContent = response.count.toLocaleString();
                
                cleanedCountElement.style.transform = 'scale(1.1)';
                setTimeout(() => {
                    cleanedCountElement.style.transform = 'scale(1)';
                }, 150);
            }
        });
    }

    updateCleanedCount();

    chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
        if (request.action === 'updatePopup') {
            updateCleanedCount();
        }
    });

    resetBtn.addEventListener('click', function() {
        chrome.runtime.sendMessage({action: 'resetCount'}, function(response) {
            if (response && response.success) {
                cleanedCountElement.textContent = '0';
                
                const originalText = resetBtn.textContent;
                resetBtn.textContent = '✓ Reset!';
                resetBtn.style.background = 'rgba(144, 238, 144, 0.3)';
                
                setTimeout(() => {
                    resetBtn.textContent = originalText;
                    resetBtn.style.background = 'rgba(255, 255, 255, 0.2)';
                }, 1000);
            }
        });
    });

    refreshBtn.addEventListener('click', function() {
        chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            if (tabs[0]) {
                chrome.tabs.reload(tabs[0].id);
                window.close();
            }
        });
    });

    const buttons = document.querySelectorAll('.btn');
    buttons.forEach(button => {
        button.style.transition = 'all 0.2s ease';
        
        button.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-1px)';
        });
        
        button.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0)';
        });
    });

    const updateInterval = setInterval(updateCleanedCount, 1000);
    
    window.addEventListener('beforeunload', function() {
        clearInterval(updateInterval);
    });

    const statValues = document.querySelectorAll('.stat-value');
    statValues.forEach(element => {
        element.style.transition = 'transform 0.15s ease';
    });
    
    setTimeout(() => {
        document.body.style.opacity = '1';
        document.body.style.transform = 'translateY(0)';
    }, 50);
});

document.body.style.opacity = '0';
document.body.style.transform = 'translateY(10px)';
document.body.style.transition = 'all 0.3s ease';