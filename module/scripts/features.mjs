// @ts-check

/** @typedef {import('../../types/compact-ui.d.ts').CompactFeatureKey} CompactFeatureKey */
/** @typedef {import('../../types/compact-ui.d.ts').CompactFeatureDefinition} CompactFeatureDefinition */
/** @typedef {import('../../types/compact-ui.d.ts').ChatMessageLike} ChatMessageLike */
/** @typedef {import('../../types/compact-ui.d.ts').ChatMessageMeta} ChatMessageMeta */
/** @typedef {import('../../types/compact-ui.d.ts').ChatTrimState} ChatTrimState */

export const MODULE_ID = "compact-ui";
export const CHAT_GROUP_WINDOW_MS = 30_000;
export const CHAT_TRIM_TOP_CLASS = "cui-chat-trim-top";
export const CHAT_TRIM_BOTTOM_CLASS = "cui-chat-trim-bottom";
export const CHAT_INSPECTING_CLASS = "cui-chat-trim-top--inspecting";

/**
 * Compact UI toggles matching Plutonium's StylerCompact + Patcher_ChatMessage feature set.
 * @type {readonly CompactFeatureDefinition[]}
 */
export const COMPACT_FEATURES = Object.freeze([
  Object.freeze({
    key: "compactScenes",
    className: "compact-ui--scenes",
    nameKey: "COMPACTUI.Settings.CompactScenes.Name",
    hintKey: "COMPACTUI.Settings.CompactScenes.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactActors",
    className: "compact-ui--actors",
    nameKey: "COMPACTUI.Settings.CompactActors.Name",
    hintKey: "COMPACTUI.Settings.CompactActors.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactItems",
    className: "compact-ui--items",
    nameKey: "COMPACTUI.Settings.CompactItems.Name",
    hintKey: "COMPACTUI.Settings.CompactItems.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactJournal",
    className: "compact-ui--journal",
    nameKey: "COMPACTUI.Settings.CompactJournal.Name",
    hintKey: "COMPACTUI.Settings.CompactJournal.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactTables",
    className: "compact-ui--tables",
    nameKey: "COMPACTUI.Settings.CompactTables.Name",
    hintKey: "COMPACTUI.Settings.CompactTables.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactCards",
    className: "compact-ui--cards",
    nameKey: "COMPACTUI.Settings.CompactCards.Name",
    hintKey: "COMPACTUI.Settings.CompactCards.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactCompendiums",
    className: "compact-ui--compendiums",
    nameKey: "COMPACTUI.Settings.CompactCompendiums.Name",
    hintKey: "COMPACTUI.Settings.CompactCompendiums.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactMacros",
    className: "compact-ui--macros",
    nameKey: "COMPACTUI.Settings.CompactMacros.Name",
    hintKey: "COMPACTUI.Settings.CompactMacros.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactDirectoryButtons",
    className: "compact-ui--directory-buttons",
    nameKey: "COMPACTUI.Settings.CompactDirectoryButtons.Name",
    hintKey: "COMPACTUI.Settings.CompactDirectoryButtons.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactWindowBar",
    className: "compact-ui--window-bar",
    nameKey: "COMPACTUI.Settings.CompactWindowBar.Name",
    hintKey: "COMPACTUI.Settings.CompactWindowBar.Hint",
    defaultValue: true,
  }),
  Object.freeze({
    key: "compactChat",
    className: "compact-ui--chat",
    nameKey: "COMPACTUI.Settings.CompactChat.Name",
    hintKey: "COMPACTUI.Settings.CompactChat.Hint",
    defaultValue: true,
  }),
]);

/** @type {ReadonlyMap<CompactFeatureKey, CompactFeatureDefinition>} */
export const FEATURE_BY_KEY = new Map(COMPACT_FEATURES.map((feature) => [feature.key, feature]));

/**
 * Toggle the root CSS gating class for a single feature key.
 * @param {Element | null | undefined} root
 * @param {CompactFeatureKey | string} key
 * @param {boolean} enabled
 * @returns {boolean}
 */
export function setFeatureClass(root, key, enabled) {
  if (!root?.classList) return false;
  const feature = FEATURE_BY_KEY.get(/** @type {CompactFeatureKey} */ (key));
  if (!feature) return false;
  root.classList.toggle(feature.className, Boolean(enabled));
  return true;
}

/**
 * Synchronize every compact-ui CSS gating class on the target root element.
 * @param {Element | null | undefined} root
 * @param {(key: CompactFeatureKey) => boolean} isEnabled
 * @returns {void}
 */
export function syncRootClasses(root, isEnabled) {
  if (!root?.classList) return;
  for (const feature of COMPACT_FEATURES) {
    root.classList.toggle(feature.className, Boolean(isEnabled(feature.key)));
  }
}

/**
 * Normalize a Foundry ChatMessage (or duck-typed fixture) into comparable grouping metadata.
 * Returns null when the message lacks a usable non-empty string ID.
 * @param {ChatMessageLike | null | undefined} message
 * @returns {ChatMessageMeta | null}
 */
export function extractMessageMeta(message) {
  if (!message || typeof message.id !== "string" || !message.id) return null;
  const timestamp = typeof message.timestamp === "number" && Number.isFinite(message.timestamp)
    ? message.timestamp
    : null;
  const authorId = typeof message.author?.id === "string" ? message.author.id : "";
  // Foundry V13 User#color is a Color object; coerce explicitly so comparisons stay string-based.
  const authorColor = message.author?.color != null ? String(message.author.color) : "";
  const alias = typeof message.alias === "string" ? message.alias : "";
  const whisper = Array.isArray(message.whisper)
    ? message.whisper.map((recipient) => String(recipient))
    : [];
  const blind = Boolean(message.blind);

  return {
    id: message.id,
    timestamp,
    authorId,
    authorColor,
    alias,
    whisper,
    blind,
  };
}

/**
 * Compare two normalized string arrays element-by-element.
 * @param {readonly string[]} a
 * @param {readonly string[]} b
 * @returns {boolean}
 */
function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Determine whether two consecutive messages in DOM order belong to the same compact chat group.
 * @param {ChatMessageMeta | null | undefined} prev
 * @param {ChatMessageMeta | null | undefined} next
 * @param {number} [windowMs]
 * @returns {boolean}
 */
export function canGroupChatMessages(prev, next, windowMs = CHAT_GROUP_WINDOW_MS) {
  if (!prev || !next) return false;
  if (prev.id === next.id) return false;
  if (prev.timestamp === null || next.timestamp === null) return false;

  const delta = next.timestamp - prev.timestamp;
  if (delta < 0 || delta > windowMs) return false;

  if (prev.authorId !== next.authorId) return false;
  if (prev.authorColor !== next.authorColor) return false;
  if (prev.alias !== next.alias) return false;
  if (prev.blind !== next.blind) return false;
  if (!arraysEqual(prev.whisper, next.whisper)) return false;

  return true;
}

/**
 * Compute per-message trim flags for an ordered list of message metadata entries.
 * Null or undefined slots act as hard group boundaries.
 * @param {readonly (ChatMessageMeta | null | undefined)[]} metas
 * @param {number} [windowMs]
 * @returns {ChatTrimState[]}
 */
export function computeChatTrimStates(metas, windowMs = CHAT_GROUP_WINDOW_MS) {
  /** @type {ChatTrimState[]} */
  const states = metas.map(() => ({ trimTop: false, trimBottom: false }));
  for (let i = 1; i < metas.length; i += 1) {
    if (canGroupChatMessages(metas[i - 1], metas[i], windowMs)) {
      states[i - 1].trimBottom = true;
      states[i].trimTop = true;
    }
  }
  return states;
}
