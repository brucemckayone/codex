/**
 * A piece's page lies over the frame (Codex-4mxee.9.1; prototype H,
 * kit/piece.css `.pc`: the page covers the bars, the sidebar stays beside
 * it). While one is open the layout draws no phone top bar and no dock (a
 * small player floats instead of docking), and no lone Search circle on a
 * desktop's action bar. A count, not a flag: a peek opened over another
 * piece's page closes without uncovering the page under it.
 */
class FrameCover {
  #count = $state(0);

  get on(): boolean {
    return this.#count > 0;
  }

  /** Cover the frame while mounted; returns the uncover (an effect's teardown). */
  hold(): () => void {
    this.#count += 1;
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.#count -= 1;
    };
  }
}

export const frameCover = new FrameCover();
