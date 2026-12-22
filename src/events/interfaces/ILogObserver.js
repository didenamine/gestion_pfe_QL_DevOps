import { IEventObserver } from "../IEventObserver.js";

export class ILogObserver extends IEventObserver {
  notify() {
    throw new Error(
      `${this.constructor.name} must implement notify(eventName, payload)`,
    );
  }

  getLogLevel() {
    throw new Error(`${this.constructor.name} must implement getLogLevel()`);
  }
}
