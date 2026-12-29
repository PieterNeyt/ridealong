import path from 'node:path';
import type { Space } from '../core/agents.ts';
import type { HerdrSpace, HerdrTerminal, HerdrTerminals } from './state.ts';

export function arrangeSpaces(terminals: HerdrTerminals, known: HerdrSpace[]): Map<string, { space: Space; terminals: HerdrTerminal[] }> {
    const grouped = new Map<string, HerdrTerminal[]>(known.map(({ id }) => [id, []]));
    for (const terminal of terminals.values()) {
        const id = spaceOf(terminal, terminals);
        if (id && terminal.finished_ms === null) grouped.set(id, [...(grouped.get(id) ?? []), terminal]);
    }
    const arranged = new Map<string, { space: Space; terminals: HerdrTerminal[] }>();
    const taken = new Map<string, number>();
    for (const [id, members] of grouped) {
        const first = members[0];
        if (!first) continue;
        const herdrSpace = known.find((space) => space.id === id);
        const folder = first.foreground?.cwd ?? first.cwd;
        const name = herdrSpace?.name || nameInApp(members) || path.basename(folder);
        const count = (taken.get(name) ?? 0) + 1;
        taken.set(name, count);
        const tabs = herdrSpace?.tabs?.map((tab) => tab.id) ?? [];
        const place = (terminal: HerdrTerminal) => {
            const index = tabs.indexOf(terminal.labels['herdr.tab'] ?? '');
            return index < 0 ? tabs.length : index;
        };
        arranged.set(id, {
            space: { id, name: count > 1 ? `${name} (${count})` : name, folder },
            terminals: members.toSorted((a, b) => place(a) - place(b)),
        });
    }
    return arranged;
}

export function spaceOf(terminal: HerdrTerminal, terminals: HerdrTerminals): string | undefined {
    const own = terminal.labels['herdr.space'];
    if (own) return own;
    const parent = terminal.parent ? terminals.get(terminal.parent) : undefined;
    return parent && spaceOf(parent, terminals);
}

function nameInApp(terminals: HerdrTerminal[]): string | undefined {
    const where = terminals.find(({ labels }) => labels.where)?.labels.where;
    return where?.slice(0, where.lastIndexOf(' / '));
}
