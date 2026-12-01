export function createLaepHostApi({ documentRef = document, fetchImpl = fetch } = {}) {
    function directoryBase() {
        const url = new URL(documentRef.baseURI || 'http://dsh.internal/', 'http://dsh.internal/');
        url.search = '';
        url.hash = '';
        if (!url.pathname.endsWith('/')) url.pathname += '/';
        return url;
    }

    async function api(path, opts = {}) {
        const res = await fetchImpl(new URL('laep/api/' + path, directoryBase()), {
            method: opts.method || (opts.body ? 'POST' : 'GET'),
            signal: opts.signal,
            headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
            body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
        let payload;
        try {
            payload = await res.json();
        } catch {
            payload = { error: `HTTP ${res.status}` };
        }
        if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
        return payload;
    }

    return { directoryBase, api };
}
