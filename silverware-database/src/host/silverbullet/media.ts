// The files a value of files names, in SilverBullet (core/media.ts `MediaSource`, docs/archive/silverware-database-files.md):
// by Silverware Assets' API where it is installed (a preview by the file's type, the side panel, its upload dialog, a
// file deleted with its kept previews), else SilverBullet's own (an image from `.fs/`, a file opened as it opens one,
// its space's files listed and deleted). Targets are as a value keeps them: a path from the space's top (a wiki link's,
// resolved from no page), or an address of the web.
import type { Host } from "silverware-core";
import type { Assets } from "../../../../shared/assets.ts";
import { documentUrl } from "../../../../shared/silverbullet/space.ts";
import type { MediaSource } from "../../core/media.ts";
import { isWebTarget } from "../../domain/types/files.ts";

/** What the files take of the core's host: a page or a file opened in the editor, as a link to it is followed; the space's files (not its pages) listed and deleted */
export type MediaHost = {
  open(ref: string): Promise<void>;
  readonly files: Pick<Host["files"], "list" | "remove">;
};

/** What Silverware Assets' API resolves a link's target against: none (a value's paths are from the space's top) */
const FROM_TOP = "";

/** The files' source of SilverBullet, Silverware Assets' API (shared/assets.ts `assetsOf`: its stand-in where it is not installed) used where it gives a part */
export function silverBulletMedia(host: MediaHost, assets: Assets, openTab: (url: string) => void): MediaSource {
  const { drawPreview, showFile, insertFiles, deleteFiles } = assets;
  return {
    url: (path) => documentUrl(path),
    ...(drawPreview ? { preview: (target, box, signal) => drawPreview(target, FROM_TOP, { width: box.width, height: box.height }, signal) } : {}),
    open: (target) => {
      if (showFile) return showFile(target, FROM_TOP);
      if (isWebTarget(target)) return openTab(target);
      void host.open(target);
    },
    // (No upload without Silverware Assets: its dialog names the files and writes them)
    ...(insertFiles ? { upload: (given, folder) => insertFiles(given, { folder }) } : {}),
    files: async () => [...(await host.files.list())],
    remove: deleteFiles
      ? (paths) => deleteFiles(paths)
      : async (paths) => {
          const left: string[] = [];
          for (const path of paths) await host.files.remove(path).catch(() => void left.push(path));
          return left;
        },
  };
}
