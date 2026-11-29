import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
test("fresh install creates its database and preserves accounts across a server restart", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "edumatrix-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const launch = async () => {
    const child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
 import {createServer} from 'node:http';
 import {api} from './server/api.mjs';
 import {closeDatabase} from './server/database.mjs';
 const server=createServer(api);
 server.listen(0,'127.0.0.1',()=>process.send(server.address().port));
 process.on('message',()=>server.close(async()=>{await closeDatabase();process.exit(0)}));
 `,
      ],
      {
        env: {
          ...process.env,
          EDU_DB: join(root, "new", "postgres"),
          DATABASE_URL: "",
          VITE_SUPABASE_URL: "",
        },
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      },
    );
    const [port] = await once(child, "message");
    return {
      url: "http://127.0.0.1:" + port,
      stop: async () => {
        const done = once(child, "exit");
        child.send("close");
        await done;
      },
    };
  };
  const first = await launch();
  const send = (server, action, data = {}, cookie = "") =>
    fetch(server.url + "/api/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(data),
    });
  const resp = await send(first, "signup", {
    name: "Restart Academy",
    email: "restart@test.invalid",
    password: "fictional-12345",
  });
  assert.equal(resp.status, 200);
  const cookie = resp.headers.get("set-cookie").split(";")[0];
  await send(
    first,
    "batch",
    { name: "Foundation", time: "16:00", days: "1,3,5" },
    cookie,
  );
  await first.stop();
  const next = await launch();
  try {
    const state = await (await send(next, "state", {}, cookie)).json();
    assert.equal(state.institute.name, "Restart Academy");
    assert.equal(state.batches[0].name, "Foundation");
  } finally {
    await next.stop();
  }
});
