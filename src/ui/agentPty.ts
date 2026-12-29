import { StringDecoder } from 'node:string_decoder';
import * as vscode from 'vscode';
import type { AttachedTerminal } from '../herdr/attachedTerminal.ts';
import type { Herdr } from '../herdr/herdr.ts';
import { ImageProbe } from './imageProbe.ts';
import { PlaceholderImages } from '../herdr/placeholderImages.ts';
import { OwnSizes, type Size } from '../herdr/ownSizes.ts';

const REDRAW = '\x0c';
const FOCUS_IN = '\x1b[I';
const FOCUS_OUT = '\x1b[O';
const RESET_MODES = `${[1049, 1000, 1002, 1003, 1004, 1006, 9001].map((mode) => `\x1b[?${mode}l`).join('')}\x1b[<9u\x1b[>4m\x1b[?25h`;
const CLEAR_SCREEN = '\x1b[2J\x1b[3J\x1b[H';
const USED_ELSEWHERE = 'You are using this agent in another window.\r\nClick here or press a key to use it here.';
const CLEAR_LINE = '\x03';

export class AgentPty implements vscode.Pseudoterminal {
    #herdr: Herdr;
    #id: string;
    #onUse: () => void;
    #firstInput: string | undefined;
    #attaching: Promise<AttachedTerminal> | undefined;
    #images = new PlaceholderImages(() => this.#onMissingImage());
    #painted = Promise.withResolvers<void>();
    #redrawAsked = false;
    #written = new vscode.EventEmitter<string>();
    #closed = new vscode.EventEmitter<void>();
    #probe = new ImageProbe((text) => this.#written.fire(text), () => this.#onCanDraw());
    #size: Size | undefined;
    #ownSizes = new OwnSizes();
    #isUsedElsewhere = false;
    onDidWrite = this.#written.event;
    onDidClose = this.#closed.event;

    constructor(herdr: Herdr, id: string, onUse: () => void, firstInput?: string) {
        this.#herdr = herdr;
        this.#id = id;
        this.#onUse = onUse;
        this.#firstInput = firstInput;
    }

    // A terminal in a hidden panel has no size yet.
    open(size: vscode.TerminalDimensions | undefined): void {
        if (size) this.setDimensions(size);
        this.#probe.start();
    }

    setDimensions(size: vscode.TerminalDimensions): void {
        this.#size = size;
        if (this.#isUsedElsewhere) return;
        if (!this.#attaching) {
            this.#attach(size);
            return;
        }
        this.#ownSizes.ask(size);
        this.#use((terminal) => terminal.resize(size));
    }

    handleInput(input: string): void {
        if (this.#probe.isReply(input)) return;
        if (input !== FOCUS_OUT) {
            this.useHere();
            this.#onUse();
        }
        this.#use((terminal) => {
            if (input === FOCUS_IN || input === FOCUS_OUT) terminal.setFocus(input === FOCUS_IN);
            else terminal.type(input);
        });
    }

    onSize(size: Size): void {
        if (!this.#ownSizes.isTakenOver(size) || !this.#attaching) return;
        this.#use((terminal) => terminal.detach());
        this.#attaching = undefined;
        this.#isUsedElsewhere = true;
        this.#written.fire(CLEAR_SCREEN + USED_ELSEWHERE);
    }

    useHere(): void {
        if (!this.#isUsedElsewhere || !this.#size) return;
        this.#isUsedElsewhere = false;
        this.#redrawAsked = false;
        this.#written.fire(CLEAR_SCREEN);
        this.#attach(this.#size);
    }

    close(): void {
        this.#probe.stop();
        this.#use((terminal) => terminal.detach());
    }

    async offer(command: string): Promise<void> {
        await this.#painted.promise;
        this.#written.fire(RESET_MODES);
        this.#use((terminal) => terminal.type(CLEAR_LINE + command));
    }

    #attach(size: vscode.TerminalDimensions): void {
        const decoder = new StringDecoder('utf8');
        this.#ownSizes.ask(size);
        const isCurrent = () => this.#attaching === attaching;
        const attaching = this.#herdr.attach(this.#id, size, {
            onData: (bytes) => {
                if (!isCurrent()) return;
                this.#written.fire(this.#images.translate(decoder.write(bytes)));
                this.#painted.resolve();
            },
            onClose: () => {
                if (isCurrent()) this.#closed.fire();
            },
        });
        this.#attaching = attaching;
        if (this.#firstInput) this.handleInput(this.#firstInput);
        this.#firstInput = undefined;
        attaching.catch((error) => {
            this.#written.fire(`Cannot open this agent: ${error}\r\n`);
        });
    }

    #onCanDraw(): void {
        if (this.#images.seen) this.#askRedraw();
    }

    #onMissingImage(): void {
        if (this.#probe.canDraw) this.#askRedraw();
    }

    #askRedraw(): void {
        if (this.#redrawAsked) return;
        this.#redrawAsked = true;
        this.#use((terminal) => terminal.type(REDRAW));
    }

    #use(action: (terminal: AttachedTerminal) => void): void {
        this.#attaching?.then(action, () => {});
    }
}
