export type CompactFeatureKey =
  | "compactScenes"
  | "compactActors"
  | "compactItems"
  | "compactJournal"
  | "compactTables"
  | "compactCards"
  | "compactCompendiums"
  | "compactMacros"
  | "compactDirectoryButtons"
  | "compactWindowBar"
  | "compactChat";

export interface CompactFeatureDefinition {
  readonly key: CompactFeatureKey;
  readonly className: string;
  readonly nameKey: string;
  readonly hintKey: string;
  readonly defaultValue: boolean;
}

export interface ChatAuthorLike {
  readonly id?: string | null;
  readonly color?: unknown;
}

export interface ChatMessageLike {
  readonly id?: string | null;
  readonly timestamp?: number | null;
  readonly author?: ChatAuthorLike | null;
  readonly alias?: string | null;
  readonly whisper?: readonly unknown[] | null;
  readonly blind?: boolean | null;
}

export interface ChatMessageMeta {
  readonly id: string;
  readonly timestamp: number | null;
  readonly authorId: string;
  readonly authorColor: string;
  readonly alias: string;
  readonly whisper: readonly string[];
  readonly blind: boolean;
}

export interface ChatTrimState {
  trimTop: boolean;
  trimBottom: boolean;
}

export interface CompactChatControllerOptions {
  getMessage: (messageId: string) => ChatMessageLike | null | undefined;
  document?: Document;
  windowMs?: number;
  schedule?: (callback: () => void) => void;
}

export interface CompactChatController {
  attach(root: Element | null | undefined): boolean;
  detach(root: Element | null | undefined): boolean;
  setEnabled(enabled: boolean): void;
  reconcileAll(): void;
  scheduleReconcile(): void;
  handleDelete(messageId: string): void;
  destroy(): void;
}

export interface CompactUiApi {
  readonly apiVersion: 1;
  readonly features: readonly CompactFeatureDefinition[];
  isEnabled(key: CompactFeatureKey): boolean;
  sync(): void;
}
