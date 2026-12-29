import { Frame, type HerdrConnection } from './herdrConnection.ts';
import type { Size } from './ownSizes.ts';

export class AttachedTerminal {
    #core: HerdrConnection;
    #channel: number;

    constructor(core: HerdrConnection, channel: number) {
        this.#core = core;
        this.#channel = channel;
    }

    type(input: string): void {
        this.#core.send(this.#channel, Frame.data, Buffer.from(input));
    }

    setFocus(focused: boolean): void {
        this.#core.send(this.#channel, Frame.focus, Buffer.from([focused ? 1 : 0]));
    }

    resize({ columns, rows }: Size): void {
        const size = Buffer.alloc(4);
        size.writeUInt16LE(columns, 0);
        size.writeUInt16LE(rows, 2);
        this.#core.send(this.#channel, Frame.resize, size);
    }

    detach(): void {
        this.#core.send(this.#channel, Frame.close, Buffer.alloc(0));
    }
}
