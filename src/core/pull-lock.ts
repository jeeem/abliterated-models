export class PullLock {
  private activeModelId: string | null = null;

  acquire(modelId: string): { acquired: boolean; busyWith: string | null } {
    if (this.activeModelId !== null && this.activeModelId !== modelId) {
      return { acquired: false, busyWith: this.activeModelId };
    }
    this.activeModelId = modelId;
    return { acquired: true, busyWith: null };
  }

  release(modelId: string): void {
    if (this.activeModelId === modelId) {
      this.activeModelId = null;
    }
  }

  getActiveModelId(): string | null {
    return this.activeModelId;
  }

  isBusy(): boolean {
    return this.activeModelId !== null;
  }
}
