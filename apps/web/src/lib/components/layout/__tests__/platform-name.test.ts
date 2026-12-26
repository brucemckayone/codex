// @vitest-environment node
/**
 * The platform's own name, in the panel beside its sign-in form and in the tab
 * of an error page. Each once had the old name written out by hand. (At the
 * head of its sidebar: `support-link.svelte.test.ts`, which mounts it.)
 */
import { PLATFORM_NAME } from '@codex/constants';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://lvh.me:3000/'),
    route: { id: '/(platform)' },
    status: 404,
    data: {},
  },
  navigating: { to: null },
}));

import AuthShaderPane from '$lib/components/auth/AuthShaderPane.svelte';
import { ErrorCard } from '$lib/components/ui/ErrorCard';

const wordsOf = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const titleOf = (head: string) => /<title>([^<]*)<\/title>/.exec(head)?.[1];

describe('the platform says its own name', () => {
  it('beside its sign-in form, and a space’s name beside a space’s', () => {
    const beside = (branding: { name: string } | null) =>
      wordsOf(
        render(AuthShaderPane, {
          props: { branding: branding as never, fallbackPreset: 'flow' },
        }).body
      );
    expect(beside(null)).toBe(PLATFORM_NAME);
    expect(beside({ name: 'Bone Deep' })).toBe('Bone Deep');
  });

  it('in the tab of an error page, unless the page says whose it is', () => {
    const tab = (titleSuffix?: string) =>
      titleOf(render(ErrorCard, { props: { status: 404, titleSuffix } }).head);
    expect(tab()).toMatch(new RegExp(`^404 .+ \\| ${PLATFORM_NAME}$`));
    expect(tab('Bone Deep')).toMatch(/ \| Bone Deep$/);
  });
});
