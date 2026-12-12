// An image in a grid's cell and in the page on a phone, the touch project (gridimage.ts): its card, its preview's shape, no full
// picture drawn before the view chosen.
import { cardAsOutside, noFullBefore, previewOfItsShape } from "./gridimage.ts";
import { test } from "./helpers.ts";

test("on a phone a card in a grid's cell, edited and not, as wide as the same card outside the grid", async ({ page, space }) => cardAsOutside(page, space, true));

test("on a phone an image sized 300x700 switched from full to a preview in a grid's cell edited, the cell left, and in the page: the picture's own shape, no room empty", async ({ page, space }) => previewOfItsShape(page, space, true));

test("on a phone images shown as cards, loaded, switched to a preview in the cell edited, then in the page and back in the cell: no full picture drawn before the view chosen; the cell edited at once after its menu wrote, written", async ({ page, space }) => noFullBefore(page, space, true));
