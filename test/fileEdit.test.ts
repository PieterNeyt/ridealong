import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeOf, type EditMessage } from '../src/claude/fileEdit.ts';
import { firstChangedLine } from '../src/core/step.ts';

function edit(originalFile: string | null, oldString: string, newString: string, replaceAll = false): EditMessage {
    return { tool_name: 'Edit', tool_response: { filePath: 'a.txt', oldString, newString, originalFile, replaceAll } };
}

test('an edit replaces only the first match, unless it replaces all', () => {
    assert.equal(changeOf(edit('a a', 'a', 'b')).after, 'b a');
    assert.equal(changeOf(edit('a a', 'a', 'b', true)).after, 'b b');
});

test('replacement patterns in the new code stay literal', () => {
    assert.equal(changeOf(edit('x', 'x', "$& $1 $'")).after, "$& $1 $'");
});

test('an edit that cannot be rebuilt is an error, not a wrong diff', () => {
    assert.throws(() => changeOf(edit(null, 'a', 'b')));
    assert.throws(() => changeOf(edit('x', 'a', 'b')));
});

test('the first changed line is found for changed, added and removed lines', () => {
    assert.equal(firstChangedLine('a\nb\nc', 'a\nB\nc'), 1);
    assert.equal(firstChangedLine('a', 'a\nb'), 1);
    assert.equal(firstChangedLine('a\nb', 'a'), 0);
});
