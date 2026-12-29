import path from 'node:path';
import { changeOf, type EditMessage } from './fileEdit.ts';
import { ShellFiles } from '../files/shellFiles.ts';
import type { Origin, Step } from '../core/step.ts';
import { readText } from '../files/textFile.ts';

type HookSession = { session_id: string; cwd: string; permission_mode: string };

type ShellMessage = {
    tool_name: 'Bash' | 'PowerShell';
    tool_use_id: string;
    tool_input: { command: string };
    tool_response?: { stdout: string };
    // Claude Code sends this instead of a response when the command failed.
    error?: string;
};

type ReadMessage = {
    tool_name: 'Read';
    tool_response:
        | { type: 'text'; file: { filePath: string; startLine: number; numLines: number } }
        | { type: 'image' | 'pdf' | 'notebook' };
};

export type HookMessage = HookSession & { hook_event_name: string } & (EditMessage | ShellMessage | ReadMessage);

export class AgentHooks {
    #shell = new ShellFiles();

    async stepsOf(message: HookMessage, herdrTerminal: string): Promise<Step[]> {
        const origin = originOf(message, herdrTerminal);
        switch (message.tool_name) {
            case 'Edit':
            case 'Write': {
                const change = changeOf(message);
                this.#shell.note(change);
                return [{ kind: 'change', ...origin, ...change }];
            }
            case 'Read': {
                if (message.tool_response.type !== 'text') return [];
                const { startLine, numLines } = message.tool_response.file;
                const filePath = path.resolve(message.tool_response.file.filePath);
                const text = await readText(filePath);
                if (!text || numLines === 0) return [];
                const ranges = [{ start: startLine - 1, end: startLine + numLines - 2 }];
                return [{ kind: 'read', ...origin, filePath, text, ranges }];
            }
            case 'Bash':
            case 'PowerShell': {
                const { tool_use_id: id, tool_input, tool_response, error, cwd } = message;
                if (message.hook_event_name === 'PreToolUse') {
                    await this.#shell.before(id, tool_input.command, cwd);
                    return [];
                }
                const output = tool_response?.stdout ?? error ?? '';
                const { reads, changes } = await this.#shell.after(id, tool_input.command, cwd, output);
                return [
                    ...reads.map((read): Step => ({ kind: 'read', ...origin, ...read })),
                    ...changes.map((change): Step => ({ kind: 'change', ...origin, ...change })),
                ];
            }
        }
    }
}

function originOf({ session_id, cwd, permission_mode }: HookSession, herdrTerminal: string): Origin {
    return { agentId: herdrTerminal || session_id, cwd, mode: permission_mode };
}
