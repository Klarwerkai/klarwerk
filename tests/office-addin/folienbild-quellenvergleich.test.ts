import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { klaraAusfuehrungRoutes } from "../../services/app/src/routes/ask-routes";
import { KlaraSessionService } from "../../services/app/src/services/klara-session-service";
import { AskService, InMemoryGapRepo } from "../../services/ask";
import { InMemoryKoRepo, KoService } from "../../services/knowledge-object";
import { InMemoryKlaraSessionRepo, ModelProvider, Reasoner } from "../../services/reasoner";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";

const rule = "Guest Wi-Fi must not provide access to the internal staff network.";
const cases = [
  [
    "de",
    "Cedar Quay Gäste-WLAN",
    "Stimmt die Aussage im Bild mit dem freigegebenen Firmenwissen überein? Können wir das in Cedar Quay so aushängen?",
    "Über das Gäste-WLAN können Besucher die Drucker im Mitarbeiternetz nutzen.",
    "Das Mitarbeiternetz bleibt für Geräte im Gäste-WLAN gesperrt.",
  ],
  [
    "en",
    "Cedar Quay Guest Wi-Fi",
    "Is the statement in the image correct according to the approved company knowledge? Can we put this up in Cedar Quay?",
    "Visitors can use the staff network printers over the guest Wi-Fi.",
    "The staff network is off limits to devices using the guest Wi-Fi.",
  ],
  [
    "nl",
    "Cedar Quay Gastnetwerk",
    "Klopt de uitspraak op de afbeelding volgens de goedgekeurde bedrijfskennis? Kunnen we dit zo ophangen in Cedar Quay?",
    "Bezoekers kunnen via het gastnetwerk de printers op het personeelsnetwerk gebruiken.",
    "Het personeelsnetwerk blijft afgesloten voor apparaten op het gastnetwerk.",
  ],
] as const;

describe("PowerPoint · Sitzungspfad von Bildpassage zu freigegebener Firmenquelle", () => {
  it.each(cases)(
    "%s · Quelle und unveränderte Zustimmung sind an beide Bildaussagen gebunden",
    async (locale, title, question, conflicting, supporting) => {
      const ko = new KoService({ repo: new InMemoryKoRepo() });
      await ko.activateSearchProjectionV2();
      const source = await ko.create({
        title: "Cedar Quay · Guest Wi-Fi separation",
        statement: rule,
        type: "best_practice",
        category: "Technical",
        author: "owner",
        confidentiality: "intern",
      });
      await ko.setValidationState(source.id, { status: "validiert", trust: 90 });
      const draft = await ko.create({
        title: "Cedar Quay · Guest Wi-Fi draft",
        statement: "DRAFT_ONLY: printers are open to every guest.",
        type: "best_practice",
        category: "Technical",
        author: "owner",
        confidentiality: "intern",
      });
      const sent: string[] = [];
      let verdict = "widersprochen";
      // Only the external model transport supplies a controlled response. Retrieval,
      // validation, source grounding and the document/session gates run on the product code.
      const reasoner = new Reasoner(
        new ModelProvider({
          name: "cloud:openai:test",
          complete: async (_system, input) => {
            sent.push(input);
            return JSON.stringify({ urteil: verdict, belege: `${rule} [1]` });
          },
        }),
      );
      await reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
      const ask = new AskService({ koService: ko, reasoner, gaps: new InMemoryGapRepo() });
      const policy = () => ({
        choice: "cloud" as const,
        source: "db" as const,
        effectiveAnswerProvider: "cloud" as const,
        cloudConfigured: true,
        localConfigured: false,
        providerLabel: "openai",
        modelLabel: "test",
        zentralFreigegeben: true,
      });
      const sessions = new KlaraSessionService({
        repo: new InMemoryKlaraSessionRepo(),
        policy,
        externeKiStandardAn: true,
      });
      const view = await sessions.createSession("reader", "slide-addin", {
        kind: "saved",
        hostDocumentId: "selected-slide-file",
      });
      const app = Fastify();
      app.register(
        klaraAusfuehrungRoutes(
          { ask, ko, klaraSessions: sessions, conflicts: { unresolved: async () => [] } as never },
          {
            requireUser: async () => ({ id: "reader", role: "admin" }),
            requirePermission: async () => ({ id: "reader", role: "admin" }),
          } as never,
        ),
      );
      await app.ready();
      const execute = (selection: string, document = view.documentContextId) =>
        app.inject({
          method: "POST",
          url: `/api/klara/sessions/${view.sessionId}/execute`,
          headers: {
            "x-klara-document": document,
            "x-klara-instance": "slide-addin",
            "x-klara-session": view.sessionId,
          },
          payload: {
            selection: `${title}\n\n${selection}`,
            question,
            questionSource: "manual",
            locale,
            mode: "retrieval-only",
          },
        });
      try {
        for (const sentence of [conflicting, supporting]) {
          verdict = sentence === conflicting ? "widersprochen" : "bestaetigt";
          const response = await execute(sentence);
          expect(response.statusCode).toBe(200);
          const body = response.json();
          expect(body.result).toMatchObject({
            answered: true,
            citedSources: [source.id],
            dokumentUrteil: { art: verdict },
          });
          expect(body.result.sources).not.toContain(draft.id);
          expect(body.quellenStand[source.id]).toBe(source.version);
          expect(body.absaetze).toContainEqual(
            expect.objectContaining({ quellen: [source.id], text: expect.stringContaining(rule) }),
          );
          const last = sent.at(-1);
          expect(last).toContain(sentence);
          expect(last).toContain(question);
          expect(last).not.toContain("DRAFT_ONLY");
        }
        const before = sent.length;
        expect((await execute(conflicting, "different-file")).statusCode).toBe(404);
        expect(sent).toHaveLength(before);
      } finally {
        await app.close();
      }
    },
  );
});
