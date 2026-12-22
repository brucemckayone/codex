/**
 * The inside starts on the held inside's ground (Codex-4mxee.10.18 step 5):
 * the pressed card's colours where the held page was drawn on them, else
 * nothing (its own dark ground), and nothing on the server.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { groundUnderHold } from './held-ground';

function held(vars: Record<string, string>, inert = true) {
  const section = document.createElement('section');
  section.className = 'ins';
  if (inert) section.setAttribute('inert', '');
  const inner = document.createElement('div');
  inner.className = 'ins-in';
  for (const [name, value] of Object.entries(vars))
    inner.style.setProperty(name, value);
  section.appendChild(inner);
  document.body.appendChild(section);
}

const CARD = {
  '--pp-bg': 'rgb(29 31 23)',
  '--pp-g1': 'rgb(2 91 69)',
  '--pp-g2': 'rgb(129 60 31)',
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('groundUnderHold', () => {
  it('is the held inside’s ground: the colours of the card it was opened from', () => {
    held(CARD);
    expect(groundUnderHold(document)).toEqual(CARD);
  });

  it('is nothing on the server, with no inside held, from the inside itself, or from a held inside on the dark ground', () => {
    expect(groundUnderHold(undefined)).toEqual({});
    expect(groundUnderHold(document)).toEqual({});
    held(CARD, false);
    expect(groundUnderHold(document)).toEqual({});
    document.body.innerHTML = '';
    held({ '--pp-bg': 'rgb(29 31 23)' });
    expect(groundUnderHold(document)).toEqual({});
  });
});
