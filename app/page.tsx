import Link from "next/link";

export default function Home() {
  return (
    <div className="site">
      <header className="site-nav site-width">
        <Link className="wordmark" href="/" aria-label="Heed home">heed</Link>
        <nav aria-label="Main navigation">
          <a className="link quiet" href="#how-it-works">How it works</a>
          <Link className="link" href="/app?view=settings#account">Sign in</Link>
        </nav>
      </header>
      <main>
        <section className="site-hero site-width">
          <div>
            <h1>Sermon notes for the rest of the week.</h1>
            <p>Write down what you heard, keep each verse with the point it made, and decide what to put into practice.</p>
            <Link className="btn" href="/app">Go to dashboard</Link>
            <p className="site-caption">Free to use. No account needed to take notes.</p>
          </div>
          <figure className="site-example">
            <figcaption>Example sermon note</figcaption>
            <h2>Putting on the new self</h2>
            <p className="site-caption">Keywords: friendship, old habits, new life</p>
            <dl>
              <dt>Ephesians 4:24</dt>
              <dd>Putting on the new self is something I have to do daily.</dd>
              <dt>Psalm 119:105</dt>
              <dd>Let Scripture guide the next choice, not just the big ones.</dd>
              <dt>This week</dt>
              <dd>Before falling back into an old routine, stop and reread the passage.</dd>
            </dl>
          </figure>
        </section>
        <section className="site-how" id="how-it-works">
          <div className="site-width site-how-inner">
            <h2>From Sunday to Monday</h2>
            <div>
              <p><strong>Write as you listen.</strong> Add headings, questions, and verse-by-verse takeaways as the sermon unfolds.</p>
              <p><strong>Find it later.</strong> Swipe through the notebook or search by a word or verse. Saved notes work offline after your first online visit.</p>
              <p><strong>Choose what to do next.</strong> Write your own application or ask for a free AI summary when you’re online.</p>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-footer site-width">
        <Link className="wordmark" href="/">heed</Link>
        <Link className="link quiet" href="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
