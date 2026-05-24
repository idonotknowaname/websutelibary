/* tracker — runs on every page */
(function() {
    'use strict';

    // ════════════════════════════════════════════════════
    // ☁️  CLOUD CONFIG  — paste your Firebase URL below
    //    (see setup instructions in omar.html admin page)
    // ════════════════════════════════════════════════════
    const CLOUD_URL = ''; // e.g. 'https://betssy-tracker-default-rtdb.firebaseio.com'
    // ════════════════════════════════════════════════════

    const STORAGE = 'omar_tracker_v1';
    const VISITOR = 'omar_visitor_id';
    const SESSION = 'omar_session_id';
    const SHORTCUT = 'omarsigma';
    const PASSWORD = 'progamer12';

    // ── cloud helpers ──
    function cloudPushEvent(ev) {
        if (!CLOUD_URL) return;
        fetch(`${CLOUD_URL}/events.json`, {
            method: 'POST',
            body: JSON.stringify(ev)
        }).catch(() => {});
    }
    function cloudPutSession(s) {
        if (!CLOUD_URL || !s) return;
        fetch(`${CLOUD_URL}/sessions/${s.id}.json`, {
            method: 'PUT',
            body: JSON.stringify(s)
        }).catch(() => {});
    }
    function cloudPutVisitor(v) {
        if (!CLOUD_URL || !v) return;
        fetch(`${CLOUD_URL}/visitors/${v.id}.json`, {
            method: 'PUT',
            body: JSON.stringify(v)
        }).catch(() => {});
    }

    // ── identify visitor & session ──
    let visitorId = localStorage.getItem(VISITOR);
    if (!visitorId) {
        visitorId = 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
        localStorage.setItem(VISITOR, visitorId);
    }

    let sessionId = sessionStorage.getItem(SESSION);
    let sessionStart;
    if (!sessionId) {
        sessionId = 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
        sessionStart = Date.now();
        sessionStorage.setItem(SESSION, sessionId);
        sessionStorage.setItem('omar_session_start', sessionStart.toString());
    } else {
        sessionStart = parseInt(sessionStorage.getItem('omar_session_start')) || Date.now();
    }

    // ── data load/save ──
    function getData() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE)) || { events: [], sessions: {}, visitors: {} };
        } catch (e) {
            return { events: [], sessions: {}, visitors: {} };
        }
    }
    function saveData(d) {
        try { localStorage.setItem(STORAGE, JSON.stringify(d)); } catch (e) {}
    }

    // ── log an event ──
    function log(type, details) {
        const d = getData();
        const ev = {
            t: Date.now(),
            type,
            page: window.location.pathname.replace(/^\//, '') || 'index.html',
            session: sessionId,
            visitor: visitorId,
            details: details || {}
        };
        d.events.push(ev);
        if (d.events.length > 1000) d.events = d.events.slice(-1000);

        // sessions index
        if (!d.sessions[sessionId]) {
            d.sessions[sessionId] = {
                id: sessionId,
                visitor: visitorId,
                start: sessionStart,
                ua: navigator.userAgent.slice(0, 140),
                lang: navigator.language || '',
                screen: `${screen.width}x${screen.height}`,
                pages: {},
                pagesOrder: []
            };
        }
        const s = d.sessions[sessionId];
        s.lastActivity = Date.now();
        if (type === 'page_visit') {
            s.pages[ev.page] = (s.pages[ev.page] || 0) + 1;
            if (s.pagesOrder[s.pagesOrder.length - 1] !== ev.page) s.pagesOrder.push(ev.page);
        }

        // visitors index
        if (!d.visitors[visitorId]) {
            d.visitors[visitorId] = {
                id: visitorId,
                firstSeen: Date.now(),
                sessions: 0
            };
        }
        d.visitors[visitorId].lastSeen = Date.now();
        if (type === 'page_visit' && s.pagesOrder.length === 1) {
            d.visitors[visitorId].sessions = (d.visitors[visitorId].sessions || 0) + 1;
        }

        saveData(d);

        // ── mirror to cloud ──
        cloudPushEvent(ev);
        cloudPutSession(s);
        cloudPutVisitor(d.visitors[visitorId]);
    }

    // ── log page visit ──
    const visitStart = Date.now();
    log('page_visit', { referrer: document.referrer || 'direct' });

    // ── time on page ──
    let timeLogged = false;
    function logTime() {
        if (timeLogged) return;
        timeLogged = true;
        log('page_time', { duration_ms: Date.now() - visitStart });
    }
    window.addEventListener('beforeunload', logTime);
    window.addEventListener('pagehide', logTime);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) logTime();
    });

    // ── event delegation for known clicks ──
    document.addEventListener('click', e => {
        const path = window.location.pathname;

        // envelopes on openwhen.html
        const env = e.target.closest('.envelope');
        if (env && !env.dataset.tracked) {
            env.dataset.tracked = '1';
            const label = env.querySelector('.env-label')?.textContent || '?';
            log('letter_opened', { which: label });
        }

        // drafts on drafts.html
        const draft = e.target.closest('.draft');
        if (draft) {
            const time = draft.querySelector('.draft-time')?.textContent || '?';
            log('draft_read', { time });
        }

        // pins on map.html
        const pin = e.target.closest('.pin');
        if (pin) {
            const label = pin.querySelector('.pin-label')?.textContent || '?';
            log('map_pin', { place: label });
        }

        // songs on songs.html
        const trackEl = e.target.closest('.track');
        if (trackEl) {
            const title = trackEl.querySelector('.track-title')?.textContent || '?';
            log('song_played', { song: title });
        }

        // explore cards on index.html
        const ex = e.target.closest('.ex-card');
        if (ex) {
            const name = ex.querySelector('.ex-name')?.textContent || '?';
            log('explore_card', { name });
        }

        // jar pulls
        if (e.target.closest('#jar')) log('jar_pulled', {});

        // coin flips
        if (e.target.closest('#coin') || e.target.closest('#flipBtn')) log('coin_flipped', {});

        // candle toggle
        if (path.includes('candle') && e.target.closest('.scene')) log('candle_toggled', {});

        // secret heart clicks
        if (e.target.closest('#secretHeart')) log('secret_heart_click', {});

        // secret envelope opened
        if (path.includes('secret') && e.target.closest('#envelope')) log('secret_letter_read', {});

        // moon page next button
        if (path.includes('moon') && e.target.closest('#btn-next')) log('moon_to_firsttext', {});

        // flower bloom hover (things.html) - too noisy, skip
    });

    // ── sigma shortcut ──
    let buf = '';
    document.addEventListener('keydown', e => {
        if (e.target.matches('input, textarea')) return;
        if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
            buf = (buf + e.key.toLowerCase()).slice(-SHORTCUT.length);
            if (buf === SHORTCUT) {
                buf = '';
                openAdminGate();
            }
        }
    });

    function openAdminGate() {
        // build the password gate
        const gate = document.createElement('div');
        gate.style.cssText = `
            position:fixed;inset:0;background:#000d;z-index:99999;
            display:flex;align-items:center;justify-content:center;
            backdrop-filter:blur(10px);font-family:monospace;color:#0f0;`;
        gate.innerHTML = `
            <div style="background:#0a0a0a;padding:36px;border:1px solid #0f0;border-radius:6px;text-align:center;box-shadow:0 0 50px rgba(0,255,0,0.3);">
                <div style="font-size:0.8rem;letter-spacing:4px;margin-bottom:8px;color:#0a8;">> ROOT ACCESS</div>
                <div style="font-size:1.4rem;margin-bottom:18px;">enter password</div>
                <input type="password" id="omarPwd" autofocus
                    style="background:#000;border:1px solid #0a8;color:#0f0;padding:10px 14px;border-radius:4px;font-family:monospace;font-size:1rem;outline:none;width:240px;letter-spacing:3px;text-align:center;"
                    placeholder="...."/>
                <div style="margin-top:12px;font-size:0.7rem;color:#055;" id="omarPwdMsg"></div>
                <div style="margin-top:14px;font-size:0.7rem;color:#444;">esc to cancel</div>
            </div>
        `;
        document.body.appendChild(gate);
        const input = gate.querySelector('#omarPwd');
        const msg = gate.querySelector('#omarPwdMsg');
        input.focus();

        function attempt() {
            if (input.value === PASSWORD) {
                sessionStorage.setItem('omar_admin_ok', '1');
                window.location.href = 'omar.html';
            } else {
                msg.textContent = '> ACCESS DENIED';
                msg.style.color = '#f44';
                input.value = '';
                input.focus();
                gate.querySelector('div > div:first-child').style.animation = 'none';
            }
        }

        input.addEventListener('keydown', ev => {
            if (ev.key === 'Enter') { ev.preventDefault(); attempt(); }
            if (ev.key === 'Escape') gate.remove();
        });
    }

    // expose for omar.html
    window.OmarTracker = { getData, saveData, log, sessionId, visitorId, CLOUD_URL };
})();
