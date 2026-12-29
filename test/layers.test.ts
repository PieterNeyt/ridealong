import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const MAY_USE: Record<string, string[]> = {
    core: [],
    files: ['core'],
    claude: ['core', 'files'],
    herdr: ['core', 'claude'],
    ui: ['core', 'files', 'claude', 'herdr', 'vscode'],
};

test('each layer only uses the layers below it', () => {
    for (const [layer, allowed] of Object.entries(MAY_USE)) {
        for (const file of globSync(`src/${layer}/*.ts`)) {
            const imports = [...readFileSync(file, 'utf8').matchAll(/from '(?:\.\.\/(\w+)\/|(vscode)')/g)];
            for (const [, folder, vscode] of imports) assert.ok(allowed.includes((folder ?? vscode)!), `${file} uses ${folder ?? vscode}`);
        }
    }
});
