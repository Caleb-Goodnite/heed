import Link from "next/link";

export default function Home() {
  return (
    <div className="site">
      <main className="leaf">
        <div className="head">
          <span className="wordmark">heed</span>
          <Link className="btn" href="/app">Open notebook</Link>
        </div>

        <h1>Sermon notes that turn into Monday.</h1>
        <p className="lede">“Be doers of the word, and not hearers only.” James 1:22</p>
        <p>
          Heed is a quiet notebook for Sunday. Write down the main point, the verses, what stood out, and one thing you&apos;ll
          actually do this week. Tap a reference like John 3:16 to read it right there on the page.
        </p>

        <h2>How it works</h2>
        <ol>
          <li>Open Heed when the sermon starts. You can be typing in two seconds.</li>
          <li>Guided prompts, or a blank page if you&apos;d rather write freely.</li>
          <li>Flip back through past weeks like a real notebook.</li>
          <li>When you want, an AI summary pulls your own words into one core point and one step to take.</li>
        </ol>

        <h2>Pricing</h2>
        <p>
          Notes are free, forever, with no account. AI summaries come with Heed Plus for <strong>$3 a month</strong> or{" "}
          <strong>$24 a year</strong>. Free accounts get one summary a week. Cancel anytime from Settings.
        </p>

        <h2>Privacy</h2>
        <p>
          Your notes live on your device. There are no ads, analytics or trackers. When you ask for a summary, only that note&apos;s
          fields are sent to write it (never your prayers unless you choose), and nothing is kept on our servers.{" "}
          <Link href="/privacy">Read the privacy policy</Link>.
        </p>

        <h2>Install</h2>
        <p>
          iPhone and iPad: open Heed in Safari, tap Share, then Add to Home Screen. Android and desktop Chrome: choose Install
          from the browser menu. Once installed, Heed works offline.
        </p>

        <p><Link className="btn" href="/app">Open notebook</Link></p>
        <footer>heed · <Link href="/privacy">Privacy</Link></footer>
      </main>
    </div>
  );
}
