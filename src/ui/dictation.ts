import * as vscode from 'vscode';

const SPEECH_EXTENSION = 'ms-vscode.vscode-speech';

export async function startDictation(): Promise<void> {
    if (!vscode.extensions.getExtension(SPEECH_EXTENSION)) {
        const install = 'Install';
        const choice = await vscode.window.showInformationMessage(
            'Talking to an agent needs the VS Code Speech extension by Microsoft. It listens on your own computer.',
            install,
        );
        if (choice !== install) return;
        await vscode.commands.executeCommand('workbench.extensions.installExtension', SPEECH_EXTENSION);
    }
    await vscode.commands.executeCommand('workbench.action.terminal.startVoice');
}

export async function stopDictation(): Promise<void> {
    await vscode.commands.executeCommand('workbench.action.terminal.stopVoice');
}
