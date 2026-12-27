/**
 * Reading the classroom server's startup output.
 *
 * The desktop shell has to learn three things before it can show a window: the URL, the teacher
 * token and the address students should open. They are printed by `server.mjs`, so they are parsed
 * from that text rather than guessed — a second source of truth would drift.
 */

/** One printed line, classified. Unknown lines are `null`: the shell ignores what it cannot read. */
export function parseServerLine(line) {
  const text = String(line ?? '').trim();
  if (!text) return null;

  const url = /^V-Class is running at (http:\/\/\S+)/.exec(text);
  if (url) return { type: 'url', value: url[1].replace(/\/$/, '') };

  const token = /^Teacher publish token:\s*(\S+)/.exec(text);
  if (token) return { type: 'token', value: token[1] };

  const lan = /^Students on this network:\s*(.+)$/.exec(text);
  if (lan) {
    return {
      type: 'lan',
      value: lan[1]
        .split(/\s+/)
        .map((entry) => entry.trim().replace(/\/$/, ''))
        .filter((entry) => entry.startsWith('http')),
    };
  }

  const store = /^Classes are stored in (.+)$/.exec(text);
  if (store) return { type: 'store', value: store[1].trim() };

  if (/^No classroom store found/.test(text)) return { type: 'store', value: null };

  const ai = /^AI service:\s*(.+)$/.exec(text);
  if (ai) return { type: 'ai', value: ai[1].trim() };

  return null;
}

/**
 * The whole startup block, from everything printed so far. `url` is null until the server is
 * listening, which is exactly the signal the window waits for.
 */
export function parseServerOutput(text) {
  const state = { url: null, token: null, lan: [], store: undefined, ai: null };
  for (const line of String(text ?? '').split('\n')) {
    const parsed = parseServerLine(line);
    if (!parsed) continue;
    if (parsed.type === 'url') state.url = parsed.value;
    else if (parsed.type === 'token') state.token = parsed.value;
    else if (parsed.type === 'lan') state.lan = parsed.value;
    else if (parsed.type === 'store') state.store = parsed.value;
    else if (parsed.type === 'ai') state.ai = parsed.value;
  }
  return state;
}

/** What the teacher can hand to students, best first: a real LAN address beats loopback. */
export function studentLinks(state) {
  const lan = Array.isArray(state?.lan) ? state.lan : [];
  return { lan: lan[0] ?? null, local: state?.url ?? null };
}
