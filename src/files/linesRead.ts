import type { LineRange } from '../core/step.ts';

const LINE_NUMBER = /^(?:\S*?[:-])?\s*\d+[:\t-]/;

export function linesRead(text: string, output: string): LineRange[] {
    const lines = text.split('\n').map((line) => line.trimEnd());
    const printed = output.split('\n').map((line) => line.trimEnd());
    const places = new Map<string, number>();
    lines.forEach((line, index) => places.set(line, places.has(line) ? -1 : index));
    const isRead = new Set<number>();
    const matches = (at: number, line: string | undefined) =>
        line !== undefined && (lines[at] === line || lines[at] === line.replace(LINE_NUMBER, ''));
    printed.forEach((line, index) => {
        const place = [line, line.replace(LINE_NUMBER, '')].map((shown) => places.get(shown) ?? -1).find((at) => at >= 0);
        if (place === undefined || isRead.has(place) || !/\w/.test(lines[place]!)) return;
        for (let step = 0; place + step < lines.length && matches(place + step, printed[index + step]); step++) {
            isRead.add(place + step);
        }
        for (let step = 1; place - step >= 0 && matches(place - step, printed[index - step]); step++) {
            isRead.add(place - step);
        }
    });
    return toRanges([...isRead].sort((a, b) => a - b));
}

function toRanges(numbers: number[]): LineRange[] {
    const ranges: LineRange[] = [];
    for (const line of numbers) {
        const last = ranges.at(-1);
        if (last?.end === line - 1) last.end = line;
        else ranges.push({ start: line, end: line });
    }
    return ranges;
}
