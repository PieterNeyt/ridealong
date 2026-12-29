import * as vscode from 'vscode';
import type { Agent, Agents } from '../core/agents.ts';
import type { Herdr } from '../herdr/herdr.ts';
import { pickAgentFolder } from './agentFolder.ts';
import type { AgentTerminals } from './agentTerminals.ts';
import type { Recovery } from './recovery.ts';

export class AgentCommands {
    #agents: Agents;
    #terminals: AgentTerminals;
    #recovery: Recovery;
    #herdr: Herdr;

    constructor(agents: Agents, terminals: AgentTerminals, recovery: Recovery, herdr: Herdr) {
        this.#agents = agents;
        this.#terminals = terminals;
        this.#recovery = recovery;
        this.#herdr = herdr;
    }

    async start(folder: string | undefined, spaceId: string): Promise<void> {
        const cwd = await pickAgentFolder(folder);
        if (!cwd) return;
        const id = await this.#herdr.startAgent(cwd, spaceId);
        this.#agents.follow(id);
        this.#terminals.show(id, this.#agents.get(id)?.name ?? 'claude', 'claude\r');
    }

    openTerminal({ id, name, herdr }: Agent): void {
        if (!herdr || !this.#herdr.isConnected) return;
        this.#terminals.show(id, name);
        this.#recovery.offerResume(id);
    }

    async sendMessage(agent: Agent, about = ''): Promise<void> {
        const text = await vscode.window.showInputBox({ prompt: `Message to ${agent.name}`, ignoreFocusOut: true });
        if (text) await this.#herdr.send(agent.id, about + text);
    }

    async askAboutCode(): Promise<void> {
        const editor = vscode.window.activeTextEditor;
        const agent = this.#agents.followed;
        if (!editor || !agent?.herdr?.isAgent) {
            void vscode.window.showInformationMessage('First choose an agent in the Ridealong view.');
            return;
        }
        const { document, selection } = editor;
        const range = selection.isEmpty ? document.lineAt(selection.active.line).range : selection;
        const place = `${document.uri.fsPath}:${range.start.line + 1}`;
        await this.sendMessage(agent, `About ${place}\n\n${document.getText(range)}\n\n`);
    }
}
