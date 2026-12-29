import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Agents } from '../src/core/agents.ts';
import { applyEvent, type HerdrState, type HerdrTerminal, type HerdrTerminals } from '../src/herdr/state.ts';
import { runningIn } from '../src/herdr/running.ts';

function sync(agents: Agents, state: HerdrState): void {
    const { spaces, running } = runningIn(state);
    agents.sync(spaces, running);
}

function change(agentId: string) {
    return { kind: 'change' as const, agentId, cwd: 'C:/work', mode: 'auto', filePath: 'a.txt', before: '1', after: '2' };
}

test('the first agent is followed, and others do not take over', () => {
    const agents = new Agents();
    agents.add(change('t1'));
    agents.add(change('t2'));
    assert.equal(agents.followed?.id, 't1');
});

test('an agent chosen before its first change is followed once it makes one', () => {
    const agents = new Agents();
    agents.follow('t2');
    agents.add(change('t1'));
    assert.equal(agents.followed?.id, undefined);
    agents.add(change('t2'));
    assert.equal(agents.followed?.id, 't2');
});

function terminal(address: string, facts: Partial<HerdrTerminal> = {}): [string, HerdrTerminal] {
    const labels = { 'herdr.space': 'sp1' };
    const base = { address, title: 'Fix', name: null, cwd: 'C:/work', foreground: null, parent: null, labels };
    return [address, { ...base, reported: true, finished_ms: null, status: null, status_ms: null, turn: 1, cols: 80, rows: 24, ...facts }];
}

test('an agent that left herdr stays only when it has changes', () => {
    const agents = new Agents();
    sync(agents, { terminals: new Map([terminal('t1'), terminal('t2')]), spaces: [] });
    agents.add(change('t1'));
    sync(agents, { terminals: new Map(), spaces: [] });
    assert.deepEqual(agents.all.map(({ id }) => id), ['t1']);
    assert.deepEqual(agents.in(undefined).map(({ id }) => id), ['t1']);
});

test('spaces keep the order of herdr, and are named after their first folder until someone names them', () => {
    const agents = new Agents();
    const second = { labels: { 'herdr.space': 'sp2' }, cwd: 'C:/hotel' };
    const terminals: HerdrTerminals = new Map([terminal('t1'), terminal('t2', second)]);
    sync(agents, {
        terminals,
        spaces: [
            { id: 'sp2', name: '', tabs: [] },
            { id: 'sp1', name: 'Shop', tabs: [] },
        ],
    });
    assert.deepEqual(agents.spaces.map(({ name }) => name), ['hotel', 'Shop']);
});

test('a helper belongs to the space of the agent that started it', () => {
    const agents = new Agents();
    const helper = terminal('t2', { labels: {}, parent: 't1' });
    sync(agents, { terminals: new Map([terminal('t1'), helper]), spaces: [] });
    assert.deepEqual(agents.in(agents.spaces[0]).map(({ id }) => id), ['t1', 't2']);
});

test('a herdr event only changes the facts it carries', () => {
    const terminals: HerdrTerminals = new Map([terminal('t1')]);
    const status = { state: 'working', msg: 'Running tests' };
    applyEvent(terminals, { type: 'status', terminal: 't1', data: { status } });
    assert.deepEqual(terminals.get('t1'), terminal('t1', { status })[1]);
});

test('a foreground event says what runs in the terminal now', () => {
    const terminals: HerdrTerminals = new Map([terminal('t1')]);
    const claude = { name: 'claude', cwd: 'C:/work', pid: 7 };
    applyEvent(terminals, { type: 'foreground', terminal: 't1', data: claude });
    assert.deepEqual(terminals.get('t1')!.foreground, claude);
    assert.equal(terminals.get('t1')!.name, null);
});

test('spaces look as in the herdr app: its names, its order, and no two the same', () => {
    const agents = new Agents();
    const at = (space: string, tab: string, where = '') => ({ labels: { 'herdr.space': space, 'herdr.tab': tab, where } });
    const terminals = new Map([
        terminal('t1', at('sp1', 'b', 'shop / 2')),
        terminal('t2', at('sp1', 'a', 'shop / 1')),
        terminal('t3', at('sp2', 'c')),
        terminal('t4', at('sp3', 'd')),
    ]);
    sync(agents, { terminals, spaces: [{ id: 'sp1', name: '', tabs: [{ id: 'a' }, { id: 'b' }] }] });
    assert.deepEqual(agents.spaces.map(({ name }) => name), ['shop', 'work', 'work (2)']);
    assert.deepEqual(agents.in(agents.spaces[0]).map(({ id }) => id), ['t2', 't1']);
});

test('a crashed agent is no agent to send a message to: its shell would run it', () => {
    const agents = new Agents();
    const shell = { name: 'powershell.exe', cwd: 'C:/work', pid: 7 };
    const crashed = { foreground: shell, labels: { 'claude.session': 's1' }, status: { state: 'working' } };
    sync(agents, { terminals: new Map([terminal('t1', crashed)]), spaces: [] });
    assert.equal(agents.get('t1')!.herdr!.state, 'stopped');
    assert.equal(agents.get('t1')!.herdr!.isAgent, false);
});

test('an agent that finished counts as idle once the user has seen it', () => {
    const agents = new Agents();
    const done = (seen: string) => ({ status: { state: 'done' }, turn: 5, labels: { 'herdr.seen': seen } });
    sync(agents, { terminals: new Map([terminal('t1', done('4')), terminal('t2', done('5'))]), spaces: [] });
    assert.equal(agents.get('t1')!.herdr!.state, 'done');
    assert.equal(agents.get('t2')!.herdr!.state, 'idle');
});
