// Suggest a personal callback from one Word selection. These helpers neither persist text nor
// create tasks. A due day is a local calendar date; it has no time or UTC offset.
globalThis.KlaraRueckrufErkennung = (() => {
  const weekdays = [
    ["sunday", "sonntag", "zondag"],
    ["monday", "montag", "maandag"],
    ["tuesday", "dienstag", "dinsdag"],
    ["wednesday", "mittwoch", "woensdag"],
    ["thursday", "donnerstag", "donderdag"],
    ["friday", "freitag", "vrijdag"],
    ["saturday", "samstag", "sonnabend", "zaterdag"],
  ];
  const relative = new Map([
    ["heute", 0],
    ["today", 0],
    ["vandaag", 0],
    ["morgen", 1],
    ["tomorrow", 1],
    ["übermorgen", 2],
    ["uebermorgen", 2],
    ["day after tomorrow", 2],
    ["overmorgen", 2],
  ]);
  const namedDay = new RegExp(
    `(^|[^\\p{L}\\p{N}])(${[...relative.keys(), ...weekdays.flat()].join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  const dayMark = "\u241e";
  const dayPrefix = new RegExp(
    `\\b(?:(?:am|für|on|for|op|voor|aanstaande|komende|kommenden|diesen|this|next|volgende|nächsten|last|letzten|vorigen|afgelopen|sinds|seit|since)\\s+)+(?=${dayMark})`,
    "giu",
  );
  function isoDay(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0"))
      .join("-");
  }
  function explicitDay(year, month, day) {
    const value = new Date(Number(year), Number(month) - 1, Number(day), 12);
    return value.getFullYear() === Number(year) &&
      value.getMonth() + 1 === Number(month) &&
      value.getDate() === Number(day)
      ? isoDay(value)
      : null;
  }

  function days(text, lang, now) {
    const found = [];
    let rest = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/gu, (_, year, month, day) => {
      found.push(explicitDay(year, month, day));
      return dayMark;
    });
    rest = rest.replace(/\b(\d{1,2})([./-])(\d{1,2})\2(\d{4})\b/gu, (_, day, sep, month, year) => {
      // 04/05/2027 may mean either April 5 or May 4 in English. Ask in that case.
      if (lang.startsWith("en") && sep !== "." && Number(day) <= 12) {
        found.push(Number(month) > 12 ? explicitDay(year, day, month) : null);
      } else {
        found.push(explicitDay(year, month, day));
      }
      return dayMark;
    });
    rest = rest.replace(namedDay, (_, prefix, word) => {
      const key = word.toLowerCase();
      const weekday = weekdays.findIndex((names) => names.includes(key));
      const distance = relative.get(key) ?? (weekday - now.getDay() + 7) % 7;
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + distance, 12);
      // A bare weekday matching today could mean today or a week from today.
      found.push(weekday === now.getDay() ? null : isoDay(date));
      return prefix + dayMark;
    });
    const unspecified =
      /\b(?:next|nächsten|volgende|last|vorige[nmr]?|letzte[nmr]?|afgelopen|seit|sinds|since|every|each|jeden|elke|next week|nächste woche|volgende week)\b/iu.test(
        text,
      ) || /\b(?:am|heute|guten|goede|deze|van)\s+morgen\b/iu.test(text);
    const unique = new Set(found);
    const onlyDay = found[0];
    const day =
      !unspecified && unique.size === 1 && onlyDay && onlyDay >= isoDay(now) ? onlyDay : null;
    const betweenDays = new RegExp(
      `${dayMark}\\s+(?:oder|or|of|und|and|en)\\s+(?=${dayMark})`,
      "giu",
    );
    const clean = rest
      .replace(dayPrefix, "")
      .replace(betweenDays, "")
      .replaceAll(dayMark, " ")
      .replace(/\s+/gu, " ")
      .trim();
    return { day, clean };
  }

  // Capture the other person from the grammatical role, independently of the pane language.
  // An incoming call ("Tom will call me") never matches the outgoing action.
  const patterns = [
    /^(?:ruf(?:e)?|rufen sie)(?: bitte)?\s+(.+?)\s+(?:an|zurück)$/iu,
    /^(?:(?:ich (?:muss|soll|werde|möchte)|kannst du|können sie)\s+)?(.+?)\s+(?:zurückrufen|anrufen)$/iu,
    /^(.+?)\s+(?:wartet auf|erwartet|bittet um)\s+(?:meinen|unseren|einen)\s+(?:rückruf|anruf)(?: von mir)?$/iu,
    /^rückruf bei (.+?)$/iu,
    /^(.+?)\s+rechnet mit (?:meinem|einem) (?:rückruf|anruf)$/iu,
    /^(.+?)\s+möchte(?: von mir)? (?:zurückgerufen|angerufen) werden$/iu,
    /^(?:(?:can you|could you|i (?:need to|should|must|will)|i['’]ll)\s+)?(?:call|phone|ring) (?:back )?(.+?)(?:\s+back)?$/iu,
    /^(.+?)\s+(?:asked|wants) me to (?:call|phone|ring) (?:him|her|them) back$/iu,
    /^give\s+(.+?)\s+a (?:call|ring)(?: back)?$/iu,
    /^(?:return|i (?:need to|should|must|will) return)\s+(.+?)['’]s call$/iu,
    /^i owe\s+(.+?)\s+a (?:call|callback|call back)$/iu,
    /^(.+?)\s+(?:is waiting for|(?:is )?expect(?:s|ing)|is counting on)\s+(?:my call|a call(?:back| back)? from me|me to call(?: back)?)$/iu,
    /^(.+?)\s+(?:asked for|requested|wants)\s+a (?:call(?:back| back)?|return call)(?: from me)?$/iu,
    /^(?:bel|belt u)(?: alsjeblieft| alstublieft| graag)?\s+(.+?)(?:\s+(?:terug|op))?$/iu,
    /^(?:kun je|kan je|kunt u|wil je|ik (?:moet|zal|wil))\s+(.+?)\s+(?:terugbellen|opbellen|bellen)$/iu,
    /^(.+?)\s+terugbellen$/iu,
    /^(.+?)\s+(?:wacht op|verwacht)\s+(?:mijn (?:telefoontje|belletje|oproep)|een (?:telefoontje|belletje) van mij)$/iu,
    /^(.+?)\s+(?:verwacht|wil|vraagt) dat ik (?:hem|haar) (?:terugbel|bel)$/iu,
  ];

  const uncertainName =
    /^(?:mich|ihn|sie|ihm|ihr|ihnen|jemanden|mir|me|you|her|him|them|someone|mij|mezelf|hem|haar|iemand|ons|us)$/iu;
  function personName(value) {
    const parts = value.split(/\s+/u);
    if (parts.length > 6 || uncertainName.test(value)) return null;
    const nameWord = /^\p{Lu}[\p{L}\p{M}'’-]*$/u;
    const particle = /^(?:de|den|der|van|von|zu|ten|ter|la|le|du|del|da|di)$/u;
    if (
      parts.every((part) => nameWord.test(part) || particle.test(part)) &&
      nameWord.test(parts.at(-1))
    )
      return value;
    return null;
  }
  function normal(text) {
    return typeof text === "string" ? text.normalize("NFC").replace(/\s+/gu, " ").trim() : "";
  }
  function erkennen(text, sprache = "de", jetzt = new Date()) {
    const selection = normal(text);
    if (!selection || selection.length > 500) return null;
    if (
      /(?:\b(?:nicht|nie|kein\p{L}*|niemals|not|never|no|cannot|niet|geen|nooit|wenn|falls|unless|if|als|indien)\b|n['’]t\b)/iu.test(
        selection,
      )
    )
      return null;
    const { day, clean } = days(selection, sprache, jetzt);
    const sentence = clean
      .replace(/^[\s,]*(?:(?:bitte|please|graag|alsjeblieft|alstublieft)[,\s]+)?/iu, "")
      .replace(/[,.!?\s]+$/u, "")
      .replace(/(?:[,\s]+(?:bitte|please|graag|alsjeblieft|alstublieft))$/iu, "")
      .trim();
    for (const pattern of patterns) {
      const candidate = pattern.exec(sentence)?.[1];
      if (!candidate) continue;
      if (/\b(?:and|und|en|or|oder|of|you|will|should|muss|soll|zal)\b|[,.!?;:]/iu.test(candidate))
        return null;
      const person = personName(candidate);
      // A regular document selection can contain verbs such as "call off". Do not offer
      // an appointment for an arbitrary clause; a personal pronoun can be filled explicitly.
      if (!person && !uncertainName.test(candidate) && !/^\p{Ll}[\p{L}'’-]*$/u.test(candidate))
        return null;
      return { person, tag: day };
    }
    return null;
  }
  function tagErkennen(text, sprache = "de", jetzt = new Date()) {
    const { day, clean } = days(normal(text), sprache, jetzt);
    return /^[.,!?\s]*$/u.test(clean) ? day : null;
  }
  return { erkennen, tagErkennen };
})();
