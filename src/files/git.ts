import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export function gitRoot(folder: string): string | undefined {
    for (let at = folder; ; at = path.dirname(at)) {
        if (existsSync(path.join(at, '.git'))) return at;
        if (at === path.dirname(at)) return undefined;
    }
}

export async function changedFiles(root: string): Promise<string[]> {
    const output = await git(root, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all']);
    return output
        .split('\0')
        .filter(Boolean)
        .map((entry) => path.join(root, entry.slice(3)));
}

export function committedText(root: string, file: string): Promise<string | undefined> {
    const name = path.relative(root, file).replaceAll('\\', '/');
    return git(root, ['show', `HEAD:${name}`]).catch(() => undefined);
}

export async function checkoutOf(file: string): Promise<string> {
    const folder = path.dirname(file);
    const output = await git(folder, ['rev-parse', '--show-toplevel', '--abbrev-ref', 'HEAD']).catch(() => undefined);
    if (output === undefined) return path.basename(folder);
    const [root = '', branch = ''] = output.trim().split(/\r?\n/);
    return `${path.basename(root)} @ ${branch === 'HEAD' ? 'detached' : branch}`;
}

export async function worktreesOf(folder: string): Promise<{ folder: string; branch: string }[]> {
    const output = await git(folder, ['worktree', 'list', '--porcelain']).catch(() => undefined);
    if (output === undefined) return [{ folder, branch: '' }];
    return output
        .trim()
        .split(/\r?\n\r?\n/)
        .map((block) => ({
            folder: /^worktree (.+)$/m.exec(block)![1]!,
            branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? 'detached',
        }));
}

function git(root: string, args: string[]): Promise<string> {
    const options = { windowsHide: true, maxBuffer: 64 * 1024 * 1024 };
    return new Promise((resolve, reject) => {
        execFile('git', ['-C', root, '--no-optional-locks', ...args], options, (error, stdout) => {
            if (error) reject(error);
            else resolve(stdout);
        });
    });
}
