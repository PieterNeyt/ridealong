import * as vscode from 'vscode';
import type { Agents } from '../core/agents.ts';

export class StepBar implements vscode.Disposable {
    #problem: string | undefined;
    #previous = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 3);
    #current = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 2);
    #next = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1);

    constructor() {
        this.#previous.text = '$(arrow-left)';
        this.#previous.tooltip = 'Previous step';
        this.#previous.command = 'ridealong.previous';
        this.#next.command = 'ridealong.next';
        this.#next.tooltip = 'Next step';
        this.#current.show();
    }

    update(agents: Agents, following: boolean, paused: boolean): void {
        if (this.#problem) {
            this.#current.text = '$(debug-disconnect) Ridealong: not listening';
            this.#current.tooltip = this.#problem;
            this.#current.command = undefined;
            return;
        }
        const agent = agents.followed;
        const { currentIndex = -1, size = 0, unseen = 0 } = agent?.queue ?? {};
        const steps = size > 0 ? ` ${currentIndex + 1}/${size}` : '';
        this.#current.text = `$(${following ? 'eye' : 'eye-closed'}) ${agent?.name ?? 'Ridealong'}${steps}${paused ? ' (paused, click to continue)' : ''}`;
        this.#current.tooltip = followHint(following, paused);
        this.#current.command = following && !paused ? 'ridealong.stopFollowing' : 'ridealong.startFollowing';
        this.#next.text = unseen > 0 ? `$(arrow-right) ${unseen} new` : '$(arrow-right)';
        for (const button of [this.#previous, this.#next]) {
            if (size > 0) button.show();
            else button.hide();
        }
    }

    setProblem(reason: string | undefined): void {
        this.#problem = reason;
    }

    dispose(): void {
        for (const item of [this.#previous, this.#current, this.#next]) item.dispose();
    }
}

function followHint(following: boolean, paused: boolean): string {
    if (!following) return 'Not following: VS Code stays where you are. Click to follow the agent.';
    if (paused) return 'Paused because you moved around. Click, or go back to the chat of the agent, to continue.';
    return 'Following: VS Code shows each file the agent reads or changes. Click to stop.';
}
