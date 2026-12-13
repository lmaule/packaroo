export const CLAUDE_MODEL = "claude-sonnet-5-5";
const URL = "https://api.anthropic.com/v1/messages";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export class ClaudeError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Plain-language explanation for an API failure, so no raw response is shown to the user. */
export function explainFailure(status: number): string {
  if (status === 401 || status === 403) return "Claude rejected this key. Check that it is correct and that the account has credit.";
  if (status === 429) return "Claude is rate limiting this key. Wait a minute and try again.";
  if (status === 529 || status >= 500) return "Claude is busy right now. Try again shortly.";
  return `Claude could not answer (error ${status}).`;
}

export interface AskOptions {
  apiKey: string;
  messages: ChatMessage[];
  system?: string;
  maxTokens?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/** One non-streaming Messages API call. Returns the concatenated text of the reply. */
export async function askClaude({ apiKey, messages, system, maxTokens = 1024, signal, fetchImpl = fetch }: AskOptions): Promise<string> {
  let res: Response;
  try {
    res = await fetchImpl(URL, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        // Required for calls made from a webview rather than a server.
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: maxTokens, system, messages }),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ClaudeError("Can't reach Claude. Check your internet connection.");
  }
  if (!res.ok) throw new ClaudeError(explainFailure(res.status), res.status);
  const body = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  if (!text) throw new ClaudeError("Claude returned an empty answer.");
  return text;
}

/** Cheapest possible call, used by the Settings "Test key" button. */
export async function testKey(apiKey: string, fetchImpl?: typeof fetch): Promise<void> {
  await askClaude({ apiKey, maxTokens: 8, messages: [{ role: "user", content: "Reply with OK." }], fetchImpl });
}
