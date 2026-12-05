/** Tracks the only worker response that may update the UI. */
export class RequestGate {
  private latest: string | null = null;

  start(id: string): void {
    this.latest = id;
  }

  isCurrent(id: string): boolean {
    return this.latest === id;
  }

  cancel(): void {
    this.latest = null;
  }

  get current(): string | null {
    return this.latest;
  }
}
