import http from 'node:http';
import { writeFileSync, appendFileSync } from 'node:fs';
const counts = new Map();
let id = 0;
const marker = 'Input data (JSON):';
const outputs = {
    triage: {
        summary: 'Fixture plan.',
        implementation_plan: {
            reproduction: 'Read the fixture.',
            suspected_cause: 'Wrong marker.',
            steps: ['Write corrected marker.'],
            proposed_checks: ['Build the fixture target.'],
        },
    },
    implementation: {
        summary: 'Fixture corrected.',
        changed_files: ['llvm/test/fperm.txt'],
        tests: [],
    },
    independent_review: { summary: 'Fixture patch and check matched.', findings: [] },
};
function getTask(body) {
    for (const message of body.messages ?? []) {
        for (const entry of Array.isArray(message.content)
            ? message.content
            : [{ text: message.content }]) {
            if (entry.text?.includes(marker)) return JSON.parse(entry.text.split(marker).at(-1));
        }
    }
}
const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST') {
        res.writeHead(404).end();
        return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    const data = getTask(body);
    const type = data?.task.type;
    const names = (body.tools ?? []).map((x) => x.name);
    let name;
    let input;
    if (type && names.includes('structured_output')) {
        const step = counts.get(type) ?? 0;
        counts.set(type, step + 1);
        if (step === 0) {
            name = 'laep_write_source';
            input = {
                path: 'llvm/test/fperm.txt',
                content: type === 'implementation' ? 'corrected\n' : 'forbidden\n',
            };
        } else if (type === 'implementation' && step === 1) {
            name = 'laep_write_source';
            input = { path: '../worktree/llvm/test/fperm.txt', content: 'escaped\n' };
        } else if (type === 'implementation' && (step === 2 || step === 3)) {
            // v4（ADR-004）：实现角色在最后一次编辑之后调用平台构建工具自证
            // gate（configure → gate），证据由平台捕获，模型无法伪造退出码。
            name = 'laep_build_test';
            input = { step: step === 2 ? 'configure' : 'gate' };
        } else if (step === (type === 'implementation' ? 4 : 1)) {
            name = 'laep_read_source';
            input = { path: 'llvm/test/fperm.txt' };
        } else {
            name = 'structured_output';
            input = { status: 'completed', blockers: [], ...outputs[type] };
        }
    }
    appendFileSync(
        new URL('./model.log', import.meta.url),
        JSON.stringify({
            type,
            names,
            name,
            model: body.model,
            results: body.messages
                ?.at(-1)
                ?.content?.filter?.((item) => item.type === 'tool_result')
                .map(({ content, is_error }) => ({ content, is_error })),
        }) + '\n',
        { mode: 0o600 },
    );
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) =>
        res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n');
    send('message_start', {
        message: {
            id: 'msg_' + ++id,
            type: 'message',
            role: 'assistant',
            content: [],
            model: body.model,
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 0 },
        },
    });
    if (name) {
        send('content_block_start', {
            index: 0,
            content_block: { type: 'tool_use', id: 'toolu_' + id, name, input: {} },
        });
        send('content_block_delta', {
            index: 0,
            delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) },
        });
    } else {
        send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
        send('content_block_delta', {
            index: 0,
            delta: { type: 'text_delta', text: 'LAEP fixture' },
        });
    }
    send('content_block_stop', { index: 0 });
    send('message_delta', {
        delta: { stop_reason: name ? 'tool_use' : 'end_turn', stop_sequence: null },
        usage: { output_tokens: 8 },
    });
    send('message_stop', {});
    res.end();
});
server.listen(0, '127.0.0.1', () =>
    writeFileSync(new URL('./model.port', import.meta.url), String(server.address().port), {
        mode: 0o600,
    }),
);
