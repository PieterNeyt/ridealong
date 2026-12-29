import { homedir } from 'node:os';
import path from 'node:path';

export const CLAUDE_FOLDER = process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude');
