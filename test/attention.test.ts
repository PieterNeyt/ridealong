import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Agents } from '../src/core/agents.ts';
import { Attention } from '../src/core/attention.ts';

function agents(states: Record<string, string>): Agents {
    return { all: Object.entries(states).map(([id, state]) => ({ id, herdr: { state } })) } as unknown as Agents;
}

test('alerts once when an agent finishes or needs the user, and not for what it finds at the start', () => {
    const attention = new Attention();
    assert.equal(attention.update(agents({ t1: 'done', t2: 'working' })), undefined);
    assert.equal(attention.update(agents({ t1: 'done', t2: 'done' })), 'done');
    assert.equal(attention.update(agents({ t1: 'done', t2: 'done' })), undefined);
    assert.equal(attention.update(agents({ t1: 'blocked', t2: 'done' })), 'blocked');
});
