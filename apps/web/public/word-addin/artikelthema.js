// Shared by the library, the companion and the Office panes. Only an explicit
// article lookup uses the local catalogue. Content questions keep their own path.
globalThis.KlarwerkArtikelThema = (() => {
  const starts = [
    /^(?:hast du|haben (?:wir|sie)|habt ihr|gibt es|wo finde ich|ich suche|kannst du(?: mir)?|können sie(?: mir)?|zeig(?:e)?(?: mir)?|zeigen sie mir|liste(?: mir)?|suche(?: nach)?|finde|welche[nr]?)\s+/iu,
    /^(?:do (?:you|we) have|are there|where can i find|(?:can|could) you (?:find|list|show)(?: me)?|show(?: me)?|list|find|which|what)\s+/iu,
    /^(?:heb (?:je|jij)|heeft u|hebben (?:we|wij|jullie)|zijn er|waar vind ik|ik zoek|(?:kan|kun) (?:je|jij)(?: me| mij)?|laat(?: me| mij)?|toon(?: me| mij)?|zoek|welke)\s+/iu,
  ];
  const determiner =
    /^(?:(?:alle|auch|die|einen?|passende[nr]?|irgendwelche|any|all|the|some|an?|de|een|ook|enkele)\s+)+/iu;
  const nounFirst =
    /^(?:handbuchartikel|handbook articles?|handboekartikelen|artikel(?:en|s)?|articles?|entries|beiträge|beitraege)\b/iu;
  const connector =
    /^(?:bezüglich|bezueglich|über|ueber|zu(?:m|r)?(?: thema)?|für|fuer|behandeln|erwähnen|erwaehnen|beschreiben|on|about|regarding|related to|(?:that )?(?:cover|mention|discuss|describe)|covering|concerning|gaan over|over|omtrent|betreffende|rond|met betrekking tot)\s+/iu;
  const subjectFirst =
    /^([\p{L}\p{N}][\p{L}\p{N} .&+-]*?)[\s-]+(?:articles?|artikel(?:en|s)?|entries|beiträge|beitraege)$/iu;
  return function artikelThema(question) {
    let text = question
      .trim()
      .replace(/[?!.]+$/u, "")
      .replace(
        /^(?:bitte|please|graag)[,\s]+|[,\s]+(?:bitte|please|alsjeblieft|alstublieft)$/giu,
        "",
      )
      .trim();
    const opening = starts.find((prefix) => prefix.test(text));
    if (opening)
      text = text
        .replace(opening, "")
        .replace(determiner, "")
        .replace(/\s+(?:zeigen|auflisten|laten zien|tonen)$/iu, "")
        .trim();
    const first = nounFirst.exec(text);
    if (first) {
      const rest = text
        .slice(first[0].length)
        .trim()
        .replace(
          /^(?:gibt es|haben wir|do (?:we|you) have|are (?:there|available)|zijn er|hebben (?:we|jullie))\b\s*/iu,
          "",
        );
      if (!rest) return "";
      if (connector.test(rest)) return rest.replace(connector, "").trim();
      if (/^[:–]\s*\S/u.test(rest)) return rest.slice(1).trim();
      return null;
    }
    const subject = subjectFirst.exec(text)?.[1]?.trim();
    if (!subject) return null;
    // An unprompted noun phrase is useful shorthand. Ordinary statements and
    // questions ending in "the article" must still go to the answer service.
    if (
      /\b(?:is|are|does|says?|said|mentions?|mentioned|this|that|sagt|steht|diesem|zegt|staat|dit)\b/iu.test(
        subject,
      )
    )
      return null;
    if (
      !opening &&
      (subject.split(/\s+/u).length > 3 ||
        /^(?:ich|wir|er|sie|was|wie|warum|wer|ist|welche|what|how|why|who|do|i|we|you|wat|hoe|wie|ik|wij|u|leg|erklär(?:e)?|summari[sz]e|explain)\b/iu.test(
          subject,
        ))
    )
      return null;
    return subject;
  };
})();
