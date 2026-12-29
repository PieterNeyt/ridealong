import { View, div } from "gpui-kit";
import { checking, focused } from "herdr";

export default class Ridealong extends View {
  render(cx) {
    const terminal = focused()?.terminal ?? null;
    if (terminal !== this.sent && !checking()) {
      this.sent = terminal;
      cx.spawn(() => send(JSON.stringify({ terminal })));
    }
    return div().size_full();
  }
}

async function send(body) {
  try {
    await fetch("http://127.0.0.1:47831/focus", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
  } catch {
    // VS Code is closed.
  }
}
