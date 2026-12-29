import assert from 'node:assert/strict';
import { StringDecoder } from 'node:string_decoder';
import { test } from 'node:test';
import { PlaceholderImages } from '../src/herdr/placeholderImages.ts';
import { MARKS } from '../src/herdr/rowColumnDiacritics.ts';

const ID = 0x30fb6e;
const COLOR = '\x1b[38;2;48;251;110m';
const PNG_START = Buffer.from('89504e470d0a1a0a0000000d49484452000000640000002800000000', 'hex').toString('base64');
const SEND = `\x1b_Ga=T,U=1,q=2,f=100,i=${ID},c=10,r=4,p=1,m=1;${PNG_START}\x1b\\\x1b_Gm=0,q=2;AAAA\x1b\\`;

function cells(row: number, from: number, count: number): string {
    return Array.from({ length: count }, (_, i) => `\u{10EEEE}${MARKS[row]}${MARKS[from + i]}`).join('');
}

function drawn(output: string): string[] {
    return [...output.matchAll(/\x1b_Ga=p,[^\x1b]*?(x=[^\x1b]*)\x1b/g)].map((match) => match[1]!);
}

test('placeholders become the matching part of the image, in place', () => {
    const images = new PlaceholderImages(assert.fail);
    assert.equal(images.translate(SEND), '');
    const output = images.translate(`│${COLOR}${cells(1, 0, 10)}\x1b[0m│\r\n${COLOR}${cells(2, 5, 5)}`);
    assert.deepEqual(drawn(output), ['x=0,y=10,w=100,h=10,c=10,r=1', 'x=50,y=20,w=50,h=10,c=5,r=1']);
    assert.equal(output.match(/a=t,/g)?.length, 1);
    assert.match(output, /^│.*\x1b\[10X.*\x1b\[10C\x1b\[0m│/s);
    assert.ok(!output.includes('\u{10EEEE}'));
});

test('it does not matter where the output is cut', () => {
    const bytes = Buffer.from(`${SEND}a\x1b[1mb${COLOR}${cells(0, 0, 10)}\x1b[0m end`);
    for (let size = 1; size < 40; size++) {
        const images = new PlaceholderImages(assert.fail);
        const decoder = new StringDecoder('utf8');
        let output = '';
        for (let at = 0; at < bytes.length; at += size) {
            output += images.translate(decoder.write(bytes.subarray(at, at + size)));
        }
        const width = drawn(output).reduce((sum, part) => sum + Number(/c=(\d+)/.exec(part)![1]), 0);
        assert.equal(width, 10, `pieces of ${size}`);
        assert.ok(output.endsWith(' end') && output.startsWith('a\x1b[1mb'));
    }
});

test('an image from before the terminal opened leaves its place empty and is asked for', () => {
    let asked = 0;
    const output = new PlaceholderImages(() => asked++).translate(`${COLOR}${cells(0, 0, 3)}`);
    assert.equal(asked, 1);
    assert.equal(output, `${COLOR}\x1b[3X\x1b[3C`);
});

test('other graphics commands pass through', () => {
    const query = '\x1b_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA\x1b\\';
    assert.equal(new PlaceholderImages(assert.fail).translate(query), query);
});
