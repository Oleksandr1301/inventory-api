import { config } from "../config.js";
import { createDb, type Db } from "../db/client.js";
import { withPrompt, type Prompt } from "./prompt.js";

/**
 * Runs an employee command: asks for the input, then applies it to the database and prints the
 * message it returns. On failure, prints the error and makes the process exit with code 1.
 */
export async function runCommand<Input>(
  readInput: (prompt: Prompt) => Promise<Input>,
  apply: (db: Db, input: Input) => string | Promise<string>,
): Promise<void> {
  try {
    if (process.argv.length > 2) {
      throw new Error("This command takes no arguments. It asks for everything it needs.");
    }
    const input = await withPrompt(readInput);

    const db = createDb(config.databasePath);
    try {
      console.log(await apply(db, input));
    } finally {
      db.$client.close();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
