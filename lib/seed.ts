import { blankNote, db, type Note } from "./notes";

// Dev-only sample notebook: /app?seed=1
const SAMPLES: Partial<Note>[] = [
  { title: "Doers of the Word", speaker: "Pastor Ana", series: "James", passage: "James 1:19-27", mainPoint: "Hearing without doing is self-deception.", whatStoodOut: "A mirror only helps if you act on what you see.", application: "Fix the thing I keep noticing and ignoring: call Mom back." },
  { title: "The Good Shepherd", speaker: "Pastor Ana", passage: "Ps 23", mainPoint: "God leads before he asks us to follow.", keyVerses: "John 10:11\nPs 23:4", whatStoodOut: "Still waters are chosen, not stumbled upon.", application: "Take a real Sabbath walk on Saturday morning." },
  { title: "Love Is Patient", speaker: "Guest: Rev. Cole", passage: "1 Cor 13", mainPoint: "Love is mostly made of small, unseen choices.", whatStoodOut: "Patience is love with a long fuse.", application: "Let my coworker finish talking before I answer.", prayer: "Lord, make me slow to anger." },
  { mode: "free", title: "Advent 1: Waiting", body: "Waiting is not wasted time.\nIsaiah 40:31, those who wait renew strength.\nHope is a discipline, not a mood.\nWrite down three things I'm waiting on and pray over them." },
  { title: "All Things Work Together", speaker: "Pastor Ana", series: "Romans", passage: "Rom 8:28-30", mainPoint: "Good is defined by God's purpose, not my comfort.", keyVerses: "Rom 8:28-30", whatStoodOut: "'All things' includes the waiting room.", application: "Thank God for one hard thing out loud." },
  { title: "Bread of Life", speaker: "Pastor Ana", passage: "John 6:35", mainPoint: "Jesus satisfies the hunger we try to feed with everything else.", whatStoodOut: "We scroll when we're hungry for something else.", application: "Replace my morning scroll with John 6." },
];

let running: Promise<void> | null = null;
export const seed = () => (running ??= doSeed());

async function doSeed() {
  if ((await db().notes.count()) > 0) return;
  const start = Date.now() - SAMPLES.length * 7 * 864e5;
  const notes = SAMPLES.map((s, i) => {
    const t = start + i * 7 * 864e5;
    const d = new Date(t);
    return { ...blankNote(s.mode ?? "guided"), ...s, createdAt: t, updatedAt: t, date: d.toISOString().slice(0, 10) } as Note;
  });
  await db().notes.bulkPut(notes);
}
