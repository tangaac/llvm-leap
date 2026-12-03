import { downloadPatch, readApi } from './api.js';
import { createLocale } from './i18n.js';
import { issueDetail, issues, overview, patchDetail, patches, runDetail, runs } from './workspace.js';

const operations = (name) => async (context) => (await import('./operations.js'))[name](context);
const pages = {
    overview, issues, runs, patches,
    ...Object.fromEntries(['sessions', 'agents', 'automations', 'observe', 'schedules'].map((name) => [name, operations(name)])),
};
const navigation = document.querySelector('#navigation');
const compactNavigation = document.querySelector('#compact-navigation');
compactNavigation.addEventListener('change', () => { location.hash = compactNavigation.value; });
const main = document.querySelector('#page');
const title = document.querySelector('#page-title');
const feedback = document.querySelector('#feedback');
const language = document.querySelector('#language');
const themeButton = document.querySelector('#theme');
const refresh = document.querySelector('#refresh');
const filters = { query: '', status: '' };
let locale = createLocale(localStorage.getItem('laep-lang'));
let request;
let unmountPage;
let renderedHash;
const scrollPositions = new Map();
history.scrollRestoration = 'manual';

const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(mode, persist = false) {
    document.documentElement.dataset.theme = mode;
    themeButton.textContent = locale.t(mode === 'dark' ? 'themeLight' : 'themeDark');
    if (persist) localStorage.setItem('laep-theme', mode);
}
applyTheme(localStorage.getItem('laep-theme') ?? (themeMedia.matches ? 'dark' : 'light'));
themeMedia.addEventListener('change', (event) => {
    if (!localStorage.getItem('laep-theme'))
        applyTheme(event.matches ? 'dark' : 'light');
});
themeButton.addEventListener('click', () => {
    applyTheme(
        document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark',
        true,
    );
});

function locationState() {
    const [path, query] = location.hash.slice(1).split('?');
    const [name, ...encodedParts] = path.split('/');
    const from = new URLSearchParams(query).get('from');
    const origin = /^(issues|runs(?:\/(waiting_human|running))?|patches|overview|automations)$/.test(from ?? '') ? from : null;
    const page = Object.hasOwn(pages, name) ? name : 'overview';
    const parts = encodedParts.map((part) => {
        try {
            return decodeURIComponent(part);
        } catch {
            return part;
        }
    });
    if (page === 'issues' && parts[0])
        return { page: origin?.split('/')[0] ?? page, parts, heading: 'issueDetail', render: issueDetail, origin };
    if (page === 'runs' && parts[0] && !['waiting_human', 'running'].includes(parts[0]))
        return { page, parts, heading: 'issueDetail', render: runDetail, origin: 'runs' };
    if (page === 'patches' && parts[0])
        return { page, parts, heading: 'issueDetail', render: patchDetail, origin: 'patches' };
    return { page, parts, heading: page, render: pages[page] };
}

function translateChrome({ page, heading }) {
    const { t, lang } = locale;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    const label = lang === 'zh' ? '主导航' : 'Main navigation';
    navigation.setAttribute('aria-label', label);
    compactNavigation.setAttribute('aria-label', label);
    for (const element of document.querySelectorAll('[data-text]')) {
        element.textContent = t(element.dataset.text);
    }
    for (const element of document.querySelectorAll('[data-page]')) {
        if (element.dataset.page === page) element.setAttribute('aria-current', 'page');
        else element.removeAttribute('aria-current');
    }
    if (compactNavigation.dataset.lang !== lang) {
        compactNavigation.dataset.lang = lang;
        compactNavigation.replaceChildren(...[...navigation.querySelectorAll('.nav-group')].map((group) => {
            const choices = document.createElement('optgroup');
            choices.label = group.querySelector('p').textContent;
            for (const link of group.querySelectorAll('[data-page]'))
                choices.append(new Option(link.textContent, link.dataset.page));
            return choices;
        }));
    }
    compactNavigation.value = page;
    title.textContent = t(heading);
    language.textContent = lang === 'zh' ? 'EN' : '中文';
    themeButton.textContent = t(
        document.documentElement.dataset.theme === 'dark' ? 'themeLight' : 'themeDark',
    );
}

function notify(message, error = false) {
    feedback.textContent = message;
    feedback.hidden = !message;
    feedback.classList.toggle('error', error);
}

async function renderPage({ focus = false } = {}) {
    if (renderedHash !== undefined && main.getAttribute('aria-busy') !== 'true') {
        scrollPositions.delete(renderedHash);
        scrollPositions.set(renderedHash, window.scrollY);
        if (scrollPositions.size > 40) scrollPositions.delete(scrollPositions.keys().next().value);
    }
    request?.abort();
    unmountPage?.();
    unmountPage = null;
    const controller = new AbortController();
    request = controller;
    const state = locationState();
    const hash = location.hash || '#overview';
    translateChrome(state);
    if (focus) title.focus();
    notify('');
    main.setAttribute('aria-busy', 'true');
    refresh.disabled = true;
    const loading = document.createElement('p');
    loading.className = 'empty';
    loading.textContent = locale.t('loading');
    main.replaceChildren(loading);
    try {
        const result = await state.render({
            api: (path) => readApi(path, controller.signal),
            locale,
            parts: state.parts,
            origin: state.origin,
            filters,
            notify,
            reload: () => renderPage(),
        });
        if (controller.signal.aborted) return;
        main.innerHTML = typeof result === 'string' ? result : result.html;
        renderedHash = hash;
        window.scrollTo(0, scrollPositions.get(hash) ?? 0);
        if (typeof result !== 'string') unmountPage = result.mount?.(main);
    } catch (error) {
        if (controller.signal.aborted) return;
        main.replaceChildren();
        notify(`${locale.t('unavailable')} · ${error.message}`, true);
    } finally {
        if (request === controller) {
            main.setAttribute('aria-busy', 'false');
            refresh.disabled = false;
        }
    }
}

window.addEventListener('hashchange', () => renderPage({ focus: true }));
refresh.addEventListener('click', () => renderPage());
language.addEventListener('click', () => {
    locale = createLocale(locale.lang === 'zh' ? 'en' : 'zh');
    localStorage.setItem('laep-lang', locale.lang);
    renderPage();
});

const access = document.querySelector('#access-form');
access.addEventListener('submit', (event) => {
    event.preventDefault();
    const token = access.querySelector('#api-token');
    localStorage.setItem('laep-api-token', token.value.trim());
    token.value = '';
    access.closest('details').open = false;
    renderPage();
});

renderPage();

main.addEventListener('change', (event) => {
    if (event.target.matches('select[data-detail-route]')) location.hash = event.target.value;
});

main.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-download-patch]');
    if (!button || !request) return;
    const { signal } = request;
    button.disabled = true;
    try {
        await downloadPatch(button.dataset.downloadPatch, signal);
    } catch (error) {
        if (!signal.aborted) notify(`${locale.t('unavailable')} · ${error.message}`, true);
    } finally {
        button.disabled = false;
    }
});
