// Silverware Assets PDF (docs/silverware-viewers.md): PDFs drawn by pdf.js, a type of file in place of Silverware Assets'
// own `pdf`, defined through Silverware Assets' public Space Lua API alone (`silverware.assets.defineTypes`: its init
// page hands it `types()`, as anyone's extension would; docs/silverware-core-extensions.md). Without Silverware Assets
// nothing is drawn, and the init page tells the user it is needed.
import type { AssetType } from "../../../../shared/assets.ts";
import { pdfType } from "../../type.ts";

// Made once a window (the module is imported once): each load of Space Lua hands Silverware Assets the same type, which
// it keeps as it is (no file drawn anew)
let made: readonly AssetType[] | undefined;

/** Its types of file, for `silverware.assets.defineTypes` (the init page, each load of Space Lua): the same each time */
export function types(): readonly AssetType[] {
  made ??= [pdfType(document)];
  return made;
}
