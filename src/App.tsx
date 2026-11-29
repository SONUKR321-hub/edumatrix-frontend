import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import { identity } from "./identity";
import React, { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Users,
  Wallet,
  ClipboardCheck,
  Layers,
  Settings,
  LogOut,
  ArrowUpRight,
  Plus,
} from "lucide-react";
import {
  Register,
  Charge,
  Payment,
  api,
  today,
  money,
  monthName,
  dateName,
  Field,
  Dialog,
  values,
  balance,
  downloadCsv,
} from "./register";
import "./register.css";
const tabs = [
  ["Today", CalendarDays],
  ["Students", Users],
  ["Fees", Wallet],
  ["Attendance", ClipboardCheck],
  ["Batches", Layers],
  ["Settings", Settings],
] as const;
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const titles: Record<string, string> = {
  signup: "Create your institute",
  login: "Staff sign-in",
  changePassword: "Choose a new password",
  reset: "Recover your account",
  student: "Student details",
  batch: "Batch details",
  charge: "Add monthly charge",
  payment: "Record payment",
  correct: "Correct payment",
  staff: "Add staff account",
  receipt: "Payment receipt",
  key: "Save recovery key",
  archive: "Archive student",
  profile: "Student register",
};
function Brand() {
  return (
    <div className="brand">
      <BookOpen aria-hidden="true" />
      EduMatrix
    </div>
  );
}
export default function App() {
  const [r, setR] = useState<Register | null>(null),
    [loading, load] = useState(true),
    [tab, T] = useState("Today"),
    [modal, M] = useState(""),
    [id, I] = useState(""),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [notice, N] = useState("");
  const [period, P] = useState(today().slice(0, 7)),
    [batch, F] = useState(""),
    [search, Q] = useState(""),
    [pending, O] = useState(false),
    [date, D] = useState(today()),
    [draft, A] = useState<Record<string, string>>({}),
    [key, K] = useState(""),
    [request, R] = useState(""),
    [feeMode, FM] = useState("Dues"),
    [selected, S] = useState(""),
    [archived, AR] = useState(false);
  useEffect(() => {
    const subscription = identity?.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") M("changePassword");
    });
    return () => subscription?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    api("bootstrap")
      .then(setR)
      .catch((e) => {
        if (e.status !== 401) E(e.message);
      })
      .finally(() => load(false));
  }, []);
  const open = (m: string, id = "") => {
    M(m);
    I(id);
    E("");
    R(crypto.randomUUID());
  };
  const go = (t: string) => {
    T(t);
    M("");
    Q("");
    F("");
    O(false);
    A({});
    E("");
    N("");
    AR(false);
  };
  const allowedTabs = tabs
    .filter(([t]) => t !== "Settings" || r?.role === "owner")
    .filter(([t]) => r?.role !== "teacher" || t !== "Fees");
  const getStudent = (id: string) =>
    r?.students.find((s) => s.id === id)?.name || "Student";
  const getBatch = (id: string) =>
    r?.batches.find((b) => b.id === id)?.name || "Batch";
  const activeBatch = batch || r?.batches[0]?.id || "";
  const teacher = r?.role === "teacher",
    owner = r?.role === "owner";
  const commit = async (
    action: string,
    data: object = {},
    message = "Saved",
  ) => {
    if (busy) return;
    B(true);
    E("");
    try {
      if (action === "google" && identity) {
        const { error } = await identity.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: window.location.origin },
        });
        if (error) throw error;
        return;
      }
      const d = data as Record<string, string>;
      if (
        identity &&
        ["signup", "login", "reset", "changePassword"].includes(action)
      ) {
        if (action === "reset") {
          const { error } = await identity.auth.resetPasswordForEmail(d.email, {
            redirectTo: location.origin,
          });
          if (error) throw error;
          M("");
          N("Check your email for the recovery link.");
          return;
        }
        if (action === "changePassword") {
          const { error } = await identity.auth.updateUser({
            password: d.password,
          });
          if (error) throw error;
        }
        if (action === "signup") {
          const { data: account, error } = await identity.auth.signUp({
            email: d.email,
            password: d.password,
            options: {
              data: { institute: d.name },
              emailRedirectTo: location.origin,
            },
          });
          if (error) throw error;
          if (!account.session) {
            M("");
            N("Check your email to confirm your account.");
            return;
          }
        }
        if (action === "login") {
          const { error } = await identity.auth.signInWithPassword({
            email: d.email,
            password: d.password,
          });
          if (error) throw error;
        }
        setR(await api("state"));
        M("");
        return;
      }
      if (action === "logout" && identity) {
        const { error } = await identity.auth.signOut();
        if (error) throw error;
      }
      const result = await api(action, data);
      if (action === "logout") {
        setR(null);
        go("Today");
      } else if (action === "reset") {
        K(result.recovery);
        M("key");
      } else {
        setR(await api("state"));
        M("");
        N(message);
        if (result.recovery) {
          K(result.recovery);
          M("key");
        }
        if (result.receipt) {
          I(result.receipt);
          M("receipt");
        }
        if (action === "attendance") A({});
      }
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  };
  const hostedStaff = !!identity && !r?.institute.demo;
  const auth = !r;
  const student = r?.students.find((s) => s.id === id),
    batchEdit = r?.batches.find((b) => b.id === id),
    receipt = r?.payments.find((p) => p.id === id);
  const due = (c: Charge) => balance(r!, c);
  const charges = (r?.charges || []).filter(
    (c) =>
      (!period || c.period === period) &&
      (!batch || batch === c.b) &&
      getStudent(c.s).toLowerCase().includes(search.toLowerCase()) &&
      (!pending || due(c) > 0),
  );
  const payments = (r?.payments || []).filter((p) => {
    const c = r!.charges.find((c) => c.id === p.c)!;
    return (
      (!period || p.day.startsWith(period)) &&
      (!batch || batch === c.b) &&
      getStudent(c.s).toLowerCase().includes(search.toLowerCase())
    );
  });
  const roster = (b: string) =>
    r!.students.filter(
      (s) =>
        !s.archived &&
        r!.enrolments.some((e) => e.s === s.id && e.b === b && e.active),
    );
  const savedRoster =
    r?.marks.filter((m) => m.b === activeBatch && m.day === date) || [];
  const classRoster = !r
    ? []
    : savedRoster.length
      ? r.students.filter((s) => savedRoster.some((m) => m.s === s.id))
      : roster(activeBatch);
  const mark = (s: string) =>
    draft[s] ||
    r!.marks.find((m) => m.b === activeBatch && m.s === s && m.day === date)
      ?.status ||
    "Unmarked";
  const outstanding = r?.charges.filter((c) => due(c) > 0) || [];
  const agenda =
    r?.batches.filter((b) =>
      b.days
        .split(",")
        .includes(String(new Date(today() + "T12:00:00").getDay())),
    ) || [];
  const showAttendance = (b: string) => {
    go("Attendance");
    F(b);
    D(today());
  };
  const dateText = new Date(today() + "T12:00:00").toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const selectBatch = (
    value: string,
    change: (v: string) => void,
    all = true,
  ) => (
    <Field title="Batch">
      <select value={value} onChange={(e) => change(e.target.value)}>
        {all && <option value="">All batches</option>}
        {r?.batches.map((b) => (
          <option value={b.id} key={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const error = err && (
    <p className="error" role="alert">
      {err}
    </p>
  );
  const paymentButton = (c: Charge) => (
    <button onClick={() => open("payment", c.id)}>Record payment</button>
  );
  function history(list: Payment[]) {
    return list.length ? (
      list.map((p) => (
        <div className="line" key={p.id}>
          <div>
            <strong>
              {getStudent(r!.charges.find((c) => c.id === p.c)!.s)}
            </strong>
            <small>
              {dateName(p.day)} · {p.method}
              {p.void_at ? " · Reversed" : ""}
            </small>
          </div>
          <b className="num">{money(p.amount)}</b>
          <button onClick={() => open("receipt", p.id)}>Receipt</button>
        </div>
      ))
    ) : (
      <p>No payments in this view.</p>
    );
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget,
      d = values(f);
    if (modal === "student")
      return commit("student", {
        ...d,
        id,
        batches: new FormData(f).getAll("batches"),
      });
    if (modal === "batch")
      return commit("batch", {
        ...d,
        id,
        days: new FormData(f).getAll("days").join(","),
      });
    if (modal === "payment")
      return commit("payment", {
        ...d,
        c: id,
        request,
        amount: Math.round(Number(d.amount) * 100),
      });
    if (modal === "charge") {
      const [b, s] = d.enrol.split("/");
      return commit("charge", {
        ...d,
        b,
        s,
        amount: Math.round(Number(d.amount) * 100),
      });
    }
    return commit(modal, { ...d, id });
  }
  if (loading)
    return (
      <main>
        <Brand />
        <p>Opening your register…</p>
      </main>
    );
  return (
    <>
      {auth ? (
        <div className="welcome">
          <header>
            <Brand />
            <button onClick={() => open("login")}>Staff sign-in ↗</button>
          </header>
          <main>
            <section>
              <span className="kicker">Coaching institute management</span>
              <h1>
                The institute
                <br />
                <i>register.</i>
              </h1>
              <p>
                Classes, attendance and fee records in one place for your
                coaching centre.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => commit("demo", {}, "")}
                >
                  {busy ? "Opening…" : "Open fictional demo"}{" "}
                  <ArrowUpRight size={16} />
                </button>
                {identity && (
                  <button disabled={busy} onClick={() => commit("google")}>
                    Continue with Google
                  </button>
                )}
                <button onClick={() => open("signup")}>
                  Create an institute
                </button>
              </div>
            </section>
            <aside className="specimen">
              <BookOpen size={40} />
              <h2>Class register</h2>
              <p>Gulmohar Academy · Fictional sample</p>
              {[
                "09:00  /  NEET Biology",
                "15:00  /  Mathematics",
                "17:30  /  JEE Foundation",
              ].map((x) => (
                <div key={x}>{x}</div>
              ))}
            </aside>
          </main>
          {!modal && error}
          {notice && <p role="status">{notice}</p>}
        </div>
      ) : (
        <div className="shell">
          <aside className="sidebar">
            <Brand />
            <div className="school">
              {r.institute.name}
              <small>
                {r.institute.demo
                  ? "Fictional demo institute"
                  : "Institute workspace"}
              </small>
            </div>
            <nav>
              {allowedTabs.map(([t, Icon]) => (
                <button
                  key={t}
                  aria-current={tab === t ? "page" : undefined}
                  onClick={() => go(t)}
                >
                  <Icon size={18} />
                  {t}
                </button>
              ))}
            </nav>
            <label className="mobile-nav">
              Workspace
              <select
                aria-label="Workspace"
                value={tab}
                onChange={(e) => go(e.target.value)}
              >
                {allowedTabs.map(([t]) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <button className="logout" onClick={() => commit("logout")}>
              <LogOut size={16} /> Sign out
            </button>
          </aside>
          <main className="work">
            <header className="mast">
              <span>{r.institute.name}</span>
              <span>{r.role}</span>
            </header>
            <div className="pagehead">
              <div>
                <span className="kicker">
                  {tab === "Today" ? dateText : "Institute register"}
                </span>
                <h1>
                  {tab === "Today"
                    ? "Today’s register"
                    : tab === "Fees"
                      ? "Fee ledger"
                      : tab}
                </h1>
              </div>
              {tab === "Students" && !teacher && (
                <button className="primary" onClick={() => open("student")}>
                  <Plus />
                  Add student
                </button>
              )}
              {tab === "Batches" && owner && (
                <button className="primary" onClick={() => open("batch")}>
                  <Plus />
                  Add batch
                </button>
              )}
              {tab === "Fees" && (
                <button
                  className="primary"
                  onClick={() => {
                    S("");
                    open("charge");
                  }}
                >
                  <Plus />
                  Add charge
                </button>
              )}
            </div>
            {!modal && error}
            <span className="notice" role="status">
              {notice}
            </span>
            {tab === "Today" && (
              <>
                <div className="summary">
                  <button
                    onClick={() => document.getElementById("agenda")?.focus()}
                  >
                    <span>Classes today</span>
                    <strong>{String(agenda.length).padStart(2, "0")}</strong>
                  </button>
                  <button onClick={() => go("Students")}>
                    <span>Active students</span>
                    <strong>
                      {r.students.filter((s) => !s.archived).length}
                    </strong>
                  </button>
                  {!teacher && (
                    <button
                      onClick={() => {
                        go("Fees");
                        FM("Dues");
                        P("");
                        O(true);
                      }}
                    >
                      <span>Outstanding · all periods</span>
                      <strong>
                        {money(outstanding.reduce((n, c) => n + due(c), 0))}
                      </strong>
                    </button>
                  )}
                </div>
                <div className="columns">
                  <section>
                    <h2 id="agenda" tabIndex={-1}>
                      Class agenda
                    </h2>
                    {agenda.length ? (
                      agenda.map((b) => {
                        const list = roster(b.id);
                        const count = list.filter((s) =>
                          r.marks.some(
                            (m) =>
                              m.s === s.id &&
                              m.b === b.id &&
                              m.day === today() &&
                              m.status !== "Unmarked",
                          ),
                        ).length;
                        return (
                          <button
                            className="agenda"
                            key={b.id}
                            onClick={() => showAttendance(b.id)}
                          >
                            <time>{b.time}</time>
                            <span>
                              <strong>{b.name}</strong>
                              <small>
                                {count} of {list.length} marked
                              </small>
                            </span>
                            <ArrowUpRight size={17} />
                          </button>
                        );
                      })
                    ) : (
                      <p>No classes scheduled today.</p>
                    )}
                  </section>
                  <section className="rail">
                    <h2>Needs attention</h2>
                    {!r.batches.length && owner && (
                      <button onClick={() => open("batch")}>
                        Create your first batch ↗
                      </button>
                    )}
                    {r.batches.length > 0 && !r.students.length && !teacher && (
                      <button onClick={() => open("student")}>
                        Enrol your first student ↗
                      </button>
                    )}
                    {!teacher &&
                      outstanding.slice(0, 3).map((c) => (
                        <button
                          key={c.id}
                          onClick={() => open("payment", c.id)}
                        >
                          <strong>{getStudent(c.s)}</strong>
                          <small>
                            {money(due(c))} due · {monthName(c.period)}
                          </small>
                        </button>
                      ))}
                    {!outstanding.length && r.students.length > 0 && (
                      <p>
                        {teacher
                          ? "Open a class to review its roster."
                          : "No outstanding charges."}
                      </p>
                    )}
                  </section>
                </div>
              </>
            )}
            {tab === "Students" && (
              <>
                <div className="filters">
                  <Field title="Find student">
                    <input
                      value={search}
                      onChange={(e) => Q(e.target.value)}
                      placeholder="Search by name"
                    />
                  </Field>
                  <label>
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => AR(e.target.checked)}
                    />{" "}
                    Include archived
                  </label>
                </div>
                {r.students
                  .filter(
                    (s) =>
                      (archived || !s.archived) &&
                      s.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((s) => (
                    <button
                      className="listing"
                      key={s.id}
                      onClick={() => open("profile", s.id)}
                    >
                      <span>
                        <strong>{s.name}</strong>
                        <small>
                          {s.archived
                            ? "Archived"
                            : r.enrolments
                                .filter((e) => e.s === s.id && e.active)
                                .map((e) => getBatch(e.b))
                                .join(" / ")}
                        </small>
                      </span>
                      <ArrowUpRight size={18} />
                    </button>
                  ))}
                {!r.students.some(
                  (s) =>
                    (archived || !s.archived) &&
                    s.name.toLowerCase().includes(search.toLowerCase()),
                ) && <p>No matching students.</p>}
              </>
            )}
            {tab === "Batches" && (
              <>
                {r.batches.map((b) => (
                  <div className="line" key={b.id}>
                    <div>
                      <strong>{b.name}</strong>
                      <small>
                        {b.days
                          .split(",")
                          .map((d) => weekdays[+d])
                          .join(" · ")}{" "}
                        / {b.time} / {roster(b.id).length} students
                      </small>
                    </div>
                    {owner && (
                      <button onClick={() => open("batch", b.id)}>Edit</button>
                    )}
                    <button onClick={() => showAttendance(b.id)}>Roster</button>
                  </div>
                ))}
                {!r.batches.length && <p>No batches yet.</p>}
              </>
            )}
            {tab === "Fees" && (
              <>
                <div className="segments">
                  {["Dues", "Collections"].map((v) => (
                    <button
                      key={v}
                      aria-pressed={feeMode === v}
                      onClick={() => FM(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="filters">
                  <Field
                    title={feeMode === "Dues" ? "Fee month" : "Payment month"}
                  >
                    <input
                      type="month"
                      value={period}
                      onChange={(e) => P(e.target.value)}
                    />
                  </Field>
                  {selectBatch(batch, F)}
                  <Field title="Student name">
                    <input value={search} onChange={(e) => Q(e.target.value)} />
                  </Field>
                  {feeMode === "Dues" && (
                    <label>
                      <input
                        type="checkbox"
                        checked={pending}
                        onChange={(e) => O(e.target.checked)}
                      />{" "}
                      Outstanding only
                    </label>
                  )}
                </div>
                <div className="sectionhead">
                  <h2>{period ? monthName(period) : "All periods"}</h2>
                  <button
                    onClick={() =>
                      downloadCsv(
                        feeMode === "Dues"
                          ? [
                              [
                                "Student",
                                "Batch",
                                "Fee month",
                                "Charge INR",
                                "Due INR",
                              ],
                              ...charges.map((c) => [
                                getStudent(c.s),
                                getBatch(c.b),
                                c.period,
                                c.amount / 100,
                                due(c) / 100,
                              ]),
                            ]
                          : [
                              [
                                "Receipt",
                                "Payment date",
                                "Amount INR",
                                "Status",
                              ],
                              ...payments.map((p) => [
                                p.id,
                                p.day,
                                p.amount / 100,
                                p.void_at ? "Reversed" : "Recorded",
                              ]),
                            ],
                      )
                    }
                  >
                    Export CSV
                  </button>
                </div>
                {feeMode === "Dues" ? (
                  <>
                    <div className="total">
                      Outstanding{" "}
                      <b>{money(charges.reduce((n, c) => n + due(c), 0))}</b>
                    </div>
                    {charges.map((c) => (
                      <div className="line ledgerrow" key={c.id}>
                        <div>
                          <strong>{getStudent(c.s)}</strong>
                          <small>
                            {getBatch(c.b)} · {monthName(c.period)}
                          </small>
                        </div>
                        <div className="num">
                          <b>{money(due(c))}</b>
                          <small>
                            {due(c) === 0
                              ? "Cleared"
                              : due(c) < c.amount
                                ? "Partial"
                                : "Unpaid"}{" "}
                            / {money(c.amount)}
                          </small>
                        </div>
                        {due(c) > 0 && paymentButton(c)}
                      </div>
                    ))}
                    {!charges.length && <p>No charges match these filters.</p>}
                  </>
                ) : (
                  <>
                    <div className="total">
                      Collected{" "}
                      <b>
                        {money(
                          payments
                            .filter((p) => !p.void_at)
                            .reduce((n, p) => n + p.amount, 0),
                        )}
                      </b>
                    </div>
                    {history(payments)}
                  </>
                )}
              </>
            )}
            {tab === "Attendance" && (
              <>
                <div className="filters">
                  {selectBatch(
                    activeBatch,
                    (v) => {
                      F(v);
                      A({});
                    },
                    false,
                  )}
                  <Field title="Class date">
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => {
                        D(e.target.value);
                        A({});
                      }}
                    />
                  </Field>
                </div>
                {activeBatch && (
                  <>
                    <h2>{getBatch(activeBatch)}</h2>
                    <p>
                      {dateName(date)} ·{" "}
                      {
                        classRoster.filter((s) => mark(s.id) === "Unmarked")
                          .length
                      }{" "}
                      unmarked
                    </p>
                    {classRoster.map((s) => (
                      <div className="line" key={s.id}>
                        <strong>{s.name}</strong>
                        <select
                          aria-label={"Attendance for " + s.name}
                          value={mark(s.id)}
                          onChange={(e) =>
                            A({ ...draft, [s.id]: e.target.value })
                          }
                        >
                          {["Unmarked", "Present", "Absent", "Late"].map(
                            (x) => (
                              <option key={x}>{x}</option>
                            ),
                          )}
                        </select>
                      </div>
                    ))}
                    <button
                      className="primary"
                      disabled={busy || !Object.keys(draft).length}
                      onClick={() =>
                        commit(
                          "attendance",
                          {
                            b: activeBatch,
                            day: date,
                            marks: Object.entries(draft),
                          },
                          "Attendance saved",
                        )
                      }
                    >
                      Save attendance
                    </button>
                  </>
                )}
                {!activeBatch && <p>Create a batch to open a roster.</p>}
              </>
            )}
            {tab === "Settings" && (
              <>
                <h2>Institute</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commit("settings", values(e.currentTarget));
                  }}
                >
                  <Field title="Institute name">
                    <input
                      name="name"
                      defaultValue={r.institute.name}
                      required
                    />
                  </Field>
                  <button disabled={busy}>Save institute name</button>
                </form>
                <div className="sectionhead">
                  <h2>Staff access</h2>
                  <button onClick={() => open("staff")}>Add staff</button>
                </div>
                {r.staff.map((s) => (
                  <div className="line" key={s.id}>
                    <span>{s.email}</span>
                    <strong>
                      {s.role}
                      {s.enabled ? "" : " · Disabled"}
                    </strong>
                    {s.role !== "owner" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          commit("staffAccess", {
                            id: s.id,
                            enabled: !s.enabled,
                          })
                        }
                      >
                        {s.enabled ? "Disable access" : "Restore access"}
                      </button>
                    )}
                  </div>
                ))}
                <p>Assign a teacher from the batch’s Edit screen.</p>
              </>
            )}
          </main>
        </div>
      )}
      {modal && (
        <Dialog
          title={titles[modal]}
          close={() => {
            if (!busy) M("");
          }}
        >
          {error}
          {modal === "key" ? (
            <>
              <p>
                Store this private recovery key securely. It is needed to reset
                this account’s password.
              </p>
              <code>{key}</code>
              <button
                onClick={() => {
                  K("");
                  M("");
                }}
              >
                I have saved the key
              </button>
            </>
          ) : modal === "profile" && student ? (
            <>
              <h3>{student.name}</h3>
              {!teacher && (
                <p>{student.contact || "No guardian contact recorded"}</p>
              )}
              <small>
                {r.enrolments
                  .filter((e) => e.s === id)
                  .map((e) => getBatch(e.b) + (e.active ? "" : " (previous)"))
                  .join(" / ")}
              </small>
              {!teacher && !student.archived && (
                <div className="actions">
                  <button onClick={() => open("student", id)}>
                    Edit student
                  </button>
                  <button onClick={() => open("archive", id)}>Archive</button>
                </div>
              )}
              {!teacher && (
                <>
                  <h3>Fee history</h3>
                  {r.charges
                    .filter((c) => c.s === id)
                    .map((c) => (
                      <div key={c.id} className="line">
                        <span>
                          {monthName(c.period)} · {money(due(c))} due
                        </span>
                        {due(c) > 0 && paymentButton(c)}
                      </div>
                    ))}
                  {history(
                    r.payments.filter((p) =>
                      r.charges.some((c) => c.id === p.c && c.s === id),
                    ),
                  )}
                </>
              )}
              <h3>Attendance</h3>
              {r.marks
                .filter((m) => m.s === id)
                .map((m) => (
                  <p key={m.day + m.b}>
                    {m.day} · {getBatch(m.b)} · {m.status}
                  </p>
                ))}
            </>
          ) : modal === "receipt" && receipt ? (
            <article className="receipt">
              <Brand />
              <h3>{r.institute.name}</h3>
              <small>Receipt {receipt.id}</small>
              <h2>{money(receipt.amount)}</h2>
              <p>
                {getStudent(r.charges.find((c) => c.id === receipt.c)!.s)} ·{" "}
                {receipt.method}
              </p>
              <p>
                Received {dateName(receipt.day)}
                <br />
                Fee period{" "}
                {monthName(r.charges.find((c) => c.id === receipt.c)!.period)}
              </p>
              {receipt.void_at && (
                <p>
                  Reversed · {receipt.void_reason}
                  <br />
                  {receipt.void_at} UTC ·{" "}
                  {r.staff.find((s) => s.id === receipt.void_by)?.email ||
                    "Owner"}
                </p>
              )}
              <div className="actions">
                <button onClick={() => window.print()}>Print receipt</button>
                {owner && !receipt.void_at && (
                  <button onClick={() => open("correct", id)}>
                    Correct payment
                  </button>
                )}
              </div>
            </article>
          ) : (
            <form key={modal + id} onSubmit={submit}>
              {["login", "signup", "reset", "staff", "changePassword"].includes(
                modal,
              ) && (
                <>
                  {modal === "signup" && (
                    <Field title="Institute name">
                      <input autoFocus name="name" required />
                    </Field>
                  )}{" "}
                  {modal !== "changePassword" && (
                    <Field title="Email">
                      <input
                        type="email"
                        name="email"
                        autoComplete="username"
                        required
                      />
                    </Field>
                  )}
                  {!(identity && modal === "reset") &&
                    !(hostedStaff && modal === "staff") && (
                      <Field
                        title={modal === "reset" ? "New password" : "Password"}
                      >
                        <input
                          type="password"
                          name="password"
                          minLength={modal === "login" ? 1 : 10}
                          maxLength={128}
                          autoComplete={
                            modal === "login"
                              ? "current-password"
                              : "new-password"
                          }
                          required
                        />
                      </Field>
                    )}
                  {modal === "staff" && hostedStaff && (
                    <p>
                      Ask this staff member to register using this email. After
                      confirmation they will join your institute.
                    </p>
                  )}
                  {modal === "reset" && !identity && (
                    <Field title="Recovery key">
                      <input name="recovery" required />
                    </Field>
                  )}
                  {modal === "staff" && (
                    <Field title="Role">
                      <select name="role">
                        <option>teacher</option>
                        <option>receptionist</option>
                      </select>
                    </Field>
                  )}
                </>
              )}
              {modal === "batch" && (
                <>
                  <Field title="Batch name">
                    <input
                      name="name"
                      defaultValue={batchEdit?.name}
                      required
                    />
                  </Field>
                  <Field title="Start time">
                    <input
                      name="time"
                      type="time"
                      defaultValue={batchEdit?.time || "09:00"}
                      required
                    />
                  </Field>
                  <fieldset>
                    <legend>Class days</legend>
                    {weekdays.map((w, n) => (
                      <label key={w}>
                        <input
                          type="checkbox"
                          name="days"
                          value={n}
                          defaultChecked={(batchEdit?.days || "1,2,3,4,5")
                            .split(",")
                            .includes(String(n))}
                        />
                        {w}{" "}
                      </label>
                    ))}
                  </fieldset>
                  <Field title="Assigned teacher">
                    <select
                      name="teacher"
                      defaultValue={batchEdit?.teacher || ""}
                    >
                      <option value="">Unassigned</option>
                      {r.staff
                        .filter((s) => s.role === "teacher")
                        .map((s) => (
                          <option value={s.id} key={s.id}>
                            {s.email}
                          </option>
                        ))}
                    </select>
                  </Field>
                </>
              )}
              {modal === "student" && (
                <>
                  <Field title="Student name">
                    <input name="name" defaultValue={student?.name} required />
                  </Field>
                  <Field title="Guardian contact (optional)">
                    <input name="contact" defaultValue={student?.contact} />
                  </Field>
                  <fieldset>
                    <legend>Enrolled batches</legend>
                    {r.batches.map((b) => (
                      <label className="check" key={b.id}>
                        <input
                          type="checkbox"
                          name="batches"
                          value={b.id}
                          defaultChecked={
                            student
                              ? r.enrolments.some(
                                  (e) => e.s === id && e.b === b.id && e.active,
                                )
                              : r.batches.length === 1
                          }
                        />
                        {b.name}
                      </label>
                    ))}
                    {!r.batches.length && <p>Create a batch first.</p>}
                  </fieldset>
                </>
              )}
              {modal === "charge" && (
                <>
                  <Field title="Student and batch">
                    <select
                      required
                      name="enrol"
                      value={selected}
                      onChange={(e) => S(e.target.value)}
                    >
                      <option value="">Choose enrolment</option>
                      {r.enrolments
                        .filter(
                          (e) =>
                            e.active &&
                            !r.students.find((s) => s.id === e.s)?.archived,
                        )
                        .map((e) => (
                          <option key={e.b + e.s} value={e.b + "/" + e.s}>
                            {getStudent(e.s)} / {getBatch(e.b)}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field title="Fee month">
                    <input
                      type="month"
                      name="period"
                      defaultValue={period || today().slice(0, 7)}
                      required
                    />
                  </Field>
                </>
              )}
              {modal === "payment" && (
                <p>
                  {getStudent(r.charges.find((c) => c.id === id)!.s)} ·{" "}
                  {monthName(r.charges.find((c) => c.id === id)!.period)}
                  <br />
                  Outstanding {money(due(r.charges.find((c) => c.id === id)!))}
                </p>
              )}
              {["payment", "charge"].includes(modal) && (
                <Field title="Amount (₹)">
                  <input
                    type="number"
                    step=".01"
                    min=".01"
                    name="amount"
                    required
                  />
                </Field>
              )}
              {modal === "payment" && (
                <>
                  <Field title="Payment date">
                    <input
                      type="date"
                      name="day"
                      defaultValue={today()}
                      required
                    />
                  </Field>
                  <Field title="Method">
                    <select name="method">
                      <option>Cash</option>
                      <option>UPI</option>
                      <option>Bank transfer</option>
                    </select>
                  </Field>
                </>
              )}
              {modal === "correct" && (
                <>
                  <p>
                    This reverses the receipt and restores the amount due.
                    Record a replacement payment separately if needed.
                  </p>
                  <Field title="Reason for correction">
                    <input name="reason" required />
                  </Field>
                </>
              )}
              {modal === "archive" && (
                <p>
                  Archive {student?.name}? Historical receipts and attendance
                  will remain available.
                </p>
              )}
              <button className="primary" disabled={busy}>
                {busy
                  ? "Saving…"
                  : {
                      login: "Sign in",
                      signup: "Create institute",
                      reset: "Reset password",
                      payment: "Save payment",
                      archive: "Confirm archive",
                      correct: "Reverse payment",
                    }[modal] || "Save"}
              </button>
              {modal === "login" && (
                <button type="button" onClick={() => open("reset")}>
                  Forgot password?
                </button>
              )}
            </form>
          )}
        </Dialog>
      )}
    </>
  );
}
