import * as vscode from 'vscode';
import type { Herdr } from '../herdr/herdr.ts';
import { isSeen, seenLabel } from '../herdr/seen.ts';
import type { AgentTerminals } from './agentTerminals.ts';

export async function markSeen(terminals: AgentTerminals, herdr: Herdr): Promise<void> {
    const id = terminals.agentOf(vscode.window.activeTerminal);
    const terminal = id && vscode.window.state.focused ? herdr.terminal(id) : undefined;
    if (terminal?.status?.state !== 'done' || isSeen(terminal)) return;
    await herdr.label(terminal.address, seenLabel(terminal));
}
