/*
 * RedPen Comms — "Book a Session" booking modal
 * ------------------------------------------------
 * - Injects a 3-step booking form (service -> details -> contact) into every page.
 * - Opens from any element with [data-book] (optionally data-book="<service-id>" to preselect),
 *   from the floating "Book a Session" button, or from a #book link in the URL.
 * - Submissions are emailed for free via FormSubmit (https://formsubmit.co) to BOOKING_EMAIL.
 *   NOTE: the very first submission triggers an activation email from FormSubmit to that inbox —
 *   click "Activate Form" in it once, and every booking after that lands in the inbox.
 */
(function () {
    'use strict';

    const BOOKING_EMAIL = 'workwithredpen@gmail.com';

    // Web3Forms (fast & free). Get a key at https://web3forms.com using BOOKING_EMAIL, then paste it here.
    // While this is empty, the form falls back to FormSubmit (slower).
    const WEB3FORMS_KEY = '889c3d39-57ad-4ecc-96b3-6eb366a75a00';

    const PROVIDER = WEB3FORMS_KEY ? 'web3forms' : 'formsubmit';
    const ENDPOINT = PROVIDER === 'web3forms'
        ? 'https://api.web3forms.com/submit'
        : 'https://formsubmit.co/ajax/' + BOOKING_EMAIL;
    const TIMEOUT_MS = 20000;   // give up after 20s
    const SLOW_HINT_MS = 6000;  // show "still sending…" after 6s

    const SERVICES = [
        { id: 'corporate-shots', page: 'corporate-shots', label: 'Corporate Headshots', hint: 'Profiles, teams, LinkedIn', icon: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>' },
        { id: 'event-shoots', page: 'event-shoots', label: 'Event Photography', hint: 'Launches, conferences, parties', icon: '<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="4"/>' },
        { id: 'graduation', page: 'graduation', label: 'Graduation Photography', hint: 'Solo, family, group', icon: '<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/><path d="M22 9v6"/>' },
        { id: 'product-shoot', page: 'product-shoot', label: 'Lifestyle & Product', hint: 'Products, food, brand lifestyle', icon: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>' },
        { id: 'ngo-photography', page: 'ngo-photography', label: 'Documentary / NGO', hint: 'Field stories, impact reports', icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>' },
        { id: 'brand-design', page: 'brand-design', label: 'Brand Design', hint: 'Logos, identity, collateral', icon: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>' },
        { id: 'web-development', page: 'web-development', label: 'Web Development', hint: 'Websites & landing pages', icon: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8"/><path d="m9 9-2 2 2 2"/><path d="m15 9 2 2-2 2"/>' },
        { id: 'event-marketing', page: 'event-marketing', label: 'Event Marketing', hint: 'Promo, coverage, buzz', icon: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1Z"/><path d="M16 9a3 3 0 0 1 0 6"/><path d="M19 6a7 7 0 0 1 0 12"/>' },
    ];

    const BUDGETS = ['Under GH₵1,000', 'GH₵1,000 – 3,000', 'GH₵3,000 – 7,000', 'GH₵7,000+', 'Not sure yet'];
    const DURATIONS = ['1–2 hours', 'Half day', 'Full day', 'Multiple days'];

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const svg = (paths, cls) => `<svg class="${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
    const today = () => new Date().toISOString().split('T')[0];

    function chipGroup(name, options) {
        return options.map((o) => `
            <label class="bk-chip">
                <input type="radio" name="${name}" value="${esc(o)}">
                <span>${esc(o)}</span>
            </label>`).join('');
    }

    function buildModal() {
        const wrap = document.createElement('div');
        wrap.id = 'bk-modal';
        wrap.className = 'bk-modal';
        wrap.setAttribute('aria-hidden', 'true');
        wrap.setAttribute('data-lenis-prevent', ''); // let the form scroll natively instead of Lenis hijacking the wheel
        wrap.innerHTML = `
        <div class="bk-backdrop" data-bk-close></div>
        <div class="bk-dialog" role="dialog" aria-modal="true" aria-labelledby="bk-title">
            <aside class="bk-side">
                <div class="bk-side-img"></div>
                <div class="bk-side-content">
                    <p class="bk-eyebrow">RedPen Comms</p>
                    <h2 class="bk-side-title">Let's create something unforgettable.</h2>
                    <ul class="bk-steps-list">
                        <li data-step-label="1"><span>01</span> Pick a service</li>
                        <li data-step-label="2"><span>02</span> Tell us about the shoot</li>
                        <li data-step-label="3"><span>03</span> How to reach you</li>
                    </ul>
                    <p class="bk-side-note">Our team will reach out to you.</p>
                </div>
            </aside>

            <div class="bk-main">
                <button type="button" class="bk-close" data-bk-close aria-label="Close booking form">
                    ${svg('<path d="M6 6l12 12M18 6 6 18"/>', 'bk-ico')}
                </button>

                <div class="bk-progress" aria-hidden="true"><div class="bk-progress-bar"></div></div>

                <form class="bk-form" novalidate>
                    <!-- Honeypot (spam trap) -->
                    <input type="text" name="_honey" class="bk-honey" tabindex="-1" autocomplete="off">

                    <!-- STEP 1 -->
                    <section class="bk-step" data-step="1">
                        <p class="bk-kicker">Step 1 of 3</p>
                        <h3 id="bk-title" class="bk-title">What can we do for you?</h3>
                        <p class="bk-sub">Choose one or more services.</p>
                        <div class="bk-services">
                            ${SERVICES.map((s) => `
                            <label class="bk-service">
                                <input type="checkbox" name="services" value="${esc(s.label)}" data-id="${s.id}">
                                <span class="bk-service-card">
                                    <span class="bk-service-icon">${svg(s.icon, 'bk-ico')}</span>
                                    <span class="bk-service-text">
                                        <strong>${esc(s.label)}</strong>
                                        <small>${esc(s.hint)}</small>
                                    </span>
                                    <span class="bk-check">${svg('<path d="m5 12 5 5L20 7"/>', 'bk-ico')}</span>
                                </span>
                            </label>`).join('')}
                        </div>
                        <p class="bk-error" data-error="services"></p>
                    </section>

                    <!-- STEP 2 -->
                    <section class="bk-step" data-step="2" hidden>
                        <p class="bk-kicker">Step 2 of 3</p>
                        <h3 class="bk-title">Tell us about the shoot</h3>
                        <p class="bk-sub">All fields are required — rough details are fine, we'll fine-tune together.</p>

                        <div class="bk-grid">
                            <div class="bk-field">
                                <label for="bk-date">Preferred date *</label>
                                <input id="bk-date" type="date" name="preferred_date" min="${today()}" required>
                                <p class="bk-error" data-error="preferred_date"></p>
                            </div>
                            <div class="bk-field">
                                <label for="bk-location">Location *</label>
                                <input id="bk-location" type="text" name="location" placeholder="e.g. Accra, East Legon" required>
                                <p class="bk-error" data-error="location"></p>
                            </div>
                            <div class="bk-field">
                                <label for="bk-people">People to photograph / guests *</label>
                                <input id="bk-people" type="number" min="1" name="people" placeholder="e.g. 12" required>
                                <p class="bk-error" data-error="people"></p>
                            </div>
                            <div class="bk-field">
                                <label for="bk-org">Company / Organisation *</label>
                                <input id="bk-org" type="text" name="organisation" placeholder="Company name, or 'Personal'" required>
                                <p class="bk-error" data-error="organisation"></p>
                            </div>
                        </div>

                        <fieldset class="bk-field">
                            <legend>How long do you need us? *</legend>
                            <div class="bk-chips">${chipGroup('duration', DURATIONS)}</div>
                            <p class="bk-error" data-error="duration"></p>
                        </fieldset>

                        <fieldset class="bk-field">
                            <legend>Budget range *</legend>
                            <div class="bk-chips">${chipGroup('budget', BUDGETS)}</div>
                            <p class="bk-error" data-error="budget"></p>
                        </fieldset>

                        <div class="bk-field">
                            <label for="bk-message">Tell us your vision *</label>
                            <textarea id="bk-message" name="message" rows="3" placeholder="The occasion, the mood, the shots you're dreaming of…" required></textarea>
                            <p class="bk-error" data-error="message"></p>
                        </div>
                    </section>

                    <!-- STEP 3 -->
                    <section class="bk-step" data-step="3" hidden>
                        <p class="bk-kicker">Step 3 of 3</p>
                        <h3 class="bk-title">Where do we send the good news?</h3>
                        <p class="bk-sub">We'll get back to you with availability and a quote.</p>

                        <div class="bk-grid">
                            <div class="bk-field bk-span-2">
                                <label for="bk-name">Full name *</label>
                                <input id="bk-name" type="text" name="name" autocomplete="name" placeholder="Your name" required>
                                <p class="bk-error" data-error="name"></p>
                            </div>
                            <div class="bk-field">
                                <label for="bk-email">Email *</label>
                                <input id="bk-email" type="email" name="email" autocomplete="email" placeholder="you@example.com" required>
                                <p class="bk-error" data-error="email"></p>
                            </div>
                            <div class="bk-field">
                                <label for="bk-phone">Phone / WhatsApp *</label>
                                <input id="bk-phone" type="tel" name="phone" autocomplete="tel" placeholder="+233 …" required>
                                <p class="bk-error" data-error="phone"></p>
                            </div>
                        </div>

                        <fieldset class="bk-field">
                            <legend>Best way to reach you *</legend>
                            <div class="bk-chips">${chipGroup('contact_method', ['WhatsApp', 'Phone call', 'Email'])}</div>
                            <p class="bk-error" data-error="contact_method"></p>
                        </fieldset>

                        <fieldset class="bk-field">
                            <legend>How did you hear about us? *</legend>
                            <div class="bk-chips">${chipGroup('heard_from', ['Instagram', 'Facebook', 'Referral', 'Google', 'Other'])}</div>
                            <p class="bk-error" data-error="heard_from"></p>
                        </fieldset>

                        <p class="bk-error bk-submit-error" data-error="submit"></p>
                    </section>

                    <!-- SUCCESS -->
                    <section class="bk-step bk-success" data-step="done" hidden>
                        <div class="bk-success-badge">${svg('<path d="m5 12 5 5L20 7"/>', 'bk-ico')}</div>
                        <h3 class="bk-title">Booking request sent!</h3>
                        <p class="bk-sub bk-success-msg">Thank you. Our team will reach out to you.</p>
                        <button type="button" class="bk-btn bk-btn-primary" data-bk-close>Done</button>
                    </section>

                    <div class="bk-nav">
                        <button type="button" class="bk-btn bk-btn-ghost" data-bk-back>Back</button>
                        <button type="button" class="bk-btn bk-btn-primary" data-bk-next>
                            <span class="bk-btn-label">Continue</span>
                            ${svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 'bk-ico bk-arrow')}
                            <span class="bk-spinner" aria-hidden="true"></span>
                        </button>
                    </div>
                </form>
            </div>
        </div>`;
        document.body.appendChild(wrap);
        return wrap;
    }

    function buildFab() {
        const fab = document.createElement('button');
        fab.type = 'button';
        fab.className = 'bk-fab';
        fab.setAttribute('data-book', '');
        fab.innerHTML = `${svg('<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="4"/>', 'bk-ico')}<span>Book a Session</span>`;
        document.body.appendChild(fab);
    }

    function init() {
        if (document.getElementById('bk-modal')) return;
        const modal = buildModal();
        if (!document.body.hasAttribute('data-no-book-fab')) buildFab();

        const form = modal.querySelector('.bk-form');
        const steps = [...modal.querySelectorAll('.bk-step')];
        const bar = modal.querySelector('.bk-progress-bar');
        const backBtn = modal.querySelector('[data-bk-back]');
        const nextBtn = modal.querySelector('[data-bk-next]');
        const nextLabel = nextBtn.querySelector('.bk-btn-label');
        const navRow = modal.querySelector('.bk-nav');
        let step = 1;
        let lastFocus = null;

        const setError = (key, msg) => {
            const el = form.querySelector(`[data-error="${key}"]`);
            if (el) el.textContent = msg || '';
            const input = form.querySelector(`[name="${key}"]`);
            if (!input) return;
            if (input.type === 'radio') {
                const group = input.closest('fieldset');
                if (group) group.classList.toggle('bk-invalid-group', !!msg);
            } else if (input.type !== 'checkbox') {
                input.classList.toggle('bk-invalid', !!msg);
            }
        };

        // Friendly messages for every required question
        const REQUIRED = {
            2: {
                preferred_date: 'Please choose a preferred date.',
                location: 'Please tell us the location.',
                people: 'Please enter the number of people or guests.',
                organisation: "Please enter your company name, or 'Personal'.",
                duration: 'Please choose how long you need us.',
                budget: 'Please choose a budget range.',
                message: 'Please tell us a little about your vision.',
            },
            3: {
                contact_method: 'Please choose the best way to reach you.',
                heard_from: 'Please tell us how you heard about us.',
            },
        };

        const fieldValue = (name) => {
            const el = form.elements.namedItem(name);
            if (!el) return '';
            if (el instanceof RadioNodeList || el.type === 'radio') {
                const checked = form.querySelector(`input[name="${name}"]:checked`);
                return checked ? checked.value : '';
            }
            return el.value.trim();
        };

        function focusFirstError() {
            const first = form.querySelector('.bk-step:not([hidden]) .bk-invalid, .bk-step:not([hidden]) .bk-invalid-group');
            if (!first) return;
            first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const target = first.matches('input, textarea') ? first : first.querySelector('input');
            if (target) target.focus({ preventScroll: true });
        }

        function show(n) {
            step = n;
            steps.forEach((s) => (s.hidden = String(s.dataset.step) !== String(n)));
            const done = n === 'done';
            navRow.hidden = done;
            backBtn.style.visibility = n === 1 ? 'hidden' : 'visible';
            nextLabel.textContent = n === 3 ? 'Send Booking Request' : 'Continue';
            bar.style.width = done ? '100%' : `${(n / 3) * 100}%`;
            modal.querySelectorAll('[data-step-label]').forEach((li) => {
                const k = Number(li.dataset.stepLabel);
                li.classList.toggle('is-active', k === n);
                li.classList.toggle('is-done', done || k < n);
            });
            modal.querySelector('.bk-main').scrollTop = 0;
        }

        function validate(n) {
            let ok = true;
            if (n === 1) {
                const any = form.querySelectorAll('input[name="services"]:checked').length > 0;
                setError('services', any ? '' : 'Please pick at least one service.');
                ok = any;
            }
            if (n === 3) {
                const name = fieldValue('name');
                const email = fieldValue('email');
                const phone = fieldValue('phone');
                const nameErr = name.length < 2 ? 'Please tell us your name.' : '';
                const emailErr = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? '' : 'Please enter a valid email.';
                const phoneErr = phone.replace(/[^\d]/g, '').length < 7 ? 'Please enter a valid phone number.' : '';
                setError('name', nameErr);
                setError('email', emailErr);
                setError('phone', phoneErr);
                if (nameErr || emailErr || phoneErr) ok = false;
            }
            Object.entries(REQUIRED[n] || {}).forEach(([name, msg]) => {
                let missing = !fieldValue(name);
                if (name === 'people' && !missing && Number(fieldValue('people')) < 1) missing = true;
                setError(name, missing ? msg : '');
                if (missing) ok = false;
            });
            if (!ok && n !== 1) focusFirstError();
            return ok;
        }

        function collect() {
            const fd = new FormData(form);
            const val = (k) => (fd.get(k) || '').toString().trim();
            const services = fd.getAll('services').join(', ');
            return {
                _subject: `📸 New booking request — ${services} — ${val('name')}`,
                _template: 'table',
                _captcha: 'false',
                _replyto: val('email'),
                _honey: val('_honey'),
                'Name': val('name'),
                'Email': val('email'),
                'Phone / WhatsApp': val('phone'),
                'Preferred contact': val('contact_method') || '—',
                'Services': services,
                'Preferred date': val('preferred_date') || 'Flexible',
                'Location': val('location') || '—',
                'People / guests': val('people') || '—',
                'Organisation': val('organisation') || '—',
                'Duration': val('duration') || '—',
                'Budget': val('budget') || '—',
                'Vision / message': val('message') || '—',
                'Heard about us via': val('heard_from') || '—',
                'Submitted from page': window.location.href,
            };
        }

        // Map our fields onto whichever provider is active.
        function toPayload(data) {
            const fields = Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_')));
            if (PROVIDER === 'web3forms') {
                return {
                    access_key: WEB3FORMS_KEY,
                    subject: data._subject,
                    from_name: 'RedPen Comms Website',
                    replyto: data._replyto,
                    botcheck: data._honey,
                    ...fields,
                };
            }
            return data; // FormSubmit understands the _subject/_template/_replyto keys directly
        }

        function mailtoFallback(data) {
            const body = Object.entries(data)
                .filter(([k]) => !k.startsWith('_'))
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n');
            return `mailto:${BOOKING_EMAIL}?subject=${encodeURIComponent(data._subject)}&body=${encodeURIComponent(body)}`;
        }

        async function submit() {
            const data = collect();
            if (data._honey) { show('done'); return; } // bot
            nextBtn.disabled = true;
            nextBtn.classList.add('is-loading');
            nextLabel.textContent = 'Sending…';
            setError('submit', '');

            const controller = new AbortController();
            const slowTimer = setTimeout(() => { nextLabel.textContent = 'Still sending…'; }, SLOW_HINT_MS);
            const killTimer = setTimeout(() => controller.abort(), TIMEOUT_MS);

            try {
                const res = await fetch(ENDPOINT, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify(toPayload(data)),
                    signal: controller.signal,
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok || json.success === 'false' || json.success === false) {
                    const msg = json.message || `Request failed (${res.status})`;
                    console.error(`[RedPen booking] ${PROVIDER} error:`, res.status, json);
                    throw new Error(msg);
                }
                modal.querySelector('.bk-success-msg').textContent =
                    `Thank you, ${data['Name'].split(' ')[0]}! We've received your request for ${data['Services']}. Our team will reach out to you.`;
                show('done');
                form.reset();
                if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { event_category: 'booking', event_label: data['Services'] });
            } catch (err) {
                const el = form.querySelector('[data-error="submit"]');
                const reason = String((err && err.message) || '');
                const timedOut = err && err.name === 'AbortError';
                const needsActivation = /activat/i.test(reason);
                const offline = err instanceof TypeError; // network / blocked request
                const detail = timedOut
                    ? 'Our booking service is taking too long to respond.'
                    : needsActivation
                        ? 'Our booking inbox is being set up — please use the email link for now.'
                        : offline
                            ? 'Please check your internet connection and try again.'
                            : esc(reason);
                el.innerHTML = `Sorry, we couldn't send your request. ${detail} <a href="${esc(mailtoFallback(data))}">Email it to us instead</a> or call +233 54 857 8655.`;
                console.warn('[RedPen booking] Submission failed:', reason);
            } finally {
                clearTimeout(slowTimer);
                clearTimeout(killTimer);
                nextBtn.disabled = false;
                nextBtn.classList.remove('is-loading');
                nextLabel.textContent = 'Send Booking Request';
            }
        }

        function preselect(id) {
            if (!id) {
                const path = window.location.pathname.split('/').pop().replace('.html', '');
                const match = SERVICES.find((s) => s.page === path);
                id = match && match.id;
            }
            if (!id) return;
            const box = form.querySelector(`input[data-id="${id}"]`);
            if (box) box.checked = true;
        }

        function open(serviceId) {
            lastFocus = document.activeElement;
            show(1);
            preselect(serviceId);
            modal.classList.add('is-open');
            modal.setAttribute('aria-hidden', 'false');
            document.documentElement.classList.add('bk-lock');
            if (window.lenis) window.lenis.stop();
            setTimeout(() => { const f = modal.querySelector('.bk-service input'); if (f) f.focus({ preventScroll: true }); }, 50);
        }

        function close() {
            modal.classList.remove('is-open');
            modal.setAttribute('aria-hidden', 'true');
            document.documentElement.classList.remove('bk-lock');
            if (window.lenis) window.lenis.start();
            if (step === 'done') setTimeout(() => show(1), 300);
            if (lastFocus && lastFocus.focus) lastFocus.focus();
            if (window.location.hash === '#book') history.replaceState(null, '', window.location.pathname + window.location.search);
        }

        // Wiring
        document.addEventListener('click', (e) => {
            const trigger = e.target.closest('[data-book], a[href$="#book"]');
            if (trigger && !modal.contains(trigger)) {
                e.preventDefault();
                open(trigger.getAttribute('data-book') || '');
                return;
            }
            if (e.target.closest('[data-bk-close]')) close();
        });

        nextBtn.addEventListener('click', () => {
            if (!validate(step)) return;
            if (step === 3) submit();
            else show(step + 1);
        });
        backBtn.addEventListener('click', () => { if (step > 1) show(step - 1); });

        form.addEventListener('change', (e) => {
            if (e.target.name === 'services') setError('services', '');
            if (e.target.type === 'radio') setError(e.target.name, '');
            if (e.target.type === 'date' && e.target.value) setError(e.target.name, '');
        });
        form.addEventListener('input', (e) => {
            if (e.target.classList.contains('bk-invalid') && e.target.value.trim()) setError(e.target.name, '');
        });
        form.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); nextBtn.click(); }
        });
        form.addEventListener('submit', (e) => e.preventDefault());

        document.addEventListener('keydown', (e) => {
            if (!modal.classList.contains('is-open')) return;
            if (e.key === 'Escape') close();
            if (e.key === 'Tab') {
                const f = [...modal.querySelectorAll('button, input, textarea, select, a[href]')]
                    .filter((el) => !el.disabled && el.offsetParent !== null && !el.classList.contains('bk-honey'));
                if (!f.length) return;
                const first = f[0], last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        });

        window.RedPenBooking = { open, close };
        if (window.location.hash === '#book') open();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
