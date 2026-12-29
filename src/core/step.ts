export type LineRange = { start: number; end: number };
export type TextChange = { filePath: string; before: string; after: string };
export type TextRead = { filePath: string; text: string; ranges: LineRange[] };
export type Origin = { agentId: string; cwd: string; mode: string };

export type Step = Origin & (({ kind: 'change' } & TextChange) | ({ kind: 'read' } & TextRead));

export function firstLine(step: Step): number {
    return step.kind === 'read' ? step.ranges[0]!.start : firstChangedLine(step.before, step.after);
}

export function firstChangedLine(before: string, after: string): number {
    const oldLines = before.split('\n');
    const newLines = after.split('\n');
    const line = newLines.findIndex((text, index) => text !== oldLines[index]);
    return line === -1 ? newLines.length - 1 : line;
}
