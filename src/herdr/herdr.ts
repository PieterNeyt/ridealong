import { EventEmitter } from 'node:events';
import { StringDecoder } from 'node:string_decoder';
import { AttachedTerminal } from './attachedTerminal.ts';
import { HerdrConnection, type StreamHandlers } from './herdrConnection.ts';
import type { Size } from './ownSizes.ts';
import { applyEvent, type HerdrEvent, type HerdrState, type HerdrTerminal } from './state.ts';

type Events = { change: []; connected: []; disconnected: [reason: string] };

const SPACES_DOC = 'herdr-app';
const HISTORY_LINES = 1000;
const RECONNECT_AFTER_MS = 1000;

export class Herdr extends EventEmitter<Events> {
    #core: HerdrConnection | undefined;
    #isConnected = false;
    #reconnecting: NodeJS.Timeout | undefined;
    #state: HerdrState = { terminals: new Map(), spaces: [] };

    get isConnected(): boolean {
        return this.#isConnected;
    }

    get state(): HerdrState {
        return this.#state;
    }

    terminal(address: string): HerdrTerminal | undefined {
        return this.#state.terminals.get(address);
    }

    async connect(): Promise<void> {
        this.dispose();
        const core = new HerdrConnection((reason) => this.#onEnd(core, reason));
        this.#core = core;
        try {
            await core.start();
            const { terminals } = await core.call('events.subscribe', {}, this.#eventHandlers());
            this.#setTerminals(terminals);
            await this.#loadSpaces();
        } catch (error) {
            this.#onEnd(core, String(error));
            return;
        }
        this.#isConnected = true;
        this.emit('connected');
    }

    async startAgent(cwd: string, spaceId: string): Promise<string> {
        const labels = { 'herdr.space': spaceId, 'herdr.tab': newId('tb') };
        const { address } = await this.#call('terminal.run', { cwd, labels, keep: true, no_parent: true });
        return address;
    }

    async label(terminal: string, labels: Record<string, string>): Promise<void> {
        await this.#call('terminal.label', { terminal, labels });
    }

    async send(terminal: string, text: string): Promise<void> {
        await this.#call('terminal.send', { terminal, text });
    }

    async attach(terminal: string, { columns, rows }: Size, handlers: StreamHandlers): Promise<AttachedTerminal> {
        const core = this.#connectedCore();
        const params = { terminal, cols: columns, rows, history: HISTORY_LINES };
        const { channel } = await core.call('terminal.attach', params, handlers);
        return new AttachedTerminal(core, channel);
    }

    dispose(): void {
        clearTimeout(this.#reconnecting);
        const core = this.#core;
        this.#core = undefined;
        this.#isConnected = false;
        core?.dispose();
    }

    #onEnd(core: HerdrConnection, reason: string): void {
        if (this.#core !== core) return;
        const wasConnected = this.#isConnected;
        this.dispose();
        this.emit('disconnected', reason);
        if (wasConnected) this.#reconnecting = setTimeout(() => void this.connect(), RECONNECT_AFTER_MS);
    }

    #eventHandlers(): StreamHandlers {
        const decoder = new StringDecoder('utf8');
        let unfinished = '';
        return {
            onData: (bytes) => {
                const lines = (unfinished + decoder.write(bytes)).split('\n');
                unfinished = lines.pop()!;
                for (const line of lines) this.#receive(JSON.parse(line));
            },
            onClose: () => {},
        };
    }

    #receive({ method, params }: { method: string; params: HerdrEvent }): void {
        if (method === 'missed') this.#reload(this.#loadTerminals());
        if (method !== 'event') return;
        if (params.type === 'doc') {
            this.#reload(this.#loadSpaces());
            return;
        }
        applyEvent(this.#state.terminals, params);
        this.emit('change');
    }

    #reload(loading: Promise<void>): void {
        const core = this.#connectedCore();
        loading.catch((error) => this.#onEnd(core, String(error)));
    }

    async #loadTerminals(): Promise<void> {
        const { terminals } = await this.#call('terminal.list', {});
        this.#setTerminals(terminals);
    }

    #setTerminals(terminals: HerdrTerminal[]): void {
        this.#state.terminals = new Map(terminals.map((terminal) => [terminal.address, terminal]));
        this.emit('change');
    }

    async #loadSpaces(): Promise<void> {
        const { value } = await this.#call('doc.get', { name: SPACES_DOC });
        this.#state.spaces = value?.spaces ?? [];
        this.emit('change');
    }

    async #call(method: string, params: object): Promise<any> {
        return this.#connectedCore().call(method, params);
    }

    #connectedCore(): HerdrConnection {
        if (!this.#core) throw new Error('herdr is not connected');
        return this.#core;
    }
}

export function newId(prefix: 'sp' | 'tb'): string {
    return prefix + crypto.randomUUID().replaceAll('-', '');
}
