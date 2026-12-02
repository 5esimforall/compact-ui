import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createCompactChatController } from "../module/scripts/chat.mjs";
import {
  CHAT_INSPECTING_CLASS,
  CHAT_TRIM_BOTTOM_CLASS,
  CHAT_TRIM_TOP_CLASS,
} from "../module/scripts/features.mjs";

function makeMessageElement(doc, id) {
  const li = doc.createElement("li");
  li.className = "chat-message message flexcol";
  li.setAttribute("data-message-id", id);
  li.innerHTML = `
    <header class="message-header flexrow">
      <h4 class="message-sender">Speaker</h4>
      <span class="message-metadata"><time class="message-timestamp">now</time></span>
    </header>
    <div class="message-content">Hello ${id}</div>
  `;
  return li;
}

function createHarness() {
  const dom = new JSDOM(`
    <!doctype html>
    <html>
      <body>
        <section id="chat" class="tab sidebar-tab">
          <div class="chat-scroll"><ol class="chat-log"></ol></div>
        </section>
        <div id="chat-notifications">
          <ol class="chat-log"></ol>
        </div>
      </body>
    </html>
  `);
  const doc = dom.window.document;
  const messages = new Map();
  const controller = createCompactChatController({
    document: doc,
    getMessage: (id) => messages.get(id),
  });

  function addMessage(containerSelector, data) {
    messages.set(data.id, data);
    const log = doc.querySelector(`${containerSelector} .chat-log`);
    const el = makeMessageElement(doc, data.id);
    log.append(el);
    return el;
  }

  function trimSnapshot(containerSelector = "#chat") {
    return [...doc.querySelectorAll(`${containerSelector} .chat-log > .message`)].map((el) => ({
      id: el.getAttribute("data-message-id"),
      top: el.classList.contains(CHAT_TRIM_TOP_CLASS),
      bottom: el.classList.contains(CHAT_TRIM_BOTTOM_CLASS),
      inspecting: el.classList.contains(CHAT_INSPECTING_CLASS),
    }));
  }

  return { dom, doc, messages, controller, addMessage, trimSnapshot };
}

async function waitForObservers() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

test("groups consecutive messages in #chat and leaves #chat-notifications untouched", () => {
  const { doc, controller, addMessage, trimSnapshot } = createHarness();
  const chatRoot = doc.getElementById("chat");
  const notificationsRoot = doc.getElementById("chat-notifications");

  addMessage("#chat", { id: "m1", timestamp: 1_000, author: { id: "u1", color: "#111" }, alias: "Hero" });
  addMessage("#chat", { id: "m2", timestamp: 5_000, author: { id: "u1", color: "#111" }, alias: "Hero" });
  addMessage("#chat", { id: "m3", timestamp: 12_000, author: { id: "u1", color: "#111" }, alias: "Hero" });
  addMessage("#chat", { id: "m4", timestamp: 15_000, author: { id: "u2", color: "#222" }, alias: "Villain" });

  addMessage("#chat-notifications", { id: "m1", timestamp: 1_000, author: { id: "u1", color: "#111" }, alias: "Hero" });
  addMessage("#chat-notifications", { id: "m2", timestamp: 5_000, author: { id: "u1", color: "#111" }, alias: "Hero" });

  assert.equal(controller.attach(notificationsRoot), false);
  assert.equal(controller.attach(chatRoot), true);
  controller.setEnabled(true);

  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m1", top: false, bottom: true, inspecting: false },
    { id: "m2", top: true, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
    { id: "m4", top: false, bottom: false, inspecting: false },
  ]);

  assert.deepEqual(trimSnapshot("#chat-notifications"), [
    { id: "m1", top: false, bottom: false, inspecting: false },
    { id: "m2", top: false, bottom: false, inspecting: false },
  ]);

  controller.destroy();
});

test("Shift-hover reveals collapsed message header until mouseleave", () => {
  const { dom, doc, controller, addMessage } = createHarness();
  const m1 = addMessage("#chat", { id: "m1", timestamp: 1_000, author: { id: "u1" }, alias: "A" });
  const m2 = addMessage("#chat", { id: "m2", timestamp: 4_000, author: { id: "u1" }, alias: "A" });

  controller.attach(doc.getElementById("chat"));
  controller.setEnabled(true);

  m2.dispatchEvent(new dom.window.MouseEvent("mouseover", { shiftKey: false }));
  assert.equal(m2.classList.contains(CHAT_INSPECTING_CLASS), false);

  m2.dispatchEvent(new dom.window.MouseEvent("mousemove", { shiftKey: true }));
  assert.equal(m2.classList.contains(CHAT_INSPECTING_CLASS), true);

  // Releasing Shift before moving to click the delete icon keeps the header open until mouseleave.
  m2.dispatchEvent(new dom.window.MouseEvent("mousemove", { shiftKey: false }));
  assert.equal(m2.classList.contains(CHAT_INSPECTING_CLASS), true);

  m2.dispatchEvent(new dom.window.MouseEvent("mouseleave"));
  assert.equal(m2.classList.contains(CHAT_INSPECTING_CLASS), false);

  // Header message does not bind inspecting state.
  m1.dispatchEvent(new dom.window.MouseEvent("mouseover", { shiftKey: true }));
  assert.equal(m1.classList.contains(CHAT_INSPECTING_CLASS), false);

  controller.destroy();
});

test("reconciles group header, middle, and footer deletion immediately during .deleting animation", () => {
  const { doc, messages, controller, addMessage, trimSnapshot } = createHarness();
  const el1 = addMessage("#chat", { id: "m1", timestamp: 1_000, author: { id: "u1" }, alias: "A" });
  const el2 = addMessage("#chat", { id: "m2", timestamp: 5_000, author: { id: "u1" }, alias: "A" });
  const el3 = addMessage("#chat", { id: "m3", timestamp: 10_000, author: { id: "u1" }, alias: "A" });

  controller.attach(doc.getElementById("chat"));
  controller.setEnabled(true);

  // Delete header while Foundry V13 still animates `.deleting` out over 100ms.
  el1.classList.add("deleting");
  messages.delete("m1");
  controller.handleDelete("m1");

  assert.deepEqual(trimSnapshot(), [
    { id: "m1", top: false, bottom: false, inspecting: false },
    { id: "m2", top: false, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
  ]);

  el1.remove();
  controller.reconcileAll();
  assert.deepEqual(trimSnapshot(), [
    { id: "m2", top: false, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
  ]);

  // Delete footer.
  el3.classList.add("deleting");
  messages.delete("m3");
  controller.handleDelete("m3");
  assert.deepEqual(trimSnapshot(), [
    { id: "m2", top: false, bottom: false, inspecting: false },
    { id: "m3", top: false, bottom: false, inspecting: false },
  ]);
  el3.remove();

  // Middle deletion splits when remaining gap exceeds 30s, merges when within 30s.
  el2.remove();
  messages.clear();
  addMessage("#chat", { id: "a1", timestamp: 1_000, author: { id: "u1" }, alias: "A" });
  const mid = addMessage("#chat", { id: "a2", timestamp: 25_000, author: { id: "u1" }, alias: "A" });
  addMessage("#chat", { id: "a3", timestamp: 45_000, author: { id: "u1" }, alias: "A" });
  controller.reconcileAll();
  assert.deepEqual(trimSnapshot(), [
    { id: "a1", top: false, bottom: true, inspecting: false },
    { id: "a2", top: true, bottom: true, inspecting: false },
    { id: "a3", top: true, bottom: false, inspecting: false },
  ]);

  messages.delete("a2");
  mid.remove();
  controller.handleDelete("a2");
  assert.deepEqual(trimSnapshot(), [
    { id: "a1", top: false, bottom: false, inspecting: false },
    { id: "a3", top: false, bottom: false, inspecting: false },
  ]);

  controller.destroy();
});

test("reconciles message updates, scroll-up prepends, popout chat, and live toggle", async () => {
  const { dom, doc, messages, controller, addMessage, trimSnapshot } = createHarness();
  addMessage("#chat", { id: "m2", timestamp: 15_000, author: { id: "u1" }, alias: "A", whisper: [] });
  const el3 = addMessage("#chat", { id: "m3", timestamp: 20_000, author: { id: "u1" }, alias: "A", whisper: [] });

  const popout = doc.createElement("section");
  popout.id = "chat-popout";
  popout.innerHTML = `<div class="chat-scroll"><ol class="chat-log"></ol></div>`;
  doc.body.append(popout);
  addMessage("#chat-popout", { id: "m2", timestamp: 15_000, author: { id: "u1" }, alias: "A", whisper: [] });
  addMessage("#chat-popout", { id: "m3", timestamp: 20_000, author: { id: "u1" }, alias: "A", whisper: [] });

  controller.attach(doc.getElementById("chat"));
  controller.attach(popout);
  controller.setEnabled(true);

  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m2", top: false, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
  ]);
  assert.deepEqual(trimSnapshot("#chat-popout"), [
    { id: "m2", top: false, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
  ]);

  // Simulate Foundry renderBatch prepending an older message on scroll-up.
  messages.set("m1", { id: "m1", timestamp: 10_000, author: { id: "u1" }, alias: "A", whisper: [] });
  const el1 = makeMessageElement(doc, "m1");
  doc.querySelector("#chat .chat-log").prepend(el1);
  await waitForObservers();

  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m1", top: false, bottom: true, inspecting: false },
    { id: "m2", top: true, bottom: true, inspecting: false },
    { id: "m3", top: true, bottom: false, inspecting: false },
  ]);

  // Simulate message update making m3 a whisper.
  messages.set("m3", { id: "m3", timestamp: 20_000, author: { id: "u1" }, alias: "A", whisper: ["gm"] });
  controller.scheduleReconcile();
  await waitForObservers();
  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m1", top: false, bottom: true, inspecting: false },
    { id: "m2", top: true, bottom: false, inspecting: false },
    { id: "m3", top: false, bottom: false, inspecting: false },
  ]);

  // Detaching popout cleans popout classes while leaving #chat intact.
  assert.equal(controller.detach(popout), true);
  assert.deepEqual(trimSnapshot("#chat-popout"), [
    { id: "m2", top: false, bottom: false, inspecting: false },
    { id: "m3", top: false, bottom: false, inspecting: false },
  ]);
  assert.equal(trimSnapshot("#chat")[1].top, true);

  // Hover-inspecting before disable is cleared and listeners unbound when disabled.
  const el2 = doc.querySelector('#chat .chat-log > [data-message-id="m2"]');
  el2.dispatchEvent(new dom.window.MouseEvent("mouseover", { shiftKey: true }));
  assert.equal(el2.classList.contains(CHAT_INSPECTING_CLASS), true);

  controller.setEnabled(false);
  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m1", top: false, bottom: false, inspecting: false },
    { id: "m2", top: false, bottom: false, inspecting: false },
    { id: "m3", top: false, bottom: false, inspecting: false },
  ]);

  el2.dispatchEvent(new dom.window.MouseEvent("mouseover", { shiftKey: true }));
  assert.equal(el2.classList.contains(CHAT_INSPECTING_CLASS), false);

  // Re-enabling restores grouping immediately without reload.
  controller.setEnabled(true);
  assert.deepEqual(trimSnapshot("#chat"), [
    { id: "m1", top: false, bottom: true, inspecting: false },
    { id: "m2", top: true, bottom: false, inspecting: false },
    { id: "m3", top: false, bottom: false, inspecting: false },
  ]);
  assert.equal(el3.classList.contains(CHAT_TRIM_TOP_CLASS), false);

  controller.destroy();
});
