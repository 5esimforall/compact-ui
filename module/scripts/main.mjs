// @ts-check
import { createCompactChatController } from "./chat.mjs";
import { COMPACT_FEATURES, MODULE_ID, syncRootClasses } from "./features.mjs";

/** @typedef {import('../../types/compact-ui.d.ts').CompactFeatureKey} CompactFeatureKey */
/** @typedef {import('../../types/compact-ui.d.ts').CompactChatController} CompactChatController */
/** @typedef {import('../../types/compact-ui.d.ts').CompactUiApi} CompactUiApi */

/** @type {CompactChatController | undefined} */
let chatController;

/**
 * Safely read a client toggle setting with fallback to its feature default.
 * @param {CompactFeatureKey} key
 * @returns {boolean}
 */
function readSetting(key) {
  if (typeof game === "undefined" || !game.settings) return true;
  try {
    return Boolean(game.settings.get(MODULE_ID, key));
  } catch {
    return true;
  }
}

/**
 * Synchronize all root feature classes and the compact chat controller state.
 * @returns {void}
 */
function syncAll() {
  if (typeof document !== "undefined") {
    syncRootClasses(document.documentElement, readSetting);
  }
  chatController?.setEnabled(readSetting("compactChat"));
}

/**
 * Attach any currently rendered primary or popped-out ChatLog containers.
 * @returns {void}
 */
function attachRenderedChatLogs() {
  if (!chatController || typeof ui === "undefined") return;
  if (ui.chat?.element) chatController.attach(ui.chat.element);
  if (ui.chat?.popout?.element) chatController.attach(ui.chat.popout.element);
}

Hooks.once("init", () => {
  if (typeof game === "undefined" || !game.settings) return;

  for (const feature of COMPACT_FEATURES) {
    game.settings.register(MODULE_ID, feature.key, {
      name: feature.nameKey,
      hint: feature.hintKey,
      scope: "client",
      config: true,
      type: Boolean,
      default: feature.defaultValue,
      requiresReload: false,
      onChange: () => syncAll(),
    });
  }

  if (typeof document !== "undefined") {
    syncRootClasses(document.documentElement, readSetting);
  }
});

Hooks.once("ready", () => {
  if (typeof game === "undefined") return;

  chatController ??= createCompactChatController({
    getMessage: (messageId) => game.messages?.get(messageId),
  });

  syncAll();
  attachRenderedChatLogs();
  if (readSetting("compactChat")) {
    chatController.reconcileAll();
  }

  const mod = game.modules?.get(MODULE_ID);
  if (mod?.active) {
    /** @type {CompactUiApi} */
    const api = {
      apiVersion: 1,
      features: COMPACT_FEATURES,
      isEnabled: readSetting,
      sync: syncAll,
    };
    mod.api = api;
  }
});

Hooks.on("renderChatLog", (app) => {
  if (!chatController) return;
  if (app?.element) chatController.attach(app.element);
  chatController.scheduleReconcile();
});

Hooks.on("closeChatLog", (app) => {
  if (!chatController) return;
  if (app?.element) chatController.detach(app.element);
});

Hooks.on("renderChatMessageHTML", () => {
  chatController?.scheduleReconcile();
});

Hooks.on("updateChatMessage", () => {
  chatController?.scheduleReconcile();
});

Hooks.on("deleteChatMessage", (message) => {
  if (message?.id) chatController?.handleDelete(message.id);
});
