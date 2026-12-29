import type { Agent, Agents } from './agents.ts';

type View = {
    show: (agent: Agent, preserveFocus: boolean) => Promise<void>;
    refresh: () => void;
};

export class Follower {
    #agents: Agents;
    #view: View;
    #following: boolean;
    #paused = false;
    #catchingUp = false;

    constructor(agents: Agents, view: View, following: boolean) {
        this.#agents = agents;
        this.#view = view;
        this.#following = following;
    }

    get following(): boolean {
        return this.#following;
    }

    get paused(): boolean {
        return this.#paused;
    }

    setFollowing(value: boolean): Promise<void> {
        this.#following = value;
        this.#paused = false;
        this.#view.refresh();
        const id = this.#agents.followedId;
        return value && id ? this.open(id) : this.catchUp();
    }

    pause(): void {
        const isShowing = (this.#agents.followed?.queue.currentIndex ?? -1) >= 0;
        if (!this.#following || this.#paused || !isShowing) return;
        this.#paused = true;
        this.#view.refresh();
    }

    async open(id: string): Promise<void> {
        this.#agents.follow(id);
        this.#paused = false;
        const queue = this.#agents.followed?.queue;
        if (this.#following) queue?.latest();
        else if (queue?.currentIndex === -1) queue.next();
        await this.#show(true);
    }

    async switchTo(id: string): Promise<void> {
        if (this.#following && id !== this.#agents.followedId) await this.open(id);
    }

    async backTo(id: string): Promise<void> {
        if (this.#following && (this.#paused || id !== this.#agents.followedId)) await this.open(id);
    }

    async showStep(id: string, index: number): Promise<void> {
        this.#agents.follow(id);
        this.pause();
        if (this.#agents.followed?.queue.goTo(index)) await this.#show(false);
    }

    async next(): Promise<void> {
        if (this.#agents.followed?.queue.next()) await this.#show(false);
    }

    async previous(): Promise<void> {
        this.pause();
        if (this.#agents.followed?.queue.previous()) await this.#show(false);
    }

    async catchUp(): Promise<void> {
        if (this.#catchingUp) return;
        this.#catchingUp = true;
        try {
            while (this.#following && !this.#paused && this.#agents.followed?.queue.unseen) {
                this.#agents.followed.queue.latest();
                await this.#show(true);
            }
        } finally {
            this.#catchingUp = false;
        }
    }

    async #show(preserveFocus: boolean): Promise<void> {
        const agent = this.#agents.followed;
        if (agent?.queue.isAtLatest) this.#paused = false;
        this.#view.refresh();
        if (agent) await this.#view.show(agent, preserveFocus);
    }
}
