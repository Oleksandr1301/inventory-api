import { setPassword } from "../employees.js";
import { runCommand } from "./run.js";

await runCommand(
  async (prompt) => ({
    username: await prompt.ask("Username: "),
    password: await prompt.askNewPassword(),
  }),
  async (db, { username, password }) => {
    const employee = await setPassword(db, username, password);
    return `Set a new password for ${employee.username} (${employee.name}) and ended all of their sessions.`;
  },
);
