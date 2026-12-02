import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { COMPACT_FEATURES } from "../module/scripts/features.mjs";

const css = await readFile(new URL("../module/styles/compact-ui.css", import.meta.url), "utf8");

test("stylesheet wraps rules in @layer modules with balanced braces and zero !important", () => {
  assert.match(css, /@layer\s+modules\s*\{/);
  assert.equal(css.includes("!important"), false);

  let depth = 0;
  for (const ch of css) {
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    assert.ok(depth >= 0, "Unexpected closing brace in compact-ui.css");
  }
  assert.equal(depth, 0, "Unclosed block in compact-ui.css");
});

test("every feature class is gated via :where(html.<className>) and V13 fixes are present", () => {
  for (const feature of COMPACT_FEATURES) {
    assert.ok(
      css.includes(`:where(html.${feature.className})`),
      `Missing :where(html.${feature.className}) selector`
    );
  }

  for (const tabId of ["scenes", "actors", "items", "journal", "tables", "cards", "compendium", "macros"]) {
    assert.ok(
      css.includes(`:is(#${tabId}, #${tabId}-popout)`),
      `Missing docked + popout selector for #${tabId}`
    );
  }

  assert.ok(css.includes(":is(#chat, #chat-popout) .chat-message"));
  assert.ok(css.includes(":is(#chat, #chat-popout) .chat-message.cui-chat-trim-top .message-metadata"));
  assert.ok(css.includes(":is(#chat, #chat-popout) .chat-message.cui-chat-trim-top--inspecting .message-metadata"));
  assert.equal(
    css.includes("\n  .chat-message.cui-chat-trim-top .message-metadata"),
    false,
    "Chat metadata rule must remain scoped to #chat / #chat-popout"
  );

  assert.ok(css.includes(".compendium:not([hidden])"));
  assert.ok(css.includes(".directory-item.scene .entry-name"));
  assert.ok(css.includes("line-height: 30px;"));
  assert.ok(css.includes(".directory-item.journalentry .entry-name"));
  assert.ok(css.includes("padding-left: 8px;"));
});
