import { config } from "../config.js";
import { createDb } from "../db/client.js";
import { createEmployee } from "../employees.js";
import { withPrompt } from "./prompt.js";

try {
  if (process.argv.length > 2) {
    throw new Error("This command takes no arguments. It asks for everything it needs.");
  }
  const input = await withPrompt(async (prompt) => ({
    username: await prompt.ask("Username: "),
    name: await prompt.ask("Name: "),
    password: await prompt.askNewPassword(),
  }));

  const db = createDb(config.databasePath);
  try {
    const employee = await createEmployee(db, input);
    console.log(`Created employee ${employee.username} (${employee.name}), id ${employee.id}.`);
  } finally {
    db.$client.close();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
