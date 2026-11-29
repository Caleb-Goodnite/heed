// [USFM code, display name, chapter count, aliases]. Numbered books list the alias without the number.
type Row = [code: string, name: string, chapters: number, aliases: string];

const ROWS: Row[] = [
  ["GEN", "Genesis", 50, "genesis gen ge gn"],
  ["EXO", "Exodus", 40, "exodus exod exo ex"],
  ["LEV", "Leviticus", 27, "leviticus lev le lv"],
  ["NUM", "Numbers", 36, "numbers num nu nm nb"],
  ["DEU", "Deuteronomy", 34, "deuteronomy deut deu dt"],
  ["JOS", "Joshua", 24, "joshua josh jos"],
  ["JDG", "Judges", 21, "judges judg jdg jg"],
  ["RUT", "Ruth", 4, "ruth rut ru"],
  ["1SA", "1 Samuel", 31, "samuel sam sa sm"],
  ["2SA", "2 Samuel", 24, "samuel sam sa sm"],
  ["1KI", "1 Kings", 22, "kings kgs ki"],
  ["2KI", "2 Kings", 25, "kings kgs ki"],
  ["1CH", "1 Chronicles", 29, "chronicles chron chr ch"],
  ["2CH", "2 Chronicles", 36, "chronicles chron chr ch"],
  ["EZR", "Ezra", 10, "ezra ezr"],
  ["NEH", "Nehemiah", 13, "nehemiah neh ne"],
  ["EST", "Esther", 10, "esther esth est"],
  ["JOB", "Job", 42, "job jb"],
  ["PSA", "Psalms", 150, "psalms psalm pss psa ps"],
  ["PRO", "Proverbs", 31, "proverbs prov pro prv pr"],
  ["ECC", "Ecclesiastes", 12, "ecclesiastes eccles eccl ecc qoh"],
  ["SNG", "Song of Songs", 8, "song of songs song of solomon song sos canticles"],
  ["ISA", "Isaiah", 66, "isaiah isa is"],
  ["JER", "Jeremiah", 52, "jeremiah jer je"],
  ["LAM", "Lamentations", 5, "lamentations lam la"],
  ["EZK", "Ezekiel", 48, "ezekiel ezek eze ezk"],
  ["DAN", "Daniel", 12, "daniel dan da dn"],
  ["HOS", "Hosea", 14, "hosea hos ho"],
  ["JOL", "Joel", 3, "joel jl"],
  ["AMO", "Amos", 9, "amos am"],
  ["OBA", "Obadiah", 1, "obadiah obad ob"],
  ["JON", "Jonah", 4, "jonah jon"],
  ["MIC", "Micah", 7, "micah mic"],
  ["NAM", "Nahum", 3, "nahum nah na"],
  ["HAB", "Habakkuk", 3, "habakkuk hab"],
  ["ZEP", "Zephaniah", 3, "zephaniah zeph zep"],
  ["HAG", "Haggai", 2, "haggai hag"],
  ["ZEC", "Zechariah", 14, "zechariah zech zec"],
  ["MAL", "Malachi", 4, "malachi mal"],
  ["MAT", "Matthew", 28, "matthew matt mat mt"],
  ["MRK", "Mark", 16, "mark mrk mk mr"],
  ["LUK", "Luke", 24, "luke luk lk"],
  ["JHN", "John", 21, "john jhn jn"],
  ["ACT", "Acts", 28, "acts act ac"],
  ["ROM", "Romans", 16, "romans rom ro rm"],
  ["1CO", "1 Corinthians", 16, "corinthians cor co"],
  ["2CO", "2 Corinthians", 13, "corinthians cor co"],
  ["GAL", "Galatians", 6, "galatians gal ga"],
  ["EPH", "Ephesians", 6, "ephesians eph"],
  ["PHP", "Philippians", 4, "philippians phil php pp"],
  ["COL", "Colossians", 4, "colossians col"],
  ["1TH", "1 Thessalonians", 5, "thessalonians thess thes th"],
  ["2TH", "2 Thessalonians", 3, "thessalonians thess thes th"],
  ["1TI", "1 Timothy", 6, "timothy tim ti"],
  ["2TI", "2 Timothy", 4, "timothy tim ti"],
  ["TIT", "Titus", 3, "titus tit"],
  ["PHM", "Philemon", 1, "philemon philem phm"],
  ["HEB", "Hebrews", 13, "hebrews heb"],
  ["JAS", "James", 5, "james jas jm"],
  ["1PE", "1 Peter", 5, "peter pet pe pt"],
  ["2PE", "2 Peter", 3, "peter pet pe pt"],
  ["1JN", "1 John", 5, "john jn jhn jo"],
  ["2JN", "2 John", 1, "john jn jhn jo"],
  ["3JN", "3 John", 1, "john jn jhn jo"],
  ["JUD", "Jude", 1, "jude jud jd"],
  ["REV", "Revelation", 22, "revelation revelations rev re rv"],
];

export type Book = { code: string; name: string; chapters: number };

/** key: "<n>|<alias>" for numbered books, "|<alias>" otherwise */
export const BOOK_INDEX = new Map<string, Book>();
const aliases = new Set<string>();
for (const [code, name, chapters, al] of ROWS) {
  const num = /^\d/.test(code) ? code[0] : "";
  // multi-word aliases are stored with single spaces
  const list = al.startsWith("song") ? ["song of songs", "song of solomon", "song", "sos", "canticles"] : al.split(" ");
  for (const a of list) {
    BOOK_INDEX.set(`${num}|${a}`, { code, name, chapters });
    aliases.add(a);
  }
}

/** Longest aliases first so "song of songs" wins over "song". */
export const ALIAS_PATTERN = [...aliases]
  .sort((a, b) => b.length - a.length)
  .map((a) => a.replace(/ /g, "\\s+"))
  .join("|");
