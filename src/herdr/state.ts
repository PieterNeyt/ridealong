export type HerdrTerminal = {
    address: string;
    title: string;
    name: string | null;
    cwd: string;
    foreground: { name: string; cwd: string; pid: number } | null;
    parent: string | null;
    labels: Record<string, string>;
    reported: boolean;
    finished_ms: number | null;
    status: { state: string; msg?: string } | null;
    status_ms: number | null;
    turn: number;
    cols: number;
    rows: number;
};

export type HerdrTerminals = Map<string, HerdrTerminal>;
export type HerdrSpace = { id: string; name: string; tabs: { id: string }[] };
export type HerdrState = { terminals: HerdrTerminals; spaces: HerdrSpace[] };

export type HerdrEvent = { type: string; terminal: string; data: unknown };

export function applyEvent(terminals: HerdrTerminals, { type, terminal: address, data }: HerdrEvent): void {
    const terminal = terminals.get(address);
    if (type === 'removed') terminals.delete(address);
    else if (type === 'created' || type === 'restarted') terminals.set(address, data as HerdrTerminal);
    else if (terminal && type === 'foreground') terminal.foreground = data as HerdrTerminal['foreground'];
    else if (terminal) Object.assign(terminal, data);
}
