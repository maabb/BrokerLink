export function returnPath(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && /^\/(?:dashboard(?:\/company\/(?:new|edit))?|requests\/new)(?:\?[^#]*)?$/.test(from)
    ? from
    : '/';
}
