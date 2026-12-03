async function request(path, init) {
    const token = localStorage.getItem('laep-api-token');
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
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
