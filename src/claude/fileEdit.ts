import type { TextChange } from '../core/step.ts';

type Edit = { filePath: string; oldString: string; newString: string; originalFile: string | null; replaceAll: boolean };
type Write = { filePath: string; content: string; originalFile: string | null };

export type EditMessage = { tool_name: 'Edit'; tool_response: Edit } | { tool_name: 'Write'; tool_response: Write };

export function changeOf(message: EditMessage): TextChange {
    switch (message.tool_name) {
        case 'Edit':
            return applyEdit(message.tool_response);
        case 'Write': {
            const { filePath, content, originalFile } = message.tool_response;
            return { filePath, before: originalFile ?? '', after: content };
        }
    }
}

function applyEdit({ filePath, oldString, newString, originalFile: before, replaceAll }: Edit): TextChange {
    if (before === null || !before.includes(oldString)) throw new Error(`Cannot rebuild the edit of ${filePath}`);
    const after = replaceAll ? before.replaceAll(oldString, () => newString) : before.replace(oldString, () => newString);
    return { filePath, before, after };
}
