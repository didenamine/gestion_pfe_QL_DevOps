import test from "node:test";
import assert from "node:assert/strict";

import eventBus from "../src/events/EventBus.js";
import { IEventObserver } from "../src/events/IEventObserver.js";
import { IEmailObserver } from "../src/events/interfaces/IEmailObserver.js";
import { ILogObserver } from "../src/events/interfaces/ILogObserver.js";
import { INotificationObserver } from "../src/events/interfaces/INotificationObserver.js";

for (const Observer of [IEventObserver, IEmailObserver, ILogObserver, INotificationObserver]) {
  test(`${Observer.name} : notify non implémentée renvoie une promesse rejetée`, async () => {
    await assert.rejects(new Observer().notify("USER_REGISTERED", {}), /must implement notify/);
  });
}

test("un observateur incomplet n'empêche pas les autres d'être notifiés", async (t) => {
  t.mock.method(console, "log", () => {});
  const errors = t.mock.method(console, "error", () => {});
  const received = [];
  const incomplete = new ILogObserver();
  const valid = { notify: async (eventName) => received.push(eventName) };
  eventBus.subscribe("TEST_EVENT", incomplete);
  eventBus.subscribe("TEST_EVENT", valid);
  t.after(() => {
    eventBus.unsubscribe("TEST_EVENT", incomplete);
    eventBus.unsubscribe("TEST_EVENT", valid);
  });

  await eventBus.publish("TEST_EVENT", {});

  assert.deepEqual(received, ["TEST_EVENT"]);
  assert.equal(errors.mock.callCount(), 1);
});
