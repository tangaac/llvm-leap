import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as policy from './dsh-policy.js';
import { renderPrompt, validateOutput, validPlan } from './output.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const roles = JSON.parse(read('roles.json'));
const schemas = JSON.parse(read('schemas.json'));

export function loadAgentProfiles() {
    return Object.fromEntries(
        Object.entries(roles).map(([taskType, role]) => {
            const files = ['shared.md', ...role.prompt];
            const assets = Object.fromEntries(files.map((file) => [file, read(file)]));
            const schema = schemas[taskType];
            return [
                `llvm.${taskType}`,
                {
                    ...role,
                    task_type: taskType,
                    path: 'platform/packs/llvm/agent-profiles/',
                    assets,
                    schema,
                    digest: createHash('sha256')
                        .update(JSON.stringify({ role, assets, schema }))
                        .digest('hex'),
                    toolGuard: policy,
                    renderPrompt,
                    validateOutput,
                    ...(taskType === 'triage'
                        ? {
                              validateSuccess: (output) =>
                                  validPlan(
                                      schema.properties.implementation_plan,
                                      output?.implementation_plan,
                                  ),
                          }
                        : {}),
                },
            ];
        }),
    );
}
