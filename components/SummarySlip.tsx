"use client";
import { useEffect, useState } from "react";
import { api, supabase } from "@/lib/supabase";
import type { Note, Summary } from "@/lib/notes";
import { Slip } from "./Slip";

type State =
  | { s: "loading" }
  | { s: "show"; summary: Summary }
  | { s: "login" }
  | { s: "paywall"; resetsAt?: string }
  | { s: "message"; text: string };

type Resp = { summary?: Omit<Summary, "createdAt" | "noteRev">; thin?: boolean; reason?: string; error?: string; resetsAt?: string };

/** The fields a summary may use. Prayer only goes when the user opted in. */
export function summaryPayload(n: Note, includePrayers: boolean) {
  const { title, speaker, series, passage, mode, mainPoint, keyVerses, whatStoodOut, application, body, prayer } = n;
  return { title, speaker, series, passage, mode, mainPoint, keyVerses, whatStoodOut, application, body, ...(includePrayers ? { prayer } : {}) };
}

export function SummarySlip({ note, includePrayers, translation, onSaved, onClose }: { note: Note; includePrayers: boolean; translation: string; onSaved: (s: Summary) => void; onClose: () => void }) {
  const [st, setSt] = useState<State>(note.summary ? { s: "show", summary: note.summary } : { s: "loading" });

  const generate = async () => {
    setSt({ s: "loading" });
    const sb = supabase();
    if (!sb) return setSt({ s: "message", text: "AI summaries aren't set up on this server yet. Your notes are unaffected." });
    if (!navigator.onLine) return setSt({ s: "message", text: "You're offline. Summaries need a connection; your note is saved here." });
    const { data } = await sb.auth.getSession();
    if (!data.session) return setSt({ s: "login" });
    try {
      const { status, data: r } = await api<Resp>("/api/summary", { note: summaryPayload(note, includePrayers), translation, includePrayers });
      if (status === 401) return setSt({ s: "login" });
      if (status === 402 && r.error === "quota") return setSt({ s: "paywall", resetsAt: r.resetsAt });
      if (r.error === "soft_cap") return setSt({ s: "message", text: "You've made a lot of summaries this month, so we've paused new ones for a few days. Thank you for using Heed this much." });
      if (r.thin) return setSt({ s: "message", text: r.reason || "There isn't quite enough here to summarize yet. Add a little more and try again." });
      if (status !== 200 || !r.summary) return setSt({ s: "message", text: "The summary didn't come through. Nothing was used up; please try again." });
      const summary: Summary = { ...r.summary, createdAt: Date.now(), noteRev: note.rev };
      onSaved(summary);
      setSt({ s: "show", summary });
    } catch {
      setSt({ s: "message", text: "Couldn't reach the server. Your note is safe; try again when you're online." });
    }
  };

  useEffect(() => {
    if (!note.summary) generate();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Slip label="AI summary" onClose={onClose}>
      {st.s === "loading" && <p className="muted" aria-live="polite">Reading what you wrote…</p>}
      {st.s === "show" && <SummaryView summary={st.summary} stale={st.summary.noteRev !== note.rev} onRefresh={generate} />}
      {st.s === "login" && <Login onDone={generate} />}
      {st.s === "paywall" && <Paywall resetsAt={st.resetsAt} />}
      {st.s === "message" && <p>{st.text}</p>}
      <div className="row-actions">
        <button className="link quiet" onClick={onClose}>{st.s === "paywall" ? "Not now" : "Close"}</button>
      </div>
    </Slip>
  );
}

function SummaryView({ summary, stale, onRefresh }: { summary: Summary; stale?: boolean; onRefresh?: () => void }) {
  return (
    <>
      <span className="tag">Based on what you wrote</span>
      <h2>{summary.corePoint}</h2>
      {summary.keyVerses.length > 0 && (
        <>
          <span className="tag" style={{ marginTop: 24 }}>Key verses</span>
          {summary.keyVerses.map((v) => (
            <p key={v.ref}>
              <strong style={{ fontWeight: 500 }}>{v.ref}</strong> <span className="muted sans">{v.translation}</span>
              {v.text && <><br />{v.text}</>}
            </p>
          ))}
        </>
      )}
      <span className="tag">Takeaways</span>
      <ul>{summary.takeaways.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <span className="tag">This week</span>
      <p className="apply">{summary.application}</p>
      {stale && onRefresh && (
        <p className="muted sans">
          Written before your last edit. <button className="link" onClick={onRefresh}>Refresh</button>
        </p>
      )}
    </>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const sb = supabase()!;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/app` } });
    setBusy(false);
    if (error) setErr("Couldn't send the email. Check the address and try again.");
    else setSent(true);
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await sb.auth.verifyOtp({ email, token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setErr("That code didn't work. It may have expired; send a new one.");
    else onDone();
  };

  return (
    <>
      <span className="tag">Sign in for summaries</span>
      <p className="sans">Summaries need an account so we can count them. Your notes stay on this device either way.</p>
      {!sent ? (
        <form onSubmit={send}>
          <label className="sr-only" htmlFor="login-email">Email</label>
          <input id="login-email" className="textin" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn" disabled={busy}>Email me a sign-in code</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p className="sans">We sent a code to {email}. Enter it here, or tap the link in the email.</p>
          <label className="sr-only" htmlFor="login-code">Code</label>
          <input id="login-code" className="textin" inputMode="numeric" autoComplete="one-time-code" required placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn" disabled={busy}>Sign in</button>
        </form>
      )}
      {err && <p className="sans" role="alert">{err}</p>}
    </>
  );
}

const SAMPLE: Summary = {
  corePoint: "Faith that hears and does not act is only half-heard.",
  keyVerses: [{ ref: "James 1:22", translation: "KJV" }],
  takeaways: ["Listening is the start, not the finish.", "Small, specific obedience beats big intentions."],
  application: "Pick one person this week and do the kind thing you keep meaning to do.",
  createdAt: 0,
  noteRev: 0,
};

export function Paywall({ resetsAt }: { resetsAt?: string }) {
  const [plan, setPlan] = useState<"monthly" | "yearly">("yearly");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const subscribe = async () => {
    setBusy(true); setErr("");
    const { data } = await api<{ url?: string }>("/api/stripe/checkout", { plan });
    if (data.url) location.href = data.url;
    else { setBusy(false); setErr("Couldn't open checkout just now. Please try again."); }
  };
  return (
    <>
      <span className="tag">This week's free summary is used</span>
      <p className="sans">
        Notes are free forever. Summaries are part of Heed Plus.
        {resetsAt && <> Your next free one is ready {new Date(resetsAt).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}.</>}
      </p>
      <div className="sample" aria-label="Sample summary">
        <span className="tag">Sample</span>
        <SummaryView summary={SAMPLE} />
      </div>
      <div className="switch" role="group" aria-label="Plan">
        <button className="link" aria-pressed={plan === "monthly"} onClick={() => setPlan("monthly")}>$3 a month</button>
        <button className="link" aria-pressed={plan === "yearly"} onClick={() => setPlan("yearly")}>$24 a year</button>
      </div>
      <p className="sans muted">Cancel anytime from Settings.</p>
      <div className="row-actions">
        <button className="btn" onClick={subscribe} disabled={busy}>Subscribe</button>
      </div>
      {err && <p className="sans" role="alert">{err}</p>}
    </>
  );
}
