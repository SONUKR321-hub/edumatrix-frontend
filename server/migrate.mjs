import { migrate, closeDatabase } from "./database.mjs";
try {
  await migrate();
  console.log("EduMatrix schema ready.");
} finally {
  await closeDatabase();
}
