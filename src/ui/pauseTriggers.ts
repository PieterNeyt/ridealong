import * as vscode from 'vscode';
import type { Agents } from '../core/agents.ts';
import { SCHEME } from './stepView.ts';

const { Mouse, Keyboard } = vscode.TextEditorSelectionChangeKind;

export function onMovingAround(agents: Agents, pause: () => void): vscode.Disposable {
    return vscode.Disposable.from(
        vscode.window.onDidChangeTextEditorVisibleRanges((event) => {
            if (isScrolledAway(agents, event)) pause();
        }),
        vscode.window.onDidChangeTextEditorSelection(({ kind }) => {
            if (kind === Mouse || kind === Keyboard) pause();
        }),
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (editor && editor.document.uri.scheme !== SCHEME) pause();
        }),
    );
}

function isScrolledAway(agents: Agents, event: vscode.TextEditorVisibleRangesChangeEvent): boolean {
    const queue = agents.followed?.queue;
    const step = queue?.current;
    const { scheme, query } = event.textEditor.document.uri;
    if (!queue || !step || scheme !== SCHEME) return false;
    const { index, side } = JSON.parse(query);
    if (side !== 'after' || index !== queue.currentIndex) return false;
    return !event.visibleRanges.some((range) => range.start.line <= step.line && step.line <= range.end.line);
}
