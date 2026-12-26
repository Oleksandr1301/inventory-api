import { deactivateEmployee } from "../employees.js";
import { runCommand } from "./run.js";

await runCommand(
  (prompt) => prompt.ask("Username: "),
  (db, username) => {
    const employee = deactivateEmployee(db, username);
    return `Deactivated ${employee.username} (${employee.name}) and ended all of their sessions.`;
  },
);
