import {
  transaction,
  statement as run,
  one,
  rows,
  migrate,
} from "./database.mjs";
import {
  randomUUID,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
const ready = migrate();
const hosted = Boolean(process.env.VITE_SUPABASE_URL);
async function verifiedUser(req) {
  const authorization = req.headers.authorization;
  if (!hosted || !authorization) return null;
  check(authorization.startsWith("Bearer "), "Invalid authentication", 401);
  const reply = await fetch(process.env.VITE_SUPABASE_URL + "/auth/v1/user", {
    headers: {
      Authorization: authorization,
      apikey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
  });
  check(reply.ok, "Sign in required", 401);
  const user = await reply.json();
  check(user.id && user.email_confirmed_at, "Confirm your email first", 403);
  return user;
}
async function providerMember(user) {
  let m = await one("select * from members where subject=?", user.id);
  if (m) return m;
  m = await one(
    "select * from members where email=? for update",
    email(user.email),
  );
  if (m)
    check(
      m.subject === null && m.password === "invited",
      "This account is already registered",
      403,
    );
  else {
    const info = await signup({
      name: user.user_metadata?.institute || "My institute",
      email: user.email,
      password: token(),
    });
    m = await one("select * from members where id=?", info.id);
  }
  await run("update members set subject=? where id=?", user.id, m.id);
  return m;
}
const uid = randomUUID,
  token = () => randomBytes(32).toString("hex"),
  hash = (x) => createHash("sha256").update(x).digest("hex");
function check(ok, msg = "Record unavailable", status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
function str(x, max = 160) {
  check(
    typeof x === "string" && x.trim().length && x.length <= max,
    "Enter a valid value",
  );
  return x.trim();
}
function pass(x) {
  check(
    typeof x === "string" && x.length >= 10 && x.length <= 128,
    "Use a password of 10–128 characters",
  );
  const salt = token();
  return salt + ":" + scryptSync(x, salt, 64).toString("hex");
}
function email(x) {
  const e = str(x).toLowerCase();
  check(/^\S+@\S+\.\S+$/.test(e), "Enter a valid email");
  return e;
}
function amount(x) {
  check(
    Number.isSafeInteger(x) && x > 0 && x <= 1e11,
    "Enter a positive amount",
  );
  return x;
}
function day(x) {
  check(
    typeof x === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(x) &&
      new Date(x + "T12:00Z").toJSON()?.slice(0, 10) === x,
    "Invalid date",
  );
  return x;
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
async function member(i, e, p, role) {
  const id = uid(),
    recovery = token();
  await run(
    "insert into members(id,i,email,password,recovery,role) values(?,?,?,?,?,?)",
    id,
    i,
    email(e),
    pass(p),
    hash(recovery),
    role,
  );
  return { id, recovery };
}
async function signup(d, demo = false) {
  const i = uid();
  await run("insert into institutes values(?,?,?)", i, str(d.name), +demo);
  return await member(i, d.email, d.password, "owner");
}
async function session(id, res) {
  const key = token();
  await run(
    "insert into sessions values(?,?,?)",
    hash(key),
    id,
    Date.now() + 7 * 86400000,
  );
  res.setHeader(
    "Set-Cookie",
    "edu=" +
      key +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800" +
      (process.env.COOKIE_SECURE === "1" ? "; Secure" : ""),
  );
}
function access(u, roles) {
  check(roles.includes(u.role), "Permission denied", 403);
}
async function batch(u, b) {
  const row = await one("select * from batches where i=? and id=?", u.i, b);
  check(
    row && (u.role !== "teacher" || row.teacher === u.id),
    "Batch unavailable",
    403,
  );
  return row;
}
async function state(u) {
  const { i, id, role } = u,
    teacher = role === "teacher";
  const batches = await rows(
    "select * from batches where i=? " +
      (teacher ? "and teacher=? " : "") +
      "order by time,name",
    ...(teacher ? [i, id] : [i]),
  );
  const assigned = new Set(batches.map((b) => b.id));
  const enrolments = (
    await rows("select * from enrolments where i=?", i)
  ).filter((e) => assigned.has(e.b));
  const visible = new Set(enrolments.map((e) => e.s));
  return {
    role,
    email: u.email,
    institute: await one("select * from institutes where id=?", i),
    batches,
    enrolments,
    students: (
      await rows(
        "select id,name,archived" +
          (teacher ? "" : ",contact") +
          " from students where i=? order by name",
        i,
      )
    ).filter((s) => !teacher || visible.has(s.id)),
    marks: (await rows("select * from marks where i=?", i)).filter((m) =>
      assigned.has(m.b),
    ),
    charges: teacher
      ? []
      : await rows("select * from charges where i=? order by period desc", i),
    payments: teacher
      ? []
      : await rows(
          "select * from payments where i=? order by day desc,id desc",
          i,
        ),
    staff:
      role === "owner"
        ? await rows("select id,email,role,enabled from members where i=?", i)
        : [],
  };
}
async function mutate(u, a, d) {
  const i = u.i;
  if (a === "attendance") {
    await batch(u, d.b);
    day(d.day);
    check(Array.isArray(d.marks), "Invalid roster");
    const created = await run(
      "insert into classes values(?,?,?) on conflict do nothing",
      i,
      d.b,
      d.day,
    );
    if (created.changes)
      await run(
        "insert into marks(i,b,day,s,status) select e.i,e.b,?,e.s,'Unmarked' from enrolments e join students s on s.id=e.s where e.i=? and e.b=? and e.active=1 and s.archived=0",
        d.day,
        i,
        d.b,
      );
    for (const [s, status] of d.marks) {
      check(
        await one(
          "select 1 from marks where i=? and b=? and day=? and s=?",
          i,
          d.b,
          d.day,
          s,
        ),
        "Roster changed",
      );
      await run(
        "insert into marks values(?,?,?,?,?) on conflict(i,b,day,s) do update set status=excluded.status",
        i,
        d.b,
        d.day,
        s,
        status,
      );
    }
    return;
  }
  access(u, ["owner", "receptionist"]);
  if (a === "batch") {
    access(u, ["owner"]);
    check(
      /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time) &&
        /^[0-6](,[0-6])*$/.test(d.days),
      "Choose class time and weekdays",
    );
    if (d.teacher)
      check(
        await one(
          "select 1 from members where i=? and id=? and role='teacher'",
          i,
          d.teacher,
        ),
        "Invalid teacher",
      );
    if (d.id) {
      await batch(u, d.id);
      await run(
        "update batches set name=?,time=?,days=?,teacher=? where i=? and id=?",
        str(d.name),
        d.time,
        d.days,
        d.teacher || null,
        i,
        d.id,
      );
    } else
      await run(
        "insert into batches values(?,?,?,?,?,?)",
        uid(),
        i,
        str(d.name),
        d.days,
        d.time,
        d.teacher || null,
      );
  } else if (a === "student") {
    const id = d.id || uid();
    if (d.id)
      check(await one("select 1 from students where i=? and id=?", i, id));
    check(Array.isArray(d.batches) && d.batches.length, "Choose a batch");
    await run(
      "insert into students(id,i,name,contact) values(?,?,?,?) on conflict(id) do update set name=excluded.name,contact=excluded.contact",
      id,
      i,
      str(d.name),
      String(d.contact || "").slice(0, 80),
    );
    await run("update enrolments set active=0 where i=? and s=?", i, id);
    for (const b of d.batches) {
      await batch(u, b);
      await run(
        "insert into enrolments values(?,?,?,1) on conflict(i,b,s) do update set active=1",
        i,
        b,
        id,
      );
    }
  } else if (a === "archive") {
    check(
      (await run("update students set archived=1 where i=? and id=?", i, d.id))
        .changes,
    );
  } else if (a === "charge") {
    day(d.period + "-01");
    check(
      await one(
        "select 1 from enrolments e join students s on s.id=e.s where e.i=? and e.s=? and e.b=? and active=1 and archived=0",
        i,
        d.s,
        d.b,
      ),
      "Select an active enrolment",
    );
    await run(
      "insert into charges values(?,?,?,?,?,?)",
      uid(),
      i,
      d.b,
      d.s,
      d.period,
      amount(d.amount),
    );
  } else if (a === "payment") {
    const c = await one(
      "select * from charges where i=? and id=? for update",
      i,
      d.c,
    );
    check(c);
    const key = str(d.request);
    const old = await one(
      "select * from payments where i=? and request=?",
      i,
      key,
    );
    if (old) {
      check(
        old.c === d.c &&
          old.amount === d.amount &&
          old.day === d.day &&
          old.method === d.method,
        "Payment request has changed",
      );
      return { receipt: old.id };
    }
    const paid = (
      await one(
        "select coalesce(sum(amount),0) n from payments where i=? and c=? and void_at is null",
        i,
        d.c,
      )
    ).n;
    check(
      amount(d.amount) <= c.amount - paid,
      "Payment exceeds outstanding balance",
    );
    const id = uid();
    await run(
      "insert into payments(id,i,c,amount,day,method,request,author) values(?,?,?,?,?,?,?,?)",
      id,
      i,
      c.id,
      d.amount,
      day(d.day),
      d.method,
      key,
      u.id,
    );
    return { receipt: id };
  } else if (a === "correct") {
    access(u, ["owner"]);
    check(
      (
        await run(
          "update payments set void_reason=?,void_by=?,void_at=to_char(now() at time zone 'UTC','YYYY-MM-DD HH24:MI:SS') where i=? and id=? and void_at is null",
          str(d.reason),
          u.id,
          i,
          d.id,
        )
      ).changes,
    );
  } else if (a === "staff") {
    access(u, ["owner"]);
    check(["teacher", "receptionist"].includes(d.role));
    if (
      hosted &&
      !(await one("select demo from institutes where id=?", i)).demo
    ) {
      const id = uid();
      await run(
        "insert into members(id,i,email,password,recovery,role) values(?,?,?,?,?,?)",
        id,
        i,
        email(d.email),
        "invited",
        hash(token()),
        d.role,
      );
      return { id };
    }
    return await member(i, d.email, d.password, d.role);
  } else if (a === "staffAccess") {
    access(u, ["owner"]);
    check(typeof d.enabled === "boolean");
    check(
      (
        await run(
          "update members set enabled=? where i=? and id=? and role<>'owner'",
          d.enabled,
          i,
          d.id,
        )
      ).changes,
    );
    if (!d.enabled) await run("delete from sessions where member=?", d.id);
  } else if (a === "settings") {
    access(u, ["owner"]);
    await run("update institutes set name=? where id=?", str(d.name), i);
  } else check(false, "Unknown operation", 404);
}
async function seed(u) {
  for (const [name, time] of [
    ["JEE Foundation · Class XI · Evening", "17:30"],
    ["NEET Biology · Class XII", "09:00"],
    ["Mathematics · Class X", "15:00"],
  ])
    await mutate(u, "batch", { name, time, days: "0,1,2,3,4,5,6" });
  const bs = (await state(u)).batches;
  for (const [n, name] of [
    "Ananya Kumari",
    "Aarav Singh",
    "Meera Shah",
    "Rohan Verma",
    "Zoya Khan",
    "Dev Patel",
  ].entries()) {
    const b = bs[n % bs.length].id;
    await mutate(u, "student", { name, batches: [b] });
    const s = (
      await one("select id from students where i=? and name=?", u.i, name)
    ).id;
    await mutate(u, "charge", {
      s,
      b,
      period: today().slice(0, 7),
      amount: n === 5 ? 12500000 : 100000,
    });
    if (n < 3)
      await mutate(u, "payment", {
        c: (await one("select id from charges where i=? and s=?", u.i, s)).id,
        amount: 60000,
        day: today(),
        method: "UPI",
        request: uid(),
      });
  }
}
export async function api(req, res) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");

  try {
    check(
      req.method === "POST" &&
        req.headers["content-type"]?.startsWith("application/json"),
      "JSON POST required",
      405,
    );
    if (req.headers.origin)
      check(
        new URL(req.headers.origin).host === req.headers.host,
        "Origin denied",
        403,
      );
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      check(body.length <= 100000, "Request too large", 413);
    }
    const d = JSON.parse(body || "{}"),
      a = req.url.split("?")[0].split("/").pop();
    const provider = await verifiedUser(req);
    if (hosted)
      check(
        !["login", "signup", "reset"].includes(a),
        "Use institute authentication",
        403,
      );
    await ready;
    const output = await transaction(async () => {
      const key =
        (req.headers.cookie || "").match(
          /(?:^|; )edu=([a-f0-9]{64})(?:;|$)/,
        )?.[1] || "";
      let u = await one(
        "select m.* from members m join sessions t on t.member=m.id where token=? and expires>?",
        hash(key),
        Date.now(),
      );
      if (provider) u = await providerMember(provider);
      else if (hosted && u)
        check(
          (await one("select demo from institutes where id=?", u.i)).demo,
          "Provider sign-in required",
          401,
        );
      if (u && !u.enabled) u = null;
      let result = {};
      if (a === "signup" || a === "demo") {
        const demo = a === "demo";
        const account = await signup(
          demo
            ? {
                name: "Gulmohar Academy",
                email: uid() + "@demo.invalid",
                password: token(),
              }
            : d,
          demo,
        );
        if (demo)
          await seed(await one("select * from members where id=?", account.id));
        await session(account.id, res);
        if (!demo) result = { recovery: account.recovery };
      } else if (a === "login") {
        const m = await one(
          "select * from members where email=?",
          email(d.email),
        );
        check(
          typeof d.password === "string" && d.password.length <= 128,
          "Invalid credentials",
          401,
        );
        const [salt, p] = m?.password.split(":") || [
          "missing",
          "00".repeat(64),
        ];
        check(
          timingSafeEqual(
            scryptSync(d.password, salt, 64),
            Buffer.from(p, "hex"),
          ) && m?.enabled,
          "Invalid credentials",
          401,
        );
        await session(m.id, res);
      } else if (a === "reset") {
        const m = await one(
          "select * from members where email=? and recovery=?",
          email(d.email),
          hash(str(d.recovery)),
        );
        check(m, "Invalid recovery details");
        const recovery = token();
        await run(
          "update members set password=?,recovery=? where id=?",
          pass(d.password),
          hash(recovery),
          m.id,
        );
        await run("delete from sessions where member=?", m.id);
        result = { recovery };
      } else if (a === "logout") {
        await run("delete from sessions where token=?", hash(key));
        res.setHeader(
          "Set-Cookie",
          "edu=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict",
        );
      } else if (a === "bootstrap") {
        result = u ? await state(u) : null;
      } else {
        check(u, "Sign in required", 401);
        result = a === "state" ? await state(u) : (await mutate(u, a, d)) || {};
      }
      return result;
    });
    res.end(JSON.stringify(output));
  } catch (e) {
    res.statusCode = e.status || 400;
    res.end(
      JSON.stringify({
        error: e.status
          ? e.message
          : e.code === "23505"
            ? "This record already exists."
            : "Check the submitted values.",
      }),
    );
  }
}
