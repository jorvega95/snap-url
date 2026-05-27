import { createApp } from "./app.js";
import { createDb, migrate } from "./shared/db.js";

const db = createDb("snap.db");
migrate(db);

const PORT = process.env["PORT"] ? Number(process.env["PORT"]) : 3000;
const app = createApp(db);
app.listen(PORT, () => {
  console.log(`Snap server running on http://localhost:${PORT}`);
});
