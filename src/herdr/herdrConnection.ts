import { spawn } from 'node:child_process';

export type StreamHandlers = { onData: (bytes: Buffer) => void; onClose: () => void };

type Reply = { id?: number; result?: any; error?: { message: string } };
type Call = { resolve: (result: any) => void; reject: (error: Error) => void; handlers: StreamHandlers | undefined };

// An agent that inherits these takes itself for the terminal or editor that started VS Code.
const FOREIGN_ENV = /^(HC_|VSCODE_|ELECTRON_)/;

const HEADER_SIZE = 9;
const CALLS = 0;
export const Frame = { data: 0, credit: 1, close: 2, resize: 3, focus: 4 } as const;

export class HerdrConnection {
    #core = spawn('hc', ['connect'], { env: cleanEnv(), windowsHide: true });
    #calls = new Map<number, Call>();
    #streams = new Map<number, StreamHandlers>();
    #lastId = 0;
    #received: Buffer = Buffer.alloc(0);
    #endReason: string | undefined;
    #onEnd: (reason: string) => void;

    constructor(onEnd: (reason: string) => void) {
        this.#onEnd = onEnd;
        this.#core.on('error', (error) => this.#end(error.message));
        this.#core.on('exit', (code) => this.#end(`hc connect ended with code ${code}`));
        this.#core.stdin.on('error', (error) => this.#end(error.message));
    }

    async start(): Promise<void> {
        const hello = { jsonrpc: '2.0', id: 0, method: 'hello', params: { generation: 1, framed: true } };
        this.#core.stdin.write(`${JSON.stringify(hello)}\n`);
        const { error } = await this.#firstLine();
        if (error) throw new Error(error.message);
    }

    // A call that opens a stream gives its handlers here, as the stream can start right behind the reply.
    call(method: string, params: object, handlers?: StreamHandlers): Promise<any> {
        if (this.#endReason !== undefined) return Promise.reject(new Error(this.#endReason));
        const id = ++this.#lastId;
        return new Promise((resolve, reject) => {
            this.#calls.set(id, { resolve, reject, handlers });
            this.send(CALLS, Frame.data, Buffer.from(JSON.stringify({ jsonrpc: '2.0', id, method, params })));
        });
    }

    send(channel: number, kind: number, payload: Buffer): void {
        const header = Buffer.alloc(HEADER_SIZE);
        header.writeUInt32LE(channel, 0);
        header.writeUInt8(kind, 4);
        header.writeUInt32LE(payload.length, 5);
        this.#core.stdin.write(Buffer.concat([header, payload]));
    }

    dispose(): void {
        this.#core.kill();
    }

    #firstLine(): Promise<Reply> {
        return new Promise((resolve, reject) => {
            this.#calls.set(0, { resolve, reject, handlers: undefined });
            const onData = (bytes: Buffer) => {
                this.#received = Buffer.concat([this.#received, bytes]);
                const end = this.#received.indexOf('\n');
                if (end < 0) return;
                const line = this.#received.subarray(0, end).toString();
                this.#received = this.#received.subarray(end + 1);
                this.#calls.delete(0);
                this.#core.stdout.off('data', onData);
                this.#core.stdout.on('data', (more: Buffer) => this.#receive(more));
                resolve(JSON.parse(line));
            };
            this.#core.stdout.on('data', onData);
        });
    }

    #receive(bytes: Buffer): void {
        let rest = this.#received.length > 0 ? Buffer.concat([this.#received, bytes]) : bytes;
        while (rest.length >= HEADER_SIZE) {
            const end = HEADER_SIZE + rest.readUInt32LE(5);
            if (rest.length < end) break;
            this.#frame(rest.readUInt32LE(0), rest.readUInt8(4), rest.subarray(HEADER_SIZE, end));
            rest = rest.subarray(end);
        }
        this.#received = rest;
    }

    #frame(channel: number, kind: number, payload: Buffer): void {
        if (channel === CALLS) {
            this.#answer(JSON.parse(payload.toString()));
            return;
        }
        const stream = this.#streams.get(channel);
        if (kind === Frame.data) {
            stream?.onData(payload);
            const consumed = Buffer.alloc(4);
            consumed.writeUInt32LE(payload.length);
            this.send(channel, Frame.credit, consumed);
        } else if (kind === Frame.close) {
            this.#streams.delete(channel);
            stream?.onClose();
        }
    }

    #answer({ id, result, error }: Reply): void {
        const call = this.#calls.get(id!);
        this.#calls.delete(id!);
        if (error) call?.reject(new Error(error.message));
        else {
            if (call?.handlers) this.#streams.set(result.channel, call.handlers);
            call?.resolve(result);
        }
    }

    #end(reason: string): void {
        if (this.#endReason !== undefined) return;
        this.#endReason = reason;
        for (const { reject } of this.#calls.values()) reject(new Error(reason));
        for (const { onClose } of this.#streams.values()) onClose();
        this.#onEnd(reason);
    }
}

function cleanEnv(): NodeJS.ProcessEnv {
    return Object.fromEntries(Object.entries(process.env).filter(([key]) => !FOREIGN_ENV.test(key)));
}
