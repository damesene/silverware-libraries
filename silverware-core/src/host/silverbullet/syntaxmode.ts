// SilverBullet's mode showing the page's markdown as written (Editor: Toggle Markdown Syntax Rendering) for the core's
// page (`page.syntaxMode`, src/page.ts): its UI option asked as SilverBullet draws its widgets anew (switching the mode
// rebuilds the editor; `client/codemirror/clean.ts`, `pluginsNeededEvenWhenRenderingSyntax`: an embed's widget and a
// custom syntax's are drawn in that mode still) once a burst of them is still, and as a press in the text comes (a page
// with no widget to draw anew keeps the mark it had otherwise). One watcher of the document for every plugin.
import type { SyntaxModeSide } from "../../page.ts";

/** SilverBullet's widgets, drawn anew as the mode changes, and its editor's text */
const WIDGETS = ".sb-inline-content, .sb-lua-directive-block";
const TEXT = "#sb-main .cm-content";
/** The UI option telling whether SilverBullet shows the markdown as written */
const SYNTAX_OPTION = "markdownSyntaxRendering";
const STILL_MS = 80;

/** The mode of the document's SilverBullet, its UI option read by `uiOption` */
export function syntaxModeOf(doc: Document, uiOption: (name: string) => Promise<unknown>): SyntaxModeSide {
  return {
    shown: () => uiOption(SYNTAX_OPTION),
    watch: (listener) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const observer = new (doc.defaultView ?? window).MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) {
            if (node instanceof Element && (node.matches(WIDGETS) || node.querySelector(WIDGETS))) {
              clearTimeout(timer);
              timer = setTimeout(listener, STILL_MS);
              return;
            }
          }
      });
      observer.observe(doc.body, { childList: true, subtree: true });
      // (Before its click: a plugin holding the click back reads the mode as it comes)
      const press = (event: MouseEvent) => {
        const target = event.target instanceof Element ? event.target : (event.target as Node | null)?.parentElement;
        if (target?.closest(TEXT)) listener();
      };
      doc.addEventListener("mousedown", press, true);
      return () => {
        observer.disconnect();
        clearTimeout(timer);
        doc.removeEventListener("mousedown", press, true);
      };
    },
  };
}
