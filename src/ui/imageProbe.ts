const ID = 0x7fffffff;
const QUESTION = `\x1b_Gi=${ID},s=1,v=1,a=q,t=d,f=24;AAAA\x1b\\`;
const REPLY = `\x1b_Gi=${ID};`;
const ASK_EVERY_MS = 100;
const ASK_TIMES = 50;

// VS Code loads what draws images a moment after the terminal opens, and ignores images until then.
export class ImageProbe {
    #write: (text: string) => void;
    #onCanDraw: () => void;
    #asking: NodeJS.Timeout | undefined;
    canDraw = false;

    constructor(write: (text: string) => void, onCanDraw: () => void) {
        this.#write = write;
        this.#onCanDraw = onCanDraw;
    }

    start(): void {
        let times = 0;
        this.#asking = setInterval(() => {
            if (++times > ASK_TIMES) this.stop();
            else this.#write(QUESTION);
        }, ASK_EVERY_MS);
    }

    isReply(input: string): boolean {
        if (!input.startsWith(REPLY)) return false;
        this.stop();
        if (!this.canDraw) {
            this.canDraw = true;
            this.#onCanDraw();
        }
        return true;
    }

    stop(): void {
        clearInterval(this.#asking);
    }
}
