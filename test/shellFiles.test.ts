import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ShellFiles } from '../src/files/shellFiles.ts';

function folder(): string {
    return realpathSync.native(mkdtempSync(path.join(tmpdir(), 'ridealong-')));
}

async function run(shell: ShellFiles, command: string, cwd: string, effect: () => void) {
    await shell.before('1', command, cwd);
    effect();
    const { changes } = await shell.after('1', command, cwd, '');
    return changes.map(({ filePath, before, after }) => [path.basename(filePath), before, after]);
}

test('a file written in a folder outside git, new and then changed', async () => {
    const shell = new ShellFiles();
    const site = path.join(folder(), 'site');
    mkdirSync(site);
    const file = path.join(site, 'a.js');
    const command = `cd "${site}"\ncat > a.js <<'E'\none\nE`;
    assert.deepEqual(await run(shell, command, tmpdir(), () => writeFileSync(file, 'one')), [['a.js', '', 'one']]);
    assert.deepEqual(await run(shell, command, tmpdir(), () => writeFileSync(file, 'two')), [['a.js', 'one', 'two']]);
    assert.deepEqual(await run(shell, `cat ${file}`, tmpdir(), () => {}), []);
});

test('in git, also files the command does not name, compared with the last commit', async () => {
    const root = folder();
    const git = (...args: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args]);
    git('init', '-q');
    mkdirSync(path.join(root, 'src'));
    const file = path.join(root, 'src', 'a.ts');
    writeFileSync(file, 'one\r\n');
    writeFileSync(path.join(root, '.gitignore'), 'dist');
    git('add', '.');
    git('commit', '-qm', 'x');
    const changes = await run(new ShellFiles(), 'node generate.mjs', root, () => {
        writeFileSync(file, 'two\r\n');
        mkdirSync(path.join(root, 'dist'));
        writeFileSync(path.join(root, 'dist', 'out.js'), 'built');
    });
    assert.deepEqual(changes, [['a.ts', 'one\n', 'two\n']]);
});

test('a path behind a variable is found', async () => {
    const work = folder();
    const file = path.join(work, 'b.txt');
    writeFileSync(file, 'old');
    const command = `W=${work.replaceAll('\\', '/')}; sed -i s/old/new/ $W/b.txt`;
    assert.deepEqual(await run(new ShellFiles(), command, tmpdir(), () => writeFileSync(file, 'new')), [['b.txt', 'old', 'new']]);
});

test('a file counts as read when the command printed lines of it', async () => {
    const work = folder();
    writeFileSync(path.join(work, 'a.txt'), 'one\ntwo\nthree');
    writeFileSync(path.join(work, 'b.txt'), 'other');
    const shell = new ShellFiles();
    const command = 'sed -n 2,3p a.txt; wc -l b.txt';
    await shell.before('1', command, work);
    const { reads, changes } = await shell.after('1', command, work, 'two\nthree\n1 b.txt');
    assert.deepEqual(changes, []);
    assert.deepEqual(reads.map(({ filePath, ranges }) => [path.basename(filePath), ranges]), [['a.txt', [{ start: 1, end: 2 }]]]);
});
