/** mock-doc has no MutationObserver. This one reports a mutation on every tick */
export class PollingMutationObserver {
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly callback: () => void) {}

  observe() {
    this.timer = setInterval(this.callback, 0);
  }

  disconnect() {
    clearInterval(this.timer);
  }
}
