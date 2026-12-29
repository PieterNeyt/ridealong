# Ridealong

Follow your [Claude Code](https://code.claude.com/docs) agents live in VS Code: every file they read and change, at your own pace.

![An agent's change as a diff, its steps on the left and its chat below](docs/follow.png)

Ridealong is a personal open source project. It is not made, endorsed or supported by Anthropic or herdr.
You use your own Claude Code, with your own login.

## What you get

| | |
|---|---|
| **Live diffs** | Each change opens by itself, with the branch and worktree it was made in. |
| **What it reads** | Files the agent reads open too, with the lines it saw marked. |
| **Shell commands count** | A change made by `sed`, a script or a formatter shows up like any other edit. |
| **Your own pace** | Scroll, click or go back a step and it pauses. Steps queue up until you continue. |
| **Several agents** | Click another agent to follow that one instead. |

With [herdr](https://herdr.dev) you can also steer the agents without leaving VS Code: their chats as terminals (images
included), their status, a sound when one needs you, messages, new agents, and a resume command that is ready after a crash.

<table>
<tr>
<td width="30%"><img src="docs/agents.png" alt="Agents with their status and steps"></td>
<td><img src="docs/read.png" alt="A file the agent read, with the lines marked"></td>
</tr>
<tr>
<td>Agents by space, with their steps. Red needs you, blue is done, green is idle, yellow is working.</td>
<td>A file the agent read. The marked lines are what it saw.</td>
</tr>
</table>

## Install

You need VS Code 1.100 or newer, [Claude Code](https://code.claude.com/docs/en/setup) and `git`.

1. Download `ridealong-<version>.vsix` from the [latest release](https://github.com/PieterNeyt/ridealong/releases/latest).
2. In VS Code, open the Extensions view, choose **... > Install from VSIX...** and pick the file.
   Or run `code --install-extension ridealong-<version>.vsix`.
3. Click the Ridealong icon in the activity bar, then the eye at the top of the view to start following.
4. Use Claude Code as always, in any terminal on the same computer. The agent appears at its first step.

There is nothing else to set up. Updating is installing the newer file.

### With herdr (optional)

Install [herdr](https://herdr.dev/download/) and make sure `hc --version` works in a terminal. Ridealong connects by
itself when VS Code starts. If you installed herdr while VS Code was open, restart VS Code.

### Extras (optional)

<details>
<summary>Talk to an agent</summary>

Click the microphone. Ridealong offers to install Microsoft's
[VS Code Speech](https://marketplace.visualstudio.com/items?itemName=ms-vscode.vscode-speech), which listens on your own
computer. For another language than English, install its language pack and set `accessibility.voice.speechLanguage`.
</details>

<details>
<summary>See how much of your Claude limits is left</summary>

Claude Code only gives its limits to a status line. Save [`extras/usage-status-line.mjs`](extras/usage-status-line.mjs) and
add this to `~/.claude/settings.json`. It needs Node.js.

```json
"statusLine": { "type": "command", "command": "node /path/to/usage-status-line.mjs" }
```
</details>

<details>
<summary>Follow the agent you click in the herdr app</summary>

Copy [`extras/herdr-mod/ridealong`](extras/herdr-mod/ridealong) to `~/.config/herdr-app/mods/ridealong` and add this block
to the last column of your layout in `~/.config/herdr-app/layouts`:

```json
{ "id": "ridealong", "type": "block", "content": { "mod": "ridealong" }, "size": { "px": 1 } }
```
</details>

<details>
<summary>Let agents message each other through herdr</summary>

Copy [`extras/skills/message-agents`](extras/skills/message-agents) to `~/.claude/skills/message-agents`.
</details>

## Use

| Action | How |
|---|---|
| Follow, or stop | The eye, at the top of the view or in the status bar |
| Next or previous step | `Alt+Right` and `Alt+Left`, or the arrows |
| Go to a step | Click it below the agent |
| Continue after a pause | Click the status bar, or go back to the chat of the agent |
| Open the real file | **Open File**, above the editor |
| Ask about code (herdr) | Select it, right-click, **Ask the Agent About This Code** |

One setting: `ridealong.sounds` turns the sounds off.

## What it does on your computer

- While VS Code is open, Ridealong adds three [hooks](https://code.claude.com/docs/en/hooks) to
  `~/.claude/settings.json`. When you close VS Code it takes them out again. Your other settings stay as they are.
- Claude Code then reports each step to `127.0.0.1:47831`. Ridealong itself sends nothing over the internet.
- What it shows is kept in memory only, and is gone when you close the window.
- In herdr it labels each terminal with the Claude session in it, to be able to resume it.

## Limits

- One window follows at a time. Close it and another open window takes over within a second.
- Agents have to run on the computer where VS Code runs, so not over SSH, in WSL or in a container.
- After a shell command it does not show deleted files, files over 1 MB, `.log` files, or files written later by a
  background process. A file only found by a recursive search does not count as read.
- Two agents that change the same folder at the same moment can be mixed up after a shell command.
- Built and used on Windows. On Linux the build and the tests pass, but nobody has used it there yet. macOS is untested.

**Every session shows a hook error?** VS Code crashed or was killed, so the hooks stayed behind. Open it and close it normally.

## How it works

```mermaid
sequenceDiagram
    participant C as Claude Code
    participant S as Ridealong server
    participant F as Files
    participant Q as Step queue
    participant V as VS Code editor

    C->>S: about to run a command
    S->>F: remember the files it could touch
    S-->>C: go ahead
    C->>C: runs the command
    C->>S: finished, with its output
    S->>F: what changed, and which lines were printed?
    S->>Q: add the steps
    alt following
        Q->>V: open the newest step
    else paused or not following
        Q->>Q: wait for you
    end
```

For its own Read, Edit and Write tools Claude Code reports the exact file and text, so those skip the comparison.

### Architecture

A functional core with a thin shell around it. The core decides what is a step, who is followed and when to pause. It knows
nothing of VS Code, Claude Code or herdr, so it is tested without them. Dependencies only point inwards, and
[a test](test/layers.test.ts) fails when one does not.

```mermaid
flowchart TB
    ext["extension.ts<br/>wires everything together"]
    ui["ui<br/>list, diffs, terminals, status bar"]
    herdr["herdr<br/>connection, spaces, images"]
    claude["claude<br/>hooks, local server"]
    files["files<br/>what a command read or changed"]
    core["core<br/>steps, queue, agents, follower"]

    ext --> ui
    ui --> herdr
    ui --> claude
    herdr --> claude
    claude --> files
    files --> core
```

Each layer may also use the ones further down.

| Choice | Instead of | Why |
|---|---|---|
| Functional core, layered folders | Hexagonal with an interface per dependency | The core is just as testable, without an interface for things that have one implementation |
| Events from herdr | Passing the connection through every class | Each part listens for itself and does one thing |
| One place that wires (`extension.ts`) | A dependency injection library | You can read top to bottom what depends on what |
| Hooks | Reading Claude's session files | Documented, and it arrives as the step happens |

### Stack

| | | Why |
|---|---|---|
| Language | TypeScript, strict | What the VS Code API is made for |
| Runtime | The Node.js inside VS Code | Nothing to install or start |
| Runtime dependencies | None | Small, and nothing to keep patched |
| Bundler | esbuild | One file of about 70 kB, built in milliseconds |
| Tests | `node:test` | Part of Node.js, runs TypeScript as it is |

### Kept light

Measured on one Windows laptop:

| Technique | Before | After |
|---|---|---|
| Steps compressed in memory (Brotli), 2000 changes to 50 kB files | 200 MB | 19 MB |
| Remembered files compressed, in a large repository | 13.6 MB | 4 MB |
| Line numbers computed once, to refresh a list of 2000 steps | 137 ms | under 1 ms |
| A folder read once, wait before each later command in a full temp folder | 1.2 s | under 1 ms |

## Develop

Needs Node.js 24.

```sh
npm install
npm test
npm run build
npm run package
```

`npm run package` makes the `.vsix`. To try a build without installing it: `code --extensionDevelopmentPath=<this folder>`.

## Licence

[MIT](LICENSE). Claude and Claude Code are trademarks of Anthropic.
