import { createEmployee } from "../employees.js";
import { runCommand } from "./run.js";

await runCommand(
  async (prompt) => ({
    username: await prompt.ask("Username: "),
    name: await prompt.ask("Name: "),
    password: await prompt.askNewPassword(),
  }),
  async (db, input) => {
    const employee = await createEmployee(db, input);
    return `Created employee ${employee.username} (${employee.name}), id ${employee.id}.`;
  },
);
