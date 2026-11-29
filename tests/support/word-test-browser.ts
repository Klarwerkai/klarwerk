import { beforeEach, vi } from "vitest";

// The Word fixture runs German scenarios unless the case sets an Office language
// or chooses a pane language. jsdom shares its WebView and storage between cases.
const webview = (
  globalThis as {
    window?: { navigator: { language: string }; localStorage: { removeItem(key: string): void } };
  }
).window;
if (webview) {
  beforeEach(({ onTestFinished }) => {
    const language = vi.spyOn(webview.navigator, "language", "get").mockReturnValue("de-DE");
    webview.localStorage.removeItem("kw.sprache");
    onTestFinished(() => {
      language.mockRestore();
      webview.localStorage.removeItem("kw.sprache");
    });
  });
}
