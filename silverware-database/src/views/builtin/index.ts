// The built-in views, in the switcher's order: made through the view API alone,
// as a user's view is (views import only types from the core: isolation.test.ts).
import type { ViewDefinition } from "../../core/view.ts";
import { BOARD_VIEW } from "./board.tsx";
import { CALENDAR_VIEW } from "./calendar.tsx";
import { LIST_VIEW } from "./list.tsx";
import { TABLE_VIEW } from "./table.tsx";
import { TIMELINE_VIEW } from "./timeline.tsx";

export const BUILT_IN_VIEWS: readonly ViewDefinition[] = [TABLE_VIEW, LIST_VIEW, BOARD_VIEW, CALENDAR_VIEW, TIMELINE_VIEW];
