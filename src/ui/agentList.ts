import path from 'node:path';
import * as vscode from 'vscode';
import type { Agent, Agents, Space } from '../core/agents.ts';

export type SpaceRow = { kind: 'space'; space: Space };
export type AgentRow = { kind: 'agent'; agent: Agent };
type StepRow = { kind: 'step'; agent: Agent; index: number };
type Row = SpaceRow | AgentRow | StepRow;

const { None, Collapsed, Expanded } = vscode.TreeItemCollapsibleState;

const STATES: Record<string, { label: string; color: string }> = {
    working: { label: 'working', color: 'charts.yellow' },
    blocked: { label: 'needs you', color: 'charts.red' },
    error: { label: 'error', color: 'charts.red' },
    done: { label: 'done', color: 'charts.blue' },
    idle: { label: 'idle', color: 'charts.green' },
    stopped: { label: 'stopped, open to resume', color: 'disabledForeground' },
};

export class AgentList implements vscode.TreeDataProvider<Row> {
    #agents: Agents;
    #changed = new vscode.EventEmitter<void>();
    onDidChangeTreeData = this.#changed.event;

    constructor(agents: Agents) {
        this.#agents = agents;
    }

    refresh(): void {
        this.#changed.fire();
    }

    getChildren(row?: Row): Row[] {
        switch (row?.kind) {
            case undefined:
                return [
                    ...this.#agents.spaces.map((space): Row => ({ kind: 'space', space })),
                    ...this.#agents.in(undefined).map(agentRow),
                ];
            case 'space':
                return this.#agents.in(row.space).map(agentRow);
            case 'agent':
                return newestFirst(row.agent);
            case 'step':
                return [];
        }
    }

    getTreeItem(row: Row): vscode.TreeItem {
        switch (row.kind) {
            case 'space':
                return spaceItem(row.space);
            case 'agent':
                return agentItem(row.agent, row.agent.id === this.#agents.followedId);
            case 'step':
                return stepItem(row);
        }
    }
}

function newestFirst(agent: Agent): Row[] {
    const newest = agent.queue.size - 1;
    return Array.from({ length: agent.queue.size }, (_, offset) => ({ kind: 'step', agent, index: newest - offset }));
}

function agentRow(agent: Agent): Row {
    return { kind: 'agent', agent };
}

function spaceItem(space: Space): vscode.TreeItem {
    const item = new vscode.TreeItem(space.name, Expanded);
    item.id = space.id;
    item.contextValue = 'space';
    item.tooltip = space.folder;
    item.iconPath = new vscode.ThemeIcon('folder');
    return item;
}

function agentItem(agent: Agent, followed: boolean): vscode.TreeItem {
    const { queue, herdr, name, mode } = agent;
    const isUnfolded = followed && queue.size > 0;
    const item = new vscode.TreeItem(
        { label: name, highlights: followed ? [[0, name.length]] : [] },
        isUnfolded ? Expanded : queue.size > 0 ? Collapsed : None,
    );
    item.id = isUnfolded ? `${agent.id}/followed` : agent.id;
    item.contextValue = herdr?.isAgent ? 'herdrAgent' : 'agent';
    const state = STATES[herdr?.state ?? ''];
    const isShell = herdr && !herdr.isAgent && !state;
    item.description = [state?.label, queue.unseen > 0 && `${queue.unseen} new`, herdr?.doing]
        .filter(Boolean)
        .join(' · ');
    item.tooltip = [
        name,
        state && `Status: ${state.label}`,
        herdr?.doing,
        mode && `Mode at last step: ${mode}`,
        `Folder: ${agent.folder}`,
        `Address: ${agent.id}`,
    ]
        .filter(Boolean)
        .join('\n');
    item.iconPath = agentIcon(isShell, state?.color);
    item.command = { command: 'ridealong.open', title: 'Open Agent', arguments: [agent.id] };
    return item;
}

function agentIcon(isShell: boolean | undefined, color: string | undefined): vscode.ThemeIcon {
    if (isShell) return new vscode.ThemeIcon('terminal');
    if (!color) return new vscode.ThemeIcon('circle-outline');
    return new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor(color));
}

function stepItem({ agent, index }: StepRow): vscode.TreeItem {
    const step = agent.queue.at(index)!;
    const item = new vscode.TreeItem(path.basename(step.filePath));
    item.id = `${agent.id}/${index}`;
    item.description = `${step.kind === 'read' ? 'read' : 'changed'}, line ${step.line + 1}`;
    item.tooltip = step.filePath;
    item.iconPath = new vscode.ThemeIcon(index === agent.queue.currentIndex ? 'eye' : step.kind === 'read' ? 'book' : 'diff');
    item.command = { command: 'ridealong.showStep', title: 'Show Step', arguments: [agent.id, index] };
    return item;
}
