import { MARKS } from './rowColumnDiacritics.ts';

type Image = { format: string; chunks: string[]; width: number; height: number; cols: number; rows: number };
type Slice = { row: number; col: number; length: number };

const CELL = '\u{10EEEE}';
const MARK = `[${MARKS.join('')}]`;
const TOKEN = new RegExp(
    `\\x1b_G([^;\\x1b]*);?([^\\x1b]*)\\x1b\\\\|\\x1b\\[([\\d;:]*)m|(?:${CELL}${MARK}${MARK})+`,
    'gu',
);
const UNFINISHED = new RegExp(`(?:\\x1b(?:\\[[\\d;:]*|_(?:G[^\\x1b]*\\x1b?)?)?|${CELL}${MARK}?)$`, 'u');
const IMAGE_COLOR = /38[;:]2[;:]+(\d+)[;:](\d+)[;:](\d+)/;
// Ids of programs are colours, so at most 24 bits.
const FIRST_OWN_ID = 0x1000000;

export class PlaceholderImages {
    #images = new Map<number, Image>();
    #receiving: Image | undefined;
    #color = 0;
    #rest = '';
    #lastOwnId = FIRST_OWN_ID;
    #onMissing: () => void;
    seen = false;

    constructor(onMissing: () => void) {
        this.#onMissing = onMissing;
    }

    translate(output: string): string {
        const text = this.#rest + output;
        this.#rest = UNFINISHED.exec(text)?.[0] ?? '';
        // VS Code drops an image once it is overwritten, so each piece of output brings its images along.
        const sent = new Map<number, number>();
        return text
            .slice(0, text.length - this.#rest.length)
            .replace(TOKEN, (token: string, control?: string, payload?: string, color?: string) => {
                if (control !== undefined) return this.#command(token, control, payload ?? '');
                if (color === undefined) return this.#draw(token, sent);
                const rgb = IMAGE_COLOR.exec(color);
                if (rgb) this.#color = (Number(rgb[1]) << 16) | (Number(rgb[2]) << 8) | Number(rgb[3]);
                return token;
            });
    }

    #command(token: string, control: string, payload: string): string {
        const keys = new Map(control.split(',').map((pair) => pair.split('=') as [string, string]));
        const id = Number(keys.get('i'));
        const isPlaceholder = keys.get('U') === '1';
        if (isPlaceholder && keys.get('a') === 'T') {
            this.#receiving = newImage(keys, payload);
            this.#images.set(id, this.#receiving);
        } else if (isPlaceholder && keys.get('a') === 'p') {
            const image = this.#images.get(id);
            if (image) Object.assign(image, sizeInCells(keys));
        } else if (this.#receiving && !keys.has('a')) {
            this.#receiving.chunks.push(payload);
        } else if (keys.get('a') === 'd' && this.#images.delete(id)) {
            return '';
        } else {
            return token;
        }
        if (keys.get('m') !== '1') this.#receiving = undefined;
        return '';
    }

    #draw(cells: string, sent: Map<number, number>): string {
        this.seen = true;
        const image = this.#images.get(this.#color);
        const slices = slicesOf(cells);
        if (!image) {
            this.#onMissing();
            return slices.map((slice) => inCells(slice, '')).join('');
        }
        let ownId = sent.get(this.#color);
        let transmission = '';
        if (ownId === undefined) {
            ownId = ++this.#lastOwnId;
            sent.set(this.#color, ownId);
            transmission = transmit(image, ownId);
        }
        return transmission + slices.map((slice) => inCells(slice, place(image, slice, ownId))).join('');
    }
}

function newImage(keys: Map<string, string>, payload: string): Image {
    const format = ['f', 's', 'v', 'o'].flatMap((key) => (keys.has(key) ? `${key}=${keys.get(key)}` : [])).join(',');
    const size = keys.get('f') === '100' ? pngSize(payload) : { width: Number(keys.get('s')), height: Number(keys.get('v')) };
    return { format, chunks: [payload], ...size, ...sizeInCells(keys) };
}

function sizeInCells(keys: Map<string, string>): { cols: number; rows: number } {
    return { cols: Number(keys.get('c')), rows: Number(keys.get('r')) };
}

function pngSize(base64: string): { width: number; height: number } {
    const header = Buffer.from(base64.slice(0, 32), 'base64');
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

function slicesOf(cells: string): Slice[] {
    const slices: Slice[] = [];
    for (const [, rowMark, colMark] of cells.matchAll(new RegExp(`${CELL}(.)(.)`, 'gu'))) {
        const row = MARKS.indexOf(rowMark!);
        const col = MARKS.indexOf(colMark!);
        const last = slices.at(-1);
        if (last && last.row === row && last.col + last.length === col) last.length++;
        else slices.push({ row, col, length: 1 });
    }
    return slices;
}

function transmit({ format, chunks }: Image, id: number): string {
    return chunks
        .map((chunk, index) => {
            const more = index < chunks.length - 1 ? 1 : 0;
            return `\x1b_G${index === 0 ? `a=t,q=2,i=${id},${format},` : ''}m=${more};${chunk}\x1b\\`;
        })
        .join('');
}

function place({ width, height, cols, rows }: Image, { row, col, length }: Slice, id: number): string {
    const [x, w] = part(width, cols, col, length);
    const [y, h] = part(height, rows, row, 1);
    return `\x1b_Ga=p,q=2,C=1,i=${id},x=${x},y=${y},w=${w},h=${h},c=${length},r=1\x1b\\`;
}

function part(pixels: number, cells: number, first: number, count: number): [start: number, size: number] {
    const start = Math.floor((first * pixels) / cells);
    return [start, Math.max(1, Math.floor(((first + count) * pixels) / cells) - start)];
}

function inCells({ length }: Slice, drawing: string): string {
    return `\x1b[${length}X${drawing}\x1b[${length}C`;
}
