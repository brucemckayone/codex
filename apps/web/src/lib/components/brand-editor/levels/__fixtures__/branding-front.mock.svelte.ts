/**
 * Test double for `$lib/remote/branding.remote`, for "Your selling page"
 * (Codex-4mxee.12.3): `uploadFrontPictureForm` and `deleteFrontPicture`, so
 * the real remote (which needs `$app/server`) never loads in jsdom. The form's
 * `result` and `pending` are $state-backed, so a test can finish an upload.
 *
 * A `.svelte.ts` module, not a `*.test.*` file: never collected as a suite.
 */

type Result = { success: true } | { success: false; error: string } | undefined;

const upload = $state<{ pending: number; result: Result }>({
  pending: 0,
  result: undefined,
});

export const uploadFrontPictureForm = {
  method: 'POST',
  action: '?/uploadFrontPictureForm',
  enctype: 'multipart/form-data',
  // As kit's: what takes the place of the form object on the `<form>`.
  enhance: () => ({ method: 'POST', action: '?/uploadFrontPictureForm' }),
  get pending() {
    return upload.pending;
  },
  get result() {
    return upload.result;
  },
  fields: {
    picture: { as: (_type: string) => ({ type: 'file', name: 'picture' }) },
  },
};

export function setUpload(pending: number, result: Result): void {
  upload.pending = pending;
  upload.result = result;
}

export const deleteCalls: string[] = [];

export async function deleteFrontPicture(orgId: string): Promise<void> {
  deleteCalls.push(orgId);
}

export function reset(): void {
  upload.pending = 0;
  upload.result = undefined;
  deleteCalls.length = 0;
}
