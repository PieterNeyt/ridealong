import type * as vscode from 'vscode';
import type { Agents } from '../core/agents.ts';

const FOLLOWED = 'followed';

export class FollowMemory {
    #agents: Agents;
    #memory: vscode.Memento;
    #waitingFor: string | undefined;

    constructor(agents: Agents, memory: vscode.Memento) {
        this.#agents = agents;
        this.#memory = memory;
        this.#waitingFor = memory.get<string>(FOLLOWED);
    }

    restore(): void {
        if (!this.#waitingFor || !this.#agents.get(this.#waitingFor)) return;
        this.#agents.follow(this.#waitingFor);
        this.#waitingFor = undefined;
    }

    stopWaiting(): void {
        this.#waitingFor = undefined;
    }

    save(): void {
        const id = this.#agents.followedId;
        if (!this.#waitingFor && id !== this.#memory.get(FOLLOWED)) void this.#memory.update(FOLLOWED, id);
    }
}
