import type { Agents } from '../core/agents.ts';
import type { Herdr } from '../herdr/herdr.ts';
import { resumeCommand } from '../herdr/resume.ts';
import type { AgentTerminals } from './agentTerminals.ts';

export class Recovery {
    #agents: Agents;
    #terminals: AgentTerminals;
    #herdr: Herdr;
    #toReopen = new Set<string>();
    #offeredShells = new Map<string, number>();

    constructor(agents: Agents, terminals: AgentTerminals, herdr: Herdr) {
        this.#agents = agents;
        this.#terminals = terminals;
        this.#herdr = herdr;
        herdr.on('connected', () => {
            this.#toReopen = new Set(terminals.remembered);
            this.#reopenTerminals();
        });
        herdr.on('change', () => {
            this.#reopenTerminals();
            this.#offerAfterCrash();
        });
    }

    offerResume(id: string): void {
        const terminal = this.#herdr.terminal(id);
        const command = terminal && resumeCommand(terminal);
        const shell = terminal?.foreground?.pid;
        if (!command || !shell || this.#offeredShells.get(id) === shell) return;
        this.#offeredShells.set(id, shell);
        this.#terminals.offer(id, command);
    }

    #reopenTerminals(): void {
        for (const id of this.#toReopen) {
            const agent = this.#agents.get(id);
            const hasShell = Boolean(this.#herdr.terminal(id)?.foreground);
            if (!agent || !hasShell) continue;
            this.#toReopen.delete(id);
            this.#terminals.restore(id, agent.name, id === this.#agents.followedId);
        }
    }

    // herdr keeps the last status of an agent that crashed, and clears it when an agent exits normally.
    #offerAfterCrash(): void {
        for (const { id } of this.#agents.all) {
            if (this.#terminals.isOpen(id) && this.#herdr.terminal(id)?.status) this.offerResume(id);
        }
    }
}
