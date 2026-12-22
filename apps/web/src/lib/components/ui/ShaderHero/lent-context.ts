/**
 * The page's one WebGL context, lent to the portals' worlds (Codex-4mxee.10.1).
 *
 * WHY. A page keeps ONE WebGL context: WebKit keeps 16 and drops the oldest,
 * and the org layout's fullpage ShaderHero already holds one on every org
 * page (prototype H `kit/sharedgl.js`; the expressive contract's "never a
 * second canvas"). The worlds (`ui/PortalWorld`) draw through it instead of
 * making their own.
 *
 * HOW IT STAYS OUT OF THE HERO'S WAY. A world draws into a framebuffer of its
 * own and reads it back, so it never touches the hero's drawing buffer, and it
 * draws in its own animation frame, never inside the hero's. It leaves the
 * context as every renderer expects to find it: no vertex array bound, the
 * output bound through `bindOutput` (output-target.ts). Each renderer sets its
 * own program, viewport, buffers and framebuffers on every pass.
 *
 * ONE LENDER: the ShaderHero that publishes its frames (the org layout's
 * fullpage one). A newer lender takes over from an older one, as
 * `registerShaderHost` does, so a layout that mounts before the previous one
 * has gone is not cut off by the old one's unmount.
 */

export type LentEvent = 'lent' | 'lost' | 'restored' | 'released';

interface Loan {
  gl: WebGL2RenderingContext;
  lost: boolean;
}

let loan: Loan | null = null;
const listeners = new Set<(event: LentEvent) => void>();

function tell(event: LentEvent): void {
  for (const listener of listeners) listener(event);
}

/** The context lent now, or null: none lent, or it is lost. */
export function borrowContext(): WebGL2RenderingContext | null {
  return loan && !loan.lost ? loan.gl : null;
}

/**
 * Whether a context is lent at all, lost or not. While the lent one is lost
 * a borrower waits for it to come back: making one of its own then would be
 * the page's second context.
 */
export function isLending(): boolean {
  return loan !== null;
}

/** Hear when a context is lent, lost, restored or taken back. */
export function onLentContext(
  listener: (event: LentEvent) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface ContextLender {
  /** The context was lost: every object made on it is dead. */
  lost(): void;
  /** It came back, new and empty. */
  restored(): void;
  /** The lender unmounted: nothing is lent, unless a newer lender holds it. */
  release(): void;
}

/** ShaderHero, at mount (`publishFrames`): lend `gl` to the page's worlds. */
export function lendContext(gl: WebGL2RenderingContext): ContextLender {
  const mine: Loan = { gl, lost: gl.isContextLost() };
  loan = mine;
  tell('lent');
  return {
    lost() {
      mine.lost = true;
      if (loan === mine) tell('lost');
    },
    restored() {
      mine.lost = false;
      if (loan === mine) tell('restored');
    },
    release() {
      if (loan !== mine) return;
      loan = null;
      tell('released');
    },
  };
}
