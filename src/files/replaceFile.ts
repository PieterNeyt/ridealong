import { existsSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';

const ONLY_THE_USER = 0o600;

// Renames a finished copy into place, so a program that reads the file never gets half of it.
export function replaceFile(name: string, text: string): void {
    const exists = existsSync(name);
    const file = exists ? realpathSync(name) : name;
    const copy = `${file}.ridealong`;
    writeFileSync(copy, text, { mode: exists ? statSync(file).mode : ONLY_THE_USER });
    renameSync(copy, file);
}
