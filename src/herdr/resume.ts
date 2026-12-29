import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CLAUDE_FOLDER } from '../claude/claudeFolder.ts';
import type { HerdrTerminal } from './state.ts';

export const SESSION_LABEL = 'claude.session';
export const TITLE_LABEL = 'claude.title';

const SHELL = /^(powershell|pwsh|cmd|bash|zsh|fish|sh|nu)(\.exe)?$/i;

export async function runningSession(terminal: HerdrTerminal): Promise<string | undefined> {
    const file = path.join(CLAUDE_FOLDER, 'sessions', `${terminal.foreground?.pid}.json`);
    const text = await readFile(file, 'utf8').catch(() => undefined);
    return text === undefined ? undefined : JSON.parse(text).sessionId;
}

export function resumeCommand({ foreground, labels }: HerdrTerminal): string | undefined {
    const session = labels[SESSION_LABEL];
    const isAtShell = SHELL.test(foreground?.name ?? '');
    return session && isAtShell ? `claude --resume ${session}` : undefined;
}
