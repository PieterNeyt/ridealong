import path from 'node:path';
import * as vscode from 'vscode';
import { worktreesOf } from '../files/git.ts';

export async function pickAgentFolder(root: string | undefined): Promise<string | undefined> {
    const browse = { label: '$(folder-opened) Other folder...', description: '', folder: undefined };
    const worktrees = (root ? await worktreesOf(root) : []).map(({ folder, branch }) => ({
        label: path.basename(folder),
        description: branch,
        folder,
    }));
    const choice = await vscode.window.showQuickPick([...worktrees, browse], {
        placeHolder: 'Where should the new agent work?',
        matchOnDescription: true,
        ignoreFocusOut: true,
    });
    if (choice !== browse) return choice?.folder;
    const picked = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false });
    return picked?.[0]?.fsPath;
}
