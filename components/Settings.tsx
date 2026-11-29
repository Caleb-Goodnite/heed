"use client";
import { useEffect, useRef, useState } from "react";
import { TRANSLATIONS } from "@/lib/bible/translations";
import { canPrompt, isIOS, isStandalone, onInstallable, promptInstall } from "@/lib/install";
import { exportJSON, importJSON } from "@/lib/notes";
import { setSettings, useSettings, type Settings as S } from "@/lib/settings";
import { api, supabase } from "@/lib/supabase";

function Radios<K extends keyof S>({ k, legend, options }: { k: K; legend: string; options: [S[K], string][] }) {
  const s = useSettings();
  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map(([v, label]) => (
        <label className="choice" key={String(v)}>
          <input type="radio" name={String(k)} checked={s[k] === v} onChange={() => setSettings({ [k]: v } as Partial<S>)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function Account() {
  const sb = supabase();
  const [email, setEmail] = useState("");
  const [signedIn, setSignedIn] = useState<string | null | undefined>(undefined);
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(() => typeof location !== "undefined" && new URLSearchParams(location.hash.slice(1)).has("error_code") ? "That sign-in link didn't work. Request a new email below." : "");

  useEffect(() => {
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((_, session) => setSignedIn(session?.user.email ?? null));
    if (location.hash === "#account") document.getElementById("account")?.scrollIntoView();
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (!sb) return <p className="muted">Accounts aren't set up on this server yet. You can still take notes and ask for summaries.</p>;
  if (signedIn === undefined) return <p role="status">Checking sign-in…</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      if (sentTo) {
        const { error } = await sb.auth.verifyOtp({ email: sentTo, token: code.trim(), type: "email" });
        if (error) setMsg("That code didn't work. Check it or request another email.");
        else { setSentTo(""); setCode(""); }
      } else {
        const address = email.trim();
        const { error } = await sb.auth.signInWithOtp({ email: address, options: { emailRedirectTo: `${location.origin}/app` } });
        if (error) setMsg(error.status === 429 ? "Too many sign-in emails. Wait a few minutes, then try again." : "Couldn't send a sign-in email to that address. Check the address or try again later.");
        else setSentTo(address);
      }
    } catch {
      setMsg("Couldn't connect to sign in. Check your connection and try again.");
    } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!confirm("Delete your account? Notes on this device will be kept.")) return;
    setBusy(true); setMsg("");
    try {
      const { status } = await api("/api/account/delete", {});
      if (status === 200) { await sb.auth.signOut({ scope: "local" }); setMsg("Your account was deleted."); }
      else setMsg(status === 503 ? "Account deletion isn't configured on this server yet." : "Couldn't delete the account. Please try again.");
    } catch { setMsg("Couldn't reach the server to delete your account."); }
    finally { setBusy(false); }
  };

  return (
    <>
      {signedIn ? <>
        <p>Signed in as {signedIn}</p>
        <div className="inline">
          <button className="link" disabled={busy} onClick={async () => {
            setMsg("");
            const { error } = await sb.auth.signOut({ scope: "local" });
            if (error) setMsg("Couldn't sign out. Please try again.");
          }}>Sign out</button>
          <button className="link quiet" disabled={busy} onClick={remove}>Delete account</button>
        </div>
      </> : <>
        <p className="muted">Sign in or create an account by email. Notes and summaries work without one and stay on this device.</p>
        <form className="account-form" onSubmit={submit}>
          {sentTo ? <>
            <p>Check {sentTo} for a sign-in link. If the email includes a code, you can enter it here.</p>
            <label htmlFor="login-code">Email code</label>
            <input id="login-code" className="textin" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            <button className="link" type="button" disabled={busy} onClick={() => { setSentTo(""); setCode(""); setMsg(""); }}>Use a different email or resend</button>
          </> : <>
            <label htmlFor="login-email">Email</label>
            <input id="login-email" className="textin" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn" disabled={busy}>{busy ? "Sending…" : "Send sign-in email"}</button>
          </>}
        </form>
      </>}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}

export function Settings({ onBack }: { onBack: () => void }) {
  const s = useSettings();
  const file = useRef<HTMLInputElement>(null);
  const [io, setIo] = useState("");
  const [, rerender] = useState(0);
  useEffect(() => onInstallable(() => rerender((x) => x + 1)), []);
  const standalone = isStandalone();

  const doExport = async () => {
    const blob = new Blob([await exportJSON()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `heed-notes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setIo("Exported. Keep the file somewhere safe, like your cloud drive.");
  };
  const doImport = async (f: File) => {
    try {
      const n = await importJSON(await f.text());
      setIo(`Imported ${n} note${n === 1 ? "" : "s"}.`);
    } catch {
      setIo("That file doesn't look like a Heed export. Nothing was changed.");
    }
  };

  return (
    <div className="sheet-wrap">
      <main className="sheet set">
        <div className="sheet-bar">
          <button className="link" onClick={onBack}>‹ Notebook</button>
          <span />
        </div>
        <div className="sheet-body fade">
          <h1 className="field title" style={{ margin: 0 }}>Settings</h1>

          <h2>Notes</h2>
          <Radios k="mode" legend="New notes use" options={[["guided", "Guided"], ["free", "Free writing"]]} />
          <p className="muted">Each note keeps the mode it was started in.</p>

          <h2>Bible</h2>
          <Radios k="translation" legend="Translation" options={TRANSLATIONS.map((t) => [t.id, t.id] as [string, string])} />

          <h2>Look</h2>
          <Radios k="theme" legend="Theme" options={[["light", "Light"], ["charcoal", "Charcoal"], ["system", "System"]]} />
          <Radios k="textSize" legend="Text size" options={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} />

          <h2>AI summaries</h2>
          <label className="choice">
            <input type="checkbox" checked={s.includePrayers} onChange={(e) => setSettings({ includePrayers: e.target.checked })} />
            Include prayers in summaries
          </label>
          <p className="muted">Off by default. When off, your Prayer section never leaves this device.</p>

          <h2 id="account">Account</h2>
          <Account />

          <h2>Your notes</h2>
          {!standalone && <p className="muted">Notes live only in this browser. Export a backup now and then so nothing is lost if browser data is cleared.</p>}
          <div className="inline">
            <button className="link" onClick={doExport}>Export all notes</button>
            <button className="link" onClick={() => file.current?.click()}>Import from file</button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </div>
          {io && <p role="status">{io}</p>}

          <h2>Install</h2>
          {standalone ? (
            <p className="muted">Heed is installed on this device.</p>
          ) : canPrompt() ? (
            <button className="link" onClick={promptInstall}>Install Heed on this device</button>
          ) : isIOS() ? (
            <p>In Safari, tap Share, then Add to Home Screen.</p>
          ) : (
            <p className="muted">Use your browser's menu and choose Install or Add to Home Screen.</p>
          )}

          <h2>Privacy</h2>
          <ul>
            <li>Your notes live on this device. We don't have a copy.</li>
            <li>When you tap AI summary, only that note's fields are sent{s.includePrayers ? ", including Prayer" : ", never Prayer"}, and nothing is stored on our servers.</li>
            <li>No ads, analytics or trackers.</li>
          </ul>
          <a className="link" href="/privacy">Full privacy policy</a>
        </div>
      </main>
    </div>
  );
}
