import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OwnSizes } from '../src/herdr/ownSizes.ts';

const size = (columns: number) => ({ columns, rows: 20 });

test('sizes that lag behind are not of another window', () => {
    const sizes = new OwnSizes();
    for (const columns of [100, 120, 140]) sizes.ask(size(columns));
    for (const columns of [58, 58, 100, 140, 140]) assert.equal(sizes.isTakenOver(size(columns)), false);
});

test('another window takes over, also at a size we had before, and we take it back', () => {
    const sizes = new OwnSizes();
    for (const columns of [58, 140]) sizes.ask(size(columns));
    for (const columns of [200, 140]) sizes.isTakenOver(size(columns));
    assert.equal(sizes.isTakenOver(size(58)), true);
    sizes.ask(size(140));
    assert.equal(sizes.isTakenOver(size(58)), false);
    assert.equal(sizes.isTakenOver(size(140)), false);
});
