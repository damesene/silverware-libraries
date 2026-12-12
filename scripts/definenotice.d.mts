// Types of scripts/definenotice.mjs, for the TypeScript tests importing it
export declare const NOTICE_MARK: string;
export declare function definesFunctions(page: string): boolean;
export declare function noticeBlock(key: string): string;
export declare function withNotice(page: string, block: string): string;
export declare function noticePages(): Promise<{ path: string; text: string; key: string }[]>;
export declare function definitionNotices(check: boolean): Promise<number>;
