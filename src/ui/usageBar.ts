import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as vscode from 'vscode';
import { CLAUDE_FOLDER } from '../claude/claudeFolder.ts';

type Limit = { used_percentage: number; resets_at: number };
type Usage = { five_hour?: Limit; seven_day?: Limit };

const FILE = 'usage.json';

// Claude Code only gives its limits to a status line, which has to write them to this file.
export function showUsage(onError: (error: unknown) => void): vscode.Disposable {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(CLAUDE_FOLDER), FILE));

    async function update(): Promise<void> {
        const text = await readFile(path.join(CLAUDE_FOLDER, FILE), 'utf8').catch(() => undefined);
        if (text === undefined) return;
        const usage = JSON.parse(text) as Usage;
        const session = describe(usage.five_hour, { hour: '2-digit', minute: '2-digit' });
        const week = describe(usage.seven_day, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
        item.text = `$(dashboard) ${[session, week].filter(Boolean).join(' · ')}`;
        item.tooltip = 'Claude usage left: session · week, with the time each resets';
        item.show();
    }

    const refresh = () => void update().catch(onError);
    watcher.onDidChange(refresh);
    watcher.onDidCreate(refresh);
    refresh();
    return vscode.Disposable.from(item, watcher);
}

function describe(limit: Limit | undefined, format: Intl.DateTimeFormatOptions): string | undefined {
    if (!limit) return undefined;
    const reset = new Date(limit.resets_at * 1000);
    if (reset.getTime() < Date.now()) return undefined;
    const time = reset.toLocaleString('en-GB', format);
    return `${Math.max(0, Math.round(100 - limit.used_percentage))}% (${time})`;
}
