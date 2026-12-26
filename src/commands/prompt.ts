import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export interface Prompt {
  ask(question: string): Promise<string>;
  /** Asks twice without showing what is typed. Throws if the answers differ. */
  askNewPassword(): Promise<string>;
}

/** Runs `use` with a terminal prompt. Ctrl+C and Ctrl+D reject the pending question. */
export async function withPrompt<T>(use: (prompt: Prompt) => Promise<T>): Promise<T> {
  // Without a terminal, input could not be hidden.
  if (!process.stdin.isTTY) throw new Error("Run this command in an interactive terminal.");

  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  // No history: otherwise the up arrow would recall the password at the next question.
  const readline = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const cancelled = new AbortController();
  readline.on("SIGINT", () => readline.close());
  readline.on("close", () => cancelled.abort());

  async function ask(question: string): Promise<string> {
    try {
      return await readline.question(question, { signal: cancelled.signal });
    } catch (error) {
      if (!cancelled.signal.aborted) throw error;
      process.stdout.write("\n");
      throw new Error("Cancelled.");
    }
  }

  async function askHidden(question: string): Promise<string> {
    process.stdout.write(question);
    muted = true;
    try {
      const answer = await ask("");
      process.stdout.write("\n");
      return answer;
    } finally {
      muted = false;
    }
  }

  try {
    return await use({
      ask,
      async askNewPassword() {
        const password = await askHidden("Password: ");
        if ((await askHidden("Repeat password: ")) !== password) {
          throw new Error("The passwords do not match.");
        }
        return password;
      },
    });
  } finally {
    readline.close();
  }
}
