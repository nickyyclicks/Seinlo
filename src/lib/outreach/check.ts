// Checks on an AI-written outreach draft, run by the server before anyone sees it.
// They catch the things that make outreach untrustworthy or generic: facts or numbers that are not
// in the fact sheet, unknown websites, sales clichés and exaggerated claims, je and u mixed up,
// exclamation marks and drafts that are too long. Pure code, so it can be tested on its own.

import type { Fact } from "./facts";

export type Version = { subject: string; first_message: string; follow_up: string; call_script: string };
export type Draft = { explanation: string; facts_used: string[]; je: Version; u: Version };
export type Formality = "je" | "u";

export type Issue = { code: string; message: string };

// Phrases that make a first message sound like every other sales email, or that promise results
// nobody can promise. Lowercase; matched as text fragments.
export const BANNED = [
  "ik hoop dat deze", "hoop dat alles goed", "hoop dat het goed met", "graag stel ik mij", "graag stel ik me", "allereerst",
  "toonaangevend", "uniek", "baanbrekend", "revolutionair", "gegarandeerd", "garantie", "garanderen", "100%", "nummer 1", "nummer één",
  "explosief", "verdubbel", "verdrievoudig", "next level", "naar een hoger niveau", "naar een volgend niveau", "game changer", "gamechanger",
  "in de huidige digitale wereld", "in het digitale tijdperk", "in deze digitale tijd", "win-win", "bovenaan in google", "op 1 in google",
  "op nummer 1", "meer omzet", "boost", "skyrocket", "ultiem", "perfecte oplossing", "één-stop", "one-stop", "zorgeloos",
];

const LIMITS = { first_message: 130, follow_up: 90, call_script: 180, explanation: 70, subject: 10 } as const;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const norm = (s: string) => s.toLowerCase().replace(/[‘’`´]/g, "'").replace(/\s+/g, " ");
const numKey = (s: string) => s.replace(",", ".").replace(/^0+(?=\d)/, "");

// Numbers people may use freely in a message or call script: a short call, a few days.
const FREE_NUMBER = /\b(\d{1,2})\s*(minuten|minuut|min|dagen|dag|werkdagen|weken|week)\b/gi;

function numbersIn(text: string) {
  const stripped = text.replace(FREE_NUMBER, " ");
  return [...stripped.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => numKey(m[0]));
}

function domainsIn(text: string) {
  return [...text.toLowerCase().matchAll(/\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:nl|com|eu|be|net|org|io|info|biz|shop|online|nu))\b/g)].map((m) => m[1]);
}

const JE_WORDS = /\b(je|jij|jou|jouw|jullie|jezelf|je bent)\b/i;
const U_WORDS = /\b(u|uw|uzelf)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const PLACEHOLDER = /\[[^\]]{1,40}\]|\{[^}]{1,40}\}|<[a-z ]{1,30}>/i;

function textsOf(v: Version) {
  return [v.subject, v.first_message, v.follow_up, v.call_script];
}

// allowedText: the fact sheet plus the agency's own profile (its services, its name, the sender's name).
export function checkDraft(draft: Draft, facts: Fact[], allowedText: string): Issue[] {
  const issues: Issue[] = [];
  const add = (code: string, message: string) => {
    if (!issues.some((i) => i.code === code && i.message === message)) issues.push({ code, message });
  };
  const known = new Set(facts.map((f) => f.id));
  const allowed = norm(`${allowedText}\n${facts.map((f) => `${f.text} ${f.url ?? ""}`).join("\n")}`);
  const allowedNumbers = new Set(numbersIn(allowed));
  const allowedDomains = new Set(domainsIn(allowed));

  // 1. Citations: only facts that exist, and at least one signal.
  const unknown = draft.facts_used.filter((id) => !known.has(id));
  if (unknown.length) add("unknown_fact", `Verwijst naar feiten die niet bestaan: ${unknown.join(", ")}.`);
  if (!draft.facts_used.some((id) => /^[SE]/.test(id) && known.has(id))) add("no_signal", "Het bericht noemt geen van de gevonden signalen.");

  const all: [string, string][] = [
    ["uitleg", draft.explanation],
    ...(["je", "u"] as const).flatMap((f) => textsOf(draft[f]).map((t) => [`${f}-versie`, t] as [string, string])),
  ];

  for (const [where, text] of all) {
    const lower = norm(text);
    // 2. Numbers that are not in the facts.
    for (const n of numbersIn(text)) {
      if (!allowedNumbers.has(n)) add("number", `Het getal ${n.replace(".", ",")} staat niet in de gevonden gegevens (${where}).`);
    }
    // 3. Websites that are not in the facts.
    for (const d of domainsIn(text)) {
      if (!allowedDomains.has(d)) add("domain", `De website ${d} komt niet uit de gevonden gegevens (${where}).`);
    }
    // 4. Clichés and claims.
    for (const b of BANNED) if (lower.includes(b)) add("cliche", `Bevat "${b}", dat klinkt als een standaard verkoopmail of belooft te veel (${where}).`);
    // 5. Tone details that read as machine-written.
    if (text.includes("!")) add("exclamation", `Bevat een uitroepteken (${where}).`);
    if (EMOJI.test(text)) add("emoji", `Bevat een emoji (${where}).`);
    if (text.includes("—") || text.includes(" – ")) add("dash", `Bevat een lang gedachtestreepje (${where}).`);
    if (PLACEHOLDER.test(text)) add("placeholder", `Bevat een invulveld zoals [naam] (${where}).`);
  }

  // 6. je and u not mixed up.
  for (const t of textsOf(draft.je)) if (U_WORDS.test(t)) add("formality_je", "De je-versie gebruikt ook u of uw.");
  for (const t of textsOf(draft.u)) if (JE_WORDS.test(t)) add("formality_u", "De u-versie gebruikt ook je, jij of jullie.");

  // 7. Short enough to be read.
  for (const f of ["je", "u"] as const) {
    const v = draft[f];
    if (words(v.first_message) > LIMITS.first_message) add("long", `Het eerste bericht is langer dan ${LIMITS.first_message} woorden.`);
    if (words(v.follow_up) > LIMITS.follow_up) add("long", `Het opvolgbericht is langer dan ${LIMITS.follow_up} woorden.`);
    if (words(v.call_script) > LIMITS.call_script) add("long", `Het belscript is langer dan ${LIMITS.call_script} woorden.`);
    if (words(v.subject) > LIMITS.subject) add("long", `De onderwerpregel is langer dan ${LIMITS.subject} woorden.`);
  }
  if (words(draft.explanation) > LIMITS.explanation) add("long", `De uitleg is langer dan ${LIMITS.explanation} woorden.`);

  return issues;
}

// Small mechanical fixes that never change meaning, applied after the AI has had its chance.
export function tidy(text: string) {
  return text
    .replace(/\s+[—–]\s+/g, ", ")
    .replace(/—/g, ", ")
    .replace(/!+/g, ".")
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
