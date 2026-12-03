function authHeaders() {
    const token = localStorage.getItem('laep-api-token');
    return token ? { Authorization: 'Bearer ' + token } : {};
}

export async function downloadPatch(id, signal) {
    const response = await fetch('/api/patchsets/' + encodeURIComponent(id) + '/download', {
        headers: authHeaders(),
        signal,
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const blob = await response.blob();
    if (signal.aborted) return;
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = id + '.patch';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
}

async function request(path, init) {
    const headers = authHeaders();
    const response = await fetch('/api/' + path, { ...init, headers: { ...headers, ...init.headers } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
    return payload;
}

export const readApi = (path, signal) => request(path, { signal });
export const postApi = (path, body) => request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

export function sessionPath(id) {
    return 'sessions/by-id/' + encodeURIComponent(id);
}
