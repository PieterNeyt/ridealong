import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StepQueue, textsOf } from '../src/core/stepQueue.ts';

function change(before: string, after: string, filePath = 'a.txt') {
    return { kind: 'change' as const, agentId: 't1', cwd: 'work', mode: 'auto', filePath, before, after };
}

test('unseen edits in the same file become one step', () => {
    const queue = new StepQueue();
    queue.add(change('1', '2'));
    queue.add(change('2', '3'));
    assert.equal(queue.size, 1);
    assert.deepEqual(textsOf(queue.at(0)!), { before: '1', after: '3' });
});

test('a step that was already shown never changes', () => {
    const queue = new StepQueue();
    queue.add(change('1', '2'));
    queue.next();
    queue.add(change('2', '3'));
    assert.deepEqual(textsOf(queue.at(0)!), { before: '1', after: '2' });
    assert.equal(queue.unseen, 1);
});

test('edits are not joined when the file changed in between', () => {
    const queue = new StepQueue();
    queue.add(change('1', '2'));
    queue.add(change('other', '3'));
    assert.equal(queue.size, 2);
});

test('going back does not make seen steps new again', () => {
    const queue = new StepQueue();
    queue.add(change('1', '2'));
    queue.add(change('x', 'y', 'b.txt'));
    queue.next();
    queue.next();
    queue.previous();
    assert.equal(queue.currentIndex, 0);
    assert.equal(queue.unseen, 0);
});
