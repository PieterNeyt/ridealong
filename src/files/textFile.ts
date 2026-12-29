import { readFile, stat } from 'node:fs/promises';

const MAX_BYTES = 1024 * 1024;

export async function readText(file: string): Promise<string | undefined> {
    const info = await stat(file).catch(() => undefined);
    if (!info?.isFile() || info.size > MAX_BYTES) return undefined;
    const text = await readFile(file, 'utf8').catch(() => undefined);
    return text?.includes('\0') ? undefined : text?.replaceAll('\r\n', '\n');
}
