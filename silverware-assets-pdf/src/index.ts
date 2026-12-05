// Silverware Assets PDF (docs/silverware-viewers.md): PDFs drawn by pdf.js, through Silverware Assets' API alone (taken
// from Silverware Core's services, shared/assets.ts `ASSETS`): a type of file registered in place of Silverware Assets'
// own `pdf`. Without Silverware Assets nothing is drawn, and the user is told it is needed.
import { services } from "silverware-core";
import { ASSETS, type Assets, assetsOf } from "../../shared/assets.ts";
import { pdfType } from "./type.ts";

/** What it is started on: Silverware Assets' API (none: the stand-in, which registers nothing) */
export type Bridge = { readonly assets?: Assets };

// The API the type is registered with, and what takes it off again: Space Lua loaded again starts it again, the same API
// taken (its module imported once) keeping the type as it is, another's replacing it
let registered: { readonly assets: Assets | undefined; readonly off: () => void } | undefined;

/** Started by the init page (again as Space Lua loads again): Silverware Assets' API taken as it is offered, now or later */
export function start(): void {
  services.whenOffered(ASSETS, { by: "Silverware Assets PDF", required: true }, (assets) => init({ assets }));
}

/** Started on Silverware Assets' API (by `start`, a test's own) */
export function init(bridge: Bridge): void {
  if (registered && registered.assets === bridge.assets) return;
  registered?.off();
  registered = { assets: bridge.assets, off: assetsOf(bridge.assets).types.register(pdfType(document)) };
}
