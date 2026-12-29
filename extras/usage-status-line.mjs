import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const folder = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude');
const { rate_limits: limits } = JSON.parse(readFileSync(0, 'utf8'));
if (limits) {
    writeFileSync(join(folder, 'usage.json'), JSON.stringify(limits));
    const left = (limit) => (limit ? `${Math.round(100 - limit.used_percentage)}%` : '?');
    console.log(`left: ${left(limits.five_hour)} session, ${left(limits.seven_day)} week`);
}
