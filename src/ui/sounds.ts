import { execFile } from 'node:child_process';
import type { Alert } from '../core/attention.ts';

const PLAYERS: Partial<Record<NodeJS.Platform, (file: string) => [program: string, args: string[]]>> = {
    win32: (file) => [
        'powershell',
        ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${file.replaceAll("'", "''")}').PlaySync()`],
    ],
    darwin: (file) => ['afplay', [file]],
    linux: (file) => ['paplay', [file]],
};

export function playSound(alert: Alert, mediaFolder: string, onError: (error: Error) => void): void {
    const player = PLAYERS[process.platform]?.(`${mediaFolder}/${alert}.wav`);
    if (player) execFile(...player, { windowsHide: true }, (error) => error && onError(error));
}
