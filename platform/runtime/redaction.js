export function redactSessionText(value, { assignments = true } = {}) {
    let text = String(value ?? '');
    for (const [name, secret] of Object.entries(process.env)) {
        if (secret?.length >= 8 && /(?:TOKEN|API_KEY|SECRET|PASSWORD|CREDENTIALS?)$/i.test(name))
            text = text.replaceAll(secret, '[redacted]');
    }
    text = text
        .replace(
            /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?-----END [^-\n]*PRIVATE KEY-----/g,
            '[redacted private key]',
        )
        .replace(/\b(?:gh[pousr]_|github_pat_|glpat-|sk-)[A-Za-z0-9_-]{12,}\b/g, '[redacted]')
        .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [redacted]')
        .replace(/(https?:\/\/[^\s/@:]+:)[^\s/@]+(?=@)/gi, '$1[redacted]');
    if (!assignments) return text;
    return text.replace(
        /((?:["']?)(?:[\w-]*[_-])?(?:token|api[_-]?key|secret|password)["']?\s*[:=]\s*)(?:"([^"\n]+)"|'([^'\n]+)'|([^\s,;{}"']+))/gi,
        (_match, prefix, doubleQuoted, singleQuoted) =>
            prefix + (doubleQuoted ? '"[redacted]"' : singleQuoted ? "'[redacted]'" : '[redacted]'),
    );
}
