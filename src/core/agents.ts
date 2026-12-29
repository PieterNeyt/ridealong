import path from 'node:path';
import type { Step } from './step.ts';
import { StepQueue } from './stepQueue.ts';

export type Space = { id: string; name: string; folder: string };

type InHerdr = { spaceId: string | undefined; isAgent: boolean; state?: string; doing?: string };
export type RunningAgent = { id: string; name: string; cwd: string; herdr: InHerdr };

export type Agent = {
    id: string;
    name: string;
    folder: string;
    queue: StepQueue;
    mode?: string;
    herdr?: InHerdr | undefined;
};

export class Agents {
    #agents = new Map<string, Agent>();
    #spaces: Space[] = [];
    #followedId: string | undefined;

    add(step: Step): void {
        const agent = this.#getOrCreate(step.agentId, step.cwd);
        agent.queue.add(step);
        agent.mode = step.mode;
        this.#followedId ??= step.agentId;
    }

    sync(spaces: Space[], running: RunningAgent[]): void {
        const before = this.#agents;
        this.#agents = new Map();
        for (const { id, name, cwd, herdr } of running) {
            const known = before.get(id);
            if (known) this.#agents.set(id, known);
            Object.assign(this.#getOrCreate(id, cwd), { name, herdr });
        }
        for (const agent of before.values()) {
            if (this.#agents.has(agent.id) || agent.queue.size === 0) continue;
            agent.herdr = undefined;
            this.#agents.set(agent.id, agent);
        }
        this.#spaces = spaces;
    }

    follow(id: string): void {
        this.#followedId = id;
    }

    get(id: string): Agent | undefined {
        return this.#agents.get(id);
    }

    in(space: Space | undefined): Agent[] {
        return this.all.filter((agent) => agent.herdr?.spaceId === space?.id);
    }

    get all(): Agent[] {
        return [...this.#agents.values()];
    }

    get spaces(): Space[] {
        return this.#spaces;
    }

    get followedId(): string | undefined {
        return this.#followedId;
    }

    get followed(): Agent | undefined {
        return this.#followedId === undefined ? undefined : this.#agents.get(this.#followedId);
    }

    #getOrCreate(id: string, cwd: string): Agent {
        let agent = this.#agents.get(id);
        if (!agent) {
            const folder = path.basename(cwd);
            agent = { id, name: folder, folder, queue: new StepQueue() };
            this.#agents.set(id, agent);
        }
        return agent;
    }
}
