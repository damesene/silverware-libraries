// Types of scripts/plugins.mjs, for the TypeScript tests importing it
export interface Plugin {
  readonly folder: string;
  readonly prefix: string;
  readonly needsCore?: string;
  readonly styleVariables?: boolean;
  readonly versionFile?: string;
  readonly beside?: readonly { readonly entry: string; readonly outfile: string }[];
  readonly copied?: readonly { readonly from: string; readonly to: string }[];
  readonly playground?: string;
}
export declare const PLUGINS: readonly Plugin[];
export declare const LIBRARIES: readonly string[];
