// What Space Lua defines for the formulas (docs/silverware-core.md, *Services* G), kept in the core's main file as given:
// the user's modules and data, not yet read, so a space whose plugins calculate nothing loads no engine. Whoever reads a
// kind (the formulas' file its functions, Silverware Table its sources) is handed each definition as it comes, and those
// given before it read them. Each load of Space Lua defines them anew (the core's API page, `formulasAnew`): those of
// before kept until the first new definition, so what is calculated meanwhile still has them. A definition given while no
// reader is there (functions in a space with neither Silverware Table nor Database, a source without Silverware Table)
// says nothing of a mistake: the reader that comes reads it as given, its answers unsaid (none comes before the user's
// scripts in practice: the plugins reading them load at priority 50).

/** What reads a kind of definitions: each one as it is given, why it is not defined (text) or nothing; told of a new load */
export type DefinitionsReader = {
  readonly define: (definition: unknown) => string | undefined;
  readonly anew: () => void;
};

/** One kind's definitions as given since the last load of Space Lua, and the reader they go to */
export class Definitions {
  private given: unknown[] = [];
  private anewPending = false;
  private reader: DefinitionsReader | undefined;

  /** A definition given: kept, and read by the reader where there is one (why not, its answer) */
  define(definition: unknown): string | undefined {
    if (this.anewPending) {
      this.given = [];
      this.anewPending = false;
    }
    this.given.push(definition);
    return this.reader?.define(definition);
  }

  /** Space Lua loads again: the next definition replaces those of before */
  anew(): void {
    this.anewPending = true;
    this.reader?.anew();
  }

  /** The reader of this kind from now on (another replacing it), given the definitions given before it */
  read(reader: DefinitionsReader): void {
    this.reader = reader;
    for (const definition of this.given) reader.define(definition);
    if (this.anewPending) reader.anew();
  }
}

const functions = new Definitions();
const sources = new Definitions();

/** `silverware.formulas.defineFunctions`: custom functions (a JS module's list, or a function given the helpers giving one) */
export const defineFunctions = (definitions: unknown): string | undefined => functions.define(definitions);

/** `silverware.formulas.defineSource`: a source of the space (`{ name, data, columns }`), read by Silverware Table */
export const defineSource = (definition: unknown): string | undefined => sources.define(definition);

/** Space Lua loads (again): the formulas' definitions made anew, those of before kept until the first new one */
export function formulasAnew(): void {
  functions.anew();
  sources.anew();
}

/** The reader of custom functions (the formulas' file, as it loads) */
export const readFunctions = (reader: DefinitionsReader): void => functions.read(reader);

/** The reader of the space's sources (Silverware Table's) */
export const readSources = (reader: DefinitionsReader): void => sources.read(reader);
