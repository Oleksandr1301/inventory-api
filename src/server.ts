import { createApp } from "./app.js";
import { config } from "./config.js";
import { createDb } from "./db/client.js";

const db = createDb(config.databasePath);

const app = createApp(db, { cookieSecure: config.cookieSecure, trustProxy: config.trustProxy });

app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Listening on port ${config.port}`);
});
