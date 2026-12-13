import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Repeat,
  CreditCard,
  Wallet,
  Target,
  Files,
  SlidersHorizontal,
  Settings,
  Plus,
  Upload,
  RefreshCw,
  Search,
  Trash2,
  LogOut,
  LockKeyhole,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Menu,
  X,
  Download,
} from "lucide-react";
type Tx = {
  id: string;
  date: string;
  merchant: string;
  category: string;
  amount: number;
  amount_cents: number;
  type: "income" | "expense";
  account: string;
  tags: string[];
  receipt: number;
  source: string;
};
type State = {
  transactions: Tx[];
  tags: string[];
  rules: any[];
  documents: any[];
  settings: Record<string, any>;
};
const nav = [
  ["Dashboard", LayoutDashboard],
  ["Transactions", ArrowLeftRight],
  ["Recurring", Repeat],
  ["Subscriptions", CreditCard],
  ["Budgets", Wallet],
  ["Goals", Target],
  ["Documents", Files],
  ["Rules", SlidersHorizontal],
  ["Settings", Settings],
] as const;
const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n || 0);
async function localApi(path: string, init?: RequestInit) {
  const r = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { "content-type": "application/json" }),
      ...(init?.headers || {}),
    },
    credentials: "same-origin",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(data.error || `Request failed (${r.status})`);
  return data;
}
export function App({workspace}: {workspace?: {
  request: typeof localApi;
  download: (id: string, filename: string) => Promise<void>;
}} = {}) {
  const api = workspace?.request ?? localApi;
  const [authed, setAuthed] = useState(Boolean(workspace)),
    [password, setPassword] = useState(""),
    [state, setState] = useState<State | null>(null),
    [page, setPage] = useState("Dashboard"),
    [period, setPeriod] = useState("all-time"),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all");
  const refresh = async () => {
    const s = await api("/api/state");
    setState(s);
    setPeriod(s.settings.selectedPeriod || "all-time");
  };
  useEffect(() => {
    api("/api/state")
      .then((s) => {
        setState(s);
        setPeriod(s.settings.selectedPeriod || "all-time");
        setAuthed(true);
      })
      .catch(e => { if (workspace || e.message !== "Authentication required.") setErr(e.message); });
  }, [workspace]);
  const tx = state?.transactions || [],
    settings = state?.settings || {};
  const filtered = useMemo(
    () =>
      tx.filter(
        (t) =>
          (filter === "all" || t.type === filter) &&
          `${t.merchant} ${t.category} ${t.tags.join(" ")}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [tx, filter, search],
  );
  const income = tx
      .filter((t) => t.type === "income")
      .reduce((a, t) => a + t.amount, 0),
    spend = tx
      .filter((t) => t.type === "expense")
      .reduce((a, t) => a + t.amount, 0),
    saving = income ? ((income - spend) / income) * 100 : 0;
  async function run(
    fn: () => Promise<unknown>,
    msg = "Saved",
  ): Promise<boolean> {
    setBusy(true);
    setErr("");
    setNotice("");
    try {
      await fn();
      await refresh();
      setNotice(msg);
      return true;
    } catch (e: any) {
      setErr(e.message || "Something went wrong");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setAuthed(true);
      await refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!authed)
    return (
      <main className="login">
        <div className="login-card">
          <div className="brand-mark">F</div>
          <h1>Welcome to Finorama</h1>
          <p>Your private financial workspace.</p>
          <form onSubmit={login}>
            <label>Owner password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
            <button className="primary" disabled={busy}>
              {" "}
              <LockKeyhole size={16} /> {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <small>
            Owner-only access. Set OWNER_PASSWORD and SESSION_SECRET before
            deployment.
          </small>
          {err && <div className="error">{err}</div>}
        </div>
      </main>
    );
  const addTx = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = {
      date: String(f.get("date")),
      merchant: String(f.get("merchant")),
      amount_cents: Math.round(Number(f.get("amount")) * 100),
      type: String(f.get("type")),
      category: String(f.get("category") || "Needs review"),
      account: String(f.get("account") || ""),
      tags: [],
      source: "manual",
    };
    if (
      await run(
        () =>
          api("/api/transactions", { method: "POST", body: JSON.stringify(t) }),
        "Transaction saved",
      )
    )
      setModal("");
  };
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const fd = new FormData();
    Array.from(e.target.files).forEach((f) => fd.append("files", f));
    await run(
      () => api("/api/documents", { method: "POST", body: fd }),
      "Documents uploaded for review",
    );
    e.target.value = "";
  };
  const setPref = (key: string, value: any) =>
    run(
      () =>
        api("/api/preferences", {
          method: "PUT",
          body: JSON.stringify({ [key]: value }),
        }),
      "Preference saved",
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">F</div>
          <div>
            <b>Finorama</b>
            <small>PERSONAL FINANCE</small>
          </div>
        </div>
        <nav>
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => setPage(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <span className="secure-dot" /> Private workspace
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <div className="eyebrow">PERSONAL FINANCE</div>
            <h1>{page}</h1>
          </div>
          <div className="actions">
            <button onClick={() => setModal("drive")}>
              <RefreshCw size={16} /> Drive sync
            </button>
            <label className="button-like">
              <Upload size={16} /> Import
              <input
                type="file"
                accept=".csv,.pdf,.png,.jpg,.jpeg,.xlsx,.xls"
                multiple
                hidden
                onChange={upload}
              />
            </label>
            <button className="primary" onClick={() => setModal("entry")}>
              <Plus size={17} /> Add entry
            </button>
          </div>
        </header>
        {err && (
          <div className="alert error">
            <AlertCircle size={16} />
            {err}
            <button onClick={() => setErr("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div className="alert success">
            <CheckCircle2 size={16} />
            {notice}
            <button onClick={() => setNotice("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {!state ? (
          <div className="empty">{err ? <><p>Could not load your workspace.</p><button onClick={() => window.location.reload()}>Retry</button>{workspace && <button onClick={() => api('/api/logout', {method:'POST'}).catch(e => setErr(e.message))}>Sign out</button>}</> : 'Loading your private data…'}</div>
        ) : (
          <>
            {page === "Dashboard" && (
              <>
                <div className="period-row">
                  <span>Overview</span>
                  <select
                    value={period}
                    onChange={(e) => {
                      setPeriod(e.target.value);
                      setPref("selectedPeriod", e.target.value);
                    }}
                  >
                    <option value="all-time">All time</option>
                    <option value="this-month">This month</option>
                    <option value="last-month">Last month</option>
                    <option value="last-3-months">Last 3 months</option>
                    <option value="last-6-months">Last 6 months</option>
                    <option value="this-year">This year</option>
                  </select>
                </div>
                <section className="metrics">
                  <Metric
                    title="Net Worth"
                    value={
                      settings.netWorthConfigured
                        ? money(
                            (settings.assetsTotal || 0) -
                              (settings.liabilitiesTotal || 0),
                          )
                        : "Not set"
                    }
                    note="Assets minus liabilities"
                  />
                  <Metric
                    title="Income"
                    value={money(income)}
                    note="From saved income entries"
                    tone="green"
                  />
                  <Metric
                    title="Spending"
                    value={money(spend)}
                    note="From saved expense entries"
                  />
                  <Metric
                    title="Savings rate"
                    value={`${saving.toFixed(1)}%`}
                    note="(Income − spending) ÷ income"
                    tone="blue"
                  />
                </section>
                <section className="grid2">
                  <div className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>Cash flow</h2>
                        <p>Income and spending over time</p>
                      </div>
                      <TrendingUp size={19} />
                    </div>
                    <div className="empty-chart">
                      {tx.length
                        ? "Your transaction history will appear here."
                        : "Import or add transactions to see cash flow."}
                    </div>
                  </div>
                  <div className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>Spending by category</h2>
                        <p>Where your money goes</p>
                      </div>
                    </div>
                    <div className="empty-chart">
                      {tx.some((t) => t.type === "expense")
                        ? "Category breakdown will appear here."
                        : "Your spending breakdown will appear here once you add transactions."}
                    </div>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h2>Recent activity</h2>
                      <p>Your latest transactions</p>
                    </div>
                    <button onClick={() => setPage("Transactions")}>
                      View all
                    </button>
                  </div>
                  <TxTable
                    rows={tx.slice(0, 5)}
                    onDelete={(id) =>
                      run(
                        () =>
                          api("/api/transactions", {
                            method: "DELETE",
                            body: JSON.stringify({ id }),
                          }),
                        "Transaction deleted",
                      )
                    }
                  />
                </section>
                <section className="panel upcoming">
                  <h2>Coming up</h2>
                  <p>
                    No confirmed recurring payments yet. Add one in Recurring
                    when you're ready.
                  </p>
                </section>
              </>
            )}
            {page === "Transactions" && (
              <section className="panel">
                <div className="toolbar">
                  <div className="search">
                    <Search size={16} />
                    <input
                      placeholder="Search merchant, category or tag"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="all">All transactions</option>
                    <option value="income">Income</option>
                    <option value="expense">Expenses</option>
                  </select>
                </div>
                <TxTable
                  rows={filtered}
                  onDelete={(id) =>
                    run(
                      () =>
                        api("/api/transactions", {
                          method: "DELETE",
                          body: JSON.stringify({ id }),
                        }),
                      "Transaction deleted",
                    )
                  }
                />
              </section>
            )}
            {[
              "Recurring",
              "Subscriptions",
              "Budgets",
              "Goals",
              "Rules",
            ].includes(page) && (
              <section className="panel empty-state">
                <div className="empty-icon">
                  <Target size={23} />
                </div>
                <h2>No {page.toLowerCase()} yet</h2>
                <p>
                  Nothing has been added. Your workspace starts empty by design.
                </p>
                <button
                  className="primary"
                  onClick={() => setModal(page.toLowerCase())}
                >
                  <Plus size={16} /> Add{" "}
                  {page === "Recurring"
                    ? "recurring payment"
                    : page === "Subscriptions"
                      ? "subscription"
                      : page.slice(0, -1).toLowerCase()}
                </button>
              </section>
            )}
            {page === "Documents" && (
              <>
                <section className="panel upload-panel">
                  <div className="empty-icon">
                    <Files size={22} />
                  </div>
                  <h2>Private document vault</h2>
                  <p>
                    Upload receipts, statements, invoices and PDFs. Files are
                    stored privately and await your review.
                  </p>
                  <label className="button-like primary">
                    <Upload size={16} /> Upload documents
                    <input type="file" multiple hidden onChange={upload} />
                  </label>
                  <div className="drive-note">
                    <b>Google Drive inbox</b>
                    <span>
                      Not connected · Finorama Financial Inbox · Daily 8:00 AM
                      IST not configured
                    </span>
                    <button onClick={() => setModal("drive")}>
                      Integration details
                    </button>
                  </div>
                </section>
                <section className="panel">
                  <h2>Documents</h2>
                  {state.documents.length ? (
                    state.documents.map((d: any) => (
                      <div className="doc-row" key={d.id}>
                        <Files size={18} />
                        <div>
                          <b>{d.filename}</b>
                          <small>
                            {d.status} · {Math.ceil(d.size / 1024)} KB
                          </small>
                        </div>
                        {workspace ? <button aria-label={`Download ${d.filename}`} onClick={() =>
                          workspace.download(d.id, d.filename).catch(e => setErr(e.message))}><Download size={16} /></button> : <a href={`/api/documents/${d.id}`}>
                          <Download size={16} />
                        </a>}
                        <button
                          onClick={() =>
                            run(
                              () =>
                                api("/api/documents", {
                                  method: "DELETE",
                                  body: JSON.stringify({ id: d.id }),
                                }),
                              "Document deleted",
                            )
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="muted">
                      No documents yet. Upload a file or add one to your Drive
                      inbox.
                    </p>
                  )}
                </section>
              </>
            )}
            {page === "Settings" && (
              <>
                <section className="panel settings-card">
                  <h2>Net worth setup</h2>
                  <p>
                    Net worth is your assets minus liabilities. It is not
                    calculated from income and expenses.
                  </p>
                  <NetWorth
                    assets={settings.assetsTotal || 0}
                    liabilities={settings.liabilitiesTotal || 0}
                    onSave={(a, l) =>
                      run(
                        () =>
                          api("/api/preferences", {
                            method: "PUT",
                            body: JSON.stringify({
                              assetsTotal: a,
                              liabilitiesTotal: l,
                              netWorthConfigured: true,
                            }),
                          }),
                        "Net worth settings saved",
                      )
                    }
                  />
                </section>
                <section className="panel settings-card">
                  <h2>Managed categories and accounts</h2>
                  <p>
                    Manage picker definitions. These do not create balances or
                    transactions.
                  </p>
                  <ManageList
                    title="Categories"
                    values={settings.categories || []}
                    onSave={(v) => setPref("categories", v)}
                  />
                  <ManageList
                    title="Accounts"
                    values={settings.accounts || []}
                    onSave={(v) => setPref("accounts", v)}
                  />
                  <ManageList
                    title="Tags"
                    values={state.tags || []}
                    onSave={async (v) => {
                      await run(() =>
                        api("/api/preferences", {
                          method: "PUT",
                          body: JSON.stringify({ tags: v }),
                        }),
                      );
                    }}
                  />
                </section>
                <section className="panel settings-card">
                  <h2>Preferences</h2>
                  <p>Default currency: INR · Timezone: Asia/Kolkata</p>
                  <p>Selected period: {period}</p>
                  <button
                    onClick={() =>
                      api("/api/logout", { method: "POST" }).then(() => {
                        setAuthed(false); setState(null); setPassword(""); setErr("");
                      }).catch(e => setErr(e.message))
                    }
                  >
                    <LogOut size={16} /> Sign out
                  </button>
                </section>
                <section className="panel danger">
                  <h2>Danger zone</h2>
                  <p>
                    Erase all Finorama records and private file copies. Original
                    Google Drive files are not deleted.
                  </p>
                  <button
                    className="danger-btn"
                    onClick={() => setModal("wipe")}
                  >
                    <Trash2 size={16} /> Erase all Finorama data
                  </button>
                </section>
              </>
            )}
          </>
        )}
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal("");
          }}
        >
          <div className="modal">
            <div className="modal-head">
              <h2>
                {modal === "entry"
                  ? "Add transaction"
                  : modal === "wipe"
                    ? "Erase all data"
                    : modal === "drive"
                      ? "Google Drive integration"
                      : `Add ${modal}`}
              </h2>
              <button onClick={() => setModal("")}>
                <X />
              </button>
            </div>
            {modal === "entry" ? (
              <form
                onSubmit={(e) => {
                  void addTx(e);
                }}
                className="form-grid"
              >
                <label>
                  Type
                  <select name="type">
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </label>
                <label>
                  Amount (INR)
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </label>
                <label className="full">
                  Merchant / source
                  <input name="merchant" required />
                </label>
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    required
                  />
                </label>
                <label>
                  Category
                  <select name="category">
                    <option>Needs review</option>
                    {(settings.categories || []).map((c: string) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="full">
                  Account
                  <select name="account">
                    <option value="">No account selected</option>
                    {(settings.accounts || []).map((a: string) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
                <div className="full modal-actions">
                  <button type="button" onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button className="primary" disabled={busy}>
                    Save transaction
                  </button>
                </div>
              </form>
            ) : modal === "wipe" ? (
              <Wipe
                onCancel={() => setModal("")}
                onConfirm={() =>
                  run(async () => {
                    await api("/api/state", {
                      method: "DELETE",
                      body: JSON.stringify({
                        confirmation: "DELETE ALL LEDGERLY DATA",
                      }),
                    });
                    setModal("");
                  }, "All Finorama data erased")
                }
              />
            ) : modal === "drive" ? (
              <div className="drive-modal">
                <p>
                  <b>Status: Not connected</b>
                </p>
                <p>
                  The Drive connector is not configured in this free deployment.
                  No background scan or import is running.
                </p>
                <p>
                  Intended folder: <b>Finorama Financial Inbox</b>
                </p>
                <p>
                  Intended schedule: daily at 8:00 AM Asia/Kolkata. It will
                  remain inactive until secure Drive authorization, folder
                  verification and endpoint testing are completed.
                </p>
                <button onClick={() => setModal("")}>Close</button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setModal("");
                  setNotice(
                    "This section is scaffolded; its persistent editor is not implemented in this starter build.",
                  );
                }}
              >
                <p className="muted">
                  This section is present in the navigation; its full management
                  workflow is not included in this first deployment package.
                </p>
                <div className="modal-actions">
                  <button type="button" onClick={() => setModal("")}>
                    Close
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function Metric({
  title,
  value,
  note,
  tone,
}: {
  title: string;
  value: string;
  note: string;
  tone?: string;
}) {
  return (
    <div className="metric">
      <span>{title}</span>
      <strong className={tone || ""}>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function TxTable({
  rows,
  onDelete,
}: {
  rows: Tx[];
  onDelete: (id: string) => void;
}) {
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date / merchant</th>
            <th>Category</th>
            <th>Account</th>
            <th>Tags</th>
            <th className="right">Amount</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>
                <b>{t.merchant}</b>
                <small>{t.date}</small>
              </td>
              <td>{t.category}</td>
              <td>{t.account || "—"}</td>
              <td>{t.tags.join(", ") || "—"}</td>
              <td className={`right amount ${t.type}`}>
                {t.type === "income" ? "+" : "−"}
                {money(t.amount)}
              </td>
              <td>
                <button
                  className="icon-btn"
                  onClick={() => onDelete(t.id)}
                  aria-label="Delete transaction"
                >
                  <Trash2 size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty-chart">
      No transactions yet. Use <b>Add entry</b> or <b>Import</b> to get started.
    </div>
  );
}
function NetWorth({
  assets,
  liabilities,
  onSave,
}: {
  assets: number;
  liabilities: number;
  onSave: (a: number, l: number) => void;
}) {
  const [a, setA] = useState(String(assets)),
    [l, setL] = useState(String(liabilities));
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(a), Number(l));
      }}
    >
      <label>
        Total assets (INR)
        <input
          type="number"
          min="0"
          step="0.01"
          value={a}
          onChange={(e) => setA(e.target.value)}
        />
      </label>
      <label>
        Total liabilities (INR)
        <input
          type="number"
          min="0"
          step="0.01"
          value={l}
          onChange={(e) => setL(e.target.value)}
        />
      </label>
      <div className="full preview-net">
        Preview net worth <b>{money(Number(a) - Number(l))}</b>
      </div>
      <div className="full">
        <button className="primary">Save net worth</button>
      </div>
    </form>
  );
}
function ManageList({
  title,
  values,
  onSave,
}: {
  title: string;
  values: string[];
  onSave: (v: string[]) => void;
}) {
  const [v, setV] = useState("");
  return (
    <div className="manage">
      <b>{title}</b>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            v.trim() &&
            !values.some((x) => x.toLowerCase() === v.trim().toLowerCase())
          )
            onSave([...values, v.trim()]);
          setV("");
        }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder={`Add ${title.toLowerCase().slice(0, -1)}`}
        />
        <button>
          {" "}
          <Plus size={15} /> Add
        </button>
      </form>
      <div className="chips">
        {values.map((x) => (
          <span key={x}>
            {x}
            <button
              onClick={() => onSave(values.filter((y) => y !== x))}
              aria-label={`Remove ${x}`}
            >
              <X size={13} />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
function Wipe({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [v, setV] = useState("");
  return (
    <div>
      <p>
        This deletes the records and uploaded files in your Finorama workspace.
        Original Google Drive files remain untouched.
      </p>
      <label>
        Type DELETE to confirm
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="DELETE"
        />
      </label>
      <div className="modal-actions">
        <button onClick={onCancel}>Cancel</button>
        <button
          className="danger-btn"
          disabled={v !== "DELETE"}
          onClick={onConfirm}
        >
          Erase permanently
        </button>
      </div>
    </div>
  );
}
