export type Size = { columns: number; rows: number };

export class OwnSizes {
    #asked: Size[] = [];
    #reported: Size | undefined;

    ask(size: Size): void {
        this.#asked.push(size);
    }

    isTakenOver(size: Size): boolean {
        const before = this.#reported;
        this.#reported = size;
        // The first report can still be from before we asked.
        if (!before || isSame(size, before)) return false;
        const index = this.#asked.findIndex((asked) => isSame(asked, size));
        if (index > 0) this.#asked.splice(0, index);
        return index < 0;
    }
}

function isSame(a: Size, b: Size): boolean {
    return a.columns === b.columns && a.rows === b.rows;
}
