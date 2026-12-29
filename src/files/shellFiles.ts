import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { pack, unpack } from '../core/packedTexts.ts';
import type { TextChange, TextRead } from '../core/step.ts';
import { placesIn } from './commandPlaces.ts';
import { changedFiles, committedText, gitRoot } from './git.ts';
import { linesRead } from './linesRead.ts';
import { readText } from './textFile.ts';

type Places = { files: string[]; roots: string[]; folders: string[] };

// Windows stamps files with a clock that ticks this slowly, so a new file can look slightly older.
const CLOCK_TICK_MS = 16;

export class ShellFiles {
    #startedAt = new Map<string, number>();
    #texts = new Map<string, Uint8Array>();
    #known = new Map<string, Promise<void>>();

    async before(id: string, command: string, cwd: string): Promise<void> {
        this.#startedAt.set(id, Date.now() - CLOCK_TICK_MS);
        const { files, roots, folders } = await findPlaces(command, cwd);
        await Promise.all([
            ...files.map((file) => this.#remember(file)),
            ...folders.map((folder) => this.#once(folder, () => filesIn(folder))),
            ...roots.map((root) => this.#once(root, () => changedFiles(root).catch(() => []))),
        ]);
    }

    async after(id: string, command: string, cwd: string, output: string): Promise<{ reads: TextRead[]; changes: TextChange[] }> {
        const startedAt = this.#startedAt.get(id);
        if (startedAt === undefined) return { reads: [], changes: [] };
        this.#startedAt.delete(id);
        const { files, roots, folders } = await findPlaces(command, cwd);
        const found = await Promise.all([...folders.map(filesIn), ...roots.map(changedFiles)]);
        const nearby = found.flat().filter((name) => !name.endsWith('.log'));
        const changes = await this.#changedSince(startedAt, new Set([...files, ...nearby]));
        const unchanged = files.filter((file) => !changes.some(({ filePath }) => filePath === file));
        return { reads: await readsIn(unchanged, output), changes };
    }

    note({ filePath, after }: TextChange): void {
        this.#texts.set(path.resolve(filePath), pack(after));
    }

    async #changedSince(startedAt: number, files: Set<string>): Promise<TextChange[]> {
        const changes: TextChange[] = [];
        for (const filePath of files) {
            const info = await stat(filePath).catch(() => undefined);
            if (!info || info.mtimeMs < startedAt) continue;
            const after = await readText(filePath);
            const known = this.#texts.get(filePath);
            const before = known ? unpack(known)[0]! : ((await committed(filePath)) ?? '');
            if (after === undefined || after === before) continue;
            this.#texts.set(filePath, pack(after));
            changes.push({ filePath, before, after });
        }
        return changes;
    }

    async #remember(file: string): Promise<void> {
        const text = await readText(file);
        if (text !== undefined) this.#texts.set(file, pack(text));
    }

    #once(place: string, list: () => Promise<string[]>): Promise<void> {
        const reading = this.#known.get(place) ?? this.#rememberNew(list);
        this.#known.set(place, reading);
        return reading;
    }

    async #rememberNew(list: () => Promise<string[]>): Promise<void> {
        const files = (await list()).filter((file) => !this.#texts.has(file));
        await Promise.all(files.map((file) => this.#remember(file)));
    }
}

async function readsIn(files: string[], output: string): Promise<TextRead[]> {
    const reads: TextRead[] = [];
    for (const filePath of files) {
        const text = await readText(filePath);
        const ranges = text ? linesRead(text, output) : [];
        if (text && ranges.length > 0) reads.push({ filePath, text, ranges });
    }
    return reads;
}

async function findPlaces(command: string, cwd: string): Promise<Places> {
    const files = new Set<string>();
    const roots = new Set<string>();
    const folders = new Set<string>();
    const lookIn = (folder: string) => {
        const root = gitRoot(folder);
        if (root) roots.add(root);
        else folders.add(folder);
    };
    for (const place of placesIn(command, cwd)) {
        const info = await stat(place).catch(() => undefined);
        if (info?.isFile()) files.add(place);
        if (info?.isDirectory()) lookIn(place);
    }
    for (const file of files) lookIn(path.dirname(file));
    return { files: [...files], roots: [...roots], folders: [...folders] };
}

async function filesIn(folder: string): Promise<string[]> {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    return entries.filter((entry) => entry.isFile()).map((entry) => path.join(folder, entry.name));
}

async function committed(file: string): Promise<string | undefined> {
    const root = gitRoot(path.dirname(file));
    return root === undefined ? undefined : (await committedText(root, file))?.replaceAll('\r\n', '\n');
}
