import type { FastifyError, FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
// JOB 2671 D2: die erprobte Zip-Bibliothek statt eines eigenen Formatlesers (Begruendung bei
// `pruefeDocxZip`). `jszip` lag bisher nur transitiv unter `mammoth` im Baum — dieser Durchgang
// macht die Abhaengigkeit ausdruecklich (`package.json`), denn eine Bibliothek, gegen die
// Sicherheitscode steht, darf nicht davon abhaengen, dass ein anderes Paket sie mitbringt.
import JSZip from "jszip";
// JOB 2613 D3: DER DOM-FREIE DOCX-KERN, serverseitig genutzt. Der Pfad zeigt bewusst in
// `apps/web/src/lib` und nicht auf eine Kopie: `docx.ts` ist ausdrücklich DOM-frei gebaut
// (`docx.ts:1-4`), und `mammoth` löst NUR von dort aus auf (`apps/web/package.json:23`; im
// Wurzelpaket fehlt es — gemessen in JOB 2613 D3). Eine Kopie hier wäre ein zweiter
// Extraktionsweg und damit genau der Ablösefall, den Weg B vermeidet.
import {
  MAX_INLINE_BODY_HTML_BYTES,
  extractDocxRich,
  extractDocxText,
  isDocxDocumentLike,
} from "../../../../apps/web/src/lib/docx";
// JOB 3956 (Q9): der Meldungskatalog und die EINE Lesestelle des Sprachkopfes — derselbe Zugang,
// den `services/app/src/http.ts:2` schon nimmt (der RBAC-Wächter ist seit R-1349 entfernt).
// Kein zweiter Katalog und keine eigene Sprachermittlung in diesem Modul.
import { meldung, sprache } from "../../../auth";
import { CaptureError } from "../../../capture";
import {
  type CaptureService,
  type Draft,
  type DraftPayload,
  validateDraftPayloadShape,
} from "../../../capture";
import {
  DEFAULT_UPLOAD_LIMITS,
  type DokumentaktenService,
  type KoService,
  type UploadLimitsRepo,
  alsMenge,
  alsSchreibpatch,
  createOperationFingerprint,
  gelieferteDokumentId,
  inSchutzdatenQuarantaene,
  isValidConfidentiality,
} from "../../../knowledge-object";
import type { ObjectStore } from "../../../object-store";
// JOB 2703 D2: DIE EINE Kuerzungsregel fuer die Kernaussage — dieselbe Funktion wie im
// Confluence-Mapper (services/confluence/src/mapper.ts). Der Server kuerzt; der Client nicht mehr.
import { kernaussageAusKlartext, mitKanonischerAussage, sanitizeHtml } from "../../../structure";
import type { ValidationService } from "../../../validation";
import type { AiCheckWorker } from "../ai-check-worker";
import type { ChatEntwurfAusgabe } from "../chat-entwurf-ausgabe";
import { type SemanticPrefilter, indexKoForDuplicatePrefilter } from "../duplicate-detection";
import { type Guards, type SessionUser, sendError } from "../http";
// JOB 3400: die serverseitige Bildableitung des Add-in-Imports (sharp). Sie liegt in `services/app`
// und nicht in `apps/web/src/lib/docx.ts`, weil sie ein Serverpaket braucht — `docx.ts` ist
// ausdrücklich DOM- UND paketfrei gehalten, damit der Browser denselben Kern nutzen kann.
import { bildVerkleinerung, bildausfaelleVermerken } from "../import/bildverkleinerung";
import type { AssignmentNotifier } from "../notify";
import { autorenrechtAmEntwurf, entwurfSichtbarFuer } from "../sichtbarkeit";
import { type Quellsperre, sendeQuellsperre } from "../technische-daten-quellen";
import {
  VORLAGE_SPACE_KONFLIKT_TEXT,
  type VorlagenEinreichungPort,
  VorlagenSpaceFehler,
} from "../vorlagen";
import { WordSelectionError, createWordSelectionDraft } from "../word-selection-draft";

// AUFTRAG-mega19 Block B: EXPORTIERT, damit die Composition-Root den Entwurfs-Zugang der
// Dokumentübernahme (ko-routes, `DraftPromotionSource`) aus DERSELBEN Regel bildet. Zwei
// Auffassungen davon, wer einen Entwurf sehen darf, wären eine zu viel.
//
// AUFNAHME gesamt-entwurf-einreichen · Entscheidung Pedi `debbb8e8` („Beides", Standardfall): ein
// Entwurf ist PRIVAT — er liegt am Server und ist NUR für seine Autorin sichtbar, auf allen ihren
// Geräten. Bis Lauf :3 sahen Administratoren jeden lebenden Entwurf samt Inhalt (Ben Runde 1, B1).
// Die Rolle öffnet deshalb keinen fremden Entwurf mehr. Das bewusste Freigeben in einen gemeinsamen
// Pool (R-2099, FR-CAP-06) ist ein eigener Auftrag und würde HIER eine zweite, ausdrückliche
// Bedingung ergänzen — keine Rollenausnahme. (tests/entwurf-einreichen/entwurf-ist-privat.test.ts)
//
// DIE EINZIGE AUSNAHME IST KEIN FREMDER ENTWURF: Altbestand OHNE `originalAuthor` (vor WP-RETEST7
// angelegt, `tests/app/ko-author-paths.test.ts`) gehört niemandem. Er ist niemandes privater
// Entwurf, und ohne diese Zeile käme ihn keiner mehr fortsetzen, einreichen oder löschen. Nur die
// Verwaltung erreicht ihn — wie bisher.
//
// Lauf :3 Runde 3 (Ben B1-R): die Regel selbst steht in `sichtbarkeit.ts` (`entwurfSichtbarFuer`),
// weil der Anhang-Leseweg (`GET /api/objects/:id/raw`) dieselbe braucht. Diese Funktion bleibt der
// Name, unter dem die Entwurfsrouten und die Composition-Root sie rufen.
//
// AUFNAHME entwurf-in-gemeinsamen-pool-geben (R-2099, FR-CAP-06): die oben angekündigte zweite,
// ausdrückliche Bedingung steht jetzt IN `entwurfSichtbarFuer` — ein Entwurf, den sein Autor bewusst
// in den gemeinsamen Pool gegeben hat, ist für jeden Schreibberechtigten sichtbar und fortsetzbar
// (Liste, Einzelabruf, Speichern, nächster Schritt, Anhänge). Ohne diese Handlung bleibt alles wie
// oben beschrieben.
export function canSeeDraft(user: SessionUser, draft: Draft): boolean {
  return entwurfSichtbarFuer(user, draft);
}

// Pool-Auftrag (Pedi, entscheidung:297afc57): Sehen und Fortsetzen ist nicht Verfügen. EINREICHEN
// (Promote und Dokumentübernahme), LÖSCHEN, der PAPIERKORB und das TEILEN selbst bleiben beim Autor
// — auch bei einem Pool-Entwurf. Für einen privaten Entwurf ist das dieselbe Menge wie
// `canSeeDraft`; der Unterschied entsteht erst durch den Pool.
export function canManageDraft(user: SessionUser, draft: Draft): boolean {
  return autorenrechtAmEntwurf(user, draft);
}

// ================================================================================================
// JOB 2703 D2 — EINE KUERZUNGSREGEL FUER BEIDE WEGE (BEN zu 2703 D1: „Confluence-Mapper und
// Word-Serverroute muessen dieselbe kanonische Kuerzungsfunktion aufrufen; bestehende
// Client-Kuerzungen sind zu entfernen oder ausdruecklich stillzulegen").
// ================================================================================================
// Bis hierher schnitt der Client die Aussage (`captureFrontDoor.ts` slice 500, `captureFromFile.ts`
// compactText 500, mitten im Wort), der Word-Serverweg (`/api/drafts/from-docx`) schnitt gar nicht,
// und der Confluence-Mapper schnitt seit 2703 D1 an der Satzgrenze — drei Fassungen derselben
// Regel. Jetzt gilt an JEDEM Serverweg, der eine Aussage annimmt, dieselbe Funktion:
//   · eine mitgelieferte Aussage wird kanonisch gekuerzt (bis KERNAUSSAGE_MAX, Satzgrenze, nie im
//     Wort — fuer kurze Aussagen ein Durchlauf ohne Aenderung);
//   · fehlt sie, entsteht sie aus dem ersten Block des Bodys (wie im Mapper), sonst aus dem Titel.
// Die Client-Kuerzungen sind stillgelegt (sie liefern die Rohaussage); der Word-Docx-Weg ruft die
// Funktion direkt (unten). Ein Paritaetstest (tests/capture/job2703-paritaet-beide-wege.test.ts)
// haelt Mapper und Serverroute zeichengenau gleich.

/**
 * JOB 3668 — LIEGT DIESER ENTWURF IM PAPIERKORB?
 *
 * DASSELBE PRÄDIKAT WIE IN DER ABLAGE: das VORHANDENSEIN des Schlüssels, nicht sein Wahrheitswert
 * — zeichengleich `data ? 'deletedAt'` in PostgreSQL (`capture/src/repo-pg.ts`) und
 * `"deletedAt" in draft` im Speicher (`capture/src/repo.ts`). Eine dritte Auslegung wäre genau der
 * Unterschied, an dem eine Ablage stillschweigend etwas anderes meldet als die andere.
 *
 * DER `in`-OPERATOR UND NICHT `draft.deletedAt !== undefined`, obwohl `Draft` das Feld seit diesem
 * Auftrag führt: In PostgreSQL entscheidet `data ? 'deletedAt'` über das Vorhandensein des
 * Schlüssels. Ein Dokument mit `"deletedAt": null` läge dort im Papierkorb und hier nicht — ein
 * stiller Unterschied zwischen zwei Ablagen ist genau die Sorte Fehler, die Tests grün und den
 * Betrieb falsch macht.
 */
function imPapierkorb(draft: Draft): boolean {
  return "deletedAt" in draft;
}

/**
 * JOB 3668 — HIER WIRD DER PAPIERKORB AUS DER LISTE GENOMMEN, und zwar genau hier.
 *
 * `DraftRepo.list`/`listByAuthor` liefern seit dem Entwurfs-Papierkorb AUCH die gelöschten
 * Entwürfe, und das ist Absicht: über diese Listen zählt die Referenzprüfung
 * (`build-app.ts:756`, `:2339`), ob ein gesichertes Original noch gebraucht wird — der Anker eines
 * getrashten Entwurfs muss mitzählen, sonst käme er nach dem Wiederherstellen ohne sein Original
 * zurück. Die ausgeschriebene Abwägung steht am Vertrag in `capture/src/repo.ts`.
 *
 * Wer aber einem MENSCHEN eine Liste zeigt, trimmt selbst — und das ist diese Funktion, dieselbe,
 * die schon entscheidet, wer welchen Entwurf sieht. Eine zweite Stelle dafür gibt es nicht: jeder
 * EINZEL-Zugriff läuft über `findById`, und das gibt einen getrashten Entwurf gar nicht heraus.
 */
function visibleDraftsFor(user: SessionUser, drafts: Draft[]): Draft[] {
  return drafts.filter((draft) => !imPapierkorb(draft) && canSeeDraft(user, draft));
}

/**
 * JOB 3956 (Q9) — DIE SÄTZE KOMMEN AUS DEM KATALOG, DER DRAHT BLEIBT UNANGETASTET.
 *
 * `error` und Status stehen buchstäblich, wie sie standen (`NOT_FOUND`/404, `FORBIDDEN`/403) — eine
 * Codeänderung wäre eine Vertragsänderung nach aussen und braucht eine eigene Erhebung der
 * Verbraucher. Nur `message` wechselt die Quelle.
 *
 * aufnahme:20260922:gesamt-leserechte: genau diese Vertragsänderung ist seither erfolgt, und nur
 * für den NICHT SICHTBAREN Entwurf (403 `DRAFT_NOT_VISIBLE` → 404 `DRAFT_NOT_FOUND`, Begründung an
 * der Stelle unten). Erhoben: die Weboberfläche reicht den Serversatz durch (`ladeFehlerMeldung`)
 * und kennt für Entwürfe keinen eigenen 403-Zweig; das Word-Panel wertet 403 nur am Anlegen aus,
 * nicht am Laden. Das 403 `PERMISSION_DENIED` für einen SICHTBAREN fremden Pool-Entwurf bleibt.
 *
 * `request` KOMMT ALS PARAMETER HEREIN und wird nicht aus `reply` gezogen (`reply.request` gäbe es):
 * Fastify füllt `reply.request` zwar, aber der Weg über den ausdrücklichen Parameter macht an JEDER
 * der fünf Aufrufstellen sichtbar, dass diese Funktion den Sprachkopf der ANFRAGE liest. Ein
 * verstecktes Feld auf dem Antwortobjekt wäre dieselbe Auskunft ohne diese Sichtbarkeit.
 * `sprache` ist die EINE Lesestelle des Kopfes (`services/auth/src/routes.ts`) — keine zweite
 * Sprachermittlung in `services/app`.
 */
async function requireVisibleDraft(
  capture: CaptureService,
  id: string,
  user: SessionUser,
  reply: FastifyReply,
  request: FastifyRequest,
  opts: { nurAutor?: boolean } = {},
): Promise<Draft | undefined> {
  const draft = await capture.getDraft(id);
  // aufnahme:20260922:gesamt-leserechte (R-0239, Entscheidung J24 vom 13.08.2026: „Maskiert,
  // Prueferrolle getrennt, aktive Benachrichtigung, 404"): ein Entwurf, den dieser Mensch nicht
  // sehen darf, gibt es für ihn nicht. Bis hierher antwortete dieser Zweig 403 FORBIDDEN mit eigenem
  // Satz („gibt es, du darfst nicht") — genau die Existenzauskunft, die die Entscheidung ausschliesst
  // („403 verraet, dass der Entwurf existiert"). Jetzt Status, Code und Satz zeichengleich wie für
  // eine unbekannte Kennung; dieselbe Richtung wie der Papierkorb unten und die Wissensobjekte
  // (`ko-routes.ts`, mega80). Der Preis steht in der Entscheidung selbst: gegenüber einem
  // Berechtigten, der sich in der Kennung irrt, ist „nicht gefunden" die ehrliche Antwort; wer einen
  // fremden PRIVATEN Entwurf aufruft, erfährt nicht mehr, dass es ihn gibt.
  if (!draft || !canSeeDraft(user, draft)) {
    reply
      .code(404)
      .send({ error: "NOT_FOUND", message: meldung("DRAFT_NOT_FOUND", sprache(request)) });
    return undefined;
  }
  // Pool-Auftrag (297afc57): wer einen fremden Pool-Entwurf SIEHT, darf ihn noch nicht einreichen
  // oder löschen. Der Satz ist der vorhandene Rechtesatz (`PERMISSION_DENIED`), nicht
  // `DRAFT_NOT_VISIBLE` — der Entwurf IST für ihn verfügbar, es fehlt das Recht an dieser Handlung.
  if (opts.nurAutor && !canManageDraft(user, draft)) {
    reply
      .code(403)
      .send({ error: "FORBIDDEN", message: meldung("PERMISSION_DENIED", sprache(request)) });
    return undefined;
  }
  return draft;
}

/**
 * JOB 3668 — DASSELBE TOR, NUR AUF DEM PAPIERKORB.
 *
 * Es ist bewusst eine eigene Funktion und kein Zweig in `requireVisibleDraft`: Die beiden lesen
 * aus zwei verschiedenen Sichten (`getDraft` gibt einen getrashten Entwurf ausdrücklich NICHT
 * heraus). Das PRÄDIKAT ist dasselbe und kein zweites — `canSeeDraft`, derselbe Aufruf.
 *
 * DIE ANTWORT: 404 AUCH DANN, wenn der Entwurf existiert und nur jemand anderem gehört.
 * (aufnahme:20260922:gesamt-leserechte: `requireVisibleDraft` unterschied hier früher 404 von 403
 * für einen LEBENDEN fremden Entwurf; seit R-0239/J24 antwortet auch er 404 — die Begründung unten
 * gilt für beide.) Ein GELÖSCHTER Entwurf hat kein Gegenüber: Vor diesem Auftrag war seine
 * Kennung nach dem Löschen schlicht
 * nicht mehr auffindbar. Hielte der Papierkorb sie mit 403 am Leben, wäre über ihn erfragbar, dass
 * es einen fremden Entwurf gegeben hat — der Papierkorb hätte eine Auskunft HINZUGEFÜGT, und genau
 * das verbietet §4.5. Es ist dieselbe Richtung, in die mega80 die Wissensobjekte gebracht hat
 * (`ko-routes.ts`: 404 statt 403, damit die blosse Existenz nicht erfragbar ist).
 */
async function requireVisibleTrashedDraft(
  capture: CaptureService,
  id: string,
  user: SessionUser,
  reply: FastifyReply,
): Promise<Draft | undefined> {
  const draft = await capture.findTrashedDraft(id);
  // Pool-Auftrag (297afc57): der Papierkorb gehört dem, der löschen darf — dem Autor. Ein Pool-
  // Entwurf im Papierkorb ist für den Pool nicht vorhanden.
  if (!draft || !canManageDraft(user, draft)) {
    reply.code(404).send({ error: "NOT_FOUND", message: "Entwurf nicht im Papierkorb." });
    return undefined;
  }
  return draft;
}

// WP-D1d (Pedi-Entscheid): expliziter bodyLimit für die Draft-schreibenden Routen (POST/PUT
// /api/drafts). Ceiling = 5 MiB — bewusst KLEIN (kleine Pre-Auth-Parser-Fläche; später erhöhbar),
// aber deutlich über dem 1-MiB-Default, damit ein Dokument-Import mit VIELEN clientseitig komprimierten
// Bildern durchgeht. Über dem Cap: kontrolliertes 413. bens ROT-Fix 3: die vergrößerte Parser-Fläche
// ist zusätzlich durch einen AUTH-Guard VOR dem Body-Parsing abgesichert (onRequest, s.
// requireAuthedBeforeParse) — ein anonymer Request wird mit 401 abgewiesen, BEVOR bis zu 5 MiB Body
// gelesen/geparst werden. 5 MiB ist ohnehin eine kleine Fläche; die Abwägung ist bewusst konservativ.
export const DRAFTS_BODY_LIMIT = 5 * 1024 * 1024; // 5 MiB

// ================================================================================================
// JOB 2613 D3 — DIE GANZE DATEI STATT DES HTML (Station 1 des Pedi-Pfads).
// ================================================================================================
//
// DER BEFUND, der diese Route nötig macht (Pedi hat es selbst geprüft, Panel-Stand 2026-08-28
// 01:41Z): „Wissen erfassen" überträgt KEINE Bilder. Der heutige Panelweg liest `body.getHtml()`
// — HTML OHNE Bildbytes — und holt die Bilder danach EINZELN über `body.inlinePictures` nach
// (`taskpane.html:3601-3619`). Genau dieses Nachholen liefert bei Pedi nichts.
//
// DER WEG: Das Panel holt stattdessen die GANZE `.docx` (`getFileAsync`, ein Zip MIT den Bildern)
// und schickt sie hierher. Diese Route verwandelt sie mit DEMSELBEN Kern, den der Konsolenweg
// nutzt (`extractDocxRich`), in `bodyHtml` — mammoth bettet die Bilder als `data:image` ein.
//
// WARUM DERSELBE KERN, und nicht ein zweiter: `docx.ts` ist ausdrücklich DOM-frei gebaut
// (`apps/web/src/lib/docx.ts:1-4`: „damit dieses Modul auch im Node-/Root-Typecheck und in Tests
// ohne DOM-lib geprüft werden kann"). Ein zweiter Extraktionsweg wäre ein Ablösefall — hier gibt
// es keinen: Konsole und Panel laufen ab jetzt durch dieselbe Funktion.
//
// DIE MODULAUFLÖSUNG IST DER GRUND FÜR DEN IMPORTPFAD, und sie ist gemessen (JOB 2613 D3,
// `machbarkeit.mjs`): `mammoth` steht in `apps/web/package.json`, NICHT im Wurzelpaket.
//     resolve("mammoth") von `apps/web/src/lib/docx.ts` aus  → gefunden
//     resolve("mammoth") von `services/app/src/routes/…` aus → MODULE_NOT_FOUND
// Node löst `import` relativ zur importierenden Datei auf. Deshalb MUSS der Aufruf über `docx.ts`
// laufen; ein `import("mammoth")` hier im Serverpaket schlüge fehl. Wer diesen Import „aufräumt",
// bricht die Bildübernahme.
export const DOCX_DRAFT_BODY_LIMIT = 30 * 1024 * 1024; // 30 MiB

// Die Grenze ist an `/api/objects` angelehnt (`object-routes.ts:59`, ebenfalls 30 MiB) und NICHT
// an `/api/drafts` (5 MiB): Eine `.docx` mit vielen Bildern ist das Original samt Bildbytes und
// sprengt die kleinere Grenze. Der Auth-Guard läuft wie dort VOR dem Body-Parsing.
export const DOCX_DRAFT_TOO_LARGE = "DOCX_DRAFT_TOO_LARGE";

const DOCX_DRAFT_TOO_LARGE_MESSAGE =
  "Das Dokument ist zu gross fuer die Uebernahme. Es wurde kein Entwurf angelegt und keine Bilder wurden uebernommen. Bitte das Dokument verkleinern oder in Teilen uebernehmen.";

// Derselbe enge Zuschnitt wie bei `/api/drafts`: NUR der Cap-Bruch wird übersetzt, jeder andere
// Fehler geht unverändert an Fastify zurück.
function docxDraftTooLargeErrorHandler(
  error: FastifyError,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error.code !== "FST_ERR_CTP_BODY_TOO_LARGE") {
    reply.send(error);
    return;
  }
  reply.code(413).send({
    error: DOCX_DRAFT_TOO_LARGE,
    message: DOCX_DRAFT_TOO_LARGE_MESSAGE,
    draftCreated: false,
    imageTransfer: "not_completed",
  });
}

// ================================================================================================
// AUFNAHME gesamt-bildbudget (R-0013, R-0025, R-0412, M5c-b-R2) — DIE OBERGRENZE DES ENTWURFS, DEN
// DER ADD-IN-WEG SPEICHERT.
// ================================================================================================
//
// JOB 3400 verkleinert jedes Bild EINZELN. Eine Grenze für das GANZE Dokument gab es danach weiter
// nicht: ein Word-Dokument mit vielen Fotos — oder mit einem Bild, das die Ableitung im Original
// lässt (`eingabe-zu-gross`, bis 32 MiB) — legte einen Entwurf an, der größer ist als das, was
// Speichern (`PUT /api/drafts/:id`) und Einreichen (`POST /api/drafts/:id/promote`) annehmen
// (DRAFTS_BODY_LIMIT, 5 MiB). Anlegen ging, Einreichen scheiterte mit 413 — genau R-0025.
//
// KEINE DRITTE ZAHL: es gelten die Grenzen, die die anderen Importwege schon haben.
//   · Umfang: `MAX_INLINE_BODY_HTML_BYTES` (3,5 MB, docx.ts) — Browser-Import und Panel
//     (`WORD_ADDIN_BODY_BUDGET_BYTES`) halten `bodyHtml` unter derselben Kante, abgeleitet vom
//     5-MiB-Deckel mit Rand für Titel, Aussage und JSON-Escaping.
//   · Anzahl: 60 Bilder je Word-Dokument — dieselbe Zahl wie `WORD_ADDIN_MAX_BILDER` im Panel.
//
// GEMESSEN WIRD NACH DER VERKLEINERUNG, an dem `bodyHtml`, das gespeichert würde. Greift eine
// Grenze, entsteht KEIN Entwurf und es wird KEIN Bild weggelassen; die Antwort nennt die Grenze und
// beide Zahlen. Das ist der Unterschied zur „Notbremse" `imageBudgetBytes`, die überzählige Bilder
// still weglässt (BEN 3229 R2: „das Bild ist restlos weg").
//
// NACHARBEIT 2 (BEN): DIE ROHGRÖSSE ALLEIN SICHERT R-0025 NICHT. Gezählt wurde nur das unkodierte
// `bodyHtml`. Über die Leitung geht beim Speichern und Einreichen aber JSON — und JSON verdoppelt
// jeden Backslash und jedes Anführungszeichen (der Sanitizer erhält beide, sanitize.ts:157). Drei
// Millionen Backslashes und ein kleines Bild blieben unter 3,5 MB und brauchten serialisiert über
// 6 MB: Anlegen ging, Speichern und Einreichen rissen den 5-MiB-Deckel. Deshalb gilt zusätzlich
// eine dritte Grenze, gemessen an dem, was wirklich reist: der GESÄUBERTE Stand (so, wie `createDraft`
// ihn speichert) als `JSON.stringify({ draftPayload })` — der Rumpf des Einreichens — plus ein
// benannter Rand für das, was erst danach dazukommt.
export const DOCX_BILDER_MAX_ANZAHL = 60;
export const DOCX_ENTWURF_MAX_BYTES = MAX_INLINE_BODY_HTML_BYTES;
export const DOCX_BILDGRENZE = "DOCX_BILDGRENZE";

/**
 * Rand im Einreich-Rumpf für Felder, die NACH der Übernahme dazukommen: Typ, Bereich, Schlagworte,
 * Bedingungen, Maßnahmen, Quellen und Prüfer aus dem Editor (je durch `DRAFT_LIMITS` gedeckelt)
 * sowie `operationId` und `expectedUpdatedAt` des Einreichens.
 */
export const DOCX_EINREICH_RAND_BYTES = 256 * 1024;

/** Größter serialisierter Einreich-Rumpf, den der Dokument-Weg anlegt — Deckel minus Rand. */
export const DOCX_EINREICH_RUMPF_MAX_BYTES = DRAFTS_BODY_LIMIT - DOCX_EINREICH_RAND_BYTES;

/** Welche Grenze griff — geprüft in dieser Reihenfolge: Anzahl, Umfang, serialisierter Rumpf. */
export type DocxGrenzart = "anzahl" | "umfang" | "rumpf";

export interface DocxBildgrenzeGerissen {
  error: typeof DOCX_BILDGRENZE;
  grenze: DocxGrenzart;
  message: string;
  draftCreated: false;
  imageTransfer: "not_completed";
  imagesTotal: number;
  maxImages: number;
  bodyBytes: number;
  maxBodyBytes: number;
  /** Bytes von `JSON.stringify({ draftPayload })` des gesäuberten Stands. */
  requestBytes: number;
  maxRequestBytes: number;
}

// Wie `docxZuGrossMessage`: der Satz nennt die Grenze, die WIRKLICH galt, und was jetzt zu tun ist.
function docxBildgrenzeMessage(grenze: DocxGrenzart, bilder: number, bytes: number): string {
  if (grenze === "anzahl") {
    return `Das Dokument enthaelt ${bilder} Bilder; uebernommen werden hoechstens ${DOCX_BILDER_MAX_ANZAHL} Bilder je Word-Dokument. Es wurde kein Entwurf angelegt und kein Bild weggelassen. Bitte mit weniger Bildern oder in Teilen erneut senden.`;
  }
  if (grenze === "umfang") {
    return `Das Dokument ist auch nach dem Verkleinern der Bilder zu gross fuer einen Entwurf (${alsMib(bytes)}, erlaubt sind ${alsMib(DOCX_ENTWURF_MAX_BYTES)}). Es wurde kein Entwurf angelegt und kein Bild weggelassen. Bitte mit weniger oder kleineren Bildern oder in Teilen erneut senden.`;
  }
  return `Der Entwurf aus diesem Dokument waere beim Speichern und Einreichen zu gross (${alsMib(bytes)} mit Kodierung, erlaubt sind ${alsMib(DOCX_EINREICH_RUMPF_MAX_BYTES)}). Es wurde kein Entwurf angelegt und kein Bild weggelassen. Bitte mit weniger Text, weniger oder kleineren Bildern oder in Teilen erneut senden.`;
}

/**
 * `null` = alle drei Grenzen gehalten; sonst die Antwort, mit der die Route ablehnt.
 *
 * `gespeichert` ist der Stand, wie `createDraft` ihn ablegen würde — mit GESÄUBERTEM `bodyHtml`.
 * Gemessen wird daran, nicht an der Rohfassung: was der Sanitizer verwirft, reist nie mit.
 */
export function pruefeDocxBildgrenzen(
  bilder: number,
  gespeichert: DraftPayload,
): DocxBildgrenzeGerissen | null {
  const bytes = Buffer.byteLength(gespeichert.bodyHtml ?? "", "utf8");
  const rumpfBytes = Buffer.byteLength(JSON.stringify({ draftPayload: gespeichert }), "utf8");
  let grenze: DocxGrenzart;
  if (bilder > DOCX_BILDER_MAX_ANZAHL) {
    grenze = "anzahl";
  } else if (bytes > DOCX_ENTWURF_MAX_BYTES) {
    grenze = "umfang";
  } else if (rumpfBytes > DOCX_EINREICH_RUMPF_MAX_BYTES) {
    grenze = "rumpf";
  } else {
    return null;
  }
  return {
    error: DOCX_BILDGRENZE,
    grenze,
    message: docxBildgrenzeMessage(grenze, bilder, grenze === "rumpf" ? rumpfBytes : bytes),
    draftCreated: false,
    imageTransfer: "not_completed",
    imagesTotal: bilder,
    maxImages: DOCX_BILDER_MAX_ANZAHL,
    bodyBytes: bytes,
    maxBodyBytes: DOCX_ENTWURF_MAX_BYTES,
    requestBytes: rumpfBytes,
    maxRequestBytes: DOCX_EINREICH_RUMPF_MAX_BYTES,
  };
}

/**
 * N11 (Pedi, Entscheidung 23 vom 05.09.2026): der Übernahme-Standard einer Word-Dokumentübernahme
 * ohne ausdrückliche Einstufung — derselbe Wert wie im Import-Kern (`UEBERNAHME_STANDARD`,
 * services/library-analytics). Gilt für beide Word-Übernahmewege beim Neuanlegen: das ganze
 * Dokument (`POST /api/drafts/from-docx`) und die Markierung (`POST /api/drafts` mit
 * `origin: "word_addin"`, Nacharbeit 11). Manuelle Entwürfe und Altentwürfe bleiben unberührt.
 */
const WORD_UEBERNAHME_STANDARD = "intern" as const;

/** Was das Panel schickt: die `.docx` als Base64 plus die Angaben, die es ohnehin kennt. */
export interface DocxDraftRequest {
  expectedOwner?: string;
  category?: string;
  selection?: { quote: string; statement: string; bodyHtml: string };
  /** Dateiname, für Titel und Formatprüfung. */
  name?: string;
  /** Die `.docx`-Bytes, Base64-kodiert. */
  data: string;
  /** Titelvorschlag des Panels; ohne ihn wird der Dateiname genommen. */
  title?: string;
  /**
   * R-0632: die im Panel mit einem Klick GEWÄHLTE Stufe. Fehlt sie, entsteht der Entwurf wie
   * bisher ohne Stufe — „nicht gewählt" wird nicht als Wahl ausgegeben, und das Einreichen fragt
   * danach (Q3). Ein gesetzter, aber unbekannter Wert wird mit 400 abgewiesen, nie geraten.
   */
  confidentiality?: unknown;
  /** R-0169 (Nacharbeit 5): die im Word-Dokument gespeicherte Dokumentkennung, falls vorhanden. */
  dokumentId?: string;
  operationId?: string;
}

// Der Bildzähler zählt EINZELNE eingebettete Bilder — `data:image/…;base64,` je `<img>`. Er zählt
// nicht `<img>`-Tags: ein `<img src="https://…">` wäre kein übernommenes Bild.
const EINGEBETTETES_BILD = /<img[^>]+src="data:image\/[a-zA-Z0-9.+-]+;base64,/g;

export function zaehleEingebetteteBilder(html: string): number {
  return html.match(EINGEBETTETES_BILD)?.length ?? 0;
}

// ================================================================================================
// JOB 2671 D2 — DIE VORPRUEFUNG DER .docx, MIT EINER ERPROBTEN BIBLIOTHEK STATT EIGENEM PARSER.
// ================================================================================================
//
// D1 hat diese Pruefung gebaut, aber mit einem selbstgeschriebenen Leser des Zip-Zentral-
// verzeichnisses: rueckwaerts nach der EOCD-Signatur suchen, Offsets von Hand addieren, Felder aus
// Rohbytes ziehen. BENs Einwand dagegen ist der Grund fuer diesen Durchgang, und er ist richtig:
// Ein handgeschriebener Formatleser am Rand des Systems ist die schlechteste Stelle fuer eigenen
// Code. Er trifft ungeprueft jede fremde Datei, seine Randfaelle (Zip64, ein Kommentar am Ende,
// mehrteilige Archive, ein Data-Descriptor statt Header-Groessen) sind genau die, die ein
// Angreifer sucht — und keiner davon steht in einem Test, weil man an einen Randfall, den man
// nicht kennt, auch keinen Test schreibt. `jszip` liest dasselbe Format seit Jahren gegen die
// Dateien der Welt.
//
// WAS GEMESSEN WURDE, BEVOR DIESER CODE ENTSTAND (D1 hielt das fuer unmoeglich):
// `JSZip.loadAsync` liest das Zentralverzeichnis und legt je Eintrag ein `CompressedObject` an,
// das `uncompressedSize` und `compressedSize` bereits traegt — OHNE dass ein Eintrag entpackt
// waere. Entpackt wird erst bei `file.async(...)`, und das ruft diese Vorpruefung nie. Sonde:
// ein Archiv mit 200.000 Byte Inhalt kam auf 430 Byte gepackt und meldete danach
// `_data.uncompressedSize = 200000`, `_data.compressedSize = 212` — die Bombe faellt also an
// ihren eigenen Angaben, so wie D1 es wollte, nur ohne D1s Parser.
//
// DIE EINE EINSCHRAENKUNG, EHRLICH BENANNT: `uncompressedSize` steht in `_data` und damit an
// einem Feld ohne oeffentliche Zusage — jszip veroeffentlicht keinen Groessen-Zugang. Das ist der
// wahre Kern von D1s Einwand, und er verschwindet nicht dadurch, dass man ihn nicht erwaehnt.
// Der Unterschied zu D1 ist trotzdem entscheidend: Das FORMAT liest die erprobte Bibliothek, mein
// Code liest nur noch eine Zahl, die sie schon ermittelt hat. Faellt das Feld bei einem Upgrade
// weg, greift `groesseVon` fail-closed (siehe dort) — die Pruefung wird dann streng, nicht blind.
export const DOCX_ENTPACKT_MAX_BYTES = 200 * 1024 * 1024;
export const DOCX_MAX_ENTPACKVERHAELTNIS = 100;
export const DOCX_UMWANDLUNG_TIMEOUT_MS = 30_000;
export const DOCX_UNLESBAR_MESSAGE = "Die Datei ist kein lesbares Word-Dokument (.docx).";
export const DOCX_BUSY_MESSAGE = "Die Umwandlung dauert zu lange — bitte spaeter erneut.";

/**
 * JOB 2671 — DIE ABLEHNUNG NENNT DIE ZAHL, an der sie sich entschieden hat.
 *
 * „Zu gross" ohne Mass laesst den Menschen raten, ob er ein Bild entfernen muss oder das halbe
 * Dokument. Die genannte Groesse ist KEINE Innensicht des Servers: sie steht in der Datei, die der
 * Nutzer selbst geschickt hat. Die Grenze mitzunennen ist derselbe Gedanke wie bei
 * `DRAFT_BODY_TOO_LARGE_MESSAGE` — sagen, was gilt, statt nur abzulehnen.
 */
function alsMib(bytes: number): string {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MiB`;
}

// JOB 2671 D3: Die Meldung nennt die Grenze, die WIRKLICH galt. Fest verdrahtet stuende in einem
// Lauf mit injizierter Testgrenze „erlaubt sind 200 MiB", waehrend bei 256 KiB abgebrochen wurde —
// eine Meldung, die den Leser in die Irre fuehrt, und sei es nur im Testprotokoll.
function docxZuGrossMessage(entpackt: number, grenze: number): string {
  return `Die Datei ist entpackt zu gross fuer die Uebernahme (${alsMib(entpackt)}, erlaubt sind ${alsMib(grenze)}). Es wurde kein Entwurf angelegt und keine Bilder wurden uebernommen.`;
}

// Der Verhaeltnisfall bleibt unter der Summengrenze und braucht deshalb seinen EIGENEN Satz: die
// Summenmeldung („erlaubt sind 200 MiB") waere hier schlicht falsch — sie nennt eine Grenze, die
// gar nicht gerissen wurde, und der Mensch verkleinert dann vergeblich.
function docxVerhaeltnisMessage(entpackt: number, gepackt: number, faktor: number): string {
  return `Die Datei ist entpackt zu gross fuer die Uebernahme: ${alsMib(entpackt)} aus ${alsMib(gepackt)} gepackt — mehr als das ${faktor}-fache. Es wurde kein Entwurf angelegt und keine Bilder wurden uebernommen.`;
}

export type DocxZipBefund =
  | { ok: true; entpackt: number; gepackt: number; eintraege: number }
  | {
      ok: false;
      status: 413 | 415;
      error: "PAYLOAD_TOO_LARGE" | "UNSUPPORTED_MEDIA_TYPE";
      message: string;
      /**
       * JOB 2671 D3 — WIE VIELE BYTES TATSAECHLICH DURCH DEN DEKOMPRIMIERER GELAUFEN SIND, bevor
       * abgebrochen wurde. Das ist keine Statistik, sondern die pruefbare Haelfte der Zusage
       * „ohne den Datenstrom unbeschraenkt zu materialisieren": Ohne diese Zahl kann ein Test nur
       * belegen, DASS abgewiesen wurde, nicht dass es rechtzeitig geschah. `0` heisst, dass gar
       * nichts entpackt wurde — der Fall, in dem schon die deklarierten Angaben ausreichten.
       */
      gemessen: number;
    };

/**
 * JOB 2671 D3 — DIE GRENZEN ALS PARAMETER, damit der adversariale Fall pruefbar wird.
 *
 * BEN verlangt ausdruecklich eine „niedrige injizierte Testgrenze". Der Grund ist praktisch: Um
 * eine echte Expansion ueber 200 MiB zu belegen, muesste ein Test 200 MiB durch den
 * Dekomprimierer schicken — das dauert und belastet den Rechner, gegen den dieses Projekt schon
 * zweimal verloren hat. Mit einer Grenze von 256 KiB ist derselbe Beweis in Millisekunden zu
 * fuehren.
 *
 * KEINE ZWEITE CODEBAHN: Es ist ein vorbelegter Parameter, kein Schalter. Der Betrieb laeuft
 * durch dieselbe Funktion mit denselben Zeilen, nur mit der Vorgabe.
 */
export interface DocxGrenzen {
  entpacktMax: number;
  verhaeltnisMax: number;
}

export const DOCX_GRENZEN_VORGABE: DocxGrenzen = {
  entpacktMax: DOCX_ENTPACKT_MAX_BYTES,
  verhaeltnisMax: DOCX_MAX_ENTPACKVERHAELTNIS,
};

/**
 * JOB 2671 D2 — die entpackte Groesse EINES Eintrags, fail-closed.
 *
 * `_data` ist jszip-intern (siehe Block oben). Deshalb wird hier nicht darauf vertraut, dass es da
 * ist: Fehlt die Zahl bei einem Eintrag, der kein Verzeichnis ist, liefert diese Funktion
 * `undefined` — und der Aufrufer LEHNT AB, statt die Datei ungeprueft durchzulassen. Eine
 * Vorpruefung, die bei fehlender Messung stillschweigend „passt schon" sagt, waere schlimmer als
 * keine: sie stuende im Code, im Test und im Bericht, und wuerde im Ernstfall nichts halten.
 */
function groesseVon(eintrag: unknown): number | undefined {
  const daten = (eintrag as { _data?: { uncompressedSize?: unknown } })._data;
  const roh = daten?.uncompressedSize;
  return typeof roh === "number" && Number.isFinite(roh) && roh >= 0 ? roh : undefined;
}

// ================================================================================================
// JOB 2671 D3 — DEN ANGABEN DER DATEI NICHT GLAUBEN.
// ================================================================================================
//
// DER BEFUND, der diesen Durchgang ausgeloest hat (BEN zu D2, PRODUKT ROT): Die Vorpruefung las
// die unkomprimierten Groessen aus dem Zentralverzeichnis — also aus DER DATEI, die sie pruefen
// soll. Wer eine Bombe baut, schreibt dort hin, was er will. Der Schutz fragte den Angreifer, ob
// der Angriff gefaehrlich sei.
//
// GEMESSEN, nicht argumentiert (D3-Sonden, in der Rueckgabe mit Ausgabe belegt):
//
//   Ein gueltiges Archiv mit 4 MiB Inhalt, dessen Groessenfelder auf 1.000 gefaelscht sind:
//     `loadAsync` nimmt es an; `_data.uncompressedSize` meldet 1000;
//     die D2-Pruefung haette 2.000 Byte summiert und die Datei durchgelassen.
//     Tatsaechlich entpackt: 4.194.304 Byte.
//
// WARUM JSZips EIGENE PRUEFUNG NICHT GENUEGT: jszip erkennt die Faelschung und wirft
// `uncompressed data size mismatch` — aber ERST NACH 4.194.304 Byte in 256 Chunks. Bis dahin ist
// alles durch den Dekomprimierer gelaufen. Fuer den Angreifer ist das kein Hindernis, sondern der
// Erfolg: Er wollte Rechenzeit binden, nicht ein gueltiges Ergebnis. Die Datei wird am Ende
// abgelehnt, der Aufwand ist trotzdem bezahlt.
//
// ============================ DIE STELLE, AN DER ABGEBROCHEN WIRD ==============================
//
// `strom.destroy()` in `zaehleEchteExpansion` — nicht am Ende einer Schleife, sondern im
// `data`-Ereignis, sobald die laufende Summe die Grenze reisst.
//
// WARUM `nodeStream(...)` UND NICHT `internalStream(...)`, und warum `destroy()` und nicht
// `pause()`: Das ist KEINE Stilfrage, sondern der Unterschied zwischen Schutz und Schein.
// GEMESSEN, beide im selben Lauf:
//
//     internalStream + pause()   ->  507 weitere Chunks NACH dem Abbruch  (8 MiB liefen durch)
//     nodeStream    + destroy()  ->    0 weitere Chunks NACH dem Abbruch
//
// `pause()` stoppt nur die ZUSTELLUNG, nicht das Entpacken. Ein Test auf die gezaehlte Summe waere
// damit gruen gewesen — die Zaehlung stoppt ja —, und der Schutz waere trotzdem keiner. Wer diese
// Zeilen „vereinfacht", muss zuerst diese Messung widerlegen.
//
// GEZAEHLT, NICHT GESAMMELT: Jeder Chunk wird nach dem Addieren verworfen. Der Speicherbedarf
// bleibt bei der Chunkgroesse (gemessen 16.384 Byte), unabhaengig davon, wie gross das Archiv
// entpackt waere.
export type ExpansionsErgebnis =
  | { art: "gemessen"; summe: number }
  | { art: "ueber_grenze"; summe: number }
  | { art: "strom_kaputt"; summe: number };

export async function zaehleEchteExpansion(
  archiv: JSZip,
  grenze: number,
): Promise<ExpansionsErgebnis> {
  const pfade: string[] = [];
  archiv.forEach((pfad, eintrag) => {
    if (!eintrag.dir) {
      pfade.push(pfad);
    }
  });

  // Die Summe laeuft ueber ALLE Eintraege: Eine Bombe, die sich auf zwanzig Dateien verteilt, ist
  // dieselbe Bombe. Je Eintrag zu pruefen liesse zwanzigmal die Grenze zu.
  let summe = 0;
  let kaputt = false;
  for (const pfad of pfade) {
    const eintrag = archiv.file(pfad);
    if (!eintrag) {
      continue;
    }
    const ausgang = await new Promise<"ende" | "grenze" | "fehler">((fertig) => {
      // jszip deklariert `NodeJS.ReadableStream`, das `destroy` nicht kennt; zur Laufzeit ist es
      // ein echter `Readable` (gemessen: 0 weitere Chunks nach `destroy()`). Statt das per Cast zu
      // BEHAUPTEN, wird es unten geprueft — ein Cast waere genau die Sorte Annahme, die diesen
      // Durchgang ausgeloest hat.
      const strom = eintrag.nodeStream("nodebuffer") as NodeJS.ReadableStream & {
        destroy?: () => void;
      };
      let beendet = false;
      const schliesse = (wie: "ende" | "grenze" | "fehler"): void => {
        if (beendet) {
          return;
        }
        beendet = true;
        fertig(wie);
      };
      if (typeof strom.destroy !== "function") {
        // FAIL-CLOSED: Ohne echten Abbruch laesst sich die Grenze nicht durchsetzen — die Datei
        // liefe sonst vollstaendig durch, waehrend die Zaehlung Schutz vortaeuschte. Dann lieber
        // ablehnen. Erreichbar nur, wenn ein jszip-Upgrade die Stromform aendert.
        schliesse("fehler");
        return;
      }
      strom.on("data", (chunk: Buffer) => {
        if (beendet) {
          return;
        }
        summe += chunk.length;
        if (summe > grenze) {
          // HIER wird abgebrochen — waehrend des Entpackens, nicht danach.
          strom.destroy?.();
          schliesse("grenze");
        }
      });
      // Der `error`-Handler ist Pflicht, nicht Hoeflichkeit: Ein Stromfehler ohne Handler beendet
      // den Node-Prozess. `destroy()` selbst kann einen nachziehen — er faellt dann auf `beendet`.
      strom.on("error", () => schliesse("fehler"));
      strom.on("end", () => schliesse("ende"));
    });
    if (ausgang === "grenze") {
      return { art: "ueber_grenze", summe };
    }
    if (ausgang === "fehler") {
      // Hierher faellt unter anderem jszips `uncompressed data size mismatch` — ein Archiv, das
      // ueber sich selbst luegt. Das ist eine kaputte Datei (415), keine Serverstoerung.
      //
      // ABER NICHT SOFORT ABBRECHEN, und das ist gemessen, nicht vorsichtshalber: Eine luegende
      // Datei laesst schon ihren ERSTEN, winzigen Eintrag scheitern (`[Content_Types].xml`, acht
      // Byte echt, tausend deklariert). Wer hier zurueckkehrt, beantwortet die Bombe im zweiten
      // Eintrag mit 415 statt mit 413 — im ersten Lauf dieses Durchgangs sind daran fuenf Faelle
      // gefallen, darunter zwei von BEN anerkannte.
      //
      // DIE GROESSENFRAGE HAT VORRANG vor der Konsistenzfrage: „zu gross" ist die schaerfere und
      // fuer den Menschen brauchbarere Auskunft. Deshalb wird weitergezaehlt und erst am Ende
      // entschieden.
      kaputt = true;
    }
  }
  return kaputt ? { art: "strom_kaputt", summe } : { art: "gemessen", summe };
}

/**
 * JOB 2671 D2 — VOR mammoth, ohne zu entpacken.
 *
 * Drei Fragen, in dieser Reihenfolge: Ist es ueberhaupt ein Zip? Sprengt es beim Entpacken die
 * Summengrenze oder das Verhaeltnis? Enthaelt es das eine Teil, ohne das keine .docx eine .docx
 * ist (`word/document.xml`)? Erst danach darf mammoth die Datei sehen.
 *
 * WARUM DIE SUMME UND DAS VERHAELTNIS: Die Summe allein hielte ein Archiv nicht auf, das knapp
 * unter 200 MiB bleibt, aber aus 2 KiB entsteht; das Verhaeltnis allein liesse ein sehr grosses,
 * schlecht gepacktes Archiv durch. Eine echte .docx reisst keine der beiden Grenzen: Text packt
 * gut, aber nicht 100:1, und Bilder (jpg/png) sind bereits komprimiert und druecken das
 * Verhaeltnis. Der Fall „gueltige, stark gepackte .docx geht durch" ist deshalb ein eigener Test.
 *
 * ASYNCHRON, und das ist keine Kosmetik: `loadAsync` ist der einzige Weg, auf dem jszip das
 * Zentralverzeichnis liest. Der synchrone Vorgaenger aus D1 war genau der Parser, der hier
 * verschwindet.
 */
export async function pruefeDocxZip(
  bytes: Buffer,
  grenzen: DocxGrenzen = DOCX_GRENZEN_VORGABE,
): Promise<DocxZipBefund> {
  const gepackt = bytes.byteLength;
  let archiv: JSZip;
  try {
    archiv = await JSZip.loadAsync(bytes);
  } catch {
    // Kein Zip, abgeschnitten, verschluesselt: das ist eine unlesbare Datei (415), keine
    // Serverstoerung (500). Der Grund wandert bewusst NICHT nach aussen — er saehe fuer den
    // Nutzer wie eine Innensicht aus und naehme einem Angreifer das Raten ab.
    return {
      ok: false,
      status: 415,
      error: "UNSUPPORTED_MEDIA_TYPE",
      message: DOCX_UNLESBAR_MESSAGE,
      gemessen: 0,
    };
  }

  // ---- SCHRITT 1 · DIE DEKLARIERTEN ANGABEN, als BILLIGE Vorabweisung ---------------------------
  //
  // Sie entscheiden nichts mehr allein — aber sie bleiben, und zwar aus einem sachlichen Grund:
  // Eine plumpe Bombe, die ihre 300 MiB ehrlich deklariert, faellt hier ohne ein einziges
  // entpacktes Byte. `gemessen: 0` sagt in der Antwort genau das. Wer diesen Schritt streicht,
  // schickt jede solche Datei erst durch den Dekomprimierer.
  //
  // WAS SIE NICHT MEHR IST: der Beweis. Der steht in Schritt 3.
  let deklariert = 0;
  let eintraege = 0;
  let ungemessen = false;
  archiv.forEach((_pfad, eintrag) => {
    if (eintrag.dir) {
      return; // Verzeichniseintraege tragen keinen Inhalt; sie zaehlen nicht mit.
    }
    eintraege += 1;
    const groesse = groesseVon(eintrag);
    if (groesse === undefined) {
      ungemessen = true;
      return;
    }
    deklariert += groesse;
  });

  // JOB 2671 D3 — HIER WURDE EINE ABLEHNUNG ZURUECKGENOMMEN, und das ist Absicht: In D2 fuehrte
  // eine fehlende Groessenangabe zu 415 („ohne Mass keine Freigabe"). Das war richtig, solange es
  // kein anderes Mass gab. Jetzt gibt es eines — Schritt 3 misst selbst. Eine Datei abzulehnen,
  // weil ein internes jszip-Feld fehlt, waere ab jetzt eine Strenge ohne Zweck.
  if (!ungemessen && deklariert > grenzen.entpacktMax) {
    return {
      ok: false,
      status: 413,
      error: "PAYLOAD_TOO_LARGE",
      message: docxZuGrossMessage(deklariert, grenzen.entpacktMax),
      gemessen: 0,
    };
  }

  // AUCH DAS VERHAELTNIS BLEIBT ALS VORFILTER, und das ist kein Rueckfall in D2: Wer ein Archiv
  // schickt, das SELBST 150 MiB aus 1 KiB behauptet, ist schon mit seiner Behauptung abzuweisen —
  // ob er dabei luegt oder nicht, aendert daran nichts, und geprueft wird es ohne ein einziges
  // entpacktes Byte. Die Wahrheitsprobe unten prueft dieselbe Grenze noch einmal an der
  // gemessenen Summe; erst sie macht den Schutz vollstaendig.
  if (!ungemessen && gepackt > 0 && deklariert / gepackt > grenzen.verhaeltnisMax) {
    return {
      ok: false,
      status: 413,
      error: "PAYLOAD_TOO_LARGE",
      message: docxVerhaeltnisMessage(deklariert, gepackt, grenzen.verhaeltnisMax),
      gemessen: 0,
    };
  }

  // ---- SCHRITT 2 · IST ES UEBERHAUPT EINE .docx -----------------------------------------------
  // Steht VOR der Messung, weil er nichts kostet: Ein Archiv ohne `word/document.xml` muss gar
  // nicht erst entpackt werden.
  if (archiv.file("word/document.xml") === null) {
    return {
      ok: false,
      status: 415,
      error: "UNSUPPORTED_MEDIA_TYPE",
      message: DOCX_UNLESBAR_MESSAGE,
      gemessen: 0,
    };
  }

  // ---- SCHRITT 3 · DIE TATSAECHLICHE EXPANSION, gezaehlt und abgebrochen -----------------------
  const expansion = await zaehleEchteExpansion(archiv, grenzen.entpacktMax);

  if (expansion.art === "ueber_grenze") {
    return {
      ok: false,
      status: 413,
      error: "PAYLOAD_TOO_LARGE",
      message: docxZuGrossMessage(expansion.summe, grenzen.entpacktMax),
      gemessen: expansion.summe,
    };
  }

  if (expansion.art === "strom_kaputt") {
    return {
      ok: false,
      status: 415,
      error: "UNSUPPORTED_MEDIA_TYPE",
      message: DOCX_UNLESBAR_MESSAGE,
      gemessen: expansion.summe,
    };
  }

  const entpackt = expansion.summe;

  // DAS VERHAELTNIS AN DER GEMESSENEN SUMME, nicht mehr an der deklarierten — sonst bliebe die
  // Haelfte des Befunds offen: Ein Archiv, das seine Groessen kleinredet, haette weiterhin ein
  // unauffaelliges Verhaeltnis vorgetaeuscht.
  //
  // Nur bei nicht-leerem Archiv, sonst waere es eine Division durch null.
  if (gepackt > 0 && entpackt / gepackt > grenzen.verhaeltnisMax) {
    return {
      ok: false,
      status: 413,
      error: "PAYLOAD_TOO_LARGE",
      message: docxVerhaeltnisMessage(entpackt, gepackt, grenzen.verhaeltnisMax),
      gemessen: entpackt,
    };
  }

  return { ok: true, entpackt, gepackt, eintraege };
}

// JOB 511 (schliesst den SERVERANTEIL von R5 aus JOB 506) — DIE ABLEHNUNG SAGT, WAS VERLOREN GING.
//
// Fastifys Standardantwort oberhalb des Caps lautet "Payload Too Large". Sie ist wahr und zugleich
// unbrauchbar: der Aufrufer erfaehrt NICHT, ob am Server bereits ein Entwurf entstanden ist und ob
// Bilder uebernommen wurden. Genau daran scheiterte das sichtbare Versprechen "nichts geht still
// verloren" (JOB 506, BEN-bestaetigt): aus einer generischen 413 laesst sich kein ehrlicher
// Verlustzustand bauen, die Oberflaeche muesste raten.
//
// DIE ANTWORT IST DESHALB MASCHINENLESBAR UND STABIL: eigener Fehlercode statt Fastify-Interna,
// draftCreated=false (der Body wurde nie geparst, der Handler lief nie, das Repository sah nie einen
// Create) und imageTransfer="not_completed" als ausdrueckliche Aussage ueber die Bilduebernahme. Die
// Feldmenge ist in drafts-body-limit.test.ts gepinnt: kein Rohstack, keine Groessenangabe, keine
// stille Drift.
export const DRAFT_BODY_TOO_LARGE = "DRAFT_BODY_TOO_LARGE";

const DRAFT_BODY_TOO_LARGE_MESSAGE =
  "Das Dokument ist zu gross fuer die Uebernahme. Es wurde kein Entwurf angelegt und keine Bilder wurden uebernommen. Bitte das Dokument verkleinern oder in Teilen uebernehmen.";

// ================================================================================================
// JOB 2697 — DER RUMPFTYP VON POST /api/drafts.
// ================================================================================================
//
// Er steht HIER und nicht in `DraftPayload`. Der Unterschied ist der ganze Punkt: `DraftPayload`
// ist der DOKUMENTINHALT — was darin steht, trägt `capture.toKoInput` beim Einreichen ins
// Wissensobjekt. Die Vorgangskennung ist dagegen TRANSPORT: sie sagt, WELCHER Klick das hier ist,
// und hat im Dokument nichts zu suchen. D1 ist genau daran gescheitert.
//
// `operationId` ist OPTIONAL. Ein Aufruf ohne sie verhält sich exakt wie bisher — die anderen
// Aufrufer der Route (Mobil, Offline-Queue, das Panel) hängen daran.
//
// ================================================================================================
// JOB 4249 R6 — `expectedOwner`: DER ABSENDER SAGT, FÜR WEN ER ZU SCHREIBEN GLAUBT.
// ================================================================================================
//
// DER BEFUND, fünf Runden lang: Die Offline-Warteschlange liegt am GERÄT, die Berechtigung am
// KONTO — und zwischen der Prüfung „wer bin ich?" und dem Absenden des Aufrufs liegt im Client
// immer eine Lücke, in die ein Kontowechsel passt. BEN hat diese Lücke in R1, R3, R4 und R5 an vier
// verschiedenen Stellen gemessen; jedes Mal wurde sie im Client geschlossen, und jedes Mal fand die
// nächste Runde die nächste. Das ist kein Zufall: Ein Client kann über das Cookie, das der Browser
// beim Absenden anhängt, grundsätzlich keine Zusage machen.
//
// DESHALB STEHT DIE ZUSAGE JETZT DORT, WO SIE EINGELÖST WERDEN KANN. `expectedOwner` ist die
// Voraussetzung des Aufrufs, genau in der Bauform von `expectedUpdatedAt` beim Aktualisieren
// (JOB 2684 D1/4193): Der Absender nennt den Stand, unter dem sein Aufruf gelten soll; stimmt er
// nicht mehr, legt der Server NICHTS an und sagt es. Aus einer Frage des richtigen Augenblicks wird
// damit eine Frage der Daten — und die kann nicht verrutschen.
//
// ES IST OPTIONAL UND ES IST TRANSPORT, aus denselben zwei Gründen wie `operationId`: Ein Aufruf
// ohne das Feld verhält sich exakt wie bisher (`pages/Capture.tsx`, das Panel, der Word-Weg), und
// ein Feld, das im Dokument landete, trüge `capture.toKoInput` beim Einreichen ins Wissensobjekt.
// Es wird deshalb an derselben Stelle abgetrennt wie der Vorgangsschlüssel.
//
// KEIN ZWEITES RECHTESYSTEM: Es ersetzt keine einzige Prüfung. `requirePermission("ko.create")`
// entscheidet unverändert, WER schreiben darf; `expectedOwner` entscheidet nur, ob der Absender
// noch derselbe ist, für den er die Nutzlast zusammengestellt hat.
// R-0169 (Nacharbeit 5): `dokumentId` ist wie `operationId` TRANSPORT — die Kennung, die der
// Word-Zusatz nach dem ersten Senden im Dokument gespeichert hat. Sie wird vor der Gestaltprüfung
// abgetrennt und geht nie in den Payload.
export type DraftCreateRequest = DraftPayload & {
  operationId?: string;
  expectedOwner?: string;
  dokumentId?: string;
  /** entscheidung:14ce8681: einen unklar gebliebenen Vorgang mit geändertem Inhalt fortschreiben. */
  fortschreiben?: boolean;
};

/**
 * JOB 4249 R6: Der Aufruf war für ein anderes Konto gedacht als das, mit dem er ankommt — es wurde
 * NICHTS angelegt. 409 wie beim Standkonflikt (`DRAFT_STALE`): die Voraussetzung des Aufrufs gilt
 * nicht mehr, der Aufruf selbst war in Ordnung.
 */
const DRAFT_OWNER_MISMATCH = "DRAFT_OWNER_MISMATCH";

// Der routen-eigene Fehlerweg von POST /api/drafts — und er ist mit Absicht ENG: er greift
// AUSSCHLIESSLICH den Cap-Bruch ab (`FST_ERR_CTP_BODY_TOO_LARGE`, den Fastify wirft, wenn der Body
// DRAFTS_BODY_LIMIT reisst) und uebersetzt ihn in den oben beschriebenen Vertrag. Jeder ANDERE
// Fehler wird unveraendert an Fastifys Standardbehandlung zurueckgereicht (`reply.send(error)`):
// ein Formfehler bleibt der gewohnte 400, ein Fehler aus dem Routen-Handler bleibt das, was
// `sendError` daraus macht. Diese Enge ist der eigentliche Punkt — die Route bekommt EINE ehrliche
// 413-Antwort, keinen zweiten, abweichenden Fehlerkanal fuer alles Uebrige.
function draftBodyTooLargeErrorHandler(
  error: FastifyError,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error.code !== "FST_ERR_CTP_BODY_TOO_LARGE") {
    reply.send(error);
    return;
  }
  reply.code(413).send({
    error: DRAFT_BODY_TOO_LARGE,
    message: DRAFT_BODY_TOO_LARGE_MESSAGE,
    // Beides ist hier TATSACHE, nicht Vermutung: oberhalb des Caps bricht Fastify das Lesen des
    // Bodys ab, bevor der Routen-Handler laeuft. `capture.createDraft` wurde also nie gerufen, das
    // Repository sah keinen Create, und die Bilduebernahme hat nie begonnen.
    draftCreated: false,
    imageTransfer: "not_completed",
  });
}

// Entwürfe (§2.4 / FR-CAP). Admin sieht den gemeinsamen Pool; normale Nutzer nur eigene Entwürfe.
// Autor bleibt erhalten; Promote → KO.
export interface CaptureRoutesDeps {
  objects?: ObjectStore;
  uploadLimits?: UploadLimitsRepo;
  capture: CaptureService;
  ko: KoService;
  chatEntwurfAusgabe?: ChatEntwurfAusgabe;
  // SCRUM-395: Prüfer-Vorschlag beim Promote (Zuweisung + Benachrichtigung wie im Board).
  validation: ValidationService;
  notifyAssignment?: AssignmentNotifier;
  // R-1655: ohne benannte Prüfer an die schnellsten Prüfer des Themas routen (schluckt eigene
  // Fehler; routet nur ein Objekt, das noch gar keine Zuweisung hat — also auch bei Wiederholung
  // desselben Vorgangs höchstens einmal).
  routeNeuesObjekt?: (koId: string, user: SessionUser) => Promise<void>;
  // Weg 3 (Feature-Flag): semantischer Vorfilter der Duplikat-Erkennung. Nur gesetzt, wenn aktiviert.
  semanticPrefilter?: SemanticPrefilter | undefined;
  // WP-SUBMIT-ASYNC (Pedis R3): die frühere synchrone Erkennung (conflicts/overlaps/reasoner-Deps)
  // ist aus dem Promote-Pfad heraus in den Hintergrund-Worker gewandert — der Worker kapselt
  // diese Abhängigkeiten jetzt selbst.
  aiCheckWorker?: AiCheckWorker | undefined;
  /**
   * JOB 2671 D2 — die Umwandlung als EINSETZBARE Abhaengigkeit, damit der Timeout pruefbar wird.
   *
   * Ohne sie gibt es keinen ehrlichen Test der 30-Sekunden-Grenze: `extractDocxRich` fest
   * verdrahtet hiesse, entweder 30 Sekunden echt zu warten (kein Test, eine Wartezeit) oder das
   * Modul global zu ersetzen (dann prueft der Test die Attrappe, nicht die Route). Eingesetzt wird
   * eine Umwandlung, die der Test steuert; im Betrieb bleibt es `extractDocxRich` — die Vorgabe
   * unten ist genau der Betriebsfall, sie kann nicht auseinanderlaufen.
   *
   * Die Form folgt `semanticPrefilter` und `aiCheckWorker` weiter oben: optional, mit Vorgabe im
   * Aufbau, kein zweiter Weg durch das Programm.
   */
  docxUmwandlung?: typeof extractDocxRich | undefined;
  /** JOB 3249: einsetzbare Umwandlungsfrist; im Betrieb unverändert 30 Sekunden. */
  docxUmwandlungTimeoutMs?: number | undefined;
  /**
   * JOB 2671 D3 — die Grenzen der Vorpruefung, einsetzbar aus demselben Grund wie
   * `docxUmwandlung`: Der adversariale Nachweis braucht eine niedrige Schranke, sonst muesste er
   * 200 MiB durch den Dekomprimierer schicken, um zu zeigen, dass bei 200 MiB abgebrochen wird.
   * Im Betrieb bleibt es `DOCX_GRENZEN_VORGABE`.
   */
  docxGrenzen?: DocxGrenzen | undefined;
  /**
   * R-0169 (Nacharbeit 5): die interne Dokumentakte. Ist sie verdrahtet, bekommt jeder über den
   * Word-Zusatz angelegte Entwurf den Bezug auf eine festgeschriebene Fassung seines Dokuments.
   * Optional wie die Abhängigkeiten darüber; ohne sie bleibt der Word-Weg exakt wie vorher.
   */
  dokumente?: DokumentaktenService | undefined;
  /**
   * produkt:20261007:templates-default — dieselbe Einreichprüfung wie an `POST /api/kos`
   * (Pflichtfelder der Vorlage, Space-Vorgaben, gepflegte Begriffe) und danach der Vermerk von
   * Vorlage und Fassung. Speichern bleibt frei; geprüft wird erst beim Promote.
   */
  vorlagenEinreichung?: VorlagenEinreichungPort | undefined;
  /**
   * BPA-02 (Nacharbeit 5, Ben): die Quellsperre der technischen Daten. Ist das Leserecht einer
   * Quelle entzogen, bleibt ein Entwurf aus ihr gesperrt — auch im Papierkorb (kein Inhalt), beim
   * Wiederherstellen und beim Einreichen. Endgültiges Löschen bleibt erlaubt: es gibt nichts heraus.
   * Optional wie die übrigen Deps; ohne Verdrahtung bleibt jeder Weg exakt wie vorher.
   */
  quellsperre?: Quellsperre | undefined;
}

// ================================================================================================
// R-0169 (herkunft-identitaet, Nacharbeit 5) — DER WORD-ZUSATZ BEKOMMT EINE DOKUMENTIDENTITÄT.
// ================================================================================================
//
// DER ABLAUF. Der Zusatz sendet beim ersten Mal KEINE Kennung: die Akte entsteht hier, Klarwerk
// vergibt die `dokumentId`, und die Antwort trägt sie im Entwurf (`dokumentHerkunft`). Der Zusatz
// speichert sie IM Word-Dokument (Office-Dokumenteinstellungen, taskpane.html) und schickt sie bei
// jedem weiteren Senden mit — so bleibt ein überarbeitetes Dokument dieselbe Akte, und jeder Stand
// wird eine neue, unveränderliche Fassung.
//
// ZWEI TORE, beide VOR jeder Schreibwirkung bzw. nur für einen NEU angelegten Entwurf:
//   1. Eine mitgebrachte Kennung, die hier nicht vergeben wurde, weist die Anfrage ab (400
//      `DOKUMENT_UNBEKANNT`) — es entsteht weder Entwurf noch Akte. Sie wird nicht übernommen.
//   2. Festgeschrieben und gebunden wird nur, wenn DIESER Aufruf den Entwurf angelegt hat. Eine
//      Wiederholung desselben Vorgangs (`operationId`) liefert den schon gebundenen Entwurf.
async function unbekannteDokumentkennung(
  dokumente: DokumentaktenService | undefined,
  dokumentId: string | undefined,
): Promise<boolean> {
  if (dokumente === undefined || dokumentId === undefined) {
    return false;
  }
  return !(await dokumente.bekannt(dokumentId));
}

function sendeUnbekannteDokumentkennung(reply: FastifyReply): void {
  reply.code(400).send({
    error: "DOKUMENT_UNBEKANNT",
    message:
      "Diese Dokumentkennung wurde hier nicht vergeben — sie wird weder übernommen noch neu angelegt.",
  });
}

async function anWordDokumentBinden(
  deps: { capture: CaptureService; dokumente?: DokumentaktenService | undefined },
  draft: Draft,
  dokumentId: string | undefined,
  actor: string,
): Promise<Draft> {
  if (!deps.dokumente) {
    return draft;
  }
  const herkunft = await deps.dokumente.festschreiben({
    dokumentId,
    inhalt: {
      title: draft.payload.title,
      statement: draft.payload.statement,
      bodyHtml: draft.payload.bodyHtml,
    },
    weg: "word_addin",
    actor,
  });
  return deps.capture.dokumentHerkunftBinden(draft.id, herkunft);
}

// ================================================================================================
// JOB 2684 D1 (Review R2-17) — ZWEI TABS, UND EIN ENTWURF IST WEG: der Stand reist mit.
// ================================================================================================
//
// `expectedUpdatedAt` ist der `updatedAt`-Wert, den der Client beim Laden gesehen hat. Nur ein
// nicht-leerer String zählt; alles andere heißt „kein Stand mitgeschickt" — dann gilt für diesen
// Aufrufer der alte Weg (Mobil, Offline-Warteschlange senden keinen). Ein Konflikt wird NICHT über
// `sendError` abgebildet: `DRAFT_STALE` steht nicht in `STATUS_BY_CODE` (http.ts, außerhalb dieser
// Lease) und fiele dort auf 400 — ein Eingabefehler ist es aber nicht. Die Antwort trägt
// `currentUpdatedAt`, damit der Client nach dem Neuladen weiß, wogegen er jetzt schreibt.
function erwarteterStand(wert: unknown): string | undefined {
  return typeof wert === "string" && wert.trim().length > 0 ? wert.trim() : undefined;
}

function antwortBeiVeraltetemStand(reply: FastifyReply, error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) {
    return false;
  }
  if ((error as { code: unknown }).code !== "DRAFT_STALE") {
    return false;
  }
  const current = (error as { currentUpdatedAt?: unknown }).currentUpdatedAt;
  reply.code(409).send({
    error: "DRAFT_STALE",
    message:
      error instanceof Error && error.message
        ? error.message
        : "Der Entwurf wurde inzwischen an anderer Stelle geändert. Bitte neu laden.",
    ...(typeof current === "string" ? { currentUpdatedAt: current } : {}),
  });
  return true;
}

/** Normalize embedded raster images before storing a draft; failures never retain the source. */
async function sichereDraftBilder(payload: DraftPayload): Promise<DraftPayload> {
  if (typeof payload.bodyHtml !== "string") return payload;
  const bodyHtml = sanitizeHtml(payload.bodyHtml);
  if (!/data:image\//i.test(bodyHtml)) return { ...payload, bodyHtml };
  const bilder = bildVerkleinerung();
  const muster = /\bsrc=(["'])(data:image\/[^"']*)\1/gi;
  let html = "";
  let ende = 0;
  for (const m of bodyHtml.matchAll(muster)) {
    const src = await bilder.mapImage(m[2] ?? "");
    html += `${bodyHtml.slice(ende, m.index)}src=${m[1]}${src}${m[1]}`;
    ende = (m.index ?? 0) + m[0].length;
  }
  if (bilder.bericht.ausfaelle.length > 0) {
    throw new CaptureError(
      "INCOMPLETE",
      "Mindestens ein Bild ist beschädigt oder überschreitet die sicheren Bildmaße. Bitte entfernen oder verkleinern.",
    );
  }
  return { ...payload, bodyHtml: html + bodyHtml.slice(ende) };
}

export function captureRoutes(deps: CaptureRoutesDeps, guards: Guards): FastifyPluginAsync {
  const entwuerfeAusgabe = async <T extends Draft>(drafts: T[], user: SessionUser): Promise<T[]> =>
    deps.chatEntwurfAusgabe ? deps.chatEntwurfAusgabe.sicht(drafts, user) : drafts;
  const entwurfAusgabe = async <T extends Draft>(draft: T, user: SessionUser): Promise<T> =>
    (await entwuerfeAusgabe([draft], user))[0] ?? draft;
  const chatVerarbeitungGesperrt = async (
    draft: Draft | undefined,
    user: SessionUser,
    reply: FastifyReply,
    request: FastifyRequest,
  ): Promise<boolean> => {
    if (
      !draft ||
      !deps.chatEntwurfAusgabe ||
      (await deps.chatEntwurfAusgabe.verarbeitungErlaubt(draft, user))
    )
      return false;
    reply.code(409).send({
      error: "SOURCE_NOT_AVAILABLE",
      message: meldung("DRAFT_SOURCE_NOT_AVAILABLE", sprache(request)),
    });
    return true;
  };
  const {
    capture,
    ko,
    validation,
    notifyAssignment,
    routeNeuesObjekt,
    semanticPrefilter,
    aiCheckWorker,
  } = deps;
  // R-0169 (Nacharbeit 5): die interne Dokumentakte des Word-Wegs (optional, s. Deps).
  const dokumente = deps.dokumente;
  // BPA-02: trägt dieser Entwurf eine Quelle, deren Leserecht entzogen ist? (s. Deps)
  const quellsperre = deps.quellsperre;
  const entwurfGesperrt = async (draft: Draft | undefined): Promise<boolean> =>
    draft !== undefined &&
    quellsperre !== undefined &&
    (await quellsperre.gesperrt(draft.payload.pendingSources ?? []));
  // JOB 2671 D2: EINE Entscheidung, beim Aufbau getroffen — nicht bei jeder Anfrage neu.
  const docxUmwandeln = deps.docxUmwandlung ?? extractDocxRich;
  const docxUmwandlungTimeoutMs = deps.docxUmwandlungTimeoutMs ?? DOCX_UMWANDLUNG_TIMEOUT_MS;
  const docxGrenzen = deps.docxGrenzen ?? DOCX_GRENZEN_VORGABE;

  // WP-D1d (bens ROT-Fix 3): AUTH VOR BODY-PARSING. Fastify parst den Body (bis DRAFTS_BODY_LIMIT) in
  // der preValidation/-Handler-Phase — VOR guards.requirePermission im Handler. Dieser onRequest-Hook
  // läuft VOR dem Parsing: ein anonymer/ungültiger Request wird sofort mit 401 abgewiesen, sodass die
  // vergrößerte Parser-Fläche nicht für eine anonyme Flut offensteht. Der Handler prüft danach zusätzlich
  // die konkrete Berechtigung (ko.create) — Defense-in-Depth.
  const requireAuthedBeforeParse = async (
    request: Parameters<Guards["requireUser"]>[0],
    reply: Parameters<Guards["requireUser"]>[1],
  ): Promise<void> => {
    // requireUser sendet bei fehlender/ungültiger Session 401. Fastify stoppt den Lifecycle dann anhand
    // reply.sent VOR dem Body-Parsing — die 5-MiB-Parser-Fläche steht anonym nicht offen.
    await guards.requireUser(request, reply);
  };

  // ==============================================================================================
  // JOB 2671 D1 (uebernommen aus PRO4s Klon, siehe UEBERNOMMENER FREMDSTAND in der Rueckgabe)
  // NEBENLAEUFIGKEIT 1 FUER DIE .docx-UMWANDLUNG.
  // ==============================================================================================
  //
  // Dasselbe Slot-MUSTER wie in `slides-routes.ts`: Claim ATOMAR im onRequest, VOR dem
  // Body-Parsing; Freigabe auf allen Pfaden ueber onResponse/onError/onRequestAbort, nur durch den
  // Halter; Settle-Pflicht — der Slot wird nie freigegeben, solange die Umwandlung noch laeuft.
  // Ein Timeout gibt dem Nutzer 503 BUSY, haelt den Slot aber bis mammoth fertig ist: mammoth
  // kennt kein Abort-Signal, ein zweiter Lauf daneben waere genau die Doppelbelastung, die der
  // Slot verhindert.
  let docxLaeuft = false;
  const docxHalter = new WeakSet<FastifyRequest>();
  let docxJob: Promise<unknown> | null = null;

  const docxFreigeben = async (request: FastifyRequest): Promise<void> => {
    if (!docxHalter.has(request)) {
      return;
    }
    const job = docxJob;
    if (job !== null) {
      try {
        await job;
      } catch {
        // Der Fehler der Umwandlung ist im Handler beantwortet; hier zaehlt nur das Settlement.
      }
    }
    if (!docxHalter.has(request)) {
      return; // ein konkurrierender Freigabepfad war schneller — kein Doppel-Release
    }
    docxHalter.delete(request);
    if (docxJob === job) {
      docxJob = null;
    }
    docxLaeuft = false;
  };

  const docxOnRequest = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const user = await guards.requireUser(request, reply);
    if (!user) {
      return;
    }
    if (request.raw.aborted || request.raw.destroyed) {
      reply.code(408).send({ error: "CLIENT_ABORTED", message: "Verbindung abgebrochen." });
      return;
    }
    // ATOMAR: Pruefung und Claim ohne await dazwischen — zwei Requests nehmen den Slot nie beide.
    if (docxLaeuft) {
      reply.code(503).header("retry-after", "30").send({
        error: "BUSY",
        message: DOCX_BUSY_MESSAGE,
      });
      return;
    }
    docxLaeuft = true;
    docxHalter.add(request);
  };

  return async (app) => {
    // JOB 2671 D1: Client-Abbruch ohne Antwort — der Slot faellt an den Halter zurueck
    // (Plugin-Scope; fuer alle anderen Requests dieses Plugins ist der Hook ein No-op, sie sind
    // nie Halter).
    app.addHook("onRequestAbort", async (request) => {
      await docxFreigeben(request);
    });
    app.get<{ Querystring: { ansicht?: string } }>("/api/drafts", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      if (request.query.ansicht === "weiterarbeiten") {
        const eigene = visibleDraftsFor(user, await capture.recentOwnDrafts(user.id));
        const lesbar = await entwuerfeAusgabe(eigene, user);
        return reply.send({
          kontoId: user.id,
          entwuerfe: lesbar.map(({ id, payload }) => ({
            id,
            titel: payload.title?.trim() || payload.statement?.trim().slice(0, 60) || "",
            mitAblauf: Boolean(payload.ablauf),
          })),
        });
      }
      // AUFTRAG-mega20 Block D: die LISTE ist der echte Fortsetzen-Weg (CaptureDraftList →
      // onResume arbeitet mit dem Objekt aus dieser Antwort, nicht mit einem zweiten GET). Sie
      // läuft deshalb durch DIESELBE Ankerprüfung wie die Einzelroute — sonst stünde „kein
      // Body-Resume ohne Anker" im Code und griffe in der Anwendung nie.
      // JOB 2696 (R2-33): Die Eingrenzung geschieht jetzt IN DER ABLAGE, nicht erst hier. Ein
      // Nicht-Admin bekommt nur noch seine eigenen Entwuerfe geladen. Ein Admin lädt weiter alle,
      // weil nur er herrenlosen Altbestand erreicht (`canSeeDraft`); fremde private Entwürfe nimmt
      // seit Entscheidung `debbb8e8` auch für ihn `visibleDraftsFor` heraus.
      //
      // `visibleDraftsFor` BLEIBT STEHEN, und das ist Absicht: Es ist und bleibt die Stelle, die
      // entscheidet, wer welchen Entwurf sieht. Die Vorfilterung ist eine Ersparnis, keine zweite
      // Regel — liefe sie je auseinander, faengt der Aufruf unten es ab. Eine Sichtbarkeitsregel
      // zu ersetzen, um Bytes zu sparen, waere der falsche Handel.
      //
      // Pool-Auftrag (R-2099): `mitPool` holt die bewusst geteilten Entwürfe dazu — wieder aus der
      // Ablage gefiltert. Ob sie dieser Mensch sieht, entscheidet danach dieselbe eine Regel.
      const geprueft = await capture.listDraftsForResume(
        user.role === "admin" ? undefined : user.id,
        { mitPool: true },
      );
      reply.code(200).send(
        await entwuerfeAusgabe(
          visibleDraftsFor(
            user,
            geprueft.map((eintrag) => eintrag.draft),
          ).map((draft) => {
            const fehlend = geprueft.find((e) => e.draft.id === draft.id)?.anchorsMissing ?? [];
            return fehlend.length > 0 ? { ...draft, anchorsMissing: fehlend } : draft;
          }),
          user,
        ),
      );
    });

    app.post<{ Body: DraftCreateRequest }>(
      "/api/drafts",
      {
        bodyLimit: DRAFTS_BODY_LIMIT,
        onRequest: requireAuthedBeforeParse,
        errorHandler: draftBodyTooLargeErrorHandler,
      },
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        // JOB 2690 D1 — DIE GESTALTPRUEFUNG STEHT AM RAND, NICHT IN DER TIEFE.
        //
        // Diese Route hatte ein `bodyLimit`, aber kein Schema: `request.body` ging ungesehen an
        // `createDraft`. Ein Rumpf mit `bodyHtml: 5` kam damit bis in den Pool — `sanitizeDraftPayload`
        // steigt bei `typeof payload.bodyHtml !== "string"` sofort aus (capture/src/service.ts:139-141),
        // saeubert also nicht und meldet auch nichts. Gemessen vor dieser Zeile: `201` mit
        // `"payload":{"title":"Kaputt","bodyHtml":5}` im Bestand.
        //
        // Es ist DIESELBE Pruefung, die der Promote-Zweig weiter unten schon fuehrt (:567) — keine
        // zweite Auslegung, die auseinanderlaufen koennte. Sie wirft nicht, sondern liefert eine
        // Meldung, die nach aussen darf.
        // ==========================================================================================
        // JOB 2697 — DER SCHLÜSSEL WIRD VOM RUMPF GETRENNT, BEVOR IRGENDETWAS ANGELEGT WIRD.
        // ==========================================================================================
        //
        // `operationId` ist TRANSPORT, kein Dokumentinhalt. Ginge sie mit in den Payload, trüge
        // `capture.toKoInput` sie beim Einreichen ins Wissensobjekt — der Fehler, an dem D1
        // gescheitert ist. Die Trennung steht deshalb VOR `validateDraftPayloadShape`: was danach
        // geprüft und gespeichert wird, hat den Schlüssel nie gesehen.
        const {
          operationId: rohSchluessel,
          expectedOwner: rohEigentuemer,
          // R-0169 (Nacharbeit 5): Transport wie `operationId`, nie Payload.
          dokumentId: rohDokumentId,
          // entscheidung:14ce8681: Transport wie `operationId`, nie Payload.
          fortschreiben: rohFortschreiben,
          ...nutzlast
        } = request.body ?? {};
        const gestalt = validateDraftPayloadShape(nutzlast);
        if (!gestalt.ok) {
          reply.code(400).send({ error: "BAD_REQUEST", message: gestalt.message });
          return;
        }
        // ==========================================================================================
        // JOB 4249 R6 — DIE VORAUSSETZUNG WIRD GEPRÜFT, BEVOR IRGENDETWAS ENTSTEHT.
        // ==========================================================================================
        //
        // VOR `createDraftVorgang` und damit vor jedem Schreibzugriff: Trifft die Voraussetzung
        // nicht zu, hat die Ablage diesen Vorgang nie gesehen — weder als Entwurf noch als
        // Vorgangsschlüssel. Der Absender kann den Aufruf also unverändert wiederholen, sobald das
        // richtige Konto angemeldet ist; nichts ist verbraucht und nichts ist verloren.
        //
        // DIE ANTWORT VERRÄT NICHTS. Sie nennt weder das tatsächlich angemeldete Konto noch das
        // erwartete, weder einen Entwurf noch einen Titel — Lieferung 5 des Auftrags („derselbe
        // Schlüssel gibt nie etwas Fremdes heraus") gilt für den Fehlertext genauso wie für den
        // Erfolgsfall. Sie sagt eine Tatsache über DIESEN Aufruf und sonst nichts.
        //
        // JOB 4249 R7 — UND SIE SPRICHT DIE SPRACHE DER SITZUNG. In Runde 6 stand der Satz hier als
        // deutsches Literal; der Q9-Wächter (`tests/q9-fremde-flaechen/keine-deutschen-literale.test.ts`)
        // hat ihn im Tor gefunden und damit genau das getan, wofür er gebaut ist. Er gehört in den
        // Katalog — es ist derselbe Weg, den `DRAFT_NOT_FOUND` in `requireVisibleDraft` schon geht,
        // keine zweite Auslegung und kein Sonderfall.
        const erwarteterEigentuemer =
          typeof rohEigentuemer === "string" && rohEigentuemer.trim().length > 0
            ? rohEigentuemer.trim()
            : undefined;
        if (erwarteterEigentuemer !== undefined && erwarteterEigentuemer !== user.id) {
          reply.code(409).send({
            error: DRAFT_OWNER_MISMATCH,
            message: meldung("DRAFT_OWNER_MISMATCH", sprache(request)),
          });
          return;
        }
        // Ein Schlüssel, der kein nichtleerer Text ist, ist kein Schlüssel — dann läuft der
        // unveränderte Bestandspfad. Fail-closed in die harmlose Richtung: lieber keine
        // Wiederholungssicherheit als eine, die an einem Fantasiewert hängt.
        const vorgangsId =
          typeof rohSchluessel === "string" && rohSchluessel.trim().length > 0
            ? rohSchluessel
            : undefined;
        // R-0169 (Nacharbeit 5): nur der Word-Weg trägt eine Dokumentidentität. Ein anderer Weg mit
        // mitgeschickter Kennung bleibt, was er war — die Kennung wird dort nicht beachtet.
        const ausWord = gestalt.payload.origin === "word_addin";
        const dokumentId = ausWord ? gelieferteDokumentId(rohDokumentId) : undefined;
        if (ausWord && (await unbekannteDokumentkennung(dokumente, dokumentId))) {
          sendeUnbekannteDokumentkennung(reply);
          return;
        }
        // N11 (BEN, Nacharbeit 11): auch die Übernahme einer Word-MARKIERUNG ist eine Übernahme aus
        // Word — ohne ausdrückliche Panelwahl gilt derselbe Übernahme-Standard wie an `/from-docx`.
        // Nur beim NEU Anlegen: manuelle Entwürfe (ohne Word-Herkunft) und bereits gespeicherte,
        // unklassifizierte Altentwürfe bleiben ohne Vorbelegung (Q3, N-0017/UX-05).
        const neuerEntwurf: DraftPayload =
          ausWord && gestalt.payload.confidentiality === undefined
            ? { ...gestalt.payload, confidentiality: WORD_UEBERNAHME_STANDARD }
            : gestalt.payload;
        try {
          // JOB 2697: DIE ROUTE ÜBERSETZT NUR. Sie trifft keine eigene Entscheidung über
          // Wiederholung oder Konflikt und führt kein eigenes Register — der Dienst hat
          // entschieden, die Ablage hat serialisiert. `201` für den neu angelegten Entwurf, `200`
          // für denselben Vorgang noch einmal; der Abdruckkonflikt kommt als
          // `IDEMPOTENCY_PAYLOAD_MISMATCH` aus dem Dienst und wird von `sendError` auf 409
          // abgebildet (`http.ts:65`). Ohne Kennung ist `angelegt` immer `true` — der
          // Bestandspfad antwortet unverändert mit 201.
          // entscheidung:14ce8681 (Option A): `fortschreiben` erlaubt dem Dienst, einen unklar
          // gebliebenen ersten Vorgang mit dem geänderten Inhalt fortzuschreiben, statt mit 409 zu
          // antworten. Nur ein ausdrückliches `true` zählt; alles andere ist der Bestandsweg.
          const { draft, angelegt, fortgeschrieben } = await capture.createDraftVorgang(
            // JOB 2703 D2: die Aussage geht kanonisch gekuerzt in die Ablage — eine Regel, ein Ort.
            mitKanonischerAussage(await sichereDraftBilder(neuerEntwurf)),
            user.id,
            vorgangsId,
            { fortschreiben: rohFortschreiben === true },
          );
          // R-0169 (Nacharbeit 5): ein Word-Entwurf wird an eine Fassung gebunden.
          // NACHARBEIT 8 (bens F2): nicht mehr nur beim NEU angelegten Entwurf. Scheiterte das
          // Festschreiben oder Binden nach der Anlage, stand der Entwurf ohne Bezug im Bestand — und
          // die Wiederholung desselben Vorgangs (`angelegt === false`) gab ihn mit 200 zurück, als
          // wäre alles erledigt. Jetzt vervollständigt die Wiederholung die fehlende Bindung; ein
          // bereits gebundener Entwurf wird unverändert wiederverwendet (`dokumentHerkunftBinden`
          // bindet nie um). Erfolg meldet die Route erst, wenn der Entwurf den Bezug trägt — scheitert
          // das Binden erneut, antwortet sie mit dem Fehler statt mit dem ungebundenen Entwurf.
          const antwort =
            ausWord && !draft.dokumentHerkunft
              ? await anWordDokumentBinden({ capture, dokumente }, draft, dokumentId, user.id)
              : draft;
          // entscheidung:8b909a1e (Option A): die Oberfläche soll sagen können „war bereits
          // gespeichert, kein zweiter Eintrag". Der Statuscode allein erreicht sie nicht (der Client
          // liefert nur den Rumpf aus), deshalb steht die Auskunft als TRANSPORTFELD neben dem
          // Entwurf — nur bei einer Wiederholung, nie im gespeicherten Dokument.
          reply
            .code(angelegt ? 201 : 200)
            .send(
              angelegt
                ? antwort
                : { ...antwort, anlage: fortgeschrieben ? "fortgeschrieben" : "bestehend" },
            );
        } catch (error) {
          sendError(reply, error);
        }
      },
    );

    // ==========================================================================================
    // JOB 2613 D3 · POST /api/drafts/from-docx — die ganze Datei statt des HTML.
    // ==========================================================================================
    //
    // Nimmt die `.docx`-Bytes, verwandelt sie mit `extractDocxRich` (DERSELBE Kern wie der
    // Konsolenweg) in `bodyHtml` mit eingebetteten Bildern und legt darüber den Entwurf an.
    //
    // Die Antwort nennt die Bildzahl AUSDRÜCKLICH (`imagesEmbedded`), damit das Panel eine
    // ehrliche Meldung zeigen kann und nicht raten muss — „(n Bilder)" statt „fertig".
    app.post<{ Body: DocxDraftRequest }>(
      "/api/drafts/from-docx",
      {
        bodyLimit: DOCX_DRAFT_BODY_LIMIT,
        // JOB 2671 D1: der Slot-Claim ERSETZT `requireAuthedBeforeParse` nicht, er enthaelt ihn —
        // `docxOnRequest` ruft dieselbe `guards.requireUser` und weist anonym mit 401 ab, bevor
        // der Slot ueberhaupt beansprucht wird. Sonst koennte eine anonyme Flut den einen Platz
        // belegen, ohne je berechtigt zu sein.
        onRequest: docxOnRequest,
        onResponse: async (request: FastifyRequest): Promise<void> => {
          await docxFreigeben(request);
        },
        onError: async (request: FastifyRequest): Promise<void> => {
          await docxFreigeben(request);
        },
        errorHandler: docxDraftTooLargeErrorHandler,
      },
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        const {
          name,
          data,
          title,
          confidentiality,
          dokumentId: rohDokumentId,
          operationId,
        } = request.body ?? ({} as DocxDraftRequest);
        const expectedOwner = request.body?.expectedOwner;
        if (
          typeof expectedOwner === "string" &&
          expectedOwner.trim() &&
          expectedOwner.trim() !== user.id
        ) {
          reply.code(409).send({
            error: DRAFT_OWNER_MISMATCH,
            message: meldung("DRAFT_OWNER_MISMATCH", sprache(request)),
          });
          return;
        }
        if (operationId !== undefined && typeof operationId !== "string") {
          reply.code(400).send({ error: "BAD_REQUEST", message: "operationId muss Text sein." });
          return;
        }
        if (typeof data !== "string" || data.length === 0) {
          reply
            .code(400)
            .send({ error: "BAD_REQUEST", message: "Es wurden keine Dokumentbytes uebergeben." });
          return;
        }
        // R-0632: dieselbe Schärfe wie die Gestaltprüfung von `POST /api/drafts`
        // (`draft-payload-schema.ts`) — gültig oder abgewiesen, vor jeder Umwandlung.
        if (confidentiality !== undefined && !isValidConfidentiality(confidentiality)) {
          reply.code(400).send({
            error: "BAD_REQUEST",
            message: "confidentiality muss intern, vertraulich oder streng_vertraulich sein.",
          });
          return;
        }
        // R-0169 (Nacharbeit 5): dasselbe Tor wie an POST /api/drafts — vor jeder Umwandlung.
        const dokumentId = gelieferteDokumentId(rohDokumentId);
        if (await unbekannteDokumentkennung(dokumente, dokumentId)) {
          sendeUnbekannteDokumentkennung(reply);
          return;
        }
        // Nur `.docx`. Das alte Binärformat `.doc` liest mammoth nicht — eine ehrliche Absage ist
        // besser als ein leerer Entwurf.
        if (typeof name === "string" && name.length > 0 && !isDocxDocumentLike({ name })) {
          reply.code(415).send({
            error: "UNSUPPORTED_MEDIA_TYPE",
            message: "Nur .docx wird uebernommen. Es wurde kein Entwurf angelegt.",
          });
          return;
        }
        const bytes = Buffer.from(data, "base64");
        // JOB 2671 — DIE VORPRUEFUNG STEHT VOR mammoth, NICHT DANEBEN.
        //
        // Eine Zip-Bombe (300 MiB aus 1 KiB) faellt hier an ihren eigenen Groessenangaben, bevor
        // irgendetwas entpackt wird; ein Archiv ohne `word/document.xml` ist keine Serverstoerung,
        // sondern eine unlesbare Datei (415). Waere die Pruefung erst nach mammoth, haette der
        // Schaden bereits stattgefunden — dann pruefte sie nur noch das Ergebnis der Ueberlastung.
        const zip = await pruefeDocxZip(bytes, docxGrenzen);
        if (!zip.ok) {
          reply.code(zip.status).send({ error: zip.error, message: zip.message });
          return;
        }
        const puffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        // JOB 2671 D1: die Umwandlung laeuft im Slot mit Timeout; ein mammoth-Fehler ist eine
        // kaputte Datei (415), kein 500. Nur der Entwurfs-Anlage-Fehler darunter bleibt bei
        // `sendError` — der ist wirklich ein Serverfehler.
        let inhalt: Awaited<ReturnType<typeof extractDocxRich>> | string;
        // JOB 3229: derselbe Figure-/Beschriftungsweg wie beim Browser-Import.
        // "enabled" ist nur der Schalter für wrapImagesInFigures; der Wert wird nie gespeichert.
        //
        // JOB 3400 — DIE BILDBYTES GEHEN NICHT MEHR ROH DURCH. `mapImage` ist genau die Stelle, an
        // der der Browser sein Canvas-Downscale einhängt; serverseitig steht kein Canvas zur
        // Verfügung, deshalb `bildVerkleinerung` (services/app/src/import/bildverkleinerung.ts).
        // Es gibt danach GENAU EINEN Bildweg hier — die frühere Identitätsabbildung
        // `async (src) => src` ist ersetzt, nicht daneben stehen geblieben.
        //
        // `imageBudgetBytes` bleibt WEITERHIN ungesetzt, und das ist keine Nachlässigkeit: der
        // Budgetzweig (docx.ts:1199-1216) LÄSST überzählige Bilder WEG, statt sie zu verkleinern.
        // Verkleinern ist das Ziel, Weglassen war nie eines.
        const verkleinerung = bildVerkleinerung();
        const job =
          request.body.selection !== undefined
            ? extractDocxText(puffer as ArrayBuffer)
            : docxUmwandeln(puffer as ArrayBuffer, {
                mapImage: verkleinerung.mapImage,
                imageCaptionPlaceholder: "enabled",
              });
        docxJob = job;
        let timer: NodeJS.Timeout | null = null;
        const timeout = new Promise<"timeout">((resolve) => {
          timer = setTimeout(() => resolve("timeout"), docxUmwandlungTimeoutMs);
          timer.unref?.();
        });
        try {
          const ausgang = await Promise.race([job.then((r) => ({ reich: r })), timeout]);
          if (ausgang === "timeout") {
            // Der Slot bleibt belegt, bis mammoth fertig ist (Settle-Pflicht in `docxFreigeben`);
            // der Nutzer wartet nicht darauf.
            reply.code(503).header("retry-after", "30").send({
              error: "BUSY",
              message: DOCX_BUSY_MESSAGE,
            });
            return;
          }
          inhalt = ausgang.reich;
        } catch (error) {
          request.log.warn(
            { reason: error instanceof Error ? error.name : "unknown" },
            "docx-convert-failed",
          );
          reply.code(415).send({ error: "UNSUPPORTED_MEDIA_TYPE", message: DOCX_UNLESBAR_MESSAGE });
          return;
        } finally {
          if (timer !== null) {
            clearTimeout(timer);
          }
        }
        if (typeof inhalt === "string") {
          try {
            if (!deps.objects) throw new Error("Objektspeicher für das Word-Original fehlt.");
            const erzeugt = await createWordSelectionDraft(
              capture,
              deps.objects,
              user.id,
              request.body,
              bytes,
              inhalt,
              ((await deps.uploadLimits?.get()) ?? DEFAULT_UPLOAD_LIMITS).maxAttachmentBytes,
            );
            const draft = erzeugt.draft.dokumentHerkunft
              ? erzeugt.draft
              : await anWordDokumentBinden(
                  { capture, dokumente },
                  erzeugt.draft,
                  dokumentId,
                  user.id,
                );
            reply.code(erzeugt.angelegt ? 201 : 200).send({ ...draft, selectionEvidence: true });
          } catch (error) {
            if (error instanceof WordSelectionError) {
              reply
                .code(error.status)
                .send({ error: error.code, message: meldung(error.code, sprache(request)) });
            } else {
              sendError(reply, error);
            }
          }
          return;
        }
        const reich = inhalt;
        // JOB 3400 — DER AUSFALL WIRD BENANNT, NICHT GESCHLUCKT.
        //
        // ZUERST DIE WICHTIGSTE TATSACHE, und sie ist gemessen (Fälle F und G in
        // tests/m5c-b-bildbudget/grenzfaelle.test.ts): ES WIRD NICHTS ABGEWIESEN. Ein Bild, das
        // nicht abgeleitet werden konnte — defekt, unbekanntes Format, jenseits einer Grenze —
        // behält seine ORIGINALQUELLE und steht zeichengleich im Entwurf, so wie es ohne diesen
        // Durchgang dort gestanden hätte. Es gibt also keine stille Abweisung, weil es überhaupt
        // keine Abweisung gibt.
        //
        // Was der Nutzer bisher sah, sieht er unverändert: `imagesTotal` gegen `imagesEmbedded`
        // meldet weiterhin jeden ECHTEN Verlust (der Sanitizer verwirft z. B. EMF), und das Panel
        // baut daraus seinen Bilder-Satz (`taskpane.html`, `bilderSatz`).
        //
        // NEU und deshalb nicht nur im Protokoll: ob ein Bild verkleinert wurde oder seine Quelle
        // behalten hat, steht ab jetzt IN DER ANTWORT (`imagesShrunk`, `imagesKeptOriginal`,
        // `imageSkipReasons`, s. unten). Ein Protokolleintrag allein wäre für den Menschen am
        // Bildschirm unsichtbar gewesen — genau der Einwand des Prüfers.
        //
        // UND SEIT RUNDE 3 AUCH IM ENTWURF SELBST, an dem Bild, um das es geht: Die drei Felder
        // oben sind eine SUMME und mit der Antwort vorbei. Wer den Entwurf morgen öffnet, sieht
        // sonst nur ein Bild, das vielleicht angezeigt wird und vielleicht nicht.
        // `bildausfaelleVermerken` hängt den Grund in das `<figure>` des betroffenen Bildes —
        // gemessen in tests/m5c-b-bildbudget/ausfallhinweis.test.ts (H1: der Hinweis steht am
        // defekten Bild und NICHT am heilen daneben; H3: die Fussnote bleibt leer, statt den
        // Hinweis aufzunehmen). Ohne Ausfall ist das HTML zeichengleich zu vorher.
        const bildbericht = verkleinerung.bericht;
        if (bildbericht.uebersprungen.length > 0) {
          request.log.warn({ ...bildbericht }, "docx-bildverkleinerung-uebersprungen");
        }
        try {
          const bodyHtml = bildausfaelleVermerken(reich.html, bildbericht.ausfaelle);
          // WELCHE ZAHL DIE QUELLBILDER NENNT — und warum NICHT `reich.totalImages`:
          // Jenes Feld ist „aus Rueckwaertskompatibilitaet an den Budgetlauf gebunden"
          // und bleibt 0, wenn ohne Budget extrahiert wird. Der Vertrag
          // `imageTransfer` dagegen „zaehlt IMMER ehrlich" (ebenda).
          //
          // GEMESSEN, nicht gelesen (JOB 2613 D3, erster Testlauf): Bei einer .docx mit ZWEI
          // Bildern meldete `reich.totalImages` **0**, `reich.imageTransfer.totalImages` **2**.
          // Wer hier das falsche Feld nimmt, meldet dem Nutzer einen Bildverlust, den es nicht
          // gibt — oder verschweigt einen echten. Der Test W1 pinnt genau diese Wahl.
          const quellbilder = reich.imageTransfer.totalImages;
          // `exactOptionalPropertyTypes`: ein Feld fehlt entweder ganz oder trägt einen Wert —
          // ein ausdrückliches `undefined` ist hier ein Typfehler.
          const titelVorschlag = title ?? name?.replace(/\.docx$/i, "");
          const payload: DraftPayload = {
            ...(titelVorschlag ? { title: titelVorschlag } : {}),
            // JOB 2703 D2: der Word-Serverweg kuerzt mit DERSELBEN Funktion wie der Confluence-
            // Mapper — bis hierher ging `reich.text` ungekuerzt (30 KB) als Aussage in den Entwurf.
            statement: kernaussageAusKlartext(reich.text) || titelVorschlag || "",
            bodyHtml,
            origin: "word_addin",
            // R-0632 / N11 (BEN, Nacharbeit 10): die ausdrückliche Wahl aus dem Panel gilt. OHNE Wahl
            // gilt für diese ÜBERNAHME eines Word-Dokuments der Übernahme-Standard „intern" — Pedis
            // jüngere Entscheidung 23 (05.09.2026) für Word-/Dateiübernahmen, gespeichert als echte
            // Stufe und damit bis zum KI-Egress wirksam. ABGEGRENZT: das manuelle Erfassen (Blatt,
            // Arbeitsraum, `POST /api/drafts`) behält seine Pflicht zur ausdrücklichen Wahl (Q3,
            // N-0017/UX-05) — dort wird nichts vorbelegt.
            confidentiality: isValidConfidentiality(confidentiality)
              ? confidentiality
              : WORD_UEBERNAHME_STANDARD,
            // JOB 512 (R5): die Zahl der Bilder in der QUELLDATEI, vor jedem Budgetabzug. Der
            // Client entscheidet damit fail-closed, ob etwas verloren ging.
            sourceImageCount: quellbilder,
          };
          // AUFNAHME gesamt-bildbudget: die Obergrenzen des Dokuments (s. `pruefeDocxBildgrenzen`)
          // VOR `createDraft` — ein Entwurf, der beim Speichern oder Einreichen an 413 scheitern
          // würde, entsteht gar nicht erst, und der Aufrufer erfährt, welche Grenze griff. Gemessen
          // am gesäuberten Stand — derselbe Schritt wie `sanitizeDraftPayload` in createDraft
          // (capture/src/service.ts), der einen leeren Rumpf unberührt lässt.
          const gerissen = pruefeDocxBildgrenzen(quellbilder, {
            ...payload,
            bodyHtml: bodyHtml.trim() ? sanitizeHtml(bodyHtml) : bodyHtml,
          });
          if (gerissen) {
            request.log.warn(
              {
                grenze: gerissen.grenze,
                bilder: quellbilder,
                bytes: gerissen.bodyBytes,
                rumpf: gerissen.requestBytes,
              },
              "docx-bildgrenze-gerissen",
            );
            reply.code(413).send(gerissen);
            return;
          }
          // R-0169 (Nacharbeit 5): der neu angelegte Entwurf wird an die Fassung seines
          // Word-Dokuments gebunden (Akte neu, wenn das Dokument noch keine Kennung trägt).
          const erzeugt = await capture.createDraftVorgang(payload, user.id, operationId);
          const draft = erzeugt.draft.dokumentHerkunft
            ? erzeugt.draft
            : await anWordDokumentBinden(
                { capture, dokumente },
                erzeugt.draft,
                dokumentId,
                user.id,
              );
          // JOB 2912 D1 — DIE BILANZ WIRD AUF DEM STAND GEZOGEN, DER WIRKLICH GESPEICHERT WURDE.
          //
          // GEMESSEN, nicht gelesen: `createDraft` säubert `bodyHtml` mit dem Allowlist-Sanitizer
          // (`capture/src/service.ts:143` → `structure/src/sanitize.ts:106`). Der lässt als
          // `data:image` NUR png/jpeg/gif/webp durch. Ein Word-Bild im EMF/WMF-Format — der
          // Normalfall bei aus PDF/Excel/PowerPoint eingefügten Grafiken — wird dort STILL
          // verworfen; steht es in einer `figure`, bleibt allein die `figcaption` zurück.
          //
          // Wer wie bisher auf `reich.html` VOR dem Sanitizer zählt, meldet dem Panel „alles da",
          // während im Entwurf nichts mehr steht: `imagesEmbedded == imagesTotal`, also KEINE
          // Verlustmeldung. Genau daran ging Pedis Befund „nur Fußnoten kommen an" unbemerkt
          // vorbei. Gezählt wird deshalb auf `draft.payload.bodyHtml`.
          //
          // DAS BEHEBT DEN VERLUST NICHT — es macht ihn sichtbar. Die Rettung der EMF/WMF-Bilder
          // ist ein eigener Durchgang (JOB 2912 D2).
          const eingebettet = zaehleEingebetteteBilder(draft.payload.bodyHtml ?? "");
          reply.code(erzeugt.angelegt ? 201 : 200).send({
            ...draft,
            // Die Bildbilanz reist mit der Antwort, nicht nur im Entwurf: das Panel meldet damit
            // „(n Bilder)", und ein Verlust ist an Ort und Stelle sichtbar.
            imagesEmbedded: eingebettet,
            imagesTotal: quellbilder,
            imagesDropped: reich.imageTransfer.droppedImageBudget,
            // JOB 3400: die Bildableitung sagt in DERSELBEN Antwort, was sie getan und was sie
            // gelassen hat. Die drei Felder sind eine Zerlegung von `imagesTotal`, keine zweite
            // Bilanz: verkleinert + Quelle behalten = gesehene Bilder. `imageSkipReasons` nennt je
            // behaltenem Bild den Grund beim Namen („schon-klein-genug" ist etwas anderes als
            // „nicht-dekodierbar", und der Unterschied gehört nicht ins Protokoll allein).
            imagesShrunk: bildbericht.verkleinert,
            imagesKeptOriginal: bildbericht.uebersprungen.length,
            imageSkipReasons: bildbericht.uebersprungen,
          });
        } catch (error) {
          sendError(reply, error);
        }
      },
    );

    app.get<{ Params: { id: string } }>("/api/drafts/:id", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      const draft = await requireVisibleDraft(capture, request.params.id, user, reply, request);
      if (!draft) {
        return;
      }
      // AUFTRAG-mega20 Block D: DAS FORTSETZEN LÄUFT ÜBER DIE ANKERPRÜFUNG.
      //
      // `requireVisibleDraft` bleibt die SICHTBARKEITS-Entscheidung (404) und wird davon nicht
      // berührt. Was hier dazukommt, ist die INHALTS-Entscheidung: beruft sich der Entwurf auf ein
      // gesichertes Original, das es nicht mehr gibt, kommt sein Body NICHT zurück — sonst stünde
      // übernommener Dokumenttext ohne Herkunft im Editor und ließe sich von dort einreichen.
      // Der Aufrufer erfährt in `anchorsMissing` ausdrücklich, welche Originale fehlen; die
      // ausgeschriebene Abwägung steht in capture/src/service.ts bei `resumeDraft`.
      const fortsetzung = await capture.resumeDraft(request.params.id);
      if (!fortsetzung) {
        // JOB 3956 (Q9): DIESELBE LAGE WIE `requireVisibleDraft` OBEN, also derselbe Schlüssel —
        // zwischen dem Sichtbarkeitstor und hier kann der Entwurf verschwunden sein, und der Mensch
        // liest dann denselben Satz wie dort. Diese dritte Stelle desselben Ladewegs stand im
        // Auftrag nicht; sie stehen zu lassen hiesse, die englische Sitzung an einer von zwei
        // Zeilen derselben Route weiter deutsch zu bedienen (in der Rückgabe als ABWEICHUNG).
        reply
          .code(404)
          .send({ error: "NOT_FOUND", message: meldung("DRAFT_NOT_FOUND", sprache(request)) });
        return;
      }
      const sichtbar = await entwurfAusgabe(fortsetzung.draft, user);
      reply
        .code(200)
        .send(
          fortsetzung.anchorsMissing.length > 0
            ? { ...sichtbar, anchorsMissing: fortsetzung.anchorsMissing }
            : sichtbar,
        );
    });

    // ============================================================================================
    // JOB 1171 D1 (KA8 Stufe 1a) — DIE AUSKUNFT UEBER DEN NAECHSTEN SINNVOLLEN SCHRITT.
    // ============================================================================================
    //
    // KEIN SICHTBARER NUTZEN. Diese Route ist der Datenlieferant, nicht die Karte. Es gibt heute
    // keinen Aufrufer: die Clientverdrahtung ist Stufe 1a-b und wartet auf die Integration von
    // JOB 1164 D1 (`apps/web/src/api/types.ts` traegt dort einen zweiten, nicht integrierten
    // Stand), die Web-Karte ist Stufe 1b, die Panel-Karte Stufe 2.
    //
    // REINE LESUNG, und das ist die Zusage: kein Schreibpfad, keine Nebenwirkung, kein neuer
    // gespeicherter Zustand. `anchorsMissing` wird ueber `verifyDraftAnchors` GELESEN, nicht
    // geaendert. Dieselbe Berechtigung und dieselbe Sichtbarkeitsentscheidung wie die uebrigen
    // Entwurfsrouten — eine zweite Auffassung davon, wer einen Entwurf sehen darf, waere eine zu
    // viel (s. `canSeeDraft` oben).
    //
    // DER LEERFALL LIEFERT EIN LEERES OBJEKT, nicht `null` und nicht einen leeren String: ist kein
    // Schritt ableitbar, FEHLT der Schluessel. Ein gesetztes Feld ohne Wert waere eine Auskunft,
    // die so aussieht, als haette jemand nachgedacht. Geprueft wird das entsprechend mit dem
    // `in`-Operator und nicht gegen `undefined`.
    app.get<{ Params: { id: string } }>(
      "/api/drafts/:id/naechster-schritt",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        if (!(await requireVisibleDraft(capture, request.params.id, user, reply, request))) {
          return;
        }
        const schritt = await capture.naechsterSchrittFuerEntwurf(request.params.id);
        reply.code(200).send(schritt ? { naechsterSchritt: schritt } : {});
      },
    );

    // ============================================================================================
    // R-1133 — DIE DUPLIKATSFRAGE ÜBER DEN TECHNISCHEN ENTWURFSINDEX.
    // ============================================================================================
    //
    // Welche anderen Entwürfe tragen genau denselben Inhalt? Beantwortet über den Inhaltshash des
    // Index (`CaptureService.entwuerfeMitGleichemInhalt`), nicht über einen Rumpfvergleich.
    //
    // DIESELBE BERECHTIGUNG UND DIESELBE SICHTBARKEIT wie die übrigen Entwurfsrouten: erst
    // `requireVisibleDraft` für den gefragten Entwurf, dann `canSeeDraft` für JEDEN Treffer — ein
    // fremder privater Entwurf erscheint nicht, auch nicht als Zahl. Reine Lesung: die Antwort
    // führt Kennung und Titel und entscheidet nichts.
    app.get<{ Params: { id: string } }>(
      "/api/drafts/:id/gleicher-inhalt",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        if (!(await requireVisibleDraft(capture, request.params.id, user, reply, request))) {
          return;
        }
        const antwort = await capture.entwuerfeMitGleichemInhalt(
          request.params.id,
          (draft) => canSeeDraft(user, draft),
          (drafts) => entwuerfeAusgabe(drafts, user),
        );
        reply.code(200).send(antwort);
      },
    );

    app.put<{ Params: { id: string }; Body: DraftPayload & { expectedUpdatedAt?: unknown } }>(
      "/api/drafts/:id",
      // WP-D1c/WP-D1d: derselbe dokument-taugliche Cap + Auth-vor-Parsing wie POST — ein bildreicher
      // Entwurf wird auch beim Weiterbearbeiten/Speichern gesendet.
      { bodyLimit: DRAFTS_BODY_LIMIT, onRequest: requireAuthedBeforeParse },
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        // JOB 2690 D1 — dieselbe Pruefung wie bei POST, und hier wiegt sie schwerer.
        //
        // `continueDraft` merged den Rumpf ueber `Object.entries(changes)`
        // (capture/src/service.ts:381). Bei `null` wirft das einen TypeError, und der ging als
        // `{"error":"INTERNAL","message":"Unerwarteter Fehler."}` nach aussen — ein SERVERFEHLER
        // fuer eine Nutzereingabe. Genau diese Maskierung war der Befund; gemessen vor dieser Zeile.
        //
        // Die Pruefung laeuft VOR `requireVisibleDraft`: Ein formfehlerhafter Rumpf ist unabhaengig
        // davon falsch, ob der Entwurf existiert, und die Antwort soll die Eingabe benennen statt
        // nebenbei preiszugeben, welche Kennungen es gibt.
        const gestalt = validateDraftPayloadShape(request.body);
        if (!gestalt.ok) {
          reply.code(400).send({ error: "BAD_REQUEST", message: gestalt.message });
          return;
        }
        try {
          if (!(await requireVisibleDraft(capture, request.params.id, user, reply, request))) {
            return;
          }
          // JOB 2684 D1 (Review R2-17): `expectedUpdatedAt` ist KEIN Entwurfsfeld — es wird vor dem
          // Merge abgetrennt, sonst landete es als Nutzlast im Entwurf. Fehlt es, gilt der alte Weg.
          // (2684 D6: HINTER der Gestaltprüfung aus 2690, die Zusatzschlüssel unverändert durchreicht —
          // die Prüfung bleibt so, wie das Produkt sie hat; der Stand wird erst danach abgetrennt.)
          const { expectedUpdatedAt, ...payload } = gestalt.payload as DraftPayload & {
            expectedUpdatedAt?: unknown;
          };
          // Auch Speichern darf die unverändert aufbewahrte Chatfassung bei Entzug nicht durch
          // eine alte oder bereits reduzierte Clientdarstellung ersetzen.
          if (
            await chatVerarbeitungGesperrt(
              await capture.getDraft(request.params.id),
              user,
              reply,
              request,
            )
          )
            return;
          reply.code(200).send(
            await entwurfAusgabe(
              await capture.continueDraft(
                request.params.id,
                // JOB 2703 D2: auch beim Speichern — sonst holte der Speicherweg die ungekuerzte
                // Rohaussage des Clients an der Anlage vorbei in die Ablage.
                mitKanonischerAussage(await sichereDraftBilder(payload as DraftPayload)),
                user.id,
                {
                  expectedUpdatedAt: erwarteterStand(expectedUpdatedAt),
                },
              ),
              user,
            ),
          );
        } catch (error) {
          if (antwortBeiVeraltetemStand(reply, error)) {
            return;
          }
          sendError(reply, error);
        }
      },
    );

    // ============================================================================================
    // JOB 3668 — DER PAPIERKORB DER ENTWÜRFE. GLEICHE WORTE, GLEICHE REIHENFOLGE WIE BEIM
    // WISSENSOBJEKT (`ko-routes.ts:1717/1729/1741`).
    // ============================================================================================
    //
    // Pedi am 11.09.2026: *„Am schlimmsten finde ich, dass wir gleiche Funktionen anders behandeln
    // auf jeweiligen Seiten."* Deshalb heissen diese drei Adressen wörtlich wie ihre Vorbilder:
    // `…/trash` (Liste), `…/:id/restore` (zurückholen), `…/trash/:id` (endgültig).
    //
    // DIE EINE ABWEICHUNG, und sie ist die wichtige: DIE RECHTE. Der KO-Papierkorb verlangt
    // `users.manage` — er ist das Aufräumwerkzeug eines Admins über FREMDE Objekte. Dieser hier
    // ist die Rückholmöglichkeit eines Menschen für SEINE EIGENEN Entwürfe; Pedis Versprechen
    // lautet „wer löscht, kann zurückholen", nicht „wer löscht, bittet einen Admin". Deshalb
    // dieselbe Berechtigung (`ko.create`) und dieselbe Sichtbarkeitsregel (`canSeeDraft`) wie auf
    // allen anderen Entwurfsrouten. Der Papierkorb fügt damit KEINE Sichtbarkeit hinzu: wer einen
    // Entwurf sehen darf, sieht ihn auch dort — wer nicht, sieht ihn dort auch nicht.
    //
    // `/api/drafts/trash` UND `/api/drafts/:id` NEBENEINANDER: Fastifys Router zieht das statische
    // Segment dem Platzhalter vor, ein Entwurf mit der Kennung „trash" könnte die Liste also nicht
    // verdecken. Es ist dieselbe Konstellation, die `ko-routes.ts` seit SCRUM-422 fährt.
    app.get("/api/drafts/trash", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      try {
        // Die Eingrenzung geschieht IN DER ABLAGE (JOB 2696s Lehre) — ein Nicht-Admin bekommt
        // fremde Entwürfe gar nicht erst geladen; beim Admin nimmt `canSeeDraft` sie heraus
        // (Entscheidung `debbb8e8`, nur herrenloser Altbestand bleibt ihm). `canSeeDraft` bleibt trotzdem die Stelle, die
        // entscheidet: liefe beides je auseinander, fängt der Filter hier es ab. Eine
        // Sichtbarkeitsregel durch eine Ersparnis zu ersetzen wäre der falsche Handel.
        const geloescht = await capture.listTrashedDrafts(
          user.role === "admin" ? undefined : user.id,
        );
        // Pool-Auftrag (297afc57): der Papierkorb zeigt, was dieser Mensch löschen durfte — nur
        // eigene Entwürfe (und dem Admin herrenlosen Altbestand), nie fremde Pool-Entwürfe.
        // BPA-02: ein Entwurf aus einer Quelle mit entzogenem Leserecht steht ohne Inhalt da —
        // Kennung und Zeitpunkte, damit er endgültig gelöscht werden kann, und `quellsperre`.
        const eigene = geloescht.filter((draft) => canManageDraft(user, draft));
        const antwort = [];
        for (const draft of eigene) {
          antwort.push(
            (await entwurfGesperrt(draft))
              ? {
                  id: draft.id,
                  originalAuthor: draft.originalAuthor,
                  lastEditor: draft.lastEditor,
                  createdAt: draft.createdAt,
                  updatedAt: draft.updatedAt,
                  deletedAt: draft.deletedAt,
                  payload: {},
                  quellsperre: true,
                }
              : draft,
          );
        }
        reply.code(200).send(await entwuerfeAusgabe(antwort, user));
      } catch (error) {
        sendError(reply, error);
      }
    });

    app.post<{ Params: { id: string } }>("/api/drafts/:id/restore", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      try {
        // DIESELBE 404-ANTWORT WIE `requireVisibleDraft`, nur auf dem Papierkorb: Wer
        // ihn nicht sehen darf, erfährt auch hier nicht, dass es ihn gibt. `requireVisibleDraft`
        // selbst ist hier NICHT brauchbar — es liest über `getDraft`, und das gibt einen
        // getrashten Entwurf bewusst nicht heraus.
        const imPapierkorb = await requireVisibleTrashedDraft(
          capture,
          request.params.id,
          user,
          reply,
        );
        if (!imPapierkorb) {
          return;
        }
        // BPA-02: Wiederherstellen gäbe den gesperrten Inhalt zurück — erst nach Wiedererteilung.
        if (await entwurfGesperrt(imPapierkorb)) {
          sendeQuellsperre(reply);
          return;
        }
        reply
          .code(200)
          .send(await entwurfAusgabe(await capture.restoreDraft(request.params.id), user));
      } catch (error) {
        sendError(reply, error);
      }
    });

    app.delete<{ Params: { id: string } }>("/api/drafts/trash/:id", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      try {
        if (!(await requireVisibleTrashedDraft(capture, request.params.id, user, reply))) {
          return;
        }
        // DER ZWEITE GRIFF, und er kann den ersten nicht überspringen: `purgeTrashedDraft` verlangt
        // einen Eintrag im Papierkorb und antwortet sonst 404. Diese Adresse kann einen LEBENDEN
        // Entwurf also nicht unwiederbringlich entfernen.
        await capture.purgeTrashedDraft(request.params.id);
        reply.code(204).send();
      } catch (error) {
        sendError(reply, error);
      }
    });

    // ============================================================================================
    // AUFNAHME entwurf-in-gemeinsamen-pool-geben (R-2099, FR-CAP-06, Pedi `debbb8e8` „Beides").
    // ============================================================================================
    //
    // DIE BEWUSSTE HANDLUNG DES AUTORS: `{ imPool: true }` gibt genau diesen einen Entwurf in den
    // gemeinsamen Pool, `{ imPool: false }` nimmt ihn zurück. Ohne diesen Aufruf ist und bleibt jeder
    // Entwurf privat. Nur der Autor darf das (`nurAutor`, entscheidung:297afc57); ein anderer
    // Schreibberechtigter bekommt für einen fremden Pool-Entwurf 403, für einen privaten 404 wie
    // für eine unbekannte Kennung (R-0239). Ein Rumpf ohne Wahrheitswert ist ein Eingabefehler (400)
    // und wird geprüft, bevor überhaupt ein Entwurf gelesen wird.
    //
    // KEIN ZWEITER SPEICHER: das Feld steht am Entwurf derselben Ablage (`Draft.imPool`); Liste,
    // Editor und Anhänge lesen es über dieselbe eine Regel (`entwurfSichtbarFuer`).
    app.put<{ Params: { id: string }; Body: { imPool?: unknown } | null }>(
      "/api/drafts/:id/pool",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        const imPool = request.body?.imPool;
        // Der Satz kommt aus dem Katalog in der Sprache der Sitzung (Q9-Wächter,
        // `tests/q9-fremde-flaechen/keine-deutschen-literale.test.ts`: kein Meldungsliteral an
        // dieser Fläche). Nacharbeit 1: hier stand das Literal „imPool: true | false".
        if (typeof imPool !== "boolean") {
          reply.code(400).send({
            error: "BAD_REQUEST",
            message: meldung("DRAFT_POOL_INVALID", sprache(request)),
          });
          return;
        }
        try {
          if (
            !(await requireVisibleDraft(capture, request.params.id, user, reply, request, {
              nurAutor: true,
            }))
          ) {
            return;
          }
          reply
            .code(200)
            .send(
              await entwurfAusgabe(await capture.entwurfInPool(request.params.id, imPool), user),
            );
        } catch (error) {
          sendError(reply, error);
        }
      },
    );

    type LoeschAnfrage = { Params: { id: string }; Querystring: { expectedUpdatedAt?: unknown } };
    app.delete<LoeschAnfrage>("/api/drafts/:id", async (request, reply) => {
      const user = await guards.requirePermission("ko.create", request, reply);
      if (!user) {
        return;
      }
      try {
        // Pool-Auftrag (297afc57): Löschen bleibt beim Autor, auch bei einem Pool-Entwurf.
        const sichtbar = await requireVisibleDraft(
          capture,
          request.params.id,
          user,
          reply,
          request,
          {
            nurAutor: true,
          },
        );
        if (!sichtbar) {
          return;
        }
        // produkt:20261008:klara-aktionen (Nacharbeit 2): wahlweise derselbe Standvergleich wie beim
        // Speichern. Wer den gesehenen Stand mitgibt (Klaras Rückgängig), löscht nichts, was
        // inzwischen geändert wurde — 409 DRAFT_STALE, der Entwurf bleibt. Ohne Angabe wie bisher.
        // Nacharbeit 4 (Ben): der Vergleich läuft UNTEILBAR in der Ablage (`deleteWennStand`), nicht
        // hier vorab — eine Änderung zwischen Prüfung und Löschen kann so nicht mehr durchrutschen.
        const erwartet = erwarteterStand(request.query?.expectedUpdatedAt);
        // JOB 3668: DERSELBE ENDPUNKT, NEUE BEDEUTUNG — er legt den Entwurf in den Papierkorb,
        // statt ihn zu vernichten. Die Antwort bleibt 204, der Aufrufer merkt keinen Unterschied:
        // der Entwurf verschwindet aus `GET /api/drafts` wie zuvor. Geprüfte Aufrufer stehen in
        // der Rückgabe dieses Jobs. `user.id` reist mit, damit der Papierkorb sagen kann, WER
        // gelöscht hat — bis hierher wusste das niemand.
        await capture.deleteDraft(request.params.id, user.id, erwartet);
        reply.code(204).send();
      } catch (error) {
        // Verlorener Standvergleich: 409 DRAFT_STALE mit dem gespeicherten Stand, der Entwurf bleibt.
        if (antwortBeiVeraltetemStand(reply, error)) {
          return;
        }
        sendError(reply, error);
      }
    });

    // FR-CAP-07: Entwurf → Wissensobjekt; Autor = Originalautor (in toKoInput gesetzt).
    // SCRUM-395: optionaler Prüfer-Vorschlag beim Einreichen — wie bei POST /api/kos
    // (dedupliziert, ohne den Einreicher selbst; Benachrichtigung über FR-VAL-07).
    // ==============================================================================================
    // AUFTRAG-mega22 Block H — DER PROMOTE-WEG ÜBERLEBT DEN ANTWORTVERLUST.
    // ==============================================================================================
    //
    // DER BEFUND. Ein Antwortverlust erzeugt hier kein Duplikat und keinen Inhaltsverlust — der
    // Entwurf ist weg, das Wissensobjekt steht. Der Nutzer sieht aber 404 für einen GELUNGENEN
    // Vorgang. Das ist derselbe Mangel, den mega21 Block B für den Dokumentweg geschlossen hat, eine
    // Tür weiter. ben stuft den Weg als Nach-VIP-2 ein, SOFERN er nicht Teil des VIP-2-Drehbuchs
    // ist. Er ist es: der manuelle Entwurfs-Promote gehört zum Rundgang.
    //
    // ES IST DERSELBE VERTRAG, NICHT EIN ZWEITER: derselbe Vorgangsschlüssel (`operationId`,
    // `OPERATION_ID_PATTERN`), derselbe Nachschlag VOR allem Veränderlichen, derselbe Eigentümer-
    // und Abdruckvergleich (`adoptCreatedKo`, drei Tore), dieselben Fehlercodes
    // (`CREATE_ANCHOR_TAKEN`, `CREATE_REPAIR_REQUIRED`, `IDEMPOTENCY_PAYLOAD_MISMATCH`).
    //
    // WAS NICHT ÜBERTRAGBAR WAR, einzeln benannt statt stillschweigend weggelassen:
    //
    //   1. `draftPayload` IST HIER OPTIONAL, auf dem Dokumentweg ist es Pflicht (mega22 Block C).
    //      Der Grund ist kein Nachlassen, sondern ein Unterschied im Vertrag: der Dokumentweg hat
    //      einen ZWEITEN Inhaltskanal (`create`) und musste deshalb erzwingen, dass der Abdruck
    //      überhaupt Inhalt sieht. Der Promote-Weg hat gar keinen Client-Inhaltskanal — sein Inhalt
    //      IST der adressierte Entwurf. Deshalb geht `draftId` in den Abdruck (dieselbe Antwort auf
    //      SB-D wie dort), und mitgeliefertes `draftPayload` geht zusätzlich hinein.
    //   2. ES GIBT KEINE KOMPENSIERENDE RÜCKNAHME und damit keinen `repair_required`, den DIESER
    //      Weg erzeugen könnte. `create` bleibt nach dem Insert bewusst untransaktional
    //      (WP-SHIP8-CLOSE-5); ein Zustand `repair_required` kann hier also nur von einem Objekt
    //      stammen, das der Dokumentweg hinterlassen hat. Das Tor wird trotzdem durchlaufen — es
    //      auszulassen hiesse, denselben Vorgang an zwei Türen verschieden zu beurteilen.
    //   3. `operationId` IST OPTIONAL, auf dem Dokumentweg ist es Pflicht. Ohne Schlüssel verhält
    //      sich die Route EXAKT wie vorher (kein Vorgang, kein Nachschlag, keine Adoption). Das ist
    //      eine bewusste Abwägung: `POST /api/drafts/:id/promote` ist ein länger bestehender
    //      öffentlicher Vertrag mit Aufrufern ausserhalb dieser Oberfläche, und ein hartes 400 für
    //      einen fehlenden Schlüssel bräche sie ohne Not. Der Preis ist benannt: wer ohne Schlüssel
    //      promotet, bekommt die alte Zusage — 404 nach Antwortverlust.
    //
    // ==============================================================================================
    // AUFTRAG-mega23 Block A — DIE KORREKTUR EINER BEHAUPTUNG, DIE HIER STAND.
    // ==============================================================================================
    //
    // AN DIESER STELLE STAND: „Die Oberfläche schickt ihn ausnahmslos (Capture.tsx,
    // CaptureFrontDoor.tsx)." FÜR DIE VORDERTÜR WAR DAS OBJEKTIV FALSCH. `CaptureFrontDoor.tsx`
    // verdrahtete `promoteDraft: (id) => endpoints.drafts.promote(id)`, und der Clientvertrag in
    // `lib/captureFrontDoor.ts` kannte nur `promoteDraft(id)` — weder Schlüssel noch Stand reisten
    // mit. Der Satz hat einen ungeprüften Zustand als geprüft aussehen lassen; das ist selbst ein
    // Befund und nicht nur der Rahmen eines Befundes.
    //
    // SEIT mega23 Block A schickt die Vordertür beides. Der Satz ist damit wahr — aber er bleibt
    // eine Behauptung ÜBER FREMDE DATEIEN, und genau daran ist er das erste Mal gescheitert. Er
    // steht deshalb nicht mehr allein hier, sondern ist GEPINNT: `tests/capture/promote-operation-
    // callers.test.ts` liest beide Aufrufstellen und schlägt fehl, sobald eine den Schlüssel
    // wieder weglässt.
    //
    // OB DER SCHLÜSSEL PFLICHT WERDEN SOLL: NEIN, nicht in dieser Runde — und der Grund ist ein
    // anderer als „es gibt noch einen Aufrufer". Auf DIESEM Weg kann ein fehlender Schlüssel
    // KEINE Dublette erzeugen: der Promote verbraucht einen ADRESSIERTEN Entwurf, und nach einem
    // gelungenen Lauf ist der weg — der Wiederholversuch scheitert an 404 statt ein zweites Objekt
    // anzulegen. Der Preis der Optionalität ist also eine unschöne Fehlermeldung, kein
    // Integritätsschaden. Auf dem Dokumentweg ist er Pflicht, weil `create` dort OHNE Entwurf
    // laufen kann und ein zweiter Lauf tatsächlich ein zweites Objekt erzeugte. Ein 400 hier
    // bräche demgegenüber jeden nicht-Oberflächen-Aufrufer dieser Route (der Bestand solcher
    // Aufrufer ist nicht inventarisiert) — acht Tage vor VIP-2, ohne Integritätsgewinn.
    app.post<{
      Params: { id: string };
      Body: {
        reviewerIds?: string[];
        operationId?: string;
        draftPayload?: DraftPayload;
        // JOB 2684 D1: der Stand, den der Client beim Laden gesehen hat — der Promote ist die
        // teuerste Stelle für einen stillen Überschreiber (das Wissensobjekt entstünde aus dem
        // alten Text). Optional, damit Aufrufer ohne Stand weiter funktionieren.
        expectedUpdatedAt?: unknown;
      } | null;
    }>(
      "/api/drafts/:id/promote",
      // JOB 2656 D4 — HIER ENDETE PEDIS WEG, und zwar bevor eine einzige Fachzeile lief.
      //
      // `POST /api/drafts` (Z. 245) und `PUT /api/drafts/:id` (Z. 415) tragen den
      // dokument-tauglichen Deckel seit WP-D1c/WP-D1d. Das Einreichen trug ihn NICHT — es blieb
      // auf Fastifys Vorgabe von 1 MiB. Ein bildreicher Entwurf liess sich damit anlegen und
      // speichern, aber nicht einreichen: Der Rumpf reist beim Promote MIT (der Stand geht hinter
      // dem serverseitigen Nachschlag, siehe `promoteDraft` in CaptureFrontDoor), und genau dort
      // wies ihn Fastify ab.
      //
      // GEMESSEN, nicht hergeleitet — am gedrueckten Knopf, vor diesem Fix:
      //   {"statusCode":413,"code":"FST_ERR_CTP_BODY_TOO_LARGE","error":"Payload Too Large"}
      // (tests/capture/job2656-d4-einreichen-knopf-mounted.test.tsx, Fall F1)
      //
      // `onRequest` steht aus demselben Grund hier wie an den beiden anderen Routen: AUTH VOR
      // BODY-PARSING. Ohne ihn laedt ein Unangemeldeter erst megabyteweise Rumpf hoch, bevor er
      // die Abweisung bekommt.
      { bodyLimit: DRAFTS_BODY_LIMIT, onRequest: requireAuthedBeforeParse },
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        // Die Nacharbeiten NACH dem Verbrauch des Entwurfs — EINE Stelle für den ersten Lauf und
        // für jede Wiederholung desselben Vorgangs (Nachschlag unten).
        //
        // AUFNAHME gesamt-entwurf-einreichen (Ben Runde 2, F1): JEDER SCHRITT LIEST ZUERST SEINE
        // EIGENE WIRKUNG. Bricht ein Lauf an irgendeiner Stelle ab — beim Verbrauch, bei der
        // Zuweisung, beim Prüf-Vermerk —, antwortet er 500, und die Wiederholung holt genau das
        // nach, was im Bestand fehlt: keine Zuweisung für einen genannten Prüfer → zuweisen; eine
        // Zuweisung, deren Benachrichtigung noch aussteht → benachrichtigen; kein Prüf-Vermerk → vermerken und einreihen; Vermerk `pending`, aber
        // nicht in der Warteschlange → einreihen. Was schon wirkt, läuft kein zweites Mal. Damit
        // gilt ein Vorgang erst dann als erfolgreich (200/201), wenn alle Folgen im Bestand stehen.
        const nacharbeiten = async (koId: string, reviewerIds: string[] | undefined) => {
          const stand = await ko.get(koId);
          if (!stand) {
            // Das Objekt ist inzwischen fort (Papierkorb): nichts mehr nachzuholen.
            return undefined;
          }
          const reviewers = [...new Set(reviewerIds ?? [])].filter((id) => id !== user.id);
          // Ben Lauf :3 Runde 1 (B2): „Zuweisung vorhanden" beweist nicht, dass die Prüferin
          // benachrichtigt ist. Jede Zuweisung dieses Wegs trägt deshalb ihren eigenen
          // Benachrichtigungsstand und wird EINZELN benachrichtigt und abgehakt. Scheitert die
          // zweite Zuweisung, holt die Wiederholung die Benachrichtigung der ersten nach; scheitert
          // ein Versand, bleibt genau diese Zuweisung „ausstehend". Bleibt nur: Versand gelungen,
          // Abhaken gescheitert → die Wiederholung schickt diese eine Mail ein zweites Mal (lieber
          // doppelt als nie).
          //
          // ALTBESTAND (Ben Lauf :3 Runde 2, B2-R): eine Zuweisung ohne Benachrichtigungsstand
          // stammt aus dem früheren Ablauf. Dort galt fest: zuweisen → benachrichtigen → Prüf-
          // Vermerk. Steht der Vermerk (`stand.aiCheck`, gelesen VOR diesem Lauf), ist der frühere
          // Lauf über die Benachrichtigung hinausgekommen; fehlt er, brach er davor ab, und die
          // feldlose Zuweisung gilt als noch zu benachrichtigen.
          if (reviewers.length > 0) {
            await validation.zuweisenBeimEinreichen(koId, reviewers, user.id);
            for (const prueferin of await validation.nochZuBenachrichtigen(koId, reviewers, {
              altbestandBenachrichtigt: stand.aiCheck !== undefined,
            })) {
              await notifyAssignment?.(koId, [prueferin]);
              await validation.benachrichtigungErledigt(koId, prueferin);
            }
          } else {
            // R-1655: niemand benannt → an die schnellsten Prüfer des Themas routen.
            await routeNeuesObjekt?.(koId, user);
          }
          // WP-SUBMIT-ASYNC (Pedis R3, 21.07.): wie beim direkten Einreichen — kein synchroner
          // detect*-Lauf mehr vor der Antwort; nur der Prüf-Job wird vermerkt und der Worker
          // arbeitet ihn danach ab (dieselben Erkennungs-Pfade, Status im Board sichtbar).
          // Wie in ko-routes: die Antwort trägt den Vermerk ehrlich mit (aiCheck pending);
          // Nachlesen VOR dem enqueue → deterministischer Job-Start in der Antwort.
          // R-0658: dieselbe Regel wie am direkten Einreichen (`ko-routes.ts`) — ein Objekt in
          // Schutzdaten-Quarantäne geht nicht in die KI-Prüfung, auch nicht bei der Wiederholung.
          if (!aiCheckWorker || inSchutzdatenQuarantaene(stand)) {
            return undefined;
          }
          if (stand.aiCheck) {
            // Schon vermerkt. Steht er noch aus und liegt nicht in der Warteschlange, brach der
            // frühere Lauf zwischen Vermerk und Einreihen ab — dann (und nur dann) einreihen.
            if (stand.aiCheck.status === "pending" && !aiCheckWorker.has(koId)) {
              aiCheckWorker.enqueue(koId, stand.aiCheck.koVersion);
            }
            return reviewers.length > 0 ? ((await ko.get(koId)) ?? stand) : stand;
          }
          await ko.markAiCheckPending(koId);
          const vermerkt = await ko.get(koId);
          // WP-SHIP8-CLOSE-2 (bens F3): Zielversion des frischen Vermerks synchron mitgeben —
          // die Overflow-Eviction schließt hart versionsgebunden ab (kein unversionierter Write).
          aiCheckWorker.enqueue(koId, vermerkt?.aiCheck?.koVersion);
          return vermerkt;
        };
        // aufnahme:20260922:gesamt-wissensprojekte (Nacharbeit 8): mit gewähltem Space hält der
        // Promote von der Vorlagenprüfung bis zur Zuordnung dieselbe Sperre wie die Spacelöschung.
        return capture.withPromotionLock(request.params.id, async (promotion) => {
          let spaceSperreFrei: (() => void) | undefined;
          try {
            const body = request.body ?? {};
            const operationId = typeof body.operationId === "string" ? body.operationId.trim() : "";
            // ------------------------------------------------------------------------------
            // DER NACHSCHLAG STEHT VOR ALLEM VERÄNDERLICHEN — und das ist hier keine Feinheit,
            // sondern der ganze Block: `requireVisibleDraft` unten antwortet nach einem gelungenen
            // ersten Lauf mit 404, weil der Entwurf dann GELÖSCHT ist. Stünde der Nachschlag darunter,
            // liefe die Adoptionsmechanik im echten Klickpfad ins Leere — genau der Fehler, den
            // mega21 Block B auf dem Dokumentweg beseitigt hat.
            // ------------------------------------------------------------------------------
            let fingerprint = "";
            if (operationId) {
              fingerprint = createOperationFingerprint({
                // AUFTRAG-mega22 Block C, hier ebenso: der Request VERBRAUCHT diesen Entwurf. Zwei
                // Anfragen, die verschiedene Entwürfe verbrauchen, sind nicht derselbe Vorgang.
                draftId: request.params.id,
                // K8 (document-create.ts): die Schreibladung semantiktreu, `fehlt` ≠ `leer`.
                inhalt: alsSchreibpatch(body.draftPayload ?? null),
                reviewerIds: alsMenge(body.reviewerIds),
                weg: "promote",
              });
              const replay = await ko.lookupDocumentCreate(operationId, {
                actor: user.id,
                fingerprint,
              });
              if (replay) {
                // AUFNAHME gesamt-entwurf-einreichen (R-0036, R-0058) — KEIN GEISTER-ENTWURF UND
                // KEIN OBJEKT OHNE PRÜFUNG. Anlage, Verbrauch und Nacharbeiten sind getrennte
                // Schritte in verschiedenen Modulen; brach der erste Lauf nach der Anlage ab, stand
                // das Objekt womöglich neben seinem Entwurf, ohne Prüfer und ohne Prüf-Job. Die
                // Wiederholung DESSELBEN Vorgangs holt jeden fehlenden Schritt nach — jeder prüft
                // seine eigene Wirkung (`nacharbeiten`), der Verbrauch greift bei einem schon
                // entfernten Entwurf ins Leere, die Ablage ist ein Upsert. Nach einem vollständigen
                // ersten Lauf bewirkt die Wiederholung deshalb nichts. Der Abdruck enthält `draftId`,
                // ein fremder Entwurf wird also nie getroffen.
                // (tests/entwurf-einreichen/kein-geister-entwurf.test.ts)
                await capture.entwurfVerbraucht(request.params.id);
                const nachgeholt = await nacharbeiten(replay.id, body.reviewerIds);
                // 200 statt 201: derselbe Vorgang, aber das Objekt entsteht NICHT jetzt.
                reply.code(200).send(nachgeholt ?? replay);
                // R-0658: ein Objekt in Schutzdaten-Quarantäne kommt nicht in die Ähnlichkeitsablage.
                if (!inSchutzdatenQuarantaene(replay)) {
                  await indexKoForDuplicatePrefilter(replay, semanticPrefilter);
                }
                return;
              }
            }
            // Pool-Auftrag (297afc57): Einreichen bleibt beim Autor, auch bei einem Pool-Entwurf —
            // geprüft VOR jedem Schreiben, ein abgewiesener Aufruf ändert weder Entwurf noch Bestand.
            const currentDraft = await requireVisibleDraft(
              capture,
              request.params.id,
              user,
              reply,
              request,
              { nurAutor: true },
            );
            if (!currentDraft) return;
            if (currentDraft.wordOriginalId) {
              reply.code(409).send({
                error: "WORD_ORIGINAL_REQUIRED",
                message: meldung("WORD_ORIGINAL_REQUIRED", sprache(request)),
              });
              return;
            }
            if (await chatVerarbeitungGesperrt(currentDraft, user, reply, request)) return;
            const expectedUpdatedAt = erwarteterStand(body.expectedUpdatedAt);
            if (body.draftPayload !== undefined) {
              const gestalt = validateDraftPayloadShape(body.draftPayload);
              if (!gestalt.ok) {
                reply.code(400).send({ error: "BAD_REQUEST", message: gestalt.message });
                return;
              }
              // JOB 2703 D2: der Einreichen-Weg schreibt den Stand mit — auch hier kanonisch gekuerzt,
              // sonst kaeme die Rohaussage der Vordertuer beim Einreichen ins Wissensobjekt.
              await capture.continueDraft(
                request.params.id,
                mitKanonischerAussage(gestalt.payload),
                user.id,
                {
                  expectedUpdatedAt,
                  promotion,
                },
              );
            } else if (expectedUpdatedAt !== undefined) {
              await capture.requireFresh(request.params.id, expectedUpdatedAt);
            }
            // BPA-02: kein Wissensobjekt aus einer Quelle mit entzogenem Leserecht — vor jeder Anlage.
            if (await entwurfGesperrt(await capture.getDraft(request.params.id))) {
              sendeQuellsperre(reply);
              return;
            }
            if (
              await chatVerarbeitungGesperrt(
                await capture.getDraft(request.params.id),
                user,
                reply,
                request,
              )
            )
              return;
            const input = await capture.toKoInput(request.params.id);
            // produkt:20261007:templates-default: dieselbe Einreichprüfung wie an `POST /api/kos`,
            // gegen den GESPEICHERTEN Vorlagenbezug (der mitgeschickte Stand ist oben schon gemischt).
            // Scheitert sie, bleibt der Entwurf mit allen Werten stehen — es entsteht nichts.
            const rohBezug = (await capture.getDraft(request.params.id))?.payload.vorlage;
            spaceSperreFrei = await deps.vorlagenEinreichung?.halte(rohBezug);
            const vorlagenEntscheid = await deps.vorlagenEinreichung?.pruefe(
              rohBezug,
              { bodyHtml: input.bodyHtml, category: input.category, tags: input.tags },
              user,
            );
            if (vorlagenEntscheid && !vorlagenEntscheid.ok) {
              reply.code(vorlagenEntscheid.status).send({
                error: vorlagenEntscheid.error,
                message: vorlagenEntscheid.message,
                ...(vorlagenEntscheid.befunde ? { befunde: vorlagenEntscheid.befunde } : {}),
              });
              return;
            }
            // WP-RETEST7 R6: author IMMER aus einem echten Nutzer — normal der Originalautor des
            // Entwurfs (FR-CAP-07); trägt ein Altbestands-Entwurf KEINEN originalAuthor (leer),
            // wird ehrlich der EINREICHENDE Session-Nutzer gesetzt statt eines leeren author-Felds
            // (Pedis Befund: Validierungskarte ohne „von …").
            //
            // AUFTRAG-mega22 Block H: der VORGANG reist mit, wenn einer mitgeschickt wurde — und der
            // Eigentümer ist der EINREICHENDE Nutzer, nicht `input.author`. Das ist genau die Trennung
            // aus mega21 Block A: ein Admin darf einen fremden Entwurf einreichen; das Wissensobjekt
            // trägt dann den Originalautor, der VORGANG aber gehört dem Admin, der ihn gestartet hat.
            const created = await ko.create(
              { ...input, author: input.author.trim() ? input.author : user.id },
              ...(operationId
                ? ([{ id: operationId, actor: user.id, fingerprint }] as const)
                : ([] as const)),
            );
            // JOB 3668 — HIER WIRD NICHT GELÖSCHT, HIER WIRD VERBRAUCHT. Der Entwurf ist gerade zum
            // Wissensobjekt geworden; läge er danach im Papierkorb, liesse er sich wiederherstellen
            // und stünde als Dublette neben dem Objekt aus ihm — mit Inhalt, aber ohne dessen
            // Prüfung und Historie. Deshalb der eigene Weg `entwurfVerbraucht` (hart) und nicht
            // `deleteDraft` (weich). Es sind zwei verschiedene Vorgänge, die nur zufällig beide
            // dazu führen, dass der Entwurf aus der Liste verschwindet.
            // produkt:20261007:templates-default: Vorlage/Fassung vermerken, ggf. in den gewählten
            // Space legen. Eine Nacharbeit: scheitert sie, steht das Objekt trotzdem, und die Antwort
            // sagt es (`vorlagenVermerk`).
            // aufnahme:20260922:gesamt-wissensprojekte (Nacharbeit 8): AUSNAHME ist die Space-
            // Zuordnung — misslingt sie, ist die Anlage zurückgenommen, die Antwort 409, und der
            // Entwurf bleibt bestehen (deshalb steht dieser Schritt VOR dem Verbrauch des Entwurfs).
            let vorlagenVermerk: "fehlgeschlagen" | undefined;
            if (vorlagenEntscheid?.ok && vorlagenEntscheid.bezug) {
              try {
                await deps.vorlagenEinreichung?.vermerke(created.id, vorlagenEntscheid.bezug, user);
              } catch (fehlerWert) {
                if (fehlerWert instanceof VorlagenSpaceFehler) {
                  reply.code(409).send({
                    error: fehlerWert.code,
                    message: VORLAGE_SPACE_KONFLIKT_TEXT,
                  });
                  return;
                }
                request.log.warn({ err: fehlerWert, event: "vorlagen-vermerk" }, "Vorlagenvermerk");
                vorlagenVermerk = "fehlgeschlagen";
              }
            }
            // Der Beitrag trägt seinen Space — die übrigen Nacharbeiten brauchen die Sperre nicht.
            spaceSperreFrei?.();
            await capture.entwurfVerbraucht(request.params.id);
            // R-0658: ein Objekt in Schutzdaten-Quarantäne geht weder in die KI-Prüfung
            // (`nacharbeiten`) noch in die Ähnlichkeitsablage (unten). Die Warnung reist als
            // `schutzdatenQuarantaene` in der 201-Antwort an das Blatt.
            const inQuarantaene = inSchutzdatenQuarantaene(created);
            // Nur wenn der Vermerk den Space gesetzt hat, wird neu gelesen — sonst wie bisher.
            const imSpace = vorlagenEntscheid?.ok && Boolean(vorlagenEntscheid.bezug?.spaceId);
            const submitted =
              (await nacharbeiten(created.id, body.reviewerIds)) ??
              (imSpace ? await ko.get(created.id) : undefined) ??
              created;
            reply.code(201).send(vorlagenVermerk ? { ...submitted, vorlagenVermerk } : submitted);
            // Weg 3 (B6): Einbettung + Ablage NACH der Antwort — der Nutzer wartet nie darauf. Flag aus
            // = No-op; Fehler brechen den (bereits gesendeten) Submit nie. await nur zur deterministischen
            // Fertigstellung der Ablage, nicht zur Client-Latenz (201 ist schon raus).
            if (!inQuarantaene) {
              await indexKoForDuplicatePrefilter(created, semanticPrefilter);
            }
          } catch (error) {
            // JOB 2684 D1: ein veralteter Stand ist ein Konflikt, kein Eingabefehler — 409, und es ist
            // NICHTS entstanden (der Vergleich steht vor `continueDraft` und vor `ko.create`).
            if (antwortBeiVeraltetemStand(reply, error)) {
              return;
            }
            sendError(reply, error);
          } finally {
            spaceSperreFrei?.();
          }
        });
      },
    );
  };
}
