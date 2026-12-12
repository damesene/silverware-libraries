// SilverBullet's elements a click held back while its markdown is shown as written is told by (shared/syntaxmode.ts):
// the editor's text and what in it is no text of the page (whether the mode is on is Silverware Core's, `page.syntaxMode`)
import type { SyntaxModePage } from "../../../../shared/syntaxmode.ts";

export const SILVERBULLET_SYNTAX_PAGE: SyntaxModePage = {
  text: "#sb-main .cm-content",
  notText: '[contenteditable="false"], .sb-lua-directive-block, .sb-inline-content, .cm-widgetBuffer',
};
