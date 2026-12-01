export async function readApi(path, signal) {
    const token = localStorage.getItem('laep-api-token');
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    const response = await fetch('/api/' + path, { headers, signal });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
    return payload;
}

export function sessionPath(id, source, number) {
    const sessionId = encodeURIComponent(id);
    if (source === 'pipeline' && number) {
        return 'sessions/' + encodeURIComponent(number) + '/' + sessionId;
    }
    return 'sessions/by-id/' + sessionId;
}
