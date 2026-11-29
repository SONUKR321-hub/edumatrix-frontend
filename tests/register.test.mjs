import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
process.env.EDU_DB = ":memory:";
const { api } = await import("../server/api.mjs");
test("Institute register acceptance A–G", async (t) => {
  const server = createServer(api);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const client = () => {
    let cookie = "";
    return async (action, data = {}, ok = true) => {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/" + action,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie },
          body: JSON.stringify(data),
        },
      );
      if (r.headers.get("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      const body = await r.json();
      assert.equal(r.ok, ok, action + JSON.stringify(body.error));
      return body;
    };
  };
  t.after(async () => {
    const { closeDatabase } = await import("../server/database.mjs");
    await closeDatabase();
  });
  const owner = client(),
    other = client(),
    teacher = client(),
    password = "example-12345";
  const info = await owner("signup", {
    name: "Test institute",
    email: "owner@test.invalid",
    password,
  });
  await other("signup", {
    name: "Other institute",
    email: "other@test.invalid",
    password,
  });
  const staff = await owner("staff", {
    role: "teacher",
    email: "teacher@test.invalid",
    password,
  });
  const batch = {
    name: "Class XI",
    time: "09:00",
    days: "1,2",
    teacher: staff.id,
  };
  await owner("batch", batch);
  const b = (await owner("state")).batches[0].id;
  for (const name of ["Student One", "Student Two"])
    await owner("student", { name, batches: [b] });
  const students = (await owner("state")).students;
  const s = students[0].id;
  await owner("charge", { s, b, period: "2026-10", amount: 100000 });
  const c = (await owner("state")).charges[0].id;
  const payment = {
    c,
    day: "2026-10-15",
    method: "UPI",
    amount: 60000,
    request: "october",
  };
  const [first, retry] = await Promise.all([
    owner("payment", payment),
    owner("payment", payment),
  ]);
  assert.equal(first.receipt, retry.receipt);
  await owner("payment", {
    ...payment,
    day: "2026-11-03",
    amount: 40000,
    request: "november",
  });
  let state = await owner("state");
  assert.equal(state.payments.length, 2);
  assert.equal(
    state.payments.reduce((n, p) => n + p.amount, 0),
    state.charges[0].amount,
  );
  assert.equal(
    state.payments.filter((p) => p.day.startsWith("2026-11"))[0].amount,
    40000,
  );
  await other("payment", { ...payment, request: "foreign" }, false);
  await other("archive", { id: s }, false);
  await other("student", { name: "Invalid", batches: [b] }, false);
  const foreign = await other("state");
  for (const key of ["students", "payments", "charges"])
    assert.deepEqual(foreign[key], []);
  await owner("correct", {
    id: first.receipt,
    reason: "Duplicate paper entry",
  });
  state = await owner("state");
  assert.equal(
    state.payments.find((p) => p.id === first.receipt).void_reason,
    "Duplicate paper entry",
  );
  assert.equal(state.payments.filter((p) => !p.void_at).length, 1);
  await teacher("login", { email: "teacher@test.invalid", password });
  assert.equal((await teacher("state")).batches.length, 1);
  await teacher("payment", payment, false);
  const att = {
    b,
    day: "2026-11-03",
    marks: [
      [s, "Present"],
      [students[1].id, "Unmarked"],
    ],
  };
  await teacher("attendance", att);
  await teacher("attendance", { ...att, marks: [[s, "Late"]] });
  state = await teacher("state");
  assert.deepEqual(state.marks.map((m) => m.status).sort(), [
    "Late",
    "Unmarked",
  ]);
  assert.deepEqual(state.payments, []);
  await owner("batch", { ...batch, id: b, teacher: "" });
  await teacher("attendance", att, false);
  assert.deepEqual((await teacher("state")).students, []);
  await owner("staffAccess", { id: staff.id, enabled: false });
  await teacher("state", {}, false);
  await teacher("login", { email: "teacher@test.invalid", password }, false);
  const { transaction, statement } = await import("../server/database.mjs");
  await assert.rejects(
    transaction(() =>
      statement(
        "insert into enrolments values(?,?,?,1)",
        foreign.institute.id,
        b,
        s,
      ),
    ),
    { code: "23503" },
  );
  await owner("archive", { id: s });
  state = await owner("state");
  assert.equal(state.students.find((x) => x.id === s).archived, 1);
  assert.equal(state.payments.length, 2);
  assert.equal(state.marks.length, 2);
  await client()("reset", {
    email: "owner@test.invalid",
    recovery: info.recovery,
    password: "new-password123",
  });
  await owner("state", {}, false);
});
