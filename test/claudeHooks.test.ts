import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test('installing twice and removing leaves the settings of the user as they were', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'ridealong-'));
    process.env.CLAUDE_CONFIG_DIR = folder;
    const { installHooks, removeHooks } = await import('../src/claude/claudeHooks.ts');
    const file = path.join(folder, 'settings.json');
    const read = () => JSON.parse(readFileSync(file, 'utf8'));
    const mine = { matcher: 'Bash', hooks: [{ type: 'command', command: 'mine' }] };
    const settings = { model: 'x', hooks: { PreToolUse: [mine] } };
    writeFileSync(file, JSON.stringify(settings));
    installHooks();
    installHooks();
    assert.equal(read().hooks.PreToolUse.length, 2);
    assert.equal(read().hooks.PostToolUse.length, 1);
    removeHooks();
    assert.deepEqual(read(), settings);
});

test('a linked settings file stays a link and keeps its permissions', { skip: process.platform === 'win32' }, async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'ridealong-'));
    const { replaceFile } = await import('../src/files/replaceFile.ts');
    const [real, link] = [path.join(folder, 'real.json'), path.join(folder, 'link.json')];
    writeFileSync(real, 'old', { mode: 0o600 });
    symlinkSync(real, link);
    replaceFile(link, 'new');
    assert.equal(readFileSync(real, 'utf8'), 'new');
    assert.ok(lstatSync(link).isSymbolicLink());
    assert.equal(statSync(real).mode & 0o777, 0o600);
});
