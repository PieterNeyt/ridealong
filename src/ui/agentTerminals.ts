import * as vscode from 'vscode';
import { AgentPty } from './agentPty.ts';
import type { Herdr } from '../herdr/herdr.ts';

const OPEN = 'openTerminals';

export class AgentTerminals implements vscode.Disposable {
    #herdr: Herdr;
    #memory: vscode.Memento;
    #terminals = new Map<string, { terminal: vscode.Terminal; pty: AgentPty }>();
    #used = new vscode.EventEmitter<string>();
    onDidUse = this.#used.event;
    #closed = vscode.window.onDidCloseTerminal((closed) => {
        const id = this.agentOf(closed);
        if (!id) return;
        this.#terminals.delete(id);
        if (closed.exitStatus?.reason === vscode.TerminalExitReason.User) this.#remember();
    });

    constructor(herdr: Herdr, memory: vscode.Memento) {
        this.#herdr = herdr;
        this.#memory = memory;
        herdr.on('change', () => this.#passSizes());
    }

    show(id: string, name: string, firstInput?: string): void {
        this.#open(id, name, firstInput).show();
        this.#terminals.get(id)?.pty.useHere();
    }

    get remembered(): string[] {
        return this.#memory.get<string[]>(OPEN, []);
    }

    restore(id: string, name: string, isFollowed: boolean): void {
        const terminal = this.#open(id, name);
        if (isFollowed) terminal.show(true);
    }

    #open(id: string, name: string, firstInput?: string): vscode.Terminal {
        const open = this.#terminals.get(id);
        if (open) return open.terminal;
        const pty = new AgentPty(this.#herdr, id, () => this.#used.fire(id), firstInput);
        const terminal = vscode.window.createTerminal({ name, pty, iconPath: new vscode.ThemeIcon('eye') });
        this.#terminals.set(id, { terminal, pty });
        this.#remember();
        return terminal;
    }

    #remember(): void {
        void this.#memory.update(OPEN, [...this.#terminals.keys()]);
    }

    offer(id: string, command: string): void {
        void this.#terminals.get(id)?.pty.offer(command);
    }

    #passSizes(): void {
        for (const [id, { pty }] of this.#terminals) {
            const terminal = this.#herdr.terminal(id);
            if (terminal) pty.onSize({ columns: terminal.cols, rows: terminal.rows });
        }
    }

    isOpen(id: string): boolean {
        return this.#terminals.has(id);
    }

    agentOf(terminal: vscode.Terminal | undefined): string | undefined {
        for (const [id, open] of this.#terminals) if (open.terminal === terminal) return id;
        return undefined;
    }

    dispose(): void {
        this.#closed.dispose();
    }
}
