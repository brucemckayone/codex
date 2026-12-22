// @vitest-environment node
/**
 * A move between the org's places is no view transition: only the place
 * fades (Codex-4mxee.10.18, prototype H M1 section 3).
 */
import { describe, expect, it } from 'vitest';
import { isPlaceMove, type MoveEnd } from './place-move';

const ORG = '/_org/[slug]/(space)';

function end(path: string, routeId: string | null): MoveEnd {
  return { url: new URL(`https://org.test${path}`), route: { id: routeId } };
}

describe('isPlaceMove', () => {
  it('is a move between two places of the frame', () => {
    expect(
      isPlaceMove(
        end('/watch', `${ORG}/[kind=kind]`),
        end('/listen', `${ORG}/[kind=kind]`)
      )
    ).toBe(true);
    expect(
      isPlaceMove(
        end('/', ORG),
        end('/content/a-piece', `${ORG}/content/[contentSlug]`)
      )
    ).toBe(true);
  });

  it('is no move when the path stays (a query or a hash)', () => {
    expect(
      isPlaceMove(
        end('/watch', `${ORG}/[kind=kind]`),
        end('/watch?sort=short', `${ORG}/[kind=kind]`)
      )
    ).toBe(false);
  });

  it('leaves a topic’s move to travel', () => {
    const topic = `${ORG}/topics/[topicSlug]`;
    expect(
      isPlaceMove(end('/topics', `${ORG}/topics`), end('/topics/ritual', topic))
    ).toBe(false);
    expect(
      isPlaceMove(
        end('/topics/ritual', topic),
        end('/watch', `${ORG}/[kind=kind]`)
      )
    ).toBe(false);
  });

  it('leaves the studio’s moves, either way, to the sidebar’s morph', () => {
    const studio = '/_org/[slug]/studio/content';
    expect(
      isPlaceMove(
        end('/watch', `${ORG}/[kind=kind]`),
        end('/studio/content', studio)
      )
    ).toBe(false);
    expect(
      isPlaceMove(
        end('/studio/content', studio),
        end('/watch', `${ORG}/[kind=kind]`)
      )
    ).toBe(false);
  });

  it('is no place move into or out of a page outside the frame', () => {
    expect(
      isPlaceMove(
        end('/watch', `${ORG}/[kind=kind]`),
        end('/login', '/(auth)/login')
      )
    ).toBe(false);
    expect(
      isPlaceMove(
        end('/login', '/(auth)/login'),
        end('/watch', `${ORG}/[kind=kind]`)
      )
    ).toBe(false);
    expect(
      isPlaceMove(end('/watch', `${ORG}/[kind=kind]`), end('/nowhere', null))
    ).toBe(false);
  });

  it('is no move without both ends', () => {
    expect(isPlaceMove(null, end('/watch', `${ORG}/[kind=kind]`))).toBe(false);
    expect(isPlaceMove(end('/watch', `${ORG}/[kind=kind]`), null)).toBe(false);
  });
});
