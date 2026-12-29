import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { HookMessage } from './agentHooks.ts';

export const PORT = 47831;

type HerdrFocus = { terminal: string | null };

type Handlers = {
    onHook: (message: HookMessage, herdrTerminal: string) => Promise<void>;
    onFocus: (focus: HerdrFocus) => void;
    onError: (error: unknown) => void;
};

export function createAgentServer({ onHook, onFocus, onError }: Handlers): Server {
    return createServer((request, response) => {
        if (!isLocalTool(request)) {
            response.writeHead(403).end();
            return;
        }
        const chunks: Buffer[] = [];
        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('error', onError);
        request.on('end', async () => {
            try {
                const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                const mustAgentWait = message.hook_event_name === 'PreToolUse';
                if (!mustAgentWait) response.writeHead(204).end();
                if (request.url === '/focus') onFocus(message);
                else await onHook(message, String(request.headers['x-herdr-terminal'] ?? ''));
            } catch (error) {
                onError(error);
            }
            if (!response.headersSent) response.writeHead(204).end();
        });
    });
}

// A web page that reaches localhost always sends an Origin or a non-JSON content type.
function isLocalTool({ method, headers }: IncomingMessage): boolean {
    return (
        method === 'POST' &&
        headers.origin === undefined &&
        headers['content-type'] === 'application/json' &&
        headers.host?.split(':')[0] === '127.0.0.1'
    );
}
