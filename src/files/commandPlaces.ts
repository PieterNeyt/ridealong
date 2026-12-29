import { homedir } from 'node:os';
import path from 'node:path';

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g;
const ASSIGNMENT = /(?:^|[\s;&])\$?(\w+)\s*=\s*(["']?)((?:[A-Za-z]:|~|\/)[^\s"';&]*)\2/g;
const WORD = /"([^"\n]+)"|'([^'\n]+)'|([^\s"'`;|&<>(),=]+)/g;
const ABSOLUTE = /(?:[A-Za-z]:[\\/]|~\/|\/)[^\s"'`;|&<>(),]*/g;

export function placesIn(command: string, cwd: string): string[] {
    const text = expandVariables(command);
    const start = path.resolve(cwd);
    const outside = text.replace(HEREDOC, '\n');
    const absolute = [...text.matchAll(ABSOLUTE)].map(([place]) => place);
    const words = [...outside.matchAll(WORD)].map((match) => match[1] ?? match[2] ?? match[3]!);
    const quoted = words.filter((word) => /^(?:[A-Za-z]:[\\/]|~\/|\/)/.test(word));
    const known = [...new Set([...absolute, ...quoted].map(toNative))];
    const relative = words.filter((word) => /[./\\]/.test(word) && !quoted.includes(word));
    const bases = known.length > 0 ? known : [start];
    return [...new Set([...bases, ...[start, ...known].flatMap((base) => relative.map((word) => path.resolve(base, word)))])];
}

function expandVariables(command: string): string {
    let text = command;
    for (const [, name, , value] of command.matchAll(ASSIGNMENT)) {
        text = text.replace(new RegExp(`\\$(?:${name}\\b|\\{${name}\\})`, 'g'), () => value!);
    }
    return text;
}

function toNative(place: string): string {
    const full = place.startsWith('~') ? homedir() + place.slice(1) : place;
    const windows = process.platform === 'win32' ? full.replace(/^\/([a-z])(?=\/|$)/i, '$1:/') : full;
    return path.resolve(windows);
}
