import type { Herdr } from './herdr.ts';
import { runningSession, SESSION_LABEL, TITLE_LABEL } from './resume.ts';

export class SessionLabels {
    #herdr: Herdr;
    #seen = new Map<string, string>();

    constructor(herdr: Herdr) {
        this.#herdr = herdr;
    }

    async update(): Promise<void> {
        for (const terminal of this.#herdr.state.terminals.values()) {
            const { address, foreground, status, status_ms, labels, title } = terminal;
            const moment = `${foreground?.pid}/${status_ms}`;
            if (!status || this.#seen.get(address) === moment) continue;
            this.#seen.set(address, moment);
            const session = await runningSession(terminal);
            if (session && (session !== labels[SESSION_LABEL] || title !== labels[TITLE_LABEL])) {
                await this.#herdr.label(address, { [SESSION_LABEL]: session, [TITLE_LABEL]: title });
            }
        }
    }
}
