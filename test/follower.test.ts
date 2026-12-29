import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { Agents } from '../src/core/agents.ts';
import { Follower } from '../src/core/follower.ts';

let agents: Agents;
let shown: string[];
let follower: Follower;

beforeEach(() => {
    agents = new Agents();
    shown = [];
    const show = async ({ id, queue }: { id: string; queue: { currentIndex: number } }) => {
        shown.push(`${id}/${queue.currentIndex}`);
    };
    follower = new Follower(agents, { show, refresh: () => {} }, true);
});

async function edit(agentId: string, filePath: string): Promise<void> {
    agents.add({ kind: 'change', agentId, cwd: 'work', mode: 'auto', filePath, before: '1', after: '2' });
    await follower.catchUp();
}

test('while following, only changes of the chosen agent are shown', async () => {
    await edit('t1', 'a');
    await edit('t2', 'b');
    await edit('t1', 'c');
    assert.deepEqual(shown, ['t1/0', 't1/1']);
});

test('while not following, nothing moves by itself', async () => {
    await follower.setFollowing(false);
    await edit('t1', 'a');
    await edit('t2', 'b');
    await follower.switchTo('t2');
    assert.deepEqual(shown, []);
    assert.equal(agents.followedId, 't1');
});

test('reading an older step holds the jumps until the newest change is reached', async () => {
    await edit('t1', 'a');
    await edit('t1', 'b');
    await follower.previous();
    await edit('t1', 'c');
    assert.equal(shown.at(-1), 't1/0');
    await follower.next();
    await follower.next();
    await edit('t1', 'd');
    assert.equal(shown.at(-1), 't1/3');
});

test('going back to the chat of the agent continues at its newest step', async () => {
    await edit('t1', 'a');
    follower.pause();
    await edit('t1', 'b');
    assert.equal(shown.at(-1), 't1/0');
    await follower.backTo('t1');
    assert.equal(shown.at(-1), 't1/1');
    assert.equal(follower.paused, false);
});

test('opening a file before the agent did anything does not hold the first step', async () => {
    follower.pause();
    await edit('t1', 'a');
    assert.deepEqual(shown, ['t1/0']);
});
