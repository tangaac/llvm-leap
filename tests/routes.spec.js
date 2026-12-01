// tests/routes.spec.js — workshop model routes (UI v4 workshop page).
// Route strings "provider/model@level" are both the storage format (three
// model_* config keys, workshop group) and the session-archive audit format
// (model_route front-matter). Level vocabulary: DSH thinking levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelRoute } from '../pipeline/agents.js';
import { SCHEMA } from '../pipeline/config.js';

test('route strings parse to provider/model/effort', () => {
    assert.deepEqual(parseModelRoute('kimi/kimi-k2-thinking@high'), {
        provider: 'kimi',
        model: 'kimi-k2-thinking',
        effort: 'high',
    });
    assert.deepEqual(parseModelRoute('deepseek-r1@medium'), {
        model: 'deepseek-r1',
        effort: 'medium',
    });
    assert.deepEqual(parseModelRoute('kimi/kimi-k2'), { provider: 'kimi', model: 'kimi-k2' });
    assert.deepEqual(parseModelRoute('just-a-model'), { model: 'just-a-model' });
    assert.equal(parseModelRoute(''), null);
    assert.equal(parseModelRoute(null), null);
});

test('level-only route inherits model and provider', () => {
    const r = parseModelRoute('@low');
    assert.deepEqual(r, { effort: 'low' });
    assert.ok(
        !('model' in r) && !('provider' in r),
        'no model/provider keys on a level-only route',
    );
});

test('runAgent puts effort into agentOptions (route object passes through)', () => {
    // parseModelRoute output is assigned to request.agentOptions verbatim; assert
    // the shape carries effort so providers can honour it (or ignore it, noted).
    const r = parseModelRoute('kimi/k2@xhigh');
    assert.equal(r.effort, 'xhigh');
    assert.equal(r.provider, 'kimi');
});

test('model_* keys live in the workshop group — config page skips them', () => {
    for (const k of ['model_gate', 'model_worker', 'model_checker']) {
        assert.equal(SCHEMA[k].group, 'workshop');
        assert.notEqual(SCHEMA[k].group, 'advanced');
        assert.notEqual(SCHEMA[k].group, 'connection');
    }
});
