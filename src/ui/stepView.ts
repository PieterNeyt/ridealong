import path from 'node:path';
import * as vscode from 'vscode';
import type { Agent, Agents } from '../core/agents.ts';
import { checkoutOf } from '../files/git.ts';
import { textsOf, type QueuedStep } from '../core/stepQueue.ts';

export const SCHEME = 'ridealong';

const readLines = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: new vscode.ThemeColor('editor.wordHighlightBackground'),
    overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.wordHighlightForeground'),
});

type Side = 'before' | 'after';
type Source = { agentId: string; index: number; side: Side };

export function registerStepContent(agents: Agents): vscode.Disposable {
    return vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
        provideTextDocumentContent(uri) {
            const { agentId, index, side } = JSON.parse(uri.query) as Source;
            const step = agents.get(agentId)?.queue.at(index);
            return step && textsOf(step)[side];
        },
    });
}

export async function showStep(agent: Agent, preserveFocus: boolean): Promise<void> {
    const index = agent.queue.currentIndex;
    const step = agent.queue.current;
    if (!step) return;
    const side = (side: Side) =>
        vscode.Uri.file(step.filePath).with({
            scheme: SCHEME,
            query: JSON.stringify({ agentId: agent.id, index, side } satisfies Source),
        });
    if (step.kind === 'read') {
        const options = { preview: true, preserveFocus, selection: lineRange(step) };
        const editor = await vscode.window.showTextDocument(side('after'), options);
        editor.setDecorations(readLines, step.ranges.map(({ start, end }) => new vscode.Range(start, 0, end, 0)));
        return;
    }
    const checkout = await checkoutOf(step.filePath);
    await vscode.commands.executeCommand(
        'vscode.diff',
        side('before'),
        side('after'),
        `${path.basename(step.filePath)} (${checkout}, ${index + 1}/${agent.queue.size})`,
        { preview: true, preserveFocus, selection: lineRange(step) },
    );
}

export async function openFile(step: QueuedStep): Promise<void> {
    await vscode.window.showTextDocument(vscode.Uri.file(step.filePath), {
        preview: false,
        selection: lineRange(step),
    });
}

function lineRange({ line }: QueuedStep): vscode.Range {
    return new vscode.Range(line, 0, line, 0);
}
