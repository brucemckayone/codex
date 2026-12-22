/**
 * The page's one WebGL context, lent to the portals' worlds
 * (Codex-4mxee.10.1): one lender, the newest, as `registerShaderHost` has it.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

const gl = (lost = false) =>
  ({ isContextLost: () => lost }) as unknown as WebGL2RenderingContext;

describe('lendContext', () => {
  test('lends, says when it is lost and back, and takes it back', async () => {
    const { borrowContext, isLending, lendContext, onLentContext } =
      await import('../lent-context');
    const heard: string[] = [];
    onLentContext((event) => heard.push(event));
    expect(borrowContext()).toBeNull();
    expect(isLending()).toBe(false);
    const a = gl();
    const lender = lendContext(a);
    expect(borrowContext()).toBe(a);
    lender.lost();
    // Lost: nothing to borrow, but a lender is there: wait for it.
    expect(borrowContext()).toBeNull();
    expect(isLending()).toBe(true);
    lender.restored();
    expect(borrowContext()).toBe(a);
    lender.release();
    expect(borrowContext()).toBeNull();
    expect(isLending()).toBe(false);
    expect(heard).toEqual(['lent', 'lost', 'restored', 'released']);
  });

  test("a newer lender wins, and an older one's unmount cannot take its loan", async () => {
    const { borrowContext, lendContext } = await import('../lent-context');
    const older = lendContext(gl());
    const b = gl();
    lendContext(b);
    older.release();
    older.lost();
    expect(borrowContext()).toBe(b);
  });
});
