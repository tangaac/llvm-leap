export function validateOutput(schema, value) {
    if (schema.enum) return schema.enum.includes(value);
    switch (schema.type) {
        case 'object':
            return (
                value !== null &&
                typeof value === 'object' &&
                !Array.isArray(value) &&
                schema.required.every((key) => Object.hasOwn(value, key)) &&
                Object.entries(value).every(
                    ([key, entry]) =>
                        Object.hasOwn(schema.properties, key) &&
                        validateOutput(schema.properties[key], entry),
                )
            );
        case 'array':
            return (
                Array.isArray(value) && value.every((entry) => validateOutput(schema.items, entry))
            );
        case 'string':
            return typeof value === 'string';
        case 'integer':
            return Number.isInteger(value);
        default:
            return false;
    }
}

export function validPlan(schema, plan) {
    return (
        validateOutput(schema, plan) &&
        Boolean(plan.reproduction.trim() && plan.suspected_cause.trim()) &&
        [plan.steps, plan.proposed_checks].every(
            (entries) => entries.length > 0 && entries.every((entry) => entry.trim()),
        )
    );
}

export function renderPrompt(release, role, task, item, context, redact) {
    const files = ['shared.md', ...role.prompt];
    const data = {
        issue: {
            title: item.title,
            description: item.description,
            kind: item.kind,
            priority: item.priority,
        },
        task: { type: task.task_type, acceptance_criteria: task.acceptance_criteria },
        workspace: context.workspacePath ? 'isolated attempt checkout' : 'unavailable',
        artifacts: Object.fromEntries(role.inputs.map((key) => [key, context.artifacts[key]])),
    };
    return {
        prompt: [
            ...files.map((file) => release.assets[file].trim()),
            'Input data (JSON):',
            JSON.stringify(redact(data), null, 2),
        ].join('\n\n'),
        promptSource: {
            path: `platform/packs/llvm/releases/${release.manifest.id}/`,
            version: release.digest,
            files,
        },
    };
}
