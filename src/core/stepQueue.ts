import { pack, unpack } from './packedTexts.ts';
import { firstLine, type LineRange, type Step } from './step.ts';

export type QueuedStep = { kind: Step['kind']; filePath: string; line: number; ranges: LineRange[]; packed: Uint8Array };

export class StepQueue {
    #steps: QueuedStep[] = [];
    #current = -1;
    #lastSeen = -1;

    add(step: Step): void {
        const last = this.#steps.at(-1);
        const joined = last && this.unseen > 0 && last.filePath === step.filePath ? join(last, step) : undefined;
        if (joined) this.#steps[this.#steps.length - 1] = toQueued(joined);
        else this.#steps.push(toQueued(step));
    }

    next(): boolean {
        return this.goTo(this.#current + 1);
    }

    previous(): boolean {
        return this.goTo(this.#current - 1);
    }

    latest(): boolean {
        return this.goTo(this.#steps.length - 1);
    }

    goTo(index: number): boolean {
        if (index < 0 || index >= this.#steps.length) return false;
        this.#current = index;
        this.#lastSeen = Math.max(this.#lastSeen, index);
        return true;
    }

    at(index: number): QueuedStep | undefined {
        return this.#steps[index];
    }

    get current(): QueuedStep | undefined {
        return this.#steps[this.#current];
    }

    get currentIndex(): number {
        return this.#current;
    }

    get isAtLatest(): boolean {
        return this.#current === this.#steps.length - 1;
    }

    get size(): number {
        return this.#steps.length;
    }

    get unseen(): number {
        return this.#steps.length - 1 - this.#lastSeen;
    }
}

export function textsOf({ kind, packed }: QueuedStep): { before: string; after: string } {
    const [first = '', second = ''] = unpack(packed);
    return kind === 'read' ? { before: first, after: first } : { before: first, after: second };
}

function join(last: QueuedStep, step: Step): Step | undefined {
    if (last.kind === 'read' && step.kind === 'read') return step;
    if (last.kind === 'read' || step.kind === 'read') return undefined;
    const { before, after } = textsOf(last);
    return after === step.before ? { ...step, before } : undefined;
}

function toQueued(step: Step): QueuedStep {
    const { kind, filePath } = step;
    const isRead = step.kind === 'read';
    return {
        kind,
        filePath,
        line: firstLine(step),
        ranges: isRead ? step.ranges : [],
        packed: isRead ? pack(step.text) : pack(step.before, step.after),
    };
}
