import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { replaceFile } from '../files/replaceFile.ts';
import { CLAUDE_FOLDER } from './claudeFolder.ts';
import { PORT } from './server.ts';

type HookGroup = { matcher?: string; hooks: { type: string; url?: string }[] };
type Settings = { hooks?: Record<string, HookGroup[]> };

const FILE = path.join(CLAUDE_FOLDER, 'settings.json');
const HOOK = {
    type: 'http',
    url: `http://127.0.0.1:${PORT}/hook`,
    timeout: 2,
    headers: { 'X-Herdr-Terminal': '$HC_TERMINAL_ID' },
    allowedEnvVars: ['HC_TERMINAL_ID'],
};
const SHELLS = 'Bash|PowerShell';
const EVENTS = { PreToolUse: SHELLS, PostToolUse: `Edit|Write|Read|${SHELLS}`, PostToolUseFailure: SHELLS };

// Claude Code shows an error for every hook that nobody answers.
export function installHooks(): void {
    const settings = withoutOurs(read());
    const hooks = { ...settings.hooks };
    for (const [event, matcher] of Object.entries(EVENTS)) {
        hooks[event] = [...(hooks[event] ?? []), { matcher, hooks: [HOOK] }];
    }
    write({ ...settings, hooks });
}

export function removeHooks(): void {
    if (existsSync(FILE)) write(withoutOurs(read()));
}

function withoutOurs(settings: Settings): Settings {
    const { hooks = {}, ...rest } = settings;
    const others = Object.entries(hooks)
        .map(([event, groups]) => [event, groups.filter((group) => !group.hooks.some(({ url }) => url === HOOK.url))] as const)
        .filter(([, groups]) => groups.length > 0);
    return others.length > 0 ? { ...rest, hooks: Object.fromEntries(others) } : rest;
}

function read(): Settings {
    return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
}

function write(settings: Settings): void {
    replaceFile(FILE, `${JSON.stringify(settings, null, 2)}\n`);
}
