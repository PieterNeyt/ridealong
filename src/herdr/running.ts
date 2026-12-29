import path from 'node:path';
import type { RunningAgent, Space } from '../core/agents.ts';
import type { HerdrState, HerdrTerminal } from './state.ts';
import { resumeCommand, TITLE_LABEL } from './resume.ts';
import { isSeen } from './seen.ts';
import { arrangeSpaces, spaceOf } from './spaces.ts';

export function runningIn({ terminals, spaces }: HerdrState): { spaces: Space[]; running: RunningAgent[] } {
    const arranged = [...arrangeSpaces(terminals, spaces).values()];
    const inSpaces = arranged.flatMap(({ space, terminals: members }) => members.map((terminal) => describe(terminal, space.id)));
    const loose = [...terminals.values()]
        .filter((terminal) => terminal.reported && terminal.finished_ms === null && !spaceOf(terminal, terminals))
        .map((terminal) => describe(terminal, undefined));
    return { spaces: arranged.map(({ space }) => space), running: [...inSpaces, ...loose] };
}

function describe(terminal: HerdrTerminal, spaceId: string | undefined): RunningAgent {
    const { address, cwd, labels, status } = terminal;
    const isStopped = resumeCommand(terminal) !== undefined;
    const title = isStopped ? labels[TITLE_LABEL] : terminal.title;
    const state = isStopped ? 'stopped' : isSeen(terminal) ? 'idle' : status?.state;
    return {
        id: address,
        name: terminal.name ?? (title || terminal.foreground?.name || path.basename(cwd)),
        cwd,
        herdr: {
            spaceId,
            // A stopped agent left a shell behind, which would run a message as a command.
            isAgent: terminal.reported && !isStopped,
            ...(state && { state }),
            ...(status?.msg && !isStopped && { doing: status.msg }),
        },
    };
}
