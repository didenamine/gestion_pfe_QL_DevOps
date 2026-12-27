import test from "node:test";
import assert from "node:assert/strict";
import EventBus from "../../src/events/EventBus.js";

test("EventBus : publish transmet le nom d'événement et la charge utile à l'observateur abonné", async () => {
  const received = [];
  const observer = { notify: (eventName, payload) => received.push([eventName, payload]) };

  EventBus.subscribe("TEST_DELIVERY", observer);
  await EventBus.publish("TEST_DELIVERY", { userId: 42 });

  assert.deepEqual(received, [["TEST_DELIVERY", { userId: 42 }]]);
});

test("EventBus : un observateur désabonné ne reçoit plus rien", async () => {
  let calls = 0;
  const observer = { notify: () => { calls += 1; } };

  EventBus.subscribe("TEST_UNSUBSCRIBE", observer);
  EventBus.unsubscribe("TEST_UNSUBSCRIBE", observer);
  await EventBus.publish("TEST_UNSUBSCRIBE", {});

  assert.equal(calls, 0);
});

test("EventBus : l'échec asynchrone d'un observateur n'empêche pas les autres d'être notifiés", async () => {
  const calls = [];
  const failing = { notify: async () => { throw new Error("échec simulé"); } };
  const healthy = { notify: async () => { calls.push("ok"); } };
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    EventBus.subscribe("TEST_ISOLATION", failing);
    EventBus.subscribe("TEST_ISOLATION", healthy);
    await EventBus.publish("TEST_ISOLATION", {});
  } finally {
    console.error = originalConsoleError;
  }

  assert.deepEqual(calls, ["ok"]);
});

test("EventBus : publier un événement sans abonné se termine sans erreur", async () => {
  await assert.doesNotReject(() => EventBus.publish("TEST_NOBODY_LISTENS", {}));
});
