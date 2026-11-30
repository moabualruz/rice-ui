import { afterEach, beforeEach } from 'vitest';

// capturePosts records, for every test of the file that calls it at its top level, the native form submissions that
// reach the document without being prevented (the browser would post them): the action, the method, the submitter and
// the posted entries. It then prevents them so jsdom does not try to navigate. `prevented` counts the submissions a
// component stopped itself (a double post, a failed client check, the app path).
export type CapturedPost = { action: string; method: string; submitter: { name: string; value: string } | null; data: [string, string][] };

export function capturePosts() {
  const record = { posts: [] as CapturedPost[], prevented: 0 };
  const listener = (event: Event) => {
    const form = event.target as HTMLFormElement;
    if (event.defaultPrevented) {
      record.prevented += 1;
      return;
    }
    const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = [...new FormData(form).entries()].map(([key, value]) => [key, String(value)] as [string, string]);
    if (submitter?.name) data.push([submitter.name, submitter.value]);
    record.posts.push({
      action: form.getAttribute('action') ?? '',
      method: form.getAttribute('method') ?? '',
      submitter: submitter?.name ? { name: submitter.name, value: submitter.value } : null,
      data,
    });
    event.preventDefault();
  };
  beforeEach(() => {
    record.posts.length = 0;
    record.prevented = 0;
    document.addEventListener('submit', listener);
  });
  afterEach(() => document.removeEventListener('submit', listener));
  return record;
}

/** entries returns every posted value of one name. */
export function entries(post: CapturedPost | undefined, name: string): string[] {
  return (post?.data ?? []).filter(([key]) => key === name).map(([, value]) => value);
}
