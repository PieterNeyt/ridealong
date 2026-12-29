import * as vscode from 'vscode';
import type { Agents } from '../core/agents.ts';
import { Attention } from '../core/attention.ts';
import { playSound } from './sounds.ts';

export class Alerts {
    #attention = new Attention();
    #view: vscode.TreeView<unknown>;
    #mediaFolder: string;
    #onError: (error: unknown) => void;

    constructor(view: vscode.TreeView<unknown>, mediaFolder: string, onError: (error: unknown) => void) {
        this.#view = view;
        this.#mediaFolder = mediaFolder;
        this.#onError = onError;
    }

    update(agents: Agents, mayPlaySound: boolean): void {
        const waiting = agents.all.filter(({ herdr }) => herdr?.state === 'blocked').length;
        this.#view.badge = waiting > 0 ? { value: waiting, tooltip: `Agents that need you: ${waiting}` } : undefined;
        const alert = this.#attention.update(agents);
        const isOn = vscode.workspace.getConfiguration('ridealong').get('sounds');
        if (alert && isOn && mayPlaySound) playSound(alert, this.#mediaFolder, this.#onError);
    }
}
