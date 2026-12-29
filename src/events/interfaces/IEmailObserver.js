import { IEventObserver } from "../IEventObserver.js";

export class IEmailObserver extends IEventObserver {
  async notify() {
    throw new Error(
      `${this.constructor.name} must implement notify(eventName, payload)`,
    );
  }

  getSupportedEmailEvents() {
    throw new Error(
      `${this.constructor.name} must implement getSupportedEmailEvents()`,
    );
  }
}
