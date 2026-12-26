import { activateEmployee } from "../employees.js";
import { runCommand } from "./run.js";

await runCommand(
  (prompt) => prompt.ask("Username: "),
  (db, username) => {
    const employee = activateEmployee(db, username);
    return `Activated ${employee.username} (${employee.name}). They can log in with their existing password.`;
  },
);
