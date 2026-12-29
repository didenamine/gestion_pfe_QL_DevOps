export class IEventObserver {
  async notify() {
    throw new Error(
      `${this.constructor.name} must implement notify(eventName, payload)`,
    );
  }
}
