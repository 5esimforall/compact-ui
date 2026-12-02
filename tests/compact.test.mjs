import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import {
  CHAT_GROUP_WINDOW_MS,
  COMPACT_FEATURES,
  FEATURE_BY_KEY,
  MODULE_ID,
  canGroupChatMessages,
  computeChatTrimStates,
  extractMessageMeta,
  setFeatureClass,
  syncRootClasses,
} from "../module/scripts/features.mjs";

const manifest = JSON.parse(await readFile(new URL("../module/module.json", import.meta.url), "utf8"));
const en = JSON.parse(await readFile(new URL("../module/lang/en.json", import.meta.url), "utf8"));
const cn = JSON.parse(await readFile(new URL("../module/lang/cn.json", import.meta.url), "utf8"));

test("feature catalog matches all 11 Plutonium compact toggles and manifest/locales", () => {
  assert.equal(MODULE_ID, "compact-ui");
  assert.equal(manifest.id, "compact-ui");
  assert.deepEqual(manifest.esmodules, ["scripts/main.mjs"]);
  assert.deepEqual(manifest.styles, ["styles/compact-ui.css"]);

  assert.equal(COMPACT_FEATURES.length, 11);
  assert.equal(FEATURE_BY_KEY.size, 11);

  const keys = new Set();
  const classes = new Set();
  const i18nKeys = new Set();

  for (const feature of COMPACT_FEATURES) {
    assert.equal(feature.defaultValue, true);
    assert.equal(FEATURE_BY_KEY.get(feature.key), feature);
    assert.ok(!keys.has(feature.key), `Duplicate key: ${feature.key}`);
    assert.ok(!classes.has(feature.className), `Duplicate className: ${feature.className}`);
    assert.ok(!i18nKeys.has(feature.nameKey), `Duplicate nameKey: ${feature.nameKey}`);
    assert.ok(!i18nKeys.has(feature.hintKey), `Duplicate hintKey: ${feature.hintKey}`);

    keys.add(feature.key);
    classes.add(feature.className);
    i18nKeys.add(feature.nameKey);
    i18nKeys.add(feature.hintKey);

    assert.equal(typeof en[feature.nameKey], "string");
    assert.equal(typeof cn[feature.nameKey], "string");
    assert.equal(typeof en[feature.hintKey], "string");
    assert.equal(typeof cn[feature.hintKey], "string");
    assert.ok(en[feature.nameKey].trim().length > 0);
    assert.ok(cn[feature.nameKey].trim().length > 0);
    assert.ok(en[feature.hintKey].trim().length > 0);
    assert.ok(cn[feature.hintKey].trim().length > 0);
  }

  assert.deepEqual(Object.keys(en).sort(), [...i18nKeys].sort());
  assert.deepEqual(Object.keys(cn).sort(), [...i18nKeys].sort());
  assert.deepEqual(
    manifest.languages.map((entry) => entry.lang),
    ["en", "cn", "zh", "zh-CN"]
  );
});

test("setFeatureClass and syncRootClasses toggle html classes safely", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  const root = dom.window.document.documentElement;

  assert.equal(setFeatureClass(null, "compactScenes", true), false);
  assert.equal(setFeatureClass(root, "nonExistentFeature", true), false);

  syncRootClasses(null, () => true);
  syncRootClasses(root, (key) => key === "compactActors" || key === "compactChat");

  for (const feature of COMPACT_FEATURES) {
    const expected = feature.key === "compactActors" || feature.key === "compactChat";
    assert.equal(root.classList.contains(feature.className), expected, feature.className);
  }

  assert.equal(setFeatureClass(root, "compactScenes", true), true);
  assert.equal(root.classList.contains("compact-ui--scenes"), true);
  assert.equal(setFeatureClass(root, "compactActors", false), true);
  assert.equal(root.classList.contains("compact-ui--actors"), false);
});

test("extractMessageMeta normalizes Foundry V13 Color objects and guards missing fields", () => {
  assert.equal(extractMessageMeta(null), null);
  assert.equal(extractMessageMeta(undefined), null);
  assert.equal(extractMessageMeta({}), null);
  assert.equal(extractMessageMeta({ id: "" }), null);

  const colorObj = {
    toString() {
      return "#3366ff";
    },
  };

  const full = extractMessageMeta({
    id: "m1",
    timestamp: 10_000,
    author: { id: "u1", color: colorObj },
    alias: "Aria",
    whisper: ["u2", 3],
    blind: 1,
  });
  assert.deepEqual(full, {
    id: "m1",
    timestamp: 10_000,
    authorId: "u1",
    authorColor: "#3366ff",
    alias: "Aria",
    whisper: ["u2", "3"],
    blind: true,
  });

  const minimal = extractMessageMeta({
    id: "m2",
    timestamp: Number.NaN,
    author: null,
    alias: null,
    whisper: null,
    blind: undefined,
  });
  assert.deepEqual(minimal, {
    id: "m2",
    timestamp: null,
    authorId: "",
    authorColor: "",
    alias: "",
    whisper: [],
    blind: false,
  });
});

test("canGroupChatMessages enforces 30s window, speaker identity, visibility, and ID guards", () => {
  const base = extractMessageMeta({
    id: "m1",
    timestamp: 100_000,
    author: { id: "u1", color: "#112233" },
    alias: "GM",
    whisper: ["u2"],
    blind: false,
  });

  const makeNext = (overrides = {}) =>
    extractMessageMeta({
      id: "m2",
      timestamp: 100_000 + CHAT_GROUP_WINDOW_MS,
      author: { id: "u1", color: "#112233" },
      alias: "GM",
      whisper: ["u2"],
      blind: false,
      ...overrides,
    });

  assert.equal(canGroupChatMessages(base, makeNext()), true);
  assert.equal(canGroupChatMessages(base, makeNext({ timestamp: 100_000 })), true);
  assert.equal(canGroupChatMessages(base, makeNext({ timestamp: 100_000 + CHAT_GROUP_WINDOW_MS + 1 })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ timestamp: 99_999 })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ timestamp: null })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ id: "m1" })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ author: { id: "u2", color: "#112233" } })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ author: { id: "u1", color: "#445566" } })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ alias: "NPC" })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ blind: true })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ whisper: ["u3"] })), false);
  assert.equal(canGroupChatMessages(base, makeNext({ whisper: ["u2", "u3"] })), false);
  assert.equal(canGroupChatMessages(null, makeNext()), false);
  assert.equal(canGroupChatMessages(base, null), false);
});

test("computeChatTrimStates builds 1-, 2-, and 3-message groups and respects null gaps", () => {
  const m1 = extractMessageMeta({ id: "m1", timestamp: 1_000, author: { id: "u1" }, alias: "A" });
  const m2 = extractMessageMeta({ id: "m2", timestamp: 5_000, author: { id: "u1" }, alias: "A" });
  const m3 = extractMessageMeta({ id: "m3", timestamp: 10_000, author: { id: "u1" }, alias: "A" });
  const m4 = extractMessageMeta({ id: "m4", timestamp: 12_000, author: { id: "u2" }, alias: "B" });

  assert.deepEqual(computeChatTrimStates([m1]), [{ trimTop: false, trimBottom: false }]);
  assert.deepEqual(computeChatTrimStates([m1, m2]), [
    { trimTop: false, trimBottom: true },
    { trimTop: true, trimBottom: false },
  ]);
  assert.deepEqual(computeChatTrimStates([m1, m2, m3, m4]), [
    { trimTop: false, trimBottom: true },
    { trimTop: true, trimBottom: true },
    { trimTop: true, trimBottom: false },
    { trimTop: false, trimBottom: false },
  ]);
  assert.deepEqual(computeChatTrimStates([m1, null, m2]), [
    { trimTop: false, trimBottom: false },
    { trimTop: false, trimBottom: false },
    { trimTop: false, trimBottom: false },
  ]);
});

test("main.mjs registers all 11 client settings, syncs root classes, and wires Foundry chat hooks", async () => {
  const dom = new JSDOM(`
    <!doctype html>
    <html>
      <body>
        <section id="chat"><div class="chat-scroll"><ol class="chat-log">
          <li class="chat-message message" data-message-id="m1"></li>
          <li class="chat-message message" data-message-id="m2"></li>
        </ol></div></section>
      </body>
    </html>
  `);

  const onceListeners = new Map();
  const onListeners = new Map();
  const registeredSettings = new Map();
  const settingValues = new Map();
  const messageDocs = new Map([
    ["m1", { id: "m1", timestamp: 1_000, author: { id: "u1", color: "#111" }, alias: "GM" }],
    ["m2", { id: "m2", timestamp: 5_000, author: { id: "u1", color: "#111" }, alias: "GM" }],
  ]);
  const modRecord = { active: true, api: undefined };

  const previous = {
    Hooks: globalThis.Hooks,
    game: globalThis.game,
    ui: globalThis.ui,
    document: globalThis.document,
  };

  try {
    globalThis.document = dom.window.document;
    globalThis.Hooks = {
      once(name, fn) {
        onceListeners.set(name, fn);
      },
      on(name, fn) {
        onListeners.set(name, fn);
      },
    };
    globalThis.game = {
      settings: {
        register(ns, key, config) {
          assert.equal(ns, MODULE_ID);
          registeredSettings.set(key, config);
          settingValues.set(key, config.default);
        },
        get(ns, key) {
          assert.equal(ns, MODULE_ID);
          return settingValues.get(key);
        },
      },
      messages: {
        get(id) {
          return messageDocs.get(id);
        },
      },
      modules: {
        get(id) {
          return id === MODULE_ID ? modRecord : undefined;
        },
      },
    };
    globalThis.ui = {
      chat: {
        element: dom.window.document.getElementById("chat"),
      },
    };

    await import("../module/scripts/main.mjs");

    onceListeners.get("init")();
    assert.equal(registeredSettings.size, 11);
    for (const feature of COMPACT_FEATURES) {
      const cfg = registeredSettings.get(feature.key);
      assert.equal(cfg.scope, "client");
      assert.equal(cfg.config, true);
      assert.equal(cfg.type, Boolean);
      assert.equal(cfg.default, true);
      assert.equal(cfg.requiresReload, false);
      assert.equal(dom.window.document.documentElement.classList.contains(feature.className), true);
    }

    onceListeners.get("ready")();
    assert.equal(modRecord.api?.apiVersion, 1);
    assert.equal(modRecord.api?.isEnabled("compactChat"), true);

    const m1 = dom.window.document.querySelector('[data-message-id="m1"]');
    const m2 = dom.window.document.querySelector('[data-message-id="m2"]');
    assert.equal(m1.classList.contains("cui-chat-trim-bottom"), true);
    assert.equal(m2.classList.contains("cui-chat-trim-top"), true);

    // Live toggle off via setting onChange
    settingValues.set("compactChat", false);
    registeredSettings.get("compactChat").onChange(false);
    assert.equal(dom.window.document.documentElement.classList.contains("compact-ui--chat"), false);
    assert.equal(m1.classList.contains("cui-chat-trim-bottom"), false);
    assert.equal(m2.classList.contains("cui-chat-trim-top"), false);

    // Live toggle back on
    settingValues.set("compactChat", true);
    registeredSettings.get("compactChat").onChange(true);
    assert.equal(dom.window.document.documentElement.classList.contains("compact-ui--chat"), true);
    assert.equal(m2.classList.contains("cui-chat-trim-top"), true);

    // Delete message hook updates remaining message immediately
    m1.classList.add("deleting");
    messageDocs.delete("m1");
    onListeners.get("deleteChatMessage")({ id: "m1" });
    assert.equal(m2.classList.contains("cui-chat-trim-top"), false);
  } finally {
    globalThis.Hooks = previous.Hooks;
    globalThis.game = previous.game;
    globalThis.ui = previous.ui;
    globalThis.document = previous.document;
  }
});
