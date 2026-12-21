import test from "node:test";
import assert from "node:assert/strict";
import { routeNotifications } from "../scripts/notifications.mjs";

function fixture(t) {
  const sent = [], navigations = [], forwarded = [], actions = [];
  const original = { show: item => forwarded.push(item.id), hide() {} };
  const services = {
    notifications: original,
    windowNavigation: { navigateInOwnerWindow: target => navigations.push(target) },
  };
  const router = routeNotifications(services, request => sent.push(request));
  t.after(() => router.close());
  const show = (id, extra = {}) => services.notifications.show({
    id, kind: "question", hostId: "local", conversationId: id, navigationPath: "/" + id,
    title: "Task", body: "Waiting", ...extra,
  }, action => { actions.push(action); return { path: "/" + id, state: { tab: id } }; });
  return { services, original, router, sent, navigations, forwarded, actions, show };
}

test("only confirmed toasts play the current Codex sound, once and without Windows audio", async t => {
  const { services, original, show, sent, router } = fixture(t);
  const sounds = [], played = [];
  let selected = "default", disposed = 0, closed = 0;
  services.settings = { read(key) {
    assert.equal(key, "notifications-sound");
    return { effective: selected, [Symbol.dispose]() { disposed++; } };
  } };
  original.previewSound = function (sound, play) {
    assert.equal(this, original);
    sounds.push(sound);
    return play(new Uint8Array([1, 2, 3]).subarray(1));
  };
  const previousAudioContext = globalThis.AudioContext;
  globalThis.AudioContext = class {
    resume() {}
    decodeAudioData(bytes) { return [...new Uint8Array(bytes)]; }
    createBufferSource() {
      return { connect() {}, start() { played.push(this.buffer); this.onended(); } };
    }
    close() { closed++; }
  };
  t.after(() => {
    if (previousAudioContext) globalThis.AudioContext = previousAudioContext;
    else delete globalThis.AudioContext;
  });
  const custom = { fileName: "codex-custom-" + "a".repeat(64) + ".wav", name: "Bell" };
  for (const sound of ["default", "classic", custom, "none"]) {
    selected = sound;
    show("chat", { kind: "turn-complete" });
    const toast = sent.at(-1);
    assert.equal(toast.silent, true);
    assert.ok(!JSON.stringify(toast).includes("Bell"));
    const event = { key: toast.key, kind: "shown" };
    await router.receive(event);
    await router.receive(event);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepEqual(sounds, ["default", "classic", custom]);
  assert.deepEqual(played, [[2, 3], [2, 3], [2, 3]]);
  assert.equal(disposed, 4);
  assert.equal(closed, 3);
});

test("disabled, failed and withdrawn notifications never start sound playback", async t => {
  const { services, original, show, sent, router } = fixture(t);
  const sounds = [];
  services.settings = { read: async () => ({ effective: "classic" }) };
  original.previewSound = sound => sounds.push(sound);
  for (const kind of ["disabled", "failed", "timeout"]) {
    show(kind);
    const key = sent.at(-1).key;
    await router.receive({ key, kind });
    await router.receive({ key, kind: "shown" });
  }
  show("withdrawn");
  const key = sent.at(-1).key;
  services.notifications.hide({ conversationId: "withdrawn" });
  await router.receive({ key, kind: "shown" });
  assert.deepEqual(sounds, []);
});

test("a late sound setting cannot play a withdrawn toast or delay opening its thread", async t => {
  const { services, original, show, sent, router, navigations } = fixture(t);
  const sounds = [];
  const setting = Promise.withResolvers();
  services.settings = { read: () => setting.promise };
  original.previewSound = sound => sounds.push(sound);
  show("chat");
  const key = sent[0].key;
  await router.receive({ key, kind: "shown" });
  await router.receive({ key, kind: "open" });
  assert.equal(navigations[0].path, "/chat");
  setting.resolve({ effective: "classic" });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sounds, []);
});

test("Codex sound previews keep the original RPC receiver without calling a remote bind method", async t => {
  const { original, services } = fixture(t);
  original.previewSound = new Proxy(function (sound) {
    assert.equal(this, original);
    return sound;
  }, {
    get(target, key) {
      if (key === "bind") throw new Error("previewSound.bind is not an RPC method");
      return Reflect.get(target, key);
    },
  });
  assert.equal(await services.notifications.previewSound("classic"), "classic");
});

test("opening a conversation still registers its visibility on the original RPC service", t => {
  const { original, services } = fixture(t);
  original.registerVisibleConversation = function (id) { assert.equal(this, original); return id; };
  assert.equal(services.notifications.registerVisibleConversation("chat"), "chat");
});

test("the selected toast opens its original thread once, without a Store notification", async t => {
  const { show, router, sent, navigations, forwarded } = fixture(t);
  show("first");
  show("next", { kind: "turn-complete", deduplicate: true });
  show("next", { kind: "turn-complete", deduplicate: true });
  assert.equal(sent.length, 2);
  assert.ok(!JSON.stringify(sent).includes("first"));
  await router.receive({ key: sent[0].key, kind: "open" });
  await router.receive({ key: sent[0].key, kind: "open" });
  assert.deepEqual(navigations, [{ path: "/first", state: { tab: "first" },
    notificationThread: { hostId: "local", conversationId: "first" } }]);
  assert.deepEqual(forwarded, []);
});

test("withdrawals, preferences and provider failure have separate outcomes", async t => {
  const { show, services, original, router, sent, navigations, forwarded } = fixture(t);
  show("gone");
  services.notifications.hide({ conversationId: "gone" });
  await router.receive({ key: sent[0].key, kind: "open" });
  show("off");
  await router.receive({ key: sent.at(-1).key, kind: "disabled" });
  show("error");
  await router.receive({ key: sent.at(-1).key, kind: "failed" });
  show("already-shown");
  await router.receive({ key: sent.at(-1).key, kind: "shown" });
  await router.receive({ key: sent.at(-1).key, kind: "failed" });
  show("other", { kind: "agent-message" });
  assert.deepEqual(navigations, []);
  assert.deepEqual(forwarded, ["error", "other"]);
  router.close();
  assert.equal(services.notifications, original);
});

test("only a selected action can approve, and replies stay bound to the originating callback", async t => {
  const { show, router, sent, actions, navigations } = fixture(t);
  show("check", { kind: "permission", actions: [{ title: "Decline", id: "b", actionType: "decline" }] });
  await router.receive({ key: sent.at(-1).key, kind: "0" });
  show("answer", { kind: "turn-complete", replyPlaceholder: "Reply" });
  await router.receive({ key: sent.at(-1).key, kind: "reply", reply: "OK" });
  assert.deepEqual(actions, [{ id: "b", type: "decline", reply: null }, { id: null, type: "reply", reply: "OK" }]);
  assert.deepEqual(navigations, []);
});
