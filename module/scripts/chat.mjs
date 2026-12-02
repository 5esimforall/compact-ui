// @ts-check
import {
  CHAT_GROUP_WINDOW_MS,
  CHAT_INSPECTING_CLASS,
  CHAT_TRIM_BOTTOM_CLASS,
  CHAT_TRIM_TOP_CLASS,
  computeChatTrimStates,
  extractMessageMeta,
} from "./features.mjs";

/** @typedef {import('../../types/compact-ui.d.ts').ChatTrimState} ChatTrimState */
/** @typedef {import('../../types/compact-ui.d.ts').CompactChatController} CompactChatController */
/** @typedef {import('../../types/compact-ui.d.ts').CompactChatControllerOptions} CompactChatControllerOptions */

/**
 * @typedef {object} TrackedChatLog
 * @property {HTMLElement} root
 * @property {HTMLElement} log
 * @property {MutationObserver | null} observer
 * @property {Set<HTMLElement>} boundElements
 */

const CHAT_ROOT_IDS = /** @type {const} */ (["chat", "chat-popout"]);

/**
 * Resolve the `.chat-log` container inside a ChatLog root, rejecting `#chat-notifications`.
 * @param {Element | null | undefined} root
 * @returns {HTMLElement | null}
 */
function resolveChatLogElement(root) {
  if (!root || typeof root.querySelector !== "function") return null;
  if (root.id === "chat-notifications" || root.closest?.("#chat-notifications")) return null;
  const candidate = root.matches?.(".chat-log") ? root : root.querySelector(".chat-log");
  if (!candidate || candidate.closest?.("#chat-notifications")) return null;
  return /** @type {HTMLElement} */ (candidate);
}

/**
 * Create a DOM-reconciling controller for Plutonium-style compact chat message grouping.
 * Tracks `#chat` and `#chat-popout` independently without mutating `#chat-notifications`.
 * @param {CompactChatControllerOptions} options
 * @returns {CompactChatController}
 */
export function createCompactChatController(options) {
  const {
    getMessage,
    document: doc = typeof document !== "undefined" ? document : undefined,
    windowMs = CHAT_GROUP_WINDOW_MS,
    schedule = queueMicrotask,
  } = options;

  /** @type {Map<HTMLElement, TrackedChatLog>} */
  const containers = new Map();
  /** @type {Set<string>} */
  const ignoredMessageIds = new Set();

  let enabled = false;
  let destroyed = false;
  let reconcileScheduled = false;
  let isReconciling = false;

  /** @param {MouseEvent} event */
  const onInspectEnterOrMove = (event) => {
    if (!event.shiftKey) return;
    const el = /** @type {HTMLElement | null} */ (event.currentTarget);
    el?.classList.add(CHAT_INSPECTING_CLASS);
  };

  /** @param {MouseEvent} event */
  const onInspectLeave = (event) => {
    const el = /** @type {HTMLElement | null} */ (event.currentTarget);
    el?.classList.remove(CHAT_INSPECTING_CLASS);
  };

  /**
   * Bind Shift-hover inspection listeners once per trimmed-top message element.
   * @param {TrackedChatLog} entry
   * @param {HTMLElement} el
   */
  function bindInspectHandlers(entry, el) {
    if (entry.boundElements.has(el)) return;
    el.addEventListener("mousemove", onInspectEnterOrMove);
    el.addEventListener("mouseover", onInspectEnterOrMove);
    el.addEventListener("mouseleave", onInspectLeave);
    entry.boundElements.add(el);
  }

  /**
   * Unbind Shift-hover listeners and clear the temporary inspection class.
   * @param {TrackedChatLog} entry
   * @param {HTMLElement} el
   */
  function unbindInspectHandlers(entry, el) {
    if (entry.boundElements.has(el)) {
      el.removeEventListener("mousemove", onInspectEnterOrMove);
      el.removeEventListener("mouseover", onInspectEnterOrMove);
      el.removeEventListener("mouseleave", onInspectLeave);
      entry.boundElements.delete(el);
    }
    el.classList.remove(CHAT_INSPECTING_CLASS);
  }

  /**
   * Apply desired trim flags only where DOM state or listener bindings differ.
   * @param {TrackedChatLog} entry
   * @param {HTMLElement} el
   * @param {ChatTrimState} nextState
   */
  function syncElementState(entry, el, nextState) {
    const hasTop = el.classList.contains(CHAT_TRIM_TOP_CLASS);
    const hasBottom = el.classList.contains(CHAT_TRIM_BOTTOM_CLASS);

    if (hasTop !== nextState.trimTop) {
      el.classList.toggle(CHAT_TRIM_TOP_CLASS, nextState.trimTop);
    }
    if (hasBottom !== nextState.trimBottom) {
      el.classList.toggle(CHAT_TRIM_BOTTOM_CLASS, nextState.trimBottom);
    }

    if (nextState.trimTop) {
      bindInspectHandlers(entry, el);
    } else if (entry.boundElements.has(el) || el.classList.contains(CHAT_INSPECTING_CLASS)) {
      unbindInspectHandlers(entry, el);
    }
  }

  /**
   * Clear all trim classes and inspection listeners within a single container.
   * @param {TrackedChatLog} entry
   */
  function clearContainer(entry) {
    const messages = entry.log.querySelectorAll(":scope > .message");
    for (const node of messages) {
      const el = /** @type {HTMLElement} */ (node);
      el.classList.remove(CHAT_TRIM_TOP_CLASS, CHAT_TRIM_BOTTOM_CLASS, CHAT_INSPECTING_CLASS);
      unbindInspectHandlers(entry, el);
    }
    for (const el of [...entry.boundElements]) {
      unbindInspectHandlers(entry, el);
    }
  }

  /**
   * Reconcile a single `.chat-log` container in DOM order and return active ignored IDs still in its DOM.
   * @param {TrackedChatLog} entry
   * @param {Set<string>} stillPresentIgnoredIds
   */
  function reconcileContainer(entry, stillPresentIgnoredIds) {
    /** @type {HTMLElement[]} */
    const activeElements = [];
    /** @type {Array<ReturnType<typeof extractMessageMeta>>} */
    const metas = [];
    /** @type {Set<HTMLElement>} */
    const presentSet = new Set();

    const children = entry.log.querySelectorAll(":scope > .message");
    for (const node of children) {
      const el = /** @type {HTMLElement} */ (node);
      presentSet.add(el);

      const messageId = el.getAttribute("data-message-id") ?? "";
      const isIgnored = messageId ? ignoredMessageIds.has(messageId) : false;
      if (isIgnored) stillPresentIgnoredIds.add(messageId);

      // Foundry V13 retains `.deleting` elements during a 100ms height-collapse animation.
      if (isIgnored || el.classList.contains("deleting")) {
        syncElementState(entry, el, { trimTop: false, trimBottom: false });
        continue;
      }

      const meta = messageId ? extractMessageMeta(getMessage(messageId)) : null;
      activeElements.push(el);
      metas.push(meta);
    }

    const states = computeChatTrimStates(metas, windowMs);
    for (let i = 0; i < activeElements.length; i += 1) {
      syncElementState(entry, activeElements[i], states[i]);
    }

    for (const el of [...entry.boundElements]) {
      if (!presentSet.has(el)) unbindInspectHandlers(entry, el);
    }
  }

  /** @param {TrackedChatLog} entry */
  function startObserving(entry) {
    if (entry.observer || !enabled || destroyed) return;
    const ObserverCtor = doc?.defaultView?.MutationObserver
      ?? (typeof MutationObserver !== "undefined" ? MutationObserver : null);
    if (!ObserverCtor) return;
    const observer = new ObserverCtor(() => {
      scheduleReconcile();
    });
    observer.observe(entry.log, { childList: true });
    entry.observer = observer;
  }

  /** @param {TrackedChatLog} entry */
  function stopObserving(entry) {
    if (!entry.observer) return;
    entry.observer.disconnect();
    entry.observer = null;
  }

  /**
   * Register a validated chat root and its `.chat-log` element if not already tracked.
   * @param {Element | null | undefined} root
   * @returns {{ entry: TrackedChatLog, isNew: boolean } | null}
   */
  function ensureContainer(root) {
    const logEl = resolveChatLogElement(root);
    if (!root || !logEl) return null;
    const existing = containers.get(logEl);
    if (existing) return { entry: existing, isNew: false };
    /** @type {TrackedChatLog} */
    const entry = {
      root: /** @type {HTMLElement} */ (root),
      log: logEl,
      observer: null,
      boundElements: new Set(),
    };
    containers.set(logEl, entry);
    return { entry, isNew: true };
  }

  /**
   * Drop stale containers replaced by newer DOM mounts and discover active `#chat` / `#chat-popout` roots.
   */
  function syncDiscoveredContainers() {
    if (!doc) return;
    for (const [logEl, entry] of [...containers.entries()]) {
      const rootId = entry.root.id;
      if (!logEl.isConnected && rootId) {
        const currentRoot = doc.getElementById(rootId);
        if (currentRoot && currentRoot !== entry.root) {
          stopObserving(entry);
          clearContainer(entry);
          containers.delete(logEl);
        }
      }
    }
    for (const id of CHAT_ROOT_IDS) {
      ensureContainer(doc.getElementById(id));
    }
  }

  function reconcileAll() {
    if (destroyed || !enabled || isReconciling) return;
    isReconciling = true;
    reconcileScheduled = false;
    try {
      syncDiscoveredContainers();
      /** @type {Set<string>} */
      const stillPresentIgnoredIds = new Set();
      for (const entry of containers.values()) {
        startObserving(entry);
        reconcileContainer(entry, stillPresentIgnoredIds);
      }
      for (const id of [...ignoredMessageIds]) {
        if (!stillPresentIgnoredIds.has(id)) {
          ignoredMessageIds.delete(id);
        }
      }
    } finally {
      isReconciling = false;
    }
  }

  function scheduleReconcile() {
    if (destroyed || !enabled || reconcileScheduled) return;
    reconcileScheduled = true;
    schedule(() => {
      if (!reconcileScheduled) return;
      reconcileScheduled = false;
      reconcileAll();
    });
  }

  /** @param {Element | null | undefined} root */
  function attach(root) {
    if (destroyed) return false;
    const registered = ensureContainer(root);
    if (!registered) return false;

    if (enabled) {
      startObserving(registered.entry);
      if (registered.isNew) reconcileContainer(registered.entry, new Set());
      else if (!isReconciling) scheduleReconcile();
    }
    return true;
  }

  /** @param {Element | null | undefined} root */
  function detach(root) {
    const logEl = resolveChatLogElement(root);
    if (!logEl) return false;
    const entry = containers.get(logEl);
    if (!entry) return false;
    stopObserving(entry);
    clearContainer(entry);
    containers.delete(logEl);
    return true;
  }

  /** @param {boolean} nextEnabled */
  function setEnabled(nextEnabled) {
    if (destroyed) return;
    const normalized = Boolean(nextEnabled);
    if (enabled === normalized) {
      if (enabled) reconcileAll();
      return;
    }

    enabled = normalized;
    reconcileScheduled = false;

    if (enabled) {
      reconcileAll();
      return;
    }

    ignoredMessageIds.clear();
    for (const entry of containers.values()) {
      stopObserving(entry);
      clearContainer(entry);
    }
  }

  /** @param {string} messageId */
  function handleDelete(messageId) {
    if (destroyed || !enabled || !messageId) return;
    ignoredMessageIds.add(messageId);
    reconcileAll();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    enabled = false;
    reconcileScheduled = false;
    ignoredMessageIds.clear();
    for (const entry of containers.values()) {
      stopObserving(entry);
      clearContainer(entry);
    }
    containers.clear();
  }

  return {
    attach,
    detach,
    setEnabled,
    reconcileAll,
    scheduleReconcile,
    handleDelete,
    destroy,
  };
}
