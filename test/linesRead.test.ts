import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesRead } from '../src/files/linesRead.ts';

const FILE = ['function a() {', '    return 1;', '}', '', 'function b() {', '    return 2;', '}'].join('\n');

test('a part of a file, with the lines in it that occur more often', () => {
    assert.deepEqual(linesRead(FILE, 'header\nfunction b() {\n    return 2;\n}\n'), [{ start: 4, end: 6 }]);
});

test('lines with a number or a file name in front', () => {
    assert.deepEqual(linesRead(FILE, '     1\tfunction a() {\n     2\t    return 1;\n     3\t}'), [{ start: 0, end: 2 }]);
    assert.deepEqual(linesRead(FILE, '2:    return 1;\nsrc/a.ts:6:    return 2;'), [{ start: 1, end: 1 }, { start: 5, end: 5 }]);
});

test('output that only shares brackets or blank lines is not from the file', () => {
    assert.deepEqual(linesRead(FILE, '}\n\n}'), []);
    assert.deepEqual(linesRead('a\n}', '}'), []);
});
