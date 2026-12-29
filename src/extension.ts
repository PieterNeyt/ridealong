import * as vscode from 'vscode';
import { AgentHooks } from './claude/agentHooks.ts';
import { installHooks, removeHooks } from './claude/claudeHooks.ts';
import { createAgentServer, PORT } from './claude/server.ts';
import { Agents } from './core/agents.ts';
import { Follower } from './core/follower.ts';
import { Herdr, newId } from './herdr/herdr.ts';
import { runningIn } from './herdr/running.ts';
import { SessionLabels } from './herdr/sessionLabels.ts';
import { AgentCommands } from './ui/agentCommands.ts';
import { AgentList, type AgentRow, type SpaceRow } from './ui/agentList.ts';
import { AgentTerminals } from './ui/agentTerminals.ts';
import { Alerts } from './ui/alerts.ts';
import { startDictation, stopDictation } from './ui/dictation.ts';
import { FollowMemory } from './ui/followMemory.ts';
import { onMovingAround } from './ui/pauseTriggers.ts';
import { Recovery } from './ui/recovery.ts';
import { markSeen } from './ui/seenMarker.ts';
import { StepBar } from './ui/stepBar.ts';
import { openFile, registerStepContent, showStep } from './ui/stepView.ts';
import { showUsage } from './ui/usageBar.ts';

const FOLLOWING = 'following';
const LISTEN_AGAIN_AFTER_MS = 1000;

export function activate(context: vscode.ExtensionContext): void {
    const log = vscode.window.createOutputChannel('Ridealong', { log: true });
    const report = (error: unknown) => log.error(String(error));
    const setContext = (name: string, value: boolean) =>
        vscode.commands.executeCommand('setContext', `ridealong.${name}`, value);

    const agents = new Agents();
    const hooks = new AgentHooks();
    const herdr = new Herdr();
    const list = new AgentList(agents);
    const view = vscode.window.createTreeView('ridealong.agents', { treeDataProvider: list });
    const alerts = new Alerts(view, context.asAbsolutePath('media'), report);
    const bar = new StepBar();
    const follower = new Follower(agents, { show: showStep, refresh }, context.globalState.get(FOLLOWING, false));
    const memory = new FollowMemory(agents, context.workspaceState);
    const sessions = new SessionLabels(herdr);

    const server = createAgentServer({
        async onHook(message, herdrTerminal) {
            const steps = await hooks.stepsOf(message, herdrTerminal);
            if (steps.length === 0) return;
            for (const step of steps) agents.add(step);
            refresh();
            void follower.catchUp();
        },
        onFocus({ terminal }) {
            if (terminal) void follower.switchTo(terminal);
        },
        onError: report,
    });
    let listeningAgain: NodeJS.Timeout | undefined;
    server.on('listening', () => {
        attempt(installHooks);
        bar.setProblem(undefined);
        refresh();
    });
    server.on('error', (error: NodeJS.ErrnoException) => {
        const isTaken = error.code === 'EADDRINUSE';
        bar.setProblem(isTaken ? 'Another VS Code window follows the agents. Close it to follow them here.' : error.message);
        refresh();
        if (isTaken) listeningAgain = setTimeout(listen, LISTEN_AGAIN_AFTER_MS);
        else report(error);
    });

    herdr.on('change', () => {
        const { spaces, running } = runningIn(herdr.state);
        agents.sync(spaces, running);
        memory.restore();
        refresh();
        alerts.update(agents, server.listening);
        sessions.update().catch(report);
    });
    herdr.on('connected', () => void setContext('herdr', true));
    herdr.on('disconnected', (reason) => {
        log.info(`herdr: ${reason}`);
        void setContext('herdr', false);
    });
    const terminals = new AgentTerminals(herdr, context.workspaceState);
    const recovery = new Recovery(agents, terminals, herdr);
    const agentCommands = new AgentCommands(agents, terminals, recovery, herdr);
    const lookedAt = () => void markSeen(terminals, herdr).catch(report);
    herdr.on('change', lookedAt);

    function attempt(action: () => void): void {
        try {
            action();
        } catch (error) {
            report(error);
        }
    }

    function refresh(): void {
        list.refresh();
        bar.update(agents, follower.following, follower.paused);
        memory.save();
    }

    function listen(): void {
        server.listen(PORT, '127.0.0.1');
    }

    async function setFollowing(value: boolean): Promise<void> {
        await setContext('following', value);
        await context.globalState.update(FOLLOWING, value);
        await follower.setFollowing(value);
    }

    async function openAgent(id: string): Promise<void> {
        memory.stopWaiting();
        await follower.open(id);
        const agent = agents.get(id);
        if (agent) agentCommands.openTerminal(agent);
    }

    function openCurrentFile(): Promise<void> | undefined {
        const step = agents.followed?.queue.current;
        return step && openFile(step);
    }

    async function speak(row?: AgentRow): Promise<void> {
        if (row?.agent) agentCommands.openTerminal(row.agent);
        await startDictation();
    }

    const command = (name: string, run: (...args: any[]) => unknown) =>
        vscode.commands.registerCommand(`ridealong.${name}`, run);
    const workspaceFolder = () => vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

    context.subscriptions.push(
        log,
        bar,
        terminals,
        herdr,
        view,
        {
            dispose() {
                clearTimeout(listeningAgain);
                if (server.listening) attempt(removeHooks);
                server.close();
            },
        },
        showUsage(report),
        registerStepContent(agents),
        onMovingAround(agents, () => follower.pause()),
        terminals.onDidUse((id) => void follower.backTo(id)),
        vscode.window.onDidChangeActiveTerminal((terminal) => {
            const id = terminals.agentOf(terminal);
            if (id) void follower.switchTo(id);
            lookedAt();
        }),
        command('open', openAgent),
        command('showStep', (id: string, index: number) => follower.showStep(id, index)),
        command('next', () => follower.next()),
        command('previous', () => follower.previous()),
        command('openFile', openCurrentFile),
        command('startFollowing', () => setFollowing(true)),
        command('stopFollowing', () => setFollowing(false)),
        command('newAgent', ({ space }: SpaceRow) => agentCommands.start(space.folder, space.id)),
        command('newSpace', () => agentCommands.start(workspaceFolder(), newId('sp'))),
        command('message', ({ agent }: AgentRow) => agentCommands.sendMessage(agent)),
        command('speak', speak),
        command('stopSpeaking', stopDictation),
        command('askAboutCode', () => agentCommands.askAboutCode()),
        command('connectHerdr', () => herdr.connect()),
    );
    void setFollowing(follower.following);
    listen();
    void herdr.connect();
}
