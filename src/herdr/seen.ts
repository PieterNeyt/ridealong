import type { HerdrTerminal } from './state.ts';

const SEEN_LABEL = 'herdr.seen';

export function isSeen({ status, labels, turn }: HerdrTerminal): boolean {
    return status?.state === 'done' && Number(labels[SEEN_LABEL] ?? -1) >= turn;
}

export function seenLabel({ turn }: HerdrTerminal): Record<string, string> {
    return { [SEEN_LABEL]: String(turn) };
}
