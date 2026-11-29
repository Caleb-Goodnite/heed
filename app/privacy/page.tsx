import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div className="site">
      <main className="leaf">
        <div className="head">
          <Link className="wordmark" href="/">heed</Link>
          <Link className="link" href="/app">Open notebook</Link>
        </div>
        <h1>Privacy</h1>
        <p className="lede">The short version: your notes are yours, and they stay on your device.</p>

        <h2>Your notes</h2>
        <p>
          Notes are stored in your browser&apos;s storage (IndexedDB) on your device. We don&apos;t have a copy and can&apos;t read
          them. If you clear your browser data or lose the device, they&apos;re gone, so use Export in Settings to keep a backup.
        </p>

        <h2>AI summaries</h2>
        <p>
          When you tap AI summary, the app sends that one note&apos;s fields (title, speaker, series, passage, main point, key verses,
          what stood out, application, or your free-writing text) to our server, which passes them to an AI model through
          OpenRouter. Your Prayer section is never sent unless you turn on “Include prayers in summaries”. We ask OpenRouter to use
          only providers that don&apos;t store prompts or train on them. We don&apos;t save the note or the summary on our servers or
          in logs; the summary is saved on your device with the note.
        </p>

        <h2>Account</h2>
        <p>
          You only need an account for summaries and subscribing. We store your email address (through Supabase), your Stripe
          customer id and subscription status, and the time of each summary so we can count your weekly allowance. You can delete your
          account in Settings.
        </p>

        <h2>Payments</h2>
        <p>Payments are handled by Stripe. We never see or store your card details.</p>

        <h2>Bible text</h2>
        <p>Verse text (public-domain KJV and WEB) is fetched by our server from an open dataset on GitHub (through the jsDelivr CDN) and from bible-api.com. Only a verse reference is requested, nothing about you or your notes.</p>

        <h2>What we don&apos;t do</h2>
        <ul>
          <li>No ads, analytics, tracking pixels or third-party trackers.</li>
          <li>No selling or sharing of your data.</li>
          <li>No push notifications unless you turn them on.</li>
        </ul>

        {process.env.NEXT_PUBLIC_CONTACT_EMAIL && (
          <>
            <h2>Contact</h2>
            <p>Questions? Email <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL}`}>{process.env.NEXT_PUBLIC_CONTACT_EMAIL}</a>.</p>
          </>
        )}
        <footer><Link href="/">heed</Link></footer>
      </main>
    </div>
  );
}
