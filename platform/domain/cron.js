function cronParts(expr) {
    const fields = String(expr ?? '')
        .trim()
        .split(/\s+/);
    if (fields.length !== 5) throw new Error('Cron 必须是 5 段：分 时 日 月 周');
    const ranges = [
        [0, 59],
        [0, 23],
        [1, 31],
        [1, 12],
        [0, 7],
    ];
    return fields.map((field, i) => {
        const values = new Set();
        for (const token of field.split(',')) {
            const [base, stepText] = token.split('/');
            const step = stepText === undefined ? 1 : Number(stepText);
            if (!Number.isInteger(step) || step < 1) throw new Error(`Cron 步长无效：${token}`);
            let start = ranges[i][0],
                end = ranges[i][1];
            if (base !== '*') {
                const m = base.match(/^(\d+)(?:-(\d+))?$/);
                if (!m) throw new Error(`Cron 字段无效：${token}`);
                start = Number(m[1]);
                end = m[2] === undefined ? start : Number(m[2]);
            }
            if (start < ranges[i][0] || end > ranges[i][1] || start > end)
                throw new Error(`Cron 字段越界：${token}`);
            for (let n = start; n <= end; n += step) values.add(i === 4 && n === 7 ? 0 : n);
        }
        return values;
    });
}
function clockFormatter(timezone) {
    return new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        minute: 'numeric',
        hour: 'numeric',
        day: 'numeric',
        month: 'numeric',
        weekday: 'short',
        hourCycle: 'h23',
    });
}
function zonedParts(date, formatter) {
    const parts = formatter.formatToParts(date);
    const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[v.weekday];
    return [Number(v.minute), Number(v.hour), Number(v.day), Number(v.month), dow];
}
export function nextCronAt(expr, timezone = 'UTC', after = new Date()) {
    const sets = cronParts(expr);
    const formatter = clockFormatter(timezone);
    // Cron is minute-granular. Iterating UTC minutes naturally handles DST gaps/repeats.
    const cursor = new Date(Math.floor(after.getTime() / 60000) * 60000 + 60000);
    for (let i = 0; i < 527040; i++, cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)) {
        const parts = zonedParts(cursor, formatter);
        const dayMatch = sets[2].has(parts[2]),
            weekMatch = sets[4].has(parts[4]);
        const dayOrWeek =
            sets[2].size === 31 || sets[4].size === 7
                ? dayMatch && weekMatch
                : dayMatch || weekMatch;
        if (sets[0].has(parts[0]) && sets[1].has(parts[1]) && dayOrWeek && sets[3].has(parts[3]))
            return cursor.toISOString();
    }
    throw new Error('未来一年内找不到 Cron 执行时间');
}
