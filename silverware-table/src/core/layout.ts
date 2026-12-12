// Layout values shared by the core and features, and kept in step with the CSS

// Space between the top of the page's view and a header held there while the page scrolls past its table: none, the
// header at the view's top, the toolbar then over its right end (the user's decision, 2026-12-07: room kept for the
// toolbar showed as an empty band above the header inside the table's card). Kept as a value of its own, as the sticky
// module, the cell editor's reveal and the toolbar read it.
export const STICKY_GAP = 0;

// Space between the top of a box laid over the window (a table in full screen) and its header held there: room for the
// columns' letters drawn above the header and the toolbar above them (its two rows, 50px, 12px above the header:
// BAR_GAP), with a few pixels to spare. The CSS covers it with the page color, so no row shows above the header, and
// lays the table that far below the box's top (`top: 66px`, `margin-top: 66px`); keep both in step.
export const OVER_WINDOW_GAP = 66;
