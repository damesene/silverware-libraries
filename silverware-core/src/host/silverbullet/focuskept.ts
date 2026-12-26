// SilverBullet takes its editor for focused while the focus is anywhere in its editor's content, a field in a widget
// of ours too (3.0.0's client/components/keyboard_bar.tsx `useEditorFocused`: `contentDOM.contains(activeElement)`,
// read at each `focusin` and `focusout` reaching the document, bubbling; its edge alike, 2026-12-04). Where an
// on-screen keyboard is up, or a key of a hardware one was once seen while none was (its `keyboard_viewport.ts`
// `hardwareKeyboard`: any Enter or arrow over plain http, where no keyboard is measured, sets it for the session),
// each time that focus begins, and as the keyboard shows or the view resizes, it scrolls its editor to its own cursor,
// wherever that was left: the page jumped as a table's cell, a grid's cell or a database's field took the focus, and
// CodeMirror took the widget out of the page as it went out of view, the field with what was typed in it.
//
// So a focus in a widget of ours is not told to it: its `focusin` stops at the widget, bubbling (after every listener
// of the widget's own, and every capture listener: Silverware Core's surfaces, an editor's blur waiting, SilverBullet's
// own), so SilverBullet's editor is not focused for it while the focus is there, and its markup bar, whose buttons act
// on the page's text, does not show for it either. Its `focusout` goes on where the focus leaves (SilverBullet reads it
// at nothing then, the body: not focused); but where the window is left (another app, the notifications' shade) the
// browser tells a `focusout` with the focus still in the field, which SilverBullet would read as its editor focused,
// and its `focusin` coming back is stopped: that `focusout` is stopped as well. CodeMirror follows its own `focus` and
// `blur` alone, which do not bubble. Revealing a field as the on-screen keyboard shrinks the view, as SilverBullet does
// for its cursor, is the core's for every widget of ours (src/reveal.ts), Silverware Table's cell its own.
//
// One place for every widget of ours (`ownWidget`, src/widgets.ts: Silverware Chart's, Database's, Layout's grids,
// Silverware Table's tables), what is focused in it a field registered with the surfaces or not (a table's cell is a
// plain input). A listener on the widget itself, so a widget drawn anew is kept as the plugin marks it, whatever
// SilverBullet does with its editor's element.

// Its Browse mode on a phone (its `touch_mode.ts`, after 3.0.1: the page read without the on-screen keyboard, its
// editor's content not editable, the widgets usable still) needs one thing more. CodeMirror takes the document's
// selection for its cursor wherever it is in a content not editable, a field in a widget too, unless the widget ignores
// the `selectionchange` telling it (SilverBullet's do). A cell of ours changes its DOM as it is tapped and takes the
// focus at once, so CodeMirror reads the DOM changed, and the selection with it, before the browser tells that event:
// its cursor went into the widget, which SilverBullet then showed as its markdown, the field gone with what was typed.
// So the event is told before CodeMirror reads anything: as the focus comes, and as a press is let go (the browser puts
// the selection where it was pressed after the focus, and the click that opens a grid's cell comes next).

// The content of SilverBullet's editor (CodeMirror's)
const PAGE_CONTENT = "#sb-main .cm-content";

// (One function each: added again as a widget is marked again, each is added once)
const keptFromHost = (event: Event): void => {
  event.stopPropagation();
  selectionTold(event);
};
// (The selection in the widget told to CodeMirror as the widget's own, where the page is browsed)
const selectionTold = (event: Event): void => {
  const widget = event.currentTarget as Element;
  if (widget.closest(PAGE_CONTENT)?.getAttribute("contenteditable") === "false") widget.ownerDocument.dispatchEvent(new Event("selectionchange"));
};
// (The focus still in the widget: the window left, the field keeping it)
const leftWithin = (event: Event): void => {
  const widget = event.currentTarget as Element;
  const active = widget.ownerDocument.activeElement;
  if (active && widget.contains(active)) event.stopPropagation();
};

/** The focus in a widget of ours kept from SilverBullet's taking its editor for focused */
export function keepFocusFromHost(widget: Element): void {
  widget.addEventListener("focusin", keptFromHost);
  widget.addEventListener("focusout", leftWithin);
  // (Capturing: before the widget's own listeners change anything)
  widget.addEventListener("mouseup", selectionTold, true);
}
