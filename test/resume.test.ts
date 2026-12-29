import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HerdrTerminal } from '../src/herdr/state.ts';
import { resumeCommand } from '../src/herdr/resume.ts';

function terminal(foreground: string, session?: string): HerdrTerminal {
    const labels = session ? { 'claude.session': session } : {};
    return { foreground: { name: foreground, cwd: '/', pid: 1 }, labels } as unknown as HerdrTerminal;
}

test('only an agent that stopped at a shell can be resumed', () => {
    assert.equal(resumeCommand(terminal('powershell.exe', 'abc')), 'claude --resume abc');
    assert.equal(resumeCommand(terminal('powershell.exe')), undefined);
    assert.equal(resumeCommand(terminal('vim', 'abc')), undefined);
    assert.equal(resumeCommand(terminal('claude.exe', 'abc')), undefined);
});
