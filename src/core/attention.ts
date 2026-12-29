import type { Agents } from './agents.ts';

export type Alert = 'blocked' | 'done';

export class Attention {
    #states = new Map<string, string | undefined>();

    update(agents: Agents): Alert | undefined {
        const previous = this.#states;
        this.#states = new Map(agents.all.map(({ id, herdr }) => [id, herdr?.state]));
        const reached = (state: string) =>
            [...this.#states].some(([id, now]) => now === state && previous.has(id) && previous.get(id) !== state);
        if (reached('blocked') || reached('error')) return 'blocked';
        return reached('done') ? 'done' : undefined;
    }
}
