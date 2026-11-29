"use client";
import { useEffect, useRef, useState } from "react";
import { TRANSLATIONS } from "@/lib/bible/translations";
import { canPrompt, isIOS, isStandalone, onInstallable, promptInstall } from "@/lib/install";
import { exportJSON, importJSON } from "@/lib/notes";
import { setSettings, useSettings, type Settings as S } from "@/lib/settings";
import { api, supabase } from "@/lib/supabase";
import { Paywall } from "./SummarySlip";
import { Slip } from "./Slip";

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

type Sub = { status: string; plan: string; current_period_end: string | null; cancel_at_period_end: boolean };

function Account() {
  const sb = supabase();
  const [email, setEmail] = useState<string | null>(null);
  const [sub, setSub] = useState<Sub | null>(null);
  const [pay, setPay] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!sb) return;
    const load = async () => {
      const { data } = await sb.auth.getUser();
      setEmail(data.user?.email ?? null);
      if (data.user) {
        const { data: rows } = await sb.from("subscriptions").select("status,plan,current_period_end,cancel_at_period_end").order("updated_at", { ascending: false }).limit(1);
        setSub((rows?.[0] as Sub) ?? null);
      } else setSub(null);
    };
    load();
    const { data } = sb.auth.onAuthStateChange(() => { load(); });
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (!sb) return <p className="muted">Accounts aren't set up on this server yet. Notes work fully without one.</p>;
  if (!email) return <p className="muted">You're not signed in. You only need an account for AI summaries; it's offered when you tap AI summary.</p>;

  const active = sub && ["active", "trialing", "past_due"].includes(sub.status);
  const portal = async () => {
    const { data } = await api<{ url?: string }>("/api/stripe/portal", {});
    if (data.url) location.href = data.url;
    else setMsg("Couldn't open the subscription page. Please try again.");
  };
  const del = async () => {
    if (!confirm("Delete your account? This cancels any subscription. Notes on this device are kept.")) return;
    const { status } = await api("/api/account/delete", {});
    if (status === 200) { await sb.auth.signOut(); setMsg("Your account was deleted."); }
    else setMsg("Couldn't delete the account just now. Please try again.");
  };

  return (
    <>
      <p>Signed in as {email}</p>
      <p className="muted">
        {active
          ? `Heed Plus, ${sub!.plan}${sub!.current_period_end ? `. ${sub!.cancel_at_period_end ? "Ends" : "Renews"} ${new Date(sub!.current_period_end).toLocaleDateString()}` : ""}.${sub!.status === "past_due" ? " Your last payment didn't go through." : ""}`
          : "Free plan: one AI summary a week."}
      </p>
      <div className="inline">
        {active ? <button className="link" onClick={portal}>Manage subscription</button> : <button className="link" onClick={() => setPay(true)}>Subscribe</button>}
        <button className="link quiet" onClick={() => sb.auth.signOut()}>Sign out</button>
        <button className="link quiet" onClick={del}>Delete account</button>
      </div>
      {msg && <p role="status">{msg}</p>}
      {pay && (
        <Slip label="Subscribe" onClose={() => setPay(false)}>
          <Paywall />
          <button className="link quiet" onClick={() => setPay(false)}>Not now</button>
        </Slip>
      )}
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

          <h2>Account</h2>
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
