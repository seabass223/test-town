export class StaticSceneCacheState {
  private valid = false;
  private mode = '';

  shouldRender(mode: string): boolean {
    if (this.valid && this.mode === mode) return false;
    this.valid = true;
    this.mode = mode;
    return true;
  }

  invalidate(): void {
    this.valid = false;
  }
}
