// SCRUM-367 / AG-11 / FR-RBAC-04 / NFR-SEC-04: maschinenlesbarer RBAC-Route-Guard-Audit.
//
// Diese Datei ist die ERWARTETE Schutz-Matrix aller HTTP-Routen (App + Auth + Composition-Root).
// Der begleitende Test (route-guard-audit.test.ts) scannt die ECHTEN Route-Quelldateien und vergleicht
// die tatsächlich verdrahtete Schutzart gegen diese Erwartung. So ist AG-11 (RBAC-Vollabdeckung) als
// Regression belegt: Eine neue/umgehängte/herabgestufte Route bricht den Test, statt unbemerkt zu
// bleiben. Reine Daten + ein dateibasierter Scanner — kein laufender Server, kein DOM.

import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { pfadVon, zeichenkettenKonstanten } from "./schnittstellenErhebung";

// Schutzarten:
//  - "public"             : bewusst ohne Auth (Begründung in REASONS Pflicht).
//  - "auth"               : jeder angemeldete Nutzer (requireUser).
//  - "admin"              : nur Admin (requireAdmin der Auth-Routen).
//  - <Permission>         : serverseitige Rechteprüfung (requirePermission).
//  - "action-dispatched"  : ein Endpunkt mit mehreren Aktionen, jede mit eigener Rechteprüfung
//                           (z. B. PUT /api/kos/:id) — nie öffentlich.
//  - "dienst-schluessel"  : nur ein Dienst-Schlüssel kommt durch (kein Menschenkonto): der Handler
//                           weist alles ab, was nicht `authKind === "addon"` mit `principal.dienst`
//                           ist; das Recht je Route steht in `DIENST_ROUTEN` (dienst-schluessel.ts).
//                           R-1165: eingeführt für `/mcp` (R-0713) — vorher las der Scanner diese
//                           Route als „öffentlich" bzw. gar nicht.
//  - "verzeichnis"        : R-0556 — nur mit dem Verzeichnisschlüssel des Unternehmensverzeichnisses
//                           (requireVerzeichnisSchluessel, SCIM). Kein Nutzerkonto, aber auch nie
//                           öffentlich: ohne Schlüssel 401, ohne konfigurierten Schlüssel gar keine Route.
// "wopi-zugangsmarke": importierter Tokenprüfer im gebundenen onRequest-Callback mit 401-Rückweg.
export type Protection =
  | "public"
  | "auth"
  | "admin"
  | "verzeichnis"
  | "ko.read"
  | "ko.create"
  | "ko.validate"
  | "ko.assign"
  // JOB 4151: das Recht, zwei Wissenseinträge fachlich zu verbinden (controller/admin).
  | "ko.relate"
  | "conflict.resolve"
  | "users.manage"
  | "action-dispatched"
  | "dienst-schluessel"
  | "wopi-zugangsmarke";

export const KNOWN_PERMISSIONS: readonly Protection[] = [
  "ko.read",
  "ko.create",
  "ko.validate",
  "ko.assign",
  "ko.relate",
  "conflict.resolve",
  "users.manage",
];

export const MUTATING_METHODS = ["POST", "PUT", "DELETE", "PATCH"] as const;

export interface ScannedRoute {
  method: string;
  url: string;
  protection: Protection;
  file: string;
}

const ROUTE_RE = /app\.(get|post|put|delete|patch)\b/g;

// Die Schutzart eines Quelltextstücks — dieselbe Regel für den Block-Scanner unten und für die
// selbst erhobenen Registrierungen aus `schnittstellenErhebung.ts` (R-1165). Herausgezogen, nicht
// verändert: zwei Fassungen dieser Regel wären zwei Urteile über dieselbe Route.
//
// `helferRuempfe`: die Rümpfe der dateilokalen Helfer, die der Block aufruft. Sie zählen NUR für die
// Dienst-Schlüssel-Tür und NUR, wenn der Block selbst sonst öffentlich wäre — die übrigen Regeln
// bleiben Zeichen für Zeichen am Block, damit keine bestehende Zeile ihre Schutzart wechselt.
export function schutzartVon(block: string, helferRuempfe: readonly string[] = []): Protection {
  const protection = schutzartAmBlock(block);
  if (protection !== "public") {
    return protection;
  }
  const mitHelfern = [block, ...helferRuempfe].join("\n");
  if (/authKind\s*!==\s*"addon"/.test(mitHelfern) && /\.principal\.dienst\b/.test(mitHelfern)) {
    return "dienst-schluessel";
  }
  return protection;
}

function schutzartAmBlock(block: string): Protection {
  const perms = [...block.matchAll(/requirePermission\("([a-z.]+)"/g)].map((x) => x[1] ?? "");
  let protection: Protection;
  if (perms.length === 1) {
    protection = perms[0] as Protection;
  } else if (perms.length > 1) {
    protection = "action-dispatched";
  } else if (/requireAdmin\(/.test(block)) {
    protection = "admin";
  } else if (/requireUser\(/.test(block)) {
    protection = "auth";
  } else if (/requireVerzeichnisSchluessel\(/.test(block)) {
    protection = "verzeichnis";
  } else if (/resolveAskUser\(/.test(block)) {
    // Add-on-API (KLARWERK_ADDON_API): resolveAskUser erzwingt in BEIDEN Zweigen ko.read — Flag AN +
    // gültiger Add-in-Key liefert einen synthetischen viewer (RBAC viewer = EXAKT ko.read), sonst
    // unverändert der Session-Guard requirePermission("ko.read"). Also niemals öffentlich.
    protection = "ko.read";
  } else {
    protection = "public";
  }
  return protection;
}

// Scannt eine einzelne Quelldatei: findet jede Routen-Registrierung, ihre URL und die im
// Handler-Block verwendete Schutzart. Der Block endet am tatsächlichen Registrierungsaufruf;
// nachfolgende Helfer gehören nicht zu seinem Handler.
//
// R-1165: Dieser Scanner bleibt die Grundlage von `scanAllRoutes()` — und damit der Laufzeitproben,
// die jede gefundene öffentliche Route gegen `buildApp` anklopfen (tests/demo-zugang-gaeste/). Er
// überspringt eine URL, die er nicht liest, weiterhin STILL. Dass dadurch keine Route aus der
// Prüfung fällt, hält die selbst erhobene Grundmenge (`erhebeSchnittstellen`) in
// route-guard-audit.test.ts fest: sie liest den ganzen Server und meldet jede Lücke mit Datei und
// Zeile.
//
// R-1165 (Nacharbeit 1): DIE URL KOMMT AUS DEM ERSTEN ARGUMENT, nicht aus dem ersten `"/…"` im
// Block. Gemessen am integrierten Hauptstand: `mcp-routes.ts` registriert `app.post(MCP_PFAD, …)`;
// der Scanner nahm das erste Literal im Block — `"/api/ask"` aus der internen Weiterleitung — und
// führte damit eine zweite, öffentliche `POST /api/ask`, die in `scanAllRoutes()` die echte
// überschrieb. Jetzt: Literal oder Konstante derselben Datei im ersten Argument; was nicht in die
// alte Zeichenklasse passt (`/addin/*`), bleibt wie bisher draußen — das deckt die selbst erhobene
// Grundmenge. Die bisherige Dienst-Schlüssel-Helferregel (`zugang`) bleibt vorrangig.
// Bleibt ein Call public, folgen die direkt aufgerufenen RBAC-Helfer am AST.
export function scanRouteFile(text: string, file: string): ScannedRoute[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const konstanten = zeichenkettenKonstanten(sf);
  const urlAn = new Map<number, string>();
  const endeAn = new Map<number, number>();
  const aufrufAn = new Map<number, ts.CallExpression>();
  const helfer = new Map<string, ts.Node>();
  const besuche = (n: ts.Node): void => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) &&
      n.expression.expression.text === "app"
    ) {
      const url = pfadVon(n.arguments[0], konstanten);
      if (url !== undefined) {
        urlAn.set(n.getStart(sf), url);
        endeAn.set(n.getStart(sf), n.getEnd());
        aufrufAn.set(n.getStart(sf), n);
      }
    }
    if (ts.isFunctionDeclaration(n) && n.name && n.body) {
      helfer.set(n.name.text, n.body);
    }
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
    ) {
      helfer.set(n.name.text, n.initializer.body);
    }
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  const marks: { method: string; idx: number }[] = [];
  let m: RegExpExecArray | null;
  // Frischer Regex-Zustand je Aufruf (g-Flag teilt lastIndex).
  const re = new RegExp(ROUTE_RE.source, "g");
  // biome-ignore lint/suspicious/noAssignInExpressions: idiomatischer Regex-Scan
  while ((m = re.exec(text))) {
    marks.push({ method: (m[1] ?? "").toUpperCase(), idx: m.index });
  }
  const out: ScannedRoute[] = [];
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    if (!mark) {
      continue;
    }
    const end = endeAn.get(mark.idx) ?? mark.idx;
    const block = text.slice(mark.idx, end);
    const url = urlAn.get(mark.idx) ?? "(unknown)";
    if (!/^\/[A-Za-z0-9/:_.-]+$/.test(url)) {
      continue;
    }
    const aufgerufen = [...helfer.entries()]
      .filter(([name]) => new RegExp(`(^|[^\\w$.])${name.replace(/\$/g, "\\$")}\\(`).test(block))
      .map(([, rumpf]) => rumpf.getText(sf));
    const direkt = schutzartVon(block, aufgerufen);
    const aufruf = aufrufAn.get(mark.idx);
    const bisher =
      direkt === "public" && aufruf ? schutzartLokalerRechtehelfer(aufruf, helfer) : direkt;
    const protection =
      bisher === "public" && aufruf && hatWopiZugangsmarke(aufruf, sf, file)
        ? "wopi-zugangsmarke"
        : bisher;
    const nachpruefung =
      protection === "action-dispatched" && aufruf
        ? schutzartNachpruefung(aufruf, sf, file)
        : undefined;
    out.push({ method: mark.method, url, protection: nachpruefung ?? protection, file });
  }
  return out;
}

// Nur nach bisherigem public: echte Aufrufe lokaler Helfer, keine Textköder oder Nachbarn.
// Jeder gesammelte Helferrumpf zählt einmal; seine Permission-Aufrufe bleiben einzeln erhalten.
function schutzartLokalerRechtehelfer(
  aufruf: ts.CallExpression,
  helfer: ReadonlyMap<string, ts.Node>,
): Protection {
  const namen: string[] = [];
  const sammleAufrufe = (n: ts.Node): void => {
    if (ts.isFunctionDeclaration(n)) return;
    if (
      ts.isVariableDeclaration(n) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
    ) {
      return;
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      namen.push(n.expression.text);
    }
    ts.forEachChild(n, sammleAufrufe);
  };
  sammleAufrufe(aufruf);

  const permissions: string[] = [];
  const liesWachen = (n: ts.Node): void => {
    if (ts.isFunctionLike(n)) return;
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === "requirePermission"
    ) {
      const recht = n.arguments[0];
      if (recht && ts.isStringLiteral(recht) && /^[a-z.]+$/.test(recht.text)) {
        permissions.push(recht.text);
      }
    }
    ts.forEachChild(n, liesWachen);
  };
  for (const [name, rumpf] of helfer) {
    if (namen.includes(name)) liesWachen(rumpf);
  }
  if (permissions.length > 1) return "action-dispatched";
  return (permissions[0] as Protection | undefined) ?? "public";
}

// Begrenzter syntaktischer Beleg: gebundener onRequest-Callback, echter Tokenport,
// dessen const-Ergebnis unmittelbar bei !gueltig mit 401 und return verworfen wird.
// Keine transitive Kontrollfluss- oder allgemeine Sicherheitszusage.
function hatWopiZugangsmarke(aufruf: ts.CallExpression, sf: ts.SourceFile, file: string): boolean {
  const nennt = (n: ts.BindingName, name: string): boolean =>
    ts.isIdentifier(n)
      ? n.text === name
      : n.elements.some((e) => !ts.isOmittedExpression(e) && nennt(e.name, name));
  const bindung = (name: string, ort: ts.Node): ts.Node | undefined => {
    for (let scope: ts.Node | undefined = ort.parent; scope; scope = scope.parent) {
      if (ts.isFunctionLike(scope)) {
        const parameter = scope.parameters.find((p) => nennt(p.name, name));
        if (parameter) return parameter;
        if (
          (ts.isFunctionExpression(scope) || ts.isFunctionDeclaration(scope)) &&
          scope.name?.text === name
        )
          return scope;
      }
      if (
        ts.isCatchClause(scope) &&
        scope.variableDeclaration &&
        nennt(scope.variableDeclaration.name, name)
      )
        return scope.variableDeclaration;
      if (
        (ts.isForOfStatement(scope) || ts.isForInStatement(scope) || ts.isForStatement(scope)) &&
        scope.initializer &&
        ts.isVariableDeclarationList(scope.initializer)
      ) {
        const d = scope.initializer.declarations.find((d) => nennt(d.name, name));
        if (d) return d;
      }
      if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
      const funde: ts.Node[] = [];
      for (const s of scope.statements) {
        if (ts.isVariableStatement(s)) {
          for (const d of s.declarationList.declarations) if (nennt(d.name, name)) funde.push(d);
        } else if (
          (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) &&
          s.name?.text === name
        ) {
          funde.push(s);
        } else if (ts.isImportDeclaration(s)) {
          if (s.importClause?.name?.text === name) funde.push(s.importClause);
          const imports = s.importClause?.namedBindings;
          if (imports && ts.isNamedImports(imports)) {
            for (const e of imports.elements) if (e.name.text === name) funde.push(e);
          }
          if (imports && ts.isNamespaceImport(imports) && imports.name.text === name) {
            funde.push(imports);
          }
        }
      }
      if (funde.length) return funde.length === 1 ? funde[0] : undefined;
    }
    return undefined;
  };
  const konstante = (n: ts.Node | undefined): n is ts.VariableDeclaration =>
    !!n &&
    ts.isVariableDeclaration(n) &&
    ts.isVariableDeclarationList(n.parent) &&
    (n.parent.flags & ts.NodeFlags.Const) !== 0;
  const entpacke = (n: ts.Expression): ts.Expression => {
    let cursor = n;
    while (
      ts.isParenthesizedExpression(cursor) ||
      ts.isAsExpression(cursor) ||
      ts.isSatisfiesExpression(cursor)
    ) {
      cursor = cursor.expression;
    }
    return cursor;
  };
  const beschrieben = (deklaration: ts.Node): boolean => {
    let ja = false;
    const links = (n: ts.Expression): void => {
      let cursor = n;
      while (ts.isPropertyAccessExpression(cursor) || ts.isElementAccessExpression(cursor)) {
        cursor = cursor.expression;
      }
      if (ts.isIdentifier(cursor) && bindung(cursor.text, cursor) === deklaration) ja = true;
    };
    const suche = (n: ts.Node): void => {
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        n.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      )
        links(n.left);
      if (
        (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
        (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        links(n.operand);
      }
      if (ts.isDeleteExpression(n)) links(n.expression);
      ts.forEachChild(n, suche);
    };
    suche(sf);
    return ja;
  };
  const loese = (ausdruck: ts.Expression): ts.Node | undefined => {
    const n = entpacke(ausdruck);
    if (!ts.isIdentifier(n)) return n;
    const d = bindung(n.text, n);
    if (!d || beschrieben(d)) return undefined;
    return konstante(d) && ts.isIdentifier(d.name) && d.initializer ? entpacke(d.initializer) : d;
  };
  const optionenArg = aufruf.arguments[1];
  const optionen = optionenArg && loese(optionenArg);
  if (
    !optionen ||
    !ts.isObjectLiteralExpression(optionen) ||
    optionen.properties.some(ts.isSpreadAssignment)
  )
    return false;
  const option = optionen.properties.filter(
    (p) =>
      ts.isPropertyAssignment(p) &&
      (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) &&
      p.name.text === "onRequest",
  );
  const eintrag = option[0];
  if (option.length !== 1 || !eintrag || !ts.isPropertyAssignment(eintrag)) return false;
  const callback = loese(eintrag.initializer);
  if (
    !callback ||
    !(
      ts.isArrowFunction(callback) ||
      ts.isFunctionExpression(callback) ||
      ts.isFunctionDeclaration(callback)
    ) ||
    !callback.body ||
    !ts.isBlock(callback.body)
  )
    return false;
  const antwortParameter = callback.parameters[1];
  if (!antwortParameter || !ts.isIdentifier(antwortParameter.name) || beschrieben(antwortParameter))
    return false;
  const istAntwort = (n: ts.Expression): boolean =>
    ts.isIdentifier(n) && bindung(n.text, n) === antwortParameter;
  const sendet401 = (n: ts.Expression): boolean => {
    if (
      !ts.isCallExpression(n) ||
      !ts.isPropertyAccessExpression(n.expression) ||
      n.expression.name.text !== "send"
    )
      return false;
    const code = n.expression.expression;
    if (!ts.isCallExpression(code)) return false;
    const status = code.arguments[0];
    return (
      ts.isPropertyAccessExpression(code.expression) &&
      code.expression.name.text === "code" &&
      istAntwort(code.expression.expression) &&
      code.arguments.length === 1 &&
      !!status &&
      ts.isNumericLiteral(status) &&
      status.text === "401"
    );
  };
  const verwirft = (n: ts.Statement): boolean => {
    const s = ts.isBlock(n) ? n.statements : [n];
    const erst = s[0];
    if (s.length === 1 && erst && ts.isReturnStatement(erst) && erst.expression) {
      return sendet401(erst.expression);
    }
    const ende = s[1];
    return (
      s.length === 2 &&
      !!erst &&
      ts.isExpressionStatement(erst) &&
      sendet401(erst.expression) &&
      !!ende &&
      ts.isReturnStatement(ende) &&
      (!ende.expression || istAntwort(ende.expression))
    );
  };
  const istPort = (n: ts.Expression): boolean => {
    if (!ts.isCallExpression(n) || !ts.isIdentifier(n.expression) || n.arguments.length !== 4)
      return false;
    const d = bindung(n.expression.text, n.expression);
    if (
      !d ||
      !ts.isImportSpecifier(d) ||
      d.isTypeOnly ||
      beschrieben(d) ||
      (d.propertyName ?? d.name).text !== "pruefeZugangsmarke"
    )
      return false;
    const importsatz = d.parent.parent.parent;
    return (
      ts.isImportDeclaration(importsatz) &&
      !importsatz.importClause?.isTypeOnly &&
      ts.isStringLiteral(importsatz.moduleSpecifier) &&
      resolve(dirname(file), importsatz.moduleSpecifier.text).replace(/\.(?:[cm]?js|ts)$/, "") ===
        resolve("services/app/src/office-wopi")
    );
  };
  const saetze = callback.body.statements;
  for (let i = 0; i + 1 < saetze.length; i++) {
    const s = saetze[i];
    if (s && (ts.isReturnStatement(s) || ts.isThrowStatement(s))) break;
    if (!s || !ts.isVariableStatement(s) || s.declarationList.declarations.length !== 1) continue;
    const ergebnis = s.declarationList.declarations[0];
    if (
      !konstante(ergebnis) ||
      !ts.isIdentifier(ergebnis.name) ||
      !ergebnis.initializer ||
      !istPort(entpacke(ergebnis.initializer)) ||
      beschrieben(ergebnis)
    )
      continue;
    const wenn = saetze[i + 1];
    if (!wenn || !ts.isIfStatement(wenn)) continue;
    const bedingung = entpacke(wenn.expression);
    if (
      !ts.isPrefixUnaryExpression(bedingung) ||
      bedingung.operator !== ts.SyntaxKind.ExclamationToken
    )
      continue;
    const wert = bedingung.operand;
    if (
      ts.isPropertyAccessExpression(wert) &&
      wert.name.text === "gueltig" &&
      ts.isIdentifier(wert.expression) &&
      bindung(wert.expression.text, wert.expression) === ergebnis &&
      verwirft(wenn.thenStatement)
    )
      return true;
  }
  return false;
}

// Nur eine belegte Wiederprüfung derselben Eingangswache, keine Permission-Deduplizierung.
// Der lokale Verbraucher muss nach einem await den Callback auswerten, bei !frisch abbrechen
// und erst danach auf derselben Reply-Bindung senden. Begrenztes Syntaxmuster, keine Pfaddominanz.
function schutzartNachpruefung(
  aufruf: ts.CallExpression,
  sf: ts.SourceFile,
  file: string,
): Protection | undefined {
  type Funktion = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration;
  const istFunktion = (n: ts.Node | undefined): n is Funktion =>
    !!n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n));
  const entpacke = (n: ts.Expression): ts.Expression => {
    let cursor = n;
    while (
      ts.isParenthesizedExpression(cursor) ||
      ts.isAsExpression(cursor) ||
      ts.isSatisfiesExpression(cursor) ||
      ts.isAwaitExpression(cursor)
    )
      cursor = cursor.expression;
    return cursor;
  };
  const nennt = (n: ts.BindingName, name: string): boolean =>
    ts.isIdentifier(n)
      ? n.text === name
      : n.elements.some((e) => !ts.isOmittedExpression(e) && nennt(e.name, name));
  const bindung = (name: string, ort: ts.Node): ts.Node | undefined => {
    for (let scope: ts.Node | undefined = ort.parent; scope; scope = scope.parent) {
      if (ts.isFunctionLike(scope)) {
        const p = scope.parameters.find((p) => nennt(p.name, name));
        if (p) return p;
        if (
          (ts.isFunctionExpression(scope) || ts.isFunctionDeclaration(scope)) &&
          scope.name?.text === name
        )
          return scope;
      }
      if (
        ts.isCatchClause(scope) &&
        scope.variableDeclaration &&
        nennt(scope.variableDeclaration.name, name)
      )
        return scope.variableDeclaration;
      if (
        (ts.isForOfStatement(scope) || ts.isForInStatement(scope) || ts.isForStatement(scope)) &&
        scope.initializer &&
        ts.isVariableDeclarationList(scope.initializer)
      ) {
        const d = scope.initializer.declarations.find((d) => nennt(d.name, name));
        if (d) return d;
      }
      if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
      const funde: ts.Node[] = [];
      for (const s of scope.statements) {
        if (ts.isVariableStatement(s)) {
          for (const d of s.declarationList.declarations) if (nennt(d.name, name)) funde.push(d);
        } else if (
          (ts.isFunctionDeclaration(s) ||
            ts.isClassDeclaration(s) ||
            ts.isTypeAliasDeclaration(s) ||
            ts.isInterfaceDeclaration(s)) &&
          s.name?.text === name
        )
          funde.push(s);
        else if (ts.isImportDeclaration(s)) {
          if (s.importClause?.name?.text === name) funde.push(s.importClause);
          const imports = s.importClause?.namedBindings;
          if (imports && ts.isNamedImports(imports)) {
            for (const e of imports.elements) if (e.name.text === name) funde.push(e);
          }
          if (imports && ts.isNamespaceImport(imports) && imports.name.text === name)
            funde.push(imports);
        }
      }
      if (funde.length) return funde.length === 1 ? funde[0] : undefined;
    }
    return undefined;
  };
  const konstante = (n: ts.Node | undefined): n is ts.VariableDeclaration =>
    !!n &&
    ts.isVariableDeclaration(n) &&
    ts.isIdentifier(n.name) &&
    ts.isVariableDeclarationList(n.parent) &&
    (n.parent.flags & ts.NodeFlags.Const) !== 0;
  const identisch = (n: ts.Expression | undefined, d: ts.Node): boolean => {
    const e = n && entpacke(n);
    return !!e && ts.isIdentifier(e) && bindung(e.text, e) === d;
  };
  const schreibCache: { d: ts.Node; felder: boolean; ja: boolean }[] = [];
  const geschrieben = (d: ts.Node, felder = false): boolean => {
    const bekannt = schreibCache.find((x) => x.d === d && x.felder === felder);
    if (bekannt) return bekannt.ja;
    let ja = false;
    const suche = (n: ts.Node): void => {
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        n.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      ) {
        let links = entpacke(n.left);
        if (felder)
          while (ts.isPropertyAccessExpression(links) || ts.isElementAccessExpression(links))
            links = links.expression;
        if (ts.isIdentifier(links) && bindung(links.text, links) === d) ja = true;
      }
      ts.forEachChild(n, suche);
    };
    suche(sf);
    schreibCache.push({ d, felder, ja });
    return ja;
  };
  const wert = (n: ts.Expression | undefined): ts.Node | undefined => {
    if (!n) return undefined;
    const e = entpacke(n);
    if (!ts.isIdentifier(e)) return e;
    const d = bindung(e.text, e);
    if (!d || geschrieben(d, true)) return undefined;
    return konstante(d) && d.initializer ? entpacke(d.initializer) : d;
  };
  const funktion = (n: ts.Expression | undefined): Funktion | undefined => {
    const f = wert(n);
    return istFunktion(f) && f.body ? f : undefined;
  };
  const echteGuards = (d: ts.Node): boolean => {
    if (
      !ts.isParameter(d) ||
      !d.type ||
      !ts.isTypeReferenceNode(d.type) ||
      !ts.isIdentifier(d.type.typeName)
    )
      return false;
    const typ = bindung(d.type.typeName.text, d.type.typeName);
    if (!typ || !ts.isImportSpecifier(typ) || (typ.propertyName ?? typ.name).text !== "Guards")
      return false;
    const importsatz = typ.parent.parent.parent;
    return (
      ts.isImportDeclaration(importsatz) &&
      ts.isStringLiteral(importsatz.moduleSpecifier) &&
      resolve(dirname(file), importsatz.moduleSpecifier.text).replace(/\.(?:[cm]?js|ts)$/, "") ===
        resolve("services/app/src/http")
    );
  };
  const permissionCalls = (n: ts.Node): ts.CallExpression[] => {
    const calls: ts.CallExpression[] = [];
    const suche = (x: ts.Node): void => {
      if (
        ts.isCallExpression(x) &&
        ts.isPropertyAccessExpression(x.expression) &&
        x.expression.name.text === "requirePermission"
      )
        calls.push(x);
      ts.forEachChild(x, suche);
    };
    suche(n);
    return calls;
  };
  const alle = permissionCalls(aufruf);
  if (
    alle.length !== 2 ||
    [...aufruf.getText(sf).matchAll(/requirePermission\("([a-z.]+)"/g)].length !== 2
  )
    return undefined;
  const guard = (n: ts.Expression, req: ts.ParameterDeclaration, rep: ts.ParameterDeclaration) => {
    const call = entpacke(n);
    if (
      !ts.isCallExpression(call) ||
      !ts.isPropertyAccessExpression(call.expression) ||
      call.expression.name.text !== "requirePermission" ||
      !ts.isIdentifier(call.expression.expression) ||
      call.arguments.length !== 3
    )
      return undefined;
    const recht = call.arguments[0];
    const receiver = bindung(call.expression.expression.text, call.expression.expression);
    if (
      !recht ||
      !ts.isStringLiteral(recht) ||
      !KNOWN_PERMISSIONS.includes(recht.text as Protection) ||
      !receiver ||
      !echteGuards(receiver) ||
      geschrieben(receiver, true) ||
      !identisch(call.arguments[1], req) ||
      !identisch(call.arguments[2], rep) ||
      geschrieben(req) ||
      geschrieben(rep, true)
    )
      return undefined;
    return { call, receiver, recht: recht.text as Protection };
  };
  const rueckkehr = (n: ts.Statement, rep?: ts.ParameterDeclaration): boolean => {
    const s = ts.isBlock(n) ? n.statements : [n];
    const r = s[0];
    return (
      s.length === 1 &&
      !!r &&
      ts.isReturnStatement(r) &&
      (!r.expression || (!!rep && identisch(r.expression, rep)))
    );
  };
  const negativ = (n: ts.Expression, d: ts.Node): boolean => {
    const e = entpacke(n);
    return (
      ts.isPrefixUnaryExpression(e) &&
      e.operator === ts.SyntaxKind.ExclamationToken &&
      identisch(e.operand, d)
    );
  };
  type Feld = { key: string; value: ts.Expression };
  const felder = (n: ts.Expression | undefined): Feld[] | undefined => {
    const e = wert(n);
    if (!e || !ts.isObjectLiteralExpression(e)) return undefined;
    const out: Feld[] = [];
    for (const p of e.properties) {
      if (ts.isSpreadAssignment(p)) {
        const x = entpacke(p.expression);
        const a = ts.isConditionalExpression(x) ? felder(x.whenTrue) : felder(x);
        const b = ts.isConditionalExpression(x) ? felder(x.whenFalse) : [];
        if (!a || !b) return undefined;
        out.push(...a, ...b);
      } else if (
        ts.isPropertyAssignment(p) &&
        (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
      ) {
        out.push({ key: p.name.text, value: p.initializer });
      } else if (ts.isShorthandPropertyAssignment(p)) out.push({ key: p.name.text, value: p.name });
      else return undefined;
    }
    return out;
  };
  const optionen = felder(aufruf.arguments[1]);
  const hook = optionen?.filter((p) => p.key === "preValidation");
  const hookFeld = hook?.[0];
  const h = hookFeld && funktion(hookFeld.value);
  const handler = funktion(aufruf.arguments[2]);
  if (!hook || hook.length !== 1 || !h?.body || !ts.isBlock(h.body) || !handler?.body)
    return undefined;
  const eingangReq = h.parameters[0];
  const eingangRep = h.parameters[1];
  const handlerReq = handler.parameters[0];
  const handlerRep = handler.parameters[1];
  if (!eingangReq || !eingangRep || !handlerReq || !handlerRep) return undefined;
  const eingaenge: NonNullable<ReturnType<typeof guard>>[] = [];
  for (let i = 0; i + 1 < h.body.statements.length; i++) {
    const s = h.body.statements[i];
    const wenn = h.body.statements[i + 1];
    if (!s || !ts.isVariableStatement(s) || s.declarationList.declarations.length !== 1) continue;
    const d = s.declarationList.declarations[0];
    if (
      !konstante(d) ||
      !d.initializer ||
      !ts.isAwaitExpression(d.initializer) ||
      !wenn ||
      !ts.isIfStatement(wenn)
    )
      continue;
    const g = guard(d.initializer, eingangReq, eingangRep);
    if (
      g &&
      negativ(wenn.expression, d) &&
      rueckkehr(wenn.thenStatement, eingangRep) &&
      !geschrieben(d)
    )
      eingaenge.push(g);
  }
  const eingang = eingaenge[0];
  if (eingaenge.length !== 1 || !eingang || !alle.includes(eingang.call)) return undefined;
  let andereWache = false;
  const weitere = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const name = n.expression.name.text;
      if (/^(requireUser|requireAdmin|requireVerzeichnisSchluessel|resolveAskUser)$/.test(name))
        andereWache = true;
      if (
        ts.isIdentifier(n.expression.expression) &&
        bindung(n.expression.expression.text, n.expression.expression) === eingang.receiver &&
        name !== "requirePermission"
      )
        andereWache = true;
    }
    ts.forEachChild(n, weitere);
  };
  weitere(aufruf);
  if (andereWache) return undefined;
  const istPortzugriff = (
    n: ts.Expression,
    option: ts.ParameterDeclaration,
    key: string,
  ): boolean =>
    ts.isPropertyAccessExpression(n) && n.name.text === key && identisch(n.expression, option);
  const awaitVorhanden = (n: ts.Node): boolean => {
    let ja = false;
    const suche = (x: ts.Node): void => {
      if (ts.isFunctionLike(x)) return;
      if (ts.isAwaitExpression(x)) ja = true;
      ts.forEachChild(x, suche);
    };
    suche(n);
    return ja;
  };
  const sendet = (n: ts.Statement, rep: ts.ParameterDeclaration): boolean => {
    if (
      !ts.isExpressionStatement(n) ||
      !ts.isCallExpression(n.expression) ||
      !ts.isPropertyAccessExpression(n.expression.expression) ||
      n.expression.expression.name.text !== "send"
    )
      return false;
    const code = n.expression.expression.expression;
    if (!ts.isCallExpression(code)) return false;
    const status = code.arguments[0];
    return (
      ts.isPropertyAccessExpression(code.expression) &&
      code.expression.name.text === "code" &&
      identisch(code.expression.expression, rep) &&
      code.arguments.length === 1 &&
      !!status &&
      ts.isNumericLiteral(status) &&
      status.text === "200"
    );
  };
  const verbraucher = (f: Funktion, key: string): boolean => {
    if (
      !f.body ||
      !ts.isBlock(f.body) ||
      f.parameters.length !== 4 ||
      permissionCalls(f.body).length
    )
      return false;
    const option = f.parameters[3];
    const rep = f.parameters[2];
    if (!option || !rep || geschrieben(option, true) || geschrieben(rep, true)) return false;
    const rumpf = f.body.statements;
    // Der Frageweg fängt die KI-Abschaltung während der letzten Quellenlesung ab. Nur ein
    // unmittelbar ausgeführtes try mit abbrechendem catch kann seine Prüfung hier belegen.
    const saetze = rumpf.flatMap((satz) => {
      if (!ts.isTryStatement(satz) || satz.finallyBlock || !satz.catchClause) return [satz];
      const fehlerweg = satz.catchClause.block.statements;
      const ende = fehlerweg.at(-1);
      if (!ende || !ts.isThrowStatement(ende)) return [satz];
      const nurAbbrueche = fehlerweg
        .slice(0, -1)
        .every(
          (zweig) =>
            ts.isIfStatement(zweig) &&
            !zweig.elseStatement &&
            ts.isCallExpression(zweig.expression) &&
            ts.isIdentifier(zweig.expression.expression) &&
            rueckkehr(zweig.thenStatement),
        );
      return nurAbbrueche ? [...satz.tryBlock.statements] : [satz];
    });
    for (let i = 0; i < saetze.length; i++) {
      const s = saetze[i];
      if (
        !s ||
        !ts.isIfStatement(s) ||
        !istPortzugriff(entpacke(s.expression), option, key) ||
        !ts.isBlock(s.thenStatement)
      )
        continue;
      const a = s.thenStatement.statements[0];
      const b = s.thenStatement.statements[1];
      if (
        !a ||
        !ts.isVariableStatement(a) ||
        a.declarationList.declarations.length !== 1 ||
        !b ||
        !ts.isIfStatement(b)
      )
        continue;
      const frisch = a.declarationList.declarations[0];
      if (!konstante(frisch) || !frisch.initializer || !ts.isAwaitExpression(frisch.initializer))
        continue;
      const cb = frisch.initializer.expression;
      if (
        ts.isCallExpression(cb) &&
        cb.arguments.length === 0 &&
        istPortzugriff(cb.expression, option, key) &&
        negativ(b.expression, frisch) &&
        rueckkehr(b.thenStatement) &&
        !geschrieben(frisch, true) &&
        saetze.slice(0, i).some(awaitVorhanden) &&
        rumpf.some((n) => n.pos >= s.end && sendet(n, rep))
      )
        return true;
    }
    return false;
  };
  const callbackCall = (f: Funktion): ts.Expression | undefined => {
    if (f.parameters.length || !f.body) return undefined;
    if (!ts.isBlock(f.body)) return entpacke(f.body);
    const r = f.body.statements[0];
    return f.body.statements.length === 1 && r && ts.isReturnStatement(r) && r.expression
      ? entpacke(r.expression)
      : undefined;
  };
  const paare: ts.CallExpression[] = [];
  const besucht: Funktion[] = [];
  let weitereAktion = false;
  const innerhalb = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) if (p === handler) return true;
    return false;
  };
  const laufe = (wurzel: ts.Node, tiefe: number): void => {
    const suche = (n: ts.Node): void => {
      if (ts.isFunctionLike(n)) return;
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
        const f = funktion(n.expression);
        if (f?.body) {
          let belegt = false;
          if (
            n.arguments.length === 4 &&
            identisch(n.arguments[1], handlerReq) &&
            identisch(n.arguments[2], handlerRep)
          ) {
            const props = felder(n.arguments[3]);
            for (const p of props ?? []) {
              if (props?.filter((x) => x.key === p.key).length !== 1) continue;
              const cb = funktion(p.value);
              const call = cb && callbackCall(cb);
              const nach = call && guard(call, handlerReq, handlerRep);
              if (
                nach &&
                nach.receiver === eingang.receiver &&
                nach.recht === eingang.recht &&
                nach.call !== eingang.call &&
                alle.includes(nach.call) &&
                verbraucher(f, p.key)
              ) {
                paare.push(nach.call);
                belegt = true;
              }
            }
          }
          if (!belegt && innerhalb(f) && tiefe === 0) {
            if (!besucht.includes(f)) {
              besucht.push(f);
              laufe(f.body, 1);
            }
          } else if (!belegt && permissionCalls(f.body).length) weitereAktion = true;
        }
      }
      ts.forEachChild(n, suche);
    };
    suche(wurzel);
  };
  laufe(handler.body, 0);
  return paare.length === 1 && !weitereAktion ? eingang.recht : undefined;
}

// Alle Quelldateien mit Routen: App-Modulrouten + Auth-Routen + Composition-Root (inline Routen).
export function routeSourceFiles(): string[] {
  const routesDir = "services/app/src/routes";
  const appRoutes = readdirSync(routesDir)
    .filter((f) => f.endsWith("-routes.ts"))
    .map((f) => `${routesDir}/${f}`);
  return [...appRoutes, "services/auth/src/routes.ts", "services/app/src/build-app.ts"];
}

export function scanAllRoutes(
  read: (file: string) => string = (f) => readFileSync(f, "utf8"),
): ScannedRoute[] {
  return routeSourceFiles().flatMap((file) => scanRouteFile(read(file), file));
}

export function routeKey(method: string, url: string): string {
  return `${method.toUpperCase()} ${url}`;
}

// Erwartete Schutz-Matrix. Quelle: read-only Audit der Route-Dateien (SCRUM-367). `reason` ist für
// öffentliche Routen Pflicht (siehe Test) — macht jede public-Entscheidung bewusst und nachvollziehbar.
export interface ExpectedRoute {
  protection: Protection;
  reason?: string;
  // JOB 1331 D1 (Befund aus JOB 658 D2, am 20.08.2026 durch JOB 1318 D1 als einziger von acht
  // Pfaden bestätigt): `protection` ist das ROUTENrecht — wer die Tür überhaupt aufbekommt. Viele
  // Lesewege entscheiden ZUSÄTZLICH je Zeile, ob dieser Nutzer dieses Objekt sehen darf. Bis hierher
  // war das in dieser Tabelle unsichtbar: `GET /api/kos/:id/provenance` stand als reines `ko.read`,
  // obwohl seit mega74 `darfSehen` mitläuft — von einer Route ohne Zeilenrecht nicht zu
  // unterscheiden.
  //
  // Es stehen die GEMESSENEN Prädikatnamen aus `services/app/src/sichtbarkeit.ts`, nicht die Namen
  // dateilokaler Torwachen: `sichtbaresKoOder404` ist eine solche Torwache und wurde in mega76
  // Block C aus der Namensliste des Sammlers entfernt, weil sie ihm ihren NAMEN glaubte. Der
  // Wächter `g10-herkunft-zentrum-vertraulich.test.ts` löst lokale Helfer über ihren RUMPF auf und
  // macht jeden Eintrag rot, den die Erhebung nicht deckt — und jede Route rot, die ein Zeilenrecht
  // fährt, ohne es hier zu führen.
  zeilenrecht?: readonly string[];
}

export const ROUTE_GUARD_MATRIX: Record<string, ExpectedRoute> = {
  "POST /api/office/word-quellenbindungen": { protection: "ko.read" },
  "GET /api/office/word-quellenbindungen/:documentId": { protection: "ko.read" },
  "POST /api/office/word-quellenbindungen/:documentId/:stepId/uebernehmen": {
    protection: "ko.read",
  },
  "GET /api/kos/:id/word-checklisten": { protection: "ko.validate" },
  "POST /api/kos/:id/word-checklisten": { protection: "ko.validate" },
  // WOPI: markenRiegel verwirft die importierte Tokenprüfung im onRequest mit 401.
  "GET /wopi/files/:anhangId": { protection: "wopi-zugangsmarke" },
  "GET /wopi/files/:anhangId/contents": { protection: "wopi-zugangsmarke" },
  "POST /wopi/files/:anhangId": { protection: "wopi-zugangsmarke" },
  "POST /wopi/files/:anhangId/contents": { protection: "wopi-zugangsmarke" },
  // --- Auth (services/auth/src/routes.ts) ---
  "POST /api/auth/register": {
    protection: "public",
    reason: "Registrierung legt erst ein Konto an.",
  },
  "POST /api/auth/login": {
    protection: "public",
    reason: "Login IST der Auth-Einstieg (Brute-Force-Limiter SCRUM-356).",
  },
  "POST /api/auth/logout": {
    protection: "public",
    reason: "Beendet die Sitzung; löscht nur das Cookie.",
  },
  "GET /api/auth/me": { protection: "auth" },
  // R-0582: das EIGENE Konto berichtigen (Name/E-Mail). Die Kennung kommt aus der Sitzung, nicht
  // aus dem Pfad — fremde Konten berichtigt nur der Admin über `PUT /api/users/:id`.
  "PUT /api/auth/me": { protection: "auth" },
  // R-0562: der zweite Anmeldeschritt ist BEWUSST öffentlich — es gibt noch keine Sitzung, der
  // Nachweis sind Anmeldeanfrage (nur nach richtigem Passwort, 5 min, einmalig, höchstens fünf
  // Versuche) UND Code vom zweiten Gerät. Einrichten/Abschalten nur für das EIGENE Konto.
  "POST /api/auth/login/second-factor": {
    protection: "public",
    reason:
      "Zweiter Anmeldeschritt: Anmeldeanfrage aus dem Passwortschritt + TOTP-Code; je IP gedrosselt.",
  },
  "GET /api/auth/second-factor": { protection: "auth" },
  "POST /api/auth/second-factor/setup": { protection: "auth" },
  "POST /api/auth/second-factor/confirm": { protection: "auth" },
  "POST /api/auth/second-factor/disable": { protection: "auth" },
  // AUFTRAG-mega61 Block C: die Kenntnisnahme des Hinweises. Beide auf das EIGENE Konto und nur
  // darauf — der Nutzer kommt aus der Sitzung, nicht aus dem Pfad; es gibt keinen Weg, eine fremde
  // Quittung zu lesen oder zu setzen. Kein zusätzliches Recht nötig: Auch eine Betrachterin muss
  // den Pflichthinweis quittieren können, sonst bekäme sie ihn bei jedem Laden erneut.
  "GET /api/auth/notice": { protection: "auth" },
  "POST /api/auth/notice": { protection: "auth" },
  "POST /api/auth/password": { protection: "auth" },
  // JOB 4076 (OFFICE-WEB-ANMELDUNG): die Sitzungsübergabe aus dem Anmeldedialog ins Word-
  // Seitenfenster. ZWEI Routen mit ABSICHTLICH verschiedener Schutzart — das ist der Kern des Wegs:
  //   · Ausgeben verlangt eine SITZUNG. Nur wer angemeldet ist, kann einen Verweis auf seine eigene
  //     Sitzung erzeugen; der Code entsteht also nie ohne vorherige Anmeldung.
  //   · Einlösen ist BEWUSST öffentlich, denn genau das ist sein Zweck: das Seitenfenster liegt in
  //     Word für das Web in einem Rahmen fremder Herkunft und bekommt dort kein Cookie mit. Ein
  //     Aufruf OHNE Sitzungsnachweis muss durchkommen — der Nachweis IST der Code.
  // Der Code ist dafür 32 zufällige Bytes, 120 s gültig, GENAU EINMAL einlösbar und an seine
  // erzeugende Sitzung gebunden (abgemeldet ⇒ tot); unbekannt/abgelaufen/verbraucht bekommen
  // dieselbe, nicht unterscheidbare 401. Begründung und Grenzen im Kopf von
  // `services/auth/src/routes.ts` (Abschnitt JOB 4076), gemessen in `tests/office-web-anmeldung/`.
  "POST /api/auth/office-handover": { protection: "auth" },
  "POST /api/auth/office-handover/redeem": {
    protection: "public",
    reason:
      "Einlösen eines einmaligen, 120-s-Übergabecodes aus dem Anmeldedialog — der Code IST der " +
      "Nachweis; ein Cookie kann hier nicht mitreisen (Office-Web-Rahmen, ITP).",
  },
  "POST /api/auth/forgot": {
    protection: "public",
    reason: "Reset-Anforderung; antwortet immer 204 (keine Enumeration), SCRUM-367 rate-limitiert.",
  },
  "POST /api/auth/reset": {
    protection: "public",
    reason: "Reset per Einmal-Token; SCRUM-367 rate-limitiert gegen Token-Bruteforce.",
  },
  "GET /api/auth/oidc/start": {
    protection: "public",
    reason: "SSO-Start (Authorization-Code-Flow).",
  },
  "POST /api/auth/oidc": { protection: "public", reason: "SSO-Callback; prüft state/nonce/PKCE." },
  // R-0560: der SAML-Weg — dieselbe Rolle wie die beiden OIDC-Türen darüber.
  "GET /api/auth/saml/start": {
    protection: "public",
    reason: "SAML-Start (AuthnRequest per Redirect); merkt sich nur die Anfragekennung.",
  },
  "GET /api/auth/saml/metadata": {
    protection: "public",
    reason: "Dienstanbieter-Metadaten für die Einrichtung beim Anbieter; keine Nutzerdaten.",
  },
  "POST /api/auth/saml/acs": {
    protection: "public",
    reason:
      "SAML-Rücksprung des Anbieters; prüft Signatur gegen das konfigurierte Zertifikat, " +
      "InResponseTo (einmalig), Audience, Recipient und Zeitfenster. Vergibt KEINE Sitzung.",
  },
  "GET /api/auth/saml/abschluss": {
    protection: "public",
    reason:
      "SAML-Abschluss; Sitzung nur mit einmaligem Abschlusscode UND dem Browsernachweis, " +
      "den der Start in den startenden Browser gelegt hat.",
  },
  // R-0556 / R-0571: die Pflege aus dem Unternehmensverzeichnis (SCIM 2.0) — Verzeichnisschlüssel.
  "GET /scim/v2/ServiceProviderConfig": { protection: "verzeichnis" },
  "GET /scim/v2/Users": { protection: "verzeichnis" },
  "GET /scim/v2/Users/:id": { protection: "verzeichnis" },
  "POST /scim/v2/Users": { protection: "verzeichnis" },
  "PUT /scim/v2/Users/:id": { protection: "verzeichnis" },
  "PATCH /scim/v2/Users/:id": { protection: "verzeichnis" },
  "DELETE /scim/v2/Users/:id": { protection: "verzeichnis" },
  "POST /api/auth/users/:id/approve": { protection: "admin" },
  "POST /api/auth/users/:id/reset": { protection: "admin" },
  "DELETE /api/auth/users/:id": { protection: "admin" },
  "GET /api/auth/status": {
    protection: "public",
    reason: "Setup-/SSO-Status für den Login-Screen; keine Nutzerdaten.",
  },
  "POST /api/auth/setup": {
    protection: "public",
    reason: "Ersteinrichtung des ersten Admins; serverseitig durch needsSetup() abgeriegelt.",
  },
  "GET /api/users": { protection: "admin" },
  "GET /api/directory": { protection: "auth" },
  "POST /api/users": { protection: "admin" },
  "PUT /api/users/:id": { protection: "admin" },
  "DELETE /api/users/:id": { protection: "admin" },
  "DELETE /api/users/:id/second-factor": { protection: "admin" },
  // R-0961 (Peters Entscheidung 1, 12.10.2026): Status „Ausgeschieden“ setzen — Kontoverwaltung
  // (`services/app/src/routes/ausscheiden-routes.ts`).
  "POST /api/users/:id/ausscheiden": { protection: "users.manage" },

  // --- Composition-Root inline (services/app/src/build-app.ts) ---
  "GET /ready": {
    protection: "public",
    reason:
      "Öffentliche Bereitschaftsprobe; antwortet ausschließlich mit status ok/unavailable " +
      "(200/503), ohne Nutzer-/Wissensdaten oder Verbindungsdetails.",
  },
  "GET /health": { protection: "public", reason: "Health-Probe; liefert nur { status: ok }." },
  "GET /api/reasoner/status": {
    protection: "public",
    reason: "KI-Verfügbarkeitsflag (FR-RSN-05); keine Nutzer-/Wissensdaten.",
  },
  // R-0713 (mcp-routes.ts), eingetragen mit R-1165 Nacharbeit 1: der MCP-Zugang für fremde
  // KI-Programme. Nur ein Dienst-Schlüssel kommt durch (Handler: `authKind === "addon"` mit
  // `principal.dienst`, sonst 401; ein Browseraufruf 403); das Recht `mcp.werkzeug` erzwingt der
  // Anmeldehook über `DIENST_ROUTEN`. Registriert nur, wenn Dienst-Schlüssel konfiguriert sind.
  "GET /mcp": { protection: "dienst-schluessel" },
  "POST /mcp": { protection: "dienst-schluessel" },
  "GET /api/ai-status": {
    protection: "public",
    reason: "KI-Verfügbarkeitsflag (§2.1); keine Nutzerdaten.",
  },
  // R-0599 (Auftrag ki-modus-wahrheit): die KI-Lage der Kopfzeile — Modus, Anbieter, Herkunft. Nur
  // für Angemeldete (`ko.read`), anders als die zwei abstrahierten Statusrouten darüber; ohne
  // Modellnamen und ohne Schlüssel.
  "GET /api/ki-lage": { protection: "ko.read" },
  // SCRUM-490 H: statisches Add-in-Bundle (nur bei KLARWERK_ADDON_API). Bewusst öffentlich lesbar (kein
  // Key nötig); explizite Datei-Map (traversal-sicher), kein Directory-Listing, keine Nutzer-/Wissensdaten.
  "GET /addin": {
    protection: "public",
    reason: "Add-in-Basis/Bundle-Serving (nur bei KLARWERK_ADDON_API); öffentlich, keine Daten.",
  },
  // R-0570 · Entscheidung zu Frage 14 (11.10.2026): „Firmenwissen authentifiziert; anonyme Demo nur
  // öffentlich/fiktiv." Die zwei Vorführungswege (services/app/src/routes/vorfuehrung-routes.ts)
  // sind BEWUSST öffentlich und BEWUSST nur lesend (GET). Sie liefern ausschliesslich den festen,
  // erfundenen Bestand aus `vorfuehrung/inhalte.ts` und berühren den Wissensspeicher nicht;
  // abgegrenzt gemessen in `tests/vorfuehrung-anonym/`.
  "GET /api/vorfuehrung": {
    protection: "public",
    reason:
      "Anonyme Vorführung (R-0570/Frage 14): nur erfundene Beispielinhalte, kein Wissensspeicher; " +
      "Vorgabe aus (KLARWERK_VORFUEHRUNG_ANONYM) → 404.",
  },
  "GET /api/vorfuehrung/frage": {
    protection: "public",
    reason:
      "Fragen ohne Anmeldung an die Vorführung: Suche NUR im festen erfundenen Bestand, kein Modell, " +
      "kein Wissensspeicher; Vorgabe aus → 404.",
  },
  // R-1165: der Wildcard-Handler daneben. Bis hierher stand hier, er werde „vom URL-Scanner (kein `*`
  // in der Zeichenklasse) nicht als eigene Zeile erfasst" — die Route war damit in der Prüfliste
  // nicht vorhanden. `scanAllRoutes()` überspringt sie weiterhin (sein Ergebnis speist die
  // Laufzeitproben in tests/demo-zugang-gaeste/), die selbst erhobene Grundmenge
  // (`erhebeSchnittstellen`) liest sie aus dem ersten Argument und verlangt diese Zeile.
  "GET /addin/*": {
    protection: "public",
    reason:
      "Add-in-Bundle je Datei (nur bei KLARWERK_ADDON_API) aus einer festen Datei-Map; kein " +
      "Listing, keine Nutzer-/Wissensdaten (addin-static-routes.test.ts).",
  },
  // R-1165: die gestempelte Seite des Klara-Aufgabenfensters (web-static.ts, JOB 1077). Registriert
  // NUR mit gebauter Oberfläche (`server.ts` → `registerWebStatic`), nicht in `buildApp` — und mit
  // Konstantenpfad, deshalb sah sie bis hierher keiner der beiden Routen-Wächter.
  "GET /word-addin/anmeldung.html": {
    protection: "public",
    reason:
      "Statische Word-Anmeldeseite aus dem festen Add-in-Bundle. Keine Kontodaten oder Anmeldesitzung in der HTML-Antwort.",
  },
  "GET /word-addin/quellrueckkehr.html": {
    protection: "public",
    reason:
      "Statische Office-Rückkehrseite. Geschützte Quellen werden erst über den separaten angemeldeten Leseweg angezeigt.",
  },
  "GET /word-addin/taskpane.html": {
    protection: "public",
    reason:
      "Statische Seite des Word-Aufgabenfensters aus dem Build, nur mit Fassungsstempel; keine " +
      "Nutzer-/Wissensdaten. Das Manifest zeigt vor jeder Anmeldung auf diese Adresse.",
  },
  "GET /word-addin/begleitung.html": {
    protection: "public",
    reason:
      "Statische Word-Begleitungsseite aus derselben festen Tupeltabelle wie das Aufgabenfenster; " +
      "nur HTML mit Fassungsstempel oder 404, keine Nutzer-/Wissensdaten (web-static.ts).",
  },
  // aufnahme:20260922:excel-erster-weg: dieselbe Bauform für das Excel-/PowerPoint-Fenster.
  "GET /office-addin/taskpane.html": {
    protection: "public",
    reason:
      "Statische Seite des Excel-/PowerPoint-Aufgabenfensters aus dem Build, nur mit " +
      "Fassungsstempel; keine Nutzer-/Wissensdaten. Beide Manifeste zeigen vor jeder Anmeldung " +
      "auf diese Adresse.",
  },
  // produkt:20261015:klara-powerpoint-datenherkunft (PP-02): Lesen ko.read, Wirkungen ko.create
  // (die fachliche Freigabe verlangt im Handler zusätzlich ko.validate); jede Route fährt darfSehen
  // über die Umgebung der Anfrage (u.artikel), vgl. mega74-lesewege-sammler.test.ts.
  "GET /api/kos/:id/office/:anhangId/folien-daten": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/kos/:id/datenpunkte": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/datenpunkte": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "GET /api/datenpunkte/:dpId": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/datenpunkte/:dpId/bindungen": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/datenpunkte/:dpId/pruefungen": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/datenpunkte/:dpId/korrektur": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/office/:anhangId/folienaufbau/vorschau": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/kos/:id/office/:anhangId/folienaufbau/uebernehmen": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // PP-02-Hostanschluss über A01: nur lesend; ko.read schon vor dem Lesen des Körpers (onRequest).
  "POST /api/kos/:id/office/:anhangId/folien-abgleich": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // SCRUM-510 WP2: Admin-Trigger Confluence-Space-Import (Source-Datei immer gescannt; Route nur bei
  // KLARWERK_CONFLUENCE_IMPORT registriert). Echte Admin-Auth via requirePermission("users.manage").
  "POST /api/admin/import/confluence": { protection: "users.manage" },
  // IC-1 (Import-Cockpit): READ-ONLY Erkundung — zählt/aggregiert nur, schreibt nichts. Gleiche
  // Admin-Auth wie der Import-Trigger; ebenfalls nur bei aktivem Confluence-Flag registriert.
  "POST /api/admin/import/confluence/explore": { protection: "users.manage" },
  // W2-A/148: der Leseweg der Laufdomaene. Dasselbe Recht wie der Start — waere er weicher,
  // koennte jemand ohne users.manage die Ergebnisse eines Imports lesen, den er nicht ausloesen darf.
  // ADMIN-02: die Importliste — die jüngsten Läufe in derselben Form wie der Einzelweg.
  // Wiederanlauf: users.manage vor auskunft mit Audit-Laufpunkten und vorhandenem Prozesszustand.
  // GET über WIEDERANLAUF_PFAD; keine Freigabe/Außenaktion und kein globaler Snapshot.
  "GET /api/admin/wiederanlauf": { protection: "users.manage" },
  "POST /api/admin/wiederanlauf/freigabe": { protection: "users.manage" },
  "GET /api/admin/import/runs": { protection: "users.manage" },
  "GET /api/admin/import/runs/:importId": { protection: "users.manage" },
  // R-0142 (Lauf 5 R3): der Lückenbezug je Element wird nur für sichtbare Objekte erhoben.
  "GET /api/admin/import/runs/:importId/result": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  // Quellrevision: Admin-Guard bleibt; darfRevisionSehen verbraucht darfSehen an heutigen KO-Ankern.
  "GET /api/admin/import/source-records/:sourceRecordId": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  // R-0142 (Lauf 5): das Importergebnis EINES Wissensobjekts (Quellrevision, Lauf, Elementausgang).
  "GET /api/admin/import/knowledge/:koId": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  // IC-3 (Import-Cockpit): READ-ONLY Auswahl-VORSCHAU (Prompt/Filter → gefilterte Vorschau). Schreibt
  // nichts (keine Kandidaten); gleiche Admin-Auth, nur bei aktivem Confluence-Flag registriert.
  "POST /api/admin/import/confluence/select": { protection: "users.manage" },
  // WP-IC-4: KI-Gruppierung (read-only) + Übernahme in die Review-Queue — gleiche Admin-Auth
  // und Feature-Flag-Disziplin wie explore/select.
  "POST /api/admin/import/confluence/group": { protection: "users.manage" },
  "POST /api/admin/import/confluence/apply": { protection: "users.manage" },
  // WP-D-CLEAN: zweistufiges Testdaten-Aufräumen (Vorschau/confirm) — Admin-Guard wie die
  // übrigen Import-Admin-Wege; immer registriert (library-routes, kein Feature-Flag).
  "POST /api/admin/import/cleanup": { protection: "users.manage" },
  // WP-B6: kuratierte Beispielpakete für die VIP-2-Tester (admin-routes).
  "POST /api/admin/examples/load": { protection: "users.manage" },
  // JOB 3326: die Admin-Aktion „Übersetzungen für Paket laden" — dieselbe Tür wie das Laden eines
  // Beispielpakets. Sie liest den ganzen Bestand, um Anker zuzuordnen, und schreibt ausschliesslich
  // in `lesevarianten`; ein weicheres Recht wäre eine Bestandsauskunft durch die Hintertür.
  // aufnahme:20260922:gesamt-leserechte: die Ladebilanz zählt und nennt nur Sichtbares.
  "POST /api/admin/lesevarianten/laden": {
    protection: "users.manage",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/analytics/impact": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- KO (ko-routes.ts) ---
  "GET /api/kos": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // JOB 2009 D2 (H3): der Leser des Wissensnetz-Lesemodells (ko-routes.ts). Die Route selbst
  // fuehrt KEIN Zeilenpraedikat — sie darf keines fuehren, der Einstieg nimmt keines entgegen
  // (`h3-consumer-typvertrag.test.ts` C3). Gefiltert wird im Modul mit der zentralen Policy, die
  // `build-app.ts` ueber `policyNahtSchliessen` hereinreicht; das Urteil dazu steht im
  // Leseweg-Register (`mega74-lesewege-sammler.test.ts`, DIENST_FILTERT).
  "GET /api/wissensnetz/luecken": { protection: "ko.read" },
  // Die Torwache heisst hier `sichtbaresKoOder404`; ihr RUMPF ruft `darfSehen` (ko-routes.ts:484).
  // Es steht das gemessene Prädikat, nicht der Name der Torwache — s. Kopfkommentar zu `zeilenrecht`.
  "GET /api/kos/:id": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/kos/:id/versions": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/kos/:id/evidence": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // AUFTRAG-mega45 Block A/D: die Herkunftskette eines Objekts. Nur bei gesetztem
  // KLARWERK_PROVENANCE_ENABLED überhaupt registriert; das Recht ist dasselbe wie am Objekt selbst.
  // JOB 1331: DIES ist die Zeile, die JOB 658 D2 als Befund gemeldet hat — sie führte `ko.read`
  // ohne das seit mega74 zusätzlich wirkende `darfSehen` (provenance-routes.ts:105, Registrierung :89).
  // Die Paarwache in provenance-routes.ts:126 prüft zusätzlich beide Konfliktobjekte.
  "GET /api/kos/:id/provenance": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen", "paarSichtbar"],
  },
  "GET /api/evidence": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // JOB 3326: die Lesevariante trägt Titel und Inhalt des Objekts in einer anderen Sprache. Wäre
  // sie leichter zu bekommen als das Original, wäre sie der Umweg um die Sichtbarkeitsregel — sie
  // fährt deshalb GENAU DIESELBE Entscheidung wie `GET /api/kos/:id` bzw. `GET /api/kos`.
  "GET /api/kos/:id/lesevariante/:lang": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/lesevarianten": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // Peter Nr. 20: „Übersetzungswidersprüche melden". Wer die Übersetzung lesen darf, darf sie
  // beanstanden — dasselbe Recht und dieselbe Sichtbarkeit wie der Abruf eine Zeile darüber. Die
  // Meldung schreibt nur einen Protokolleintrag; sie ändert weder Objekt noch Variante.
  "POST /api/kos/:id/lesevariante/:lang/widerspruch": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // WIKI-BEARBEITUNGSRESERVIERUNG: der Bearbeitungshinweis. Lesen mit `ko.read`, Beginnen/Erneuern/
  // Beenden mit `ko.create` (dasselbe Recht wie Bearbeiten) — und alle drei nur für einen Eintrag,
  // den der Aufrufer sehen darf (`darfSehen`, sonst 404 wie am Detailabruf).
  "GET /api/kos/:id/bearbeitungen": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "PUT /api/kos/:id/bearbeitungen/:sitzung": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "DELETE /api/kos/:id/bearbeitungen/:sitzung": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // BPA-16: Gesprächsaussagen mit Folien verbinden. Lesen `ko.read`, Wirkungen `ko.create`; jede
  // Tür mit Meetingkennung urteilt je Datei mit `beurteileAnhang` (wie `GET /api/objects/:id`).
  "GET /api/meetings": { protection: "ko.read" },
  "POST /api/meetings": { protection: "ko.create" },
  "GET /api/meetings/:id": { protection: "ko.read", zeilenrecht: ["beurteileAnhang"] },
  "POST /api/meetings/:id/praesentationen": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/mitschriften": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/folienwechsel": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/rueckmeldungen": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "GET /api/meetings/:id/rueckmeldungen/:rid": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/rueckmeldungen/:rid/klaerung": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/rueckmeldungen/:rid/verwerfen": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  "GET /api/meetings/:id/folien/:dateiId/:sldId": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang"],
  },
  "GET /api/meetings/:id/zeitstellen/:zeitMs": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang"],
  },
  "POST /api/meetings/:id/fassungsabgleich": {
    protection: "ko.create",
    zeilenrecht: ["beurteileAnhang"],
  },
  // Kenntnisnahme einer gültigen Fassung: Anfordern, Übersicht und Erinnern mit dem vorhandenen
  // Zuweisungsrecht (`ko.assign`), die eigenen Anforderungen und das Bestätigen mit `ko.read`. Jede
  // Tür hält den Eintrag vor der Antwort gegen `darfSehen` (sonst 404 wie am Detailabruf).
  "GET /api/kos/:id/kenntnisnahmen": { protection: "ko.assign", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/kenntnisnahmen": { protection: "ko.assign", zeilenrecht: ["darfSehen"] },
  "POST /api/kenntnisnahmen/:anforderungId/erinnern": {
    protection: "ko.assign",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/kenntnisnahmen/meine": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kenntnisnahmen/:anforderungId/bestaetigen": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // aufnahme:20260922:gesamt-lernwege — Verständnisfragen: Lesen, Beantworten und eigene Ergebnisse
  // mit `ko.read`, Anlegen/Ändern/Vorlegen mit `ko.create` (der Dienst verlangt zusätzlich die
  // Verantwortung am Eintrag oder das Freigaberecht), Entscheiden mit `ko.validate`. Jede Tür hält
  // den Eintrag vor der Antwort gegen `darfSehen` (sonst 404 wie am Detailabruf).
  "GET /api/kos/:id/verstaendnisfragen": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/verstaendnisfragen": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "PUT /api/verstaendnisfragen/:id": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/verstaendnisfragen/:id/vorlegen": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/verstaendnisfragen/:id/entscheiden": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/verstaendnisfragen/:id/versuche": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/verstaendnisfragen/versuche/:versuchId": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/verstaendnisfragen/meine": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/verstaendnisfragen/:id/ergebnisse": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // Veröffentlichung mit Meldungswahl: der Stand mit `ko.read`, das Veröffentlichen mit dem
  // vorhandenen Freigaberecht `ko.validate`. Beide Türen halten den Eintrag vor der Antwort gegen
  // `darfSehen` (sonst 404 wie am Detailabruf).
  "GET /api/kos/:id/veroeffentlichung": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/veroeffentlichung": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  // ADMIN-12: Zustellstatus und Wiederaufnahme — dasselbe Freigaberecht, derselbe darfSehen-Halt.
  "GET /api/kos/:id/veroeffentlichung/zustellung/:vermerkId": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/kos/:id/veroeffentlichung/zustellung/:vermerkId/fortsetzen": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  // R-1644: die Wissensauskunft zum Zeitpunkt — Einsichtsstufe des Audit-Protokolls (`ko.validate`),
  // der Eintrag wird vor der Antwort gegen `darfSehen` gehalten (sonst 404).
  "GET /api/kos/:id/wissensauskunft": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // R-1656 „Du solltest auch wissen…": Leserecht wie das Objekt selbst. Beide Türen halten jeden
  // genannten Eintrag gegen `darfSehen` (sonst 404); die Empfehlung filtert jede Gegenseite über
  // `sichtbarkeitsfilterFuer`. Das Co-Reading-Signal speichert keine Kontokennung.
  "GET /api/kos/:id/empfehlungen": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen", "sichtbarkeitsfilterFuer"],
  },
  "POST /api/kos/:id/mitgelesen": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kos": { protection: "ko.create" },
  // AUFTRAG-mega19 Block B: die Erstanlage AUS Dokumenten (Inhalt + Anker + Belegstellen in EINEM
  // Vorgang). Dasselbe Basisrecht wie das gewöhnliche Einreichen — die Route ist eine ENGERE Tür
  // neben POST /api/kos, keine zusätzliche Befugnis: sie verwirft Client-`sources` genauso, und der
  // Entwurfsweg prüft zusätzlich dieselbe Sichtbarkeitsregel wie alle Entwurfs-Routen.
  "POST /api/kos/from-document": { protection: "ko.create" },
  // WP-SUBMIT-ASYNC: Retry der Hintergrund-KI-Prüfung — Prüfer-Recht (Knopf auf der Board-Karte).
  "POST /api/kos/:id/leseuebersetzung": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/ai-check": { protection: "ko.validate" },
  // + Route prüft Autor-oder-Controller/Admin (Pedi 02.07.)
  "DELETE /api/kos/:id": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "PUT /api/kos/:id": { protection: "action-dispatched", zeilenrecht: ["darfSehen"] },
  // SCRUM-421: Upload-Grenzen — lesen alle Leseberechtigten (Anzeige), ändern nur Admin.
  "GET /api/upload-limits": { protection: "ko.read" },
  "PUT /api/upload-limits": { protection: "users.manage" },
  // SCRUM-422: Papierkorb — nur Admin (users.manage): Liste, Wiederherstellen, Endlöschung.
  "GET /api/kos/trash": { protection: "users.manage" },
  "POST /api/kos/:id/restore": { protection: "users.manage" },
  "DELETE /api/kos/trash/:id": { protection: "users.manage" },

  // --- Validation (validation-routes.ts) ---
  "GET /api/validation/board": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/validation/overview": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // SCRUM-395: Standard-Prüferanzahl — lesen dürfen alle Leseberechtigten (Anzeige beim
  // Erfassen), ändern nur die Nutzerverwaltung.
  "GET /api/validation/settings": { protection: "ko.read" },
  // R-0265: Prüfer-Vorschlag — rechnet nur über den sichtbaren Bestand.
  "GET /api/validation/reviewer-suggestions": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // R-1655: Prüfdauer je Zuweisungsweg — nur über den sichtbaren Bestand.
  "GET /api/validation/pruefdauer": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // R-1655: eigenes Opt-out aus der automatischen Zuweisung — nur das eigene Konto.
  "GET /api/me/pruefrouting": { protection: "auth" },
  "PUT /api/me/pruefrouting": { protection: "auth" },
  // R-0679: Geräte-Push — Einrichtung lesen, eigenes Gerät an- und abmelden.
  "GET /api/push/config": { protection: "auth" },
  "POST /api/push/abo": { protection: "auth" },
  "POST /api/push/abo/entfernen": { protection: "auth" },
  "PUT /api/validation/settings": { protection: "users.manage" },
  // SCRUM-414: Regler „externe Wissensabfrage" — lesen alle Leseberechtigten, setzen nur Admin.
  "GET /api/external/policy": { protection: "ko.read" },
  "PUT /api/external/policy": { protection: "users.manage" },

  // --- AI-Check-Abdeckung (ai-check-coverage-routes.ts) ---
  // AUFTRAG-mega29 C2: schmale Bestands-Zusammenfassung (drei Zähler, keine Objektdaten) für die
  // LEEREN Konflikt-/Duplikat-Boards — dieselbe Lesegrenze wie die beiden Boards selbst.
  "GET /api/ai-check/coverage-summary": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Paarpflichten (paarpflichten-routes.ts) ---
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): ausdrücklich gewählte Prüfläufe über alle
  // Aussagepaare. Routenrecht wie die gewählte Vollprüfung eines Objekts (`ko.validate`), dazu je
  // Aussage `darfSehen` — eine nicht sichtbare Aussage antwortet wie eine fehlende.
  "POST /api/paarpflichten/laeufe": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/paarpflichten/laeufe/:laufId": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/paarpflichten/laeufe/:laufId/fortsetzen": {
    protection: "ko.validate",
    zeilenrecht: ["darfSehen"],
  },

  // --- Conflicts (conflicts-routes.ts) ---
  // JOB 1546 D2 (A28, OFFEN.md:165): das dauerhafte Signal am EIGENEN Objekt. Routenrecht ist
  // `ko.read` wie bei den beiden Boards; das Zeilenrecht ist `sichtbareFuer` und danach die
  // Autorschaft selbst (`eigeneKoIds` in conflicts-routes.ts, Rumpf = dieselbe Zeichenkettenpruefung
  // wie `darfSehen`). Die Antwort traegt ausschliesslich eigene Kennungen und zwei Wahrheitswerte —
  // kein Feld fuer die Gegenseite, weil `EigenerBefund` keines hat.
  "GET /api/duplicate-signal": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/conflicts": { protection: "ko.read", zeilenrecht: ["sichtbarePaare"] },
  // R-1662: die gelösten Konflikte zu den Quellen einer Antwort — dasselbe Tor wie die Liste.
  "GET /api/conflicts/geloest": { protection: "ko.read", zeilenrecht: ["sichtbarePaare"] },
  "GET /api/conflicts/:id": { protection: "ko.read", zeilenrecht: ["paarSichtbar"] },
  // Aufnahme gesamt-konfliktklassifikation · R-0263: der Vorrang am Punkt — dasselbe Paar-Tor je
  // Eintrag, der Geltungsbereich zusätzlich über `feldFreigabe` (wie `description`).
  "GET /api/conflicts/vorrang/:id": { protection: "ko.read", zeilenrecht: ["paarSichtbar"] },
  "POST /api/conflicts/:id/escalate": {
    protection: "conflict.resolve",
    // G15 Konflikte3: paarSichtbar vor Eskalation; danach aktuelle Feldfreigabe und bestehende Redaktion.
    zeilenrecht: ["paarSichtbar"],
  },
  // R-0252 (Nacharbeit 5): der Einordnungsweg — dasselbe Recht wie Eskalieren und Entscheiden.
  // Nacharbeit 6: dasselbe Paar-Tor wie der Detailweg — unsichtbar ⇒ 404 und keine Änderung; die
  // Antwort geht durch `feldFreigabe`/`redigiereKonflikt`.
  "POST /api/conflicts/:id/arbeitsart": {
    protection: "conflict.resolve",
    zeilenrecht: ["paarSichtbar"],
  },
  "POST /api/conflicts/:id/dismiss": {
    protection: "conflict.resolve",
    // G15 Konflikte3: paarSichtbar vor Verwerfen mit Sitzungsakteur; danach Feldfreigabe und Redaktion.
    zeilenrecht: ["paarSichtbar"],
  },
  "POST /api/conflicts/:id/second-opinion": {
    protection: "ko.validate",
    // G15 Konflikte3: paarSichtbar vor gespeicherter Zweitmeinung; danach Feldfreigabe und Redaktion.
    zeilenrecht: ["paarSichtbar"],
  },

  // --- Duplicates / Overlaps (overlap-routes.ts) ---
  // Berater-Konzept Duplikate 04.07. (Stufe D3b): Liste/Detail lesen alle Leseberechtigten; die
  // menschlichen Abschlüsse sind kuratorische (redaktionelle) Entscheidungen (ko.validate).
  "GET /api/duplicates": { protection: "ko.read", zeilenrecht: ["sichtbarePaare"] },
  // Pedi 04.07.: einstellbare Anzeige-Schwelle — lesen alle Leseberechtigten, setzen nur Admin.
  "GET /api/duplicates/settings": { protection: "ko.read" },
  "PUT /api/duplicates/settings": { protection: "users.manage" },
  "GET /api/duplicates/:id": { protection: "ko.read", zeilenrecht: ["paarSichtbar"] },
  // aufnahme:20260922:gesamt-leserechte (Variante B): ko.validate öffnet „streng vertraulich“ nur
  // mit persönlichem Niveau — die Aktionen prüfen das Paar deshalb vorab (unsichtbar = unbekannt).
  "POST /api/duplicates/:id/dismiss": { protection: "ko.validate", zeilenrecht: ["paarSichtbar"] },
  "POST /api/duplicates/:id/keep-separate": {
    protection: "ko.validate",
    zeilenrecht: ["paarSichtbar"],
  },
  "POST /api/duplicates/:id/link-related": {
    protection: "ko.validate",
    zeilenrecht: ["paarSichtbar"],
  },
  // JOB 3061 · H2: „Status setzen" (In Bearbeitung / Geschlossen mit Abschlussgrund). Dieselbe
  // kuratorische Schutzart wie die drei Aktionen darüber — es ist derselbe Vorgang, nur mit
  // ausdrücklich gewähltem Grund statt mit einem Grund je Knopf.
  "POST /api/duplicates/:id/status": { protection: "ko.validate", zeilenrecht: ["paarSichtbar"] },
  // R-1107 / R-0565 (Aufnahme gesamt-dublettenvergleich): Zusammenführen — dieselbe kuratorische
  // Schutzart; dass kein Autor einer der beiden Seiten zusammenführt, prüft der Dienst dahinter.
  "POST /api/duplicates/:id/merge": { protection: "ko.validate" },

  // --- Capture/Drafts (capture-routes.ts) ---
  "GET /api/drafts": { protection: "ko.create" },
  "POST /api/drafts": { protection: "ko.create" },
  // JOB 2613 D3 (Station 1 des Pedi-Pfads): die .docx-Uebernahme. Dasselbe Recht wie die uebrigen
  // Entwurfsrouten — sie legt einen Entwurf an, nur aus anderen Bytes. Der Auth-Guard laeuft wie
  // bei `POST /api/drafts` VOR dem Body-Parsing (`onRequest: requireAuthedBeforeParse`), was hier
  // schwerer wiegt: die Parser-Flaeche ist mit 30 MiB groesser als die 5 MiB der Nachbarroute.
  "POST /api/drafts/from-docx": { protection: "ko.create" },
  "GET /api/drafts/:id": { protection: "ko.create" },
  // JOB 1171 D1: die ableitende Auskunft. Dasselbe Recht und derselbe Torwaechter wie die
  // uebrigen Entwurfsrouten (`requireVisibleDraft`) — sie liest denselben Entwurf.
  "GET /api/drafts/:id/naechster-schritt": { protection: "ko.create" },
  // R-1133: die Duplikatsfrage über den Entwurfsindex. Dasselbe Recht und derselbe Torwächter
  // (`requireVisibleDraft`), jeder Treffer zusätzlich über `canSeeDraft`.
  "GET /api/drafts/:id/gleicher-inhalt": { protection: "ko.create" },
  "PUT /api/drafts/:id": { protection: "ko.create" },
  "DELETE /api/drafts/:id": { protection: "ko.create" },
  "POST /api/drafts/:id/promote": { protection: "ko.create" },
  // Aufnahme entwurf-in-gemeinsamen-pool-geben (R-2099): der Autor gibt seinen Entwurf bewusst in
  // den gemeinsamen Pool oder nimmt ihn zurück. Dasselbe Routenrecht wie alle Entwurfsrouten; das
  // Zeilenrecht ist `canManageDraft` — nur der Autor (entscheidung:297afc57), sonst 403.
  "PUT /api/drafts/:id/pool": { protection: "ko.create" },
  // BPA-02 (technische-daten-routes.ts): Vorschau, Übernahme als eigener Entwurf und Abgleich der
  // eigenen Übernahmen — dasselbe Recht wie jede Entwurfsroute.
  "POST /api/technische-daten/vorschau": { protection: "ko.create" },
  // Technische Übernahme: sichtbares passendes KO über darfSehen wiederverwenden, sonst eigener Entwurf.
  "POST /api/technische-daten/uebernahme": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // Quellenabgleich: eigene Entwürfe und mit darfSehen gefilterte aktuelle KO; keine globale Transaktion.
  "POST /api/technische-daten/quellenabgleich": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // Rechteentzug/-erteilung einer Quelle wirkt auf fremde Wissensobjekte und Entwürfe — nur die
  // Fachprüfung, wie der Import-Accept, der denselben Quellrechte-Weg schreibt.
  "POST /api/technische-daten/quellenrechte": { protection: "ko.validate" },
  // JOB 3668 (Entwurfs-Papierkorb): DIESELBE Berechtigung und DERSELBE Torwächter wie die übrigen
  // Entwurfsrouten — `canSeeDraft`, nur auf der Papierkorb-Sicht (`requireVisibleTrashedDraft`).
  // BEWUSST NICHT `users.manage` wie beim Papierkorb der Wissensobjekte (`POST /api/kos/:id/restore`):
  // jener ist das Aufräumwerkzeug eines Admins über FREMDE Objekte, dieser die Rückholmöglichkeit
  // eines Menschen für SEINE EIGENEN Entwürfe. Er fügt keine Sichtbarkeit hinzu — wer einen Entwurf
  // sehen darf, sieht ihn auch im Papierkorb; wer nicht, bekommt 404 (nicht 403, damit über den
  // Papierkorb nicht einmal die Existenz eines fremden Entwurfs erfragbar wird).
  "GET /api/drafts/trash": { protection: "ko.create" },
  "POST /api/drafts/:id/restore": { protection: "ko.create" },
  "DELETE /api/drafts/trash/:id": { protection: "ko.create" },

  // Kiosk-Profil: bindung prüft Profil, echte ko.read-Sitzung und profil.leserId.
  // Der Scanner liest die aufgerufene ko.read-Wache dieses lokalen Helfers am AST.
  "GET /api/kiosk/profil": { protection: "ko.read" },

  // Derselbe Helfer bindung trägt ko.read auch bei Vorprüfung, Handler und Nachprüfung.
  "POST /api/kiosk/fragen": { protection: "ko.read" },

  // Mailadapter: global geprüfter Dienstschlüssel mit mail.entwurf; onRequest bindet die Dienst-ID.
  // Aktuelles Konto vor Capture, Originalanker und Annahmebeleg; keine Rechte aus Mailheadern.
  "POST /api/eingang/email": { protection: "dienst-schluessel" },

  // --- Ask (ask-routes.ts) ---
  // JOB 1591 D2 (W5): Die Route entscheidet seit D1 ZUSAETZLICH je Zeile — auf dem
  // Session-Panel-Weg (`mode: "retrieval-only"`) reicht sie `sichtbarkeitsfilterFuer(user)` in den
  // AskService, damit vorhandener, aber ungeprueter Bestand nur dem Berechtigten gemeldet wird.
  // Ohne diesen Eintrag waere die Route in der Pruefliste von einer ohne Zeilenrecht nicht zu
  // unterscheiden. Der Add-on-Zweig derselben Route fuehrt das Praedikat NICHT.
  "POST /api/ask": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "POST /api/ask/helpful": { protection: "ko.read" },
  // R-1630 / R-2176: der Antwortvergleich — dieselbe Grundlage wie die Konsolenfrage, gefiltert
  // durch die Sichtbarkeit des Fragenden (heutige UND damalige Fassung).
  "POST /api/ask/vergleich": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // R-1089: Meldung „Antwort falsch / Quelle passt nicht" — dasselbe Tor und derselbe Beleg.
  "POST /api/ask/report": { protection: "ko.read" },
  // R-1649: ko.read; ein mitgeschickter Weg wird ein Entwurf und verlangt im Handler ko.create.
  "POST /api/ask/not-helpful": { protection: "ko.read" },
  // REF-01: Fundstellen einer Antwort mit aktuellen Rechten auflösen — ko.read und je Fundstelle
  // dasselbe Zeilenrecht wie GET /api/kos/:id; unbekannt und nicht berechtigt sehen gleich aus.
  "POST /api/ask/fundstellen": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // REF-02: erneute Referenzprüfung eines serverseitig festgehaltenen Prüfkontexts — ko.read, nur
  // derselbe Nutzer, und jede Fundstelle wird mit SEINER aktuellen Sicht neu aufgelöst.
  "POST /api/ask/referenzpruefung/:pruefId/erneut": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // SCRUM-527: Live-Check (Ähnlichkeit/Widerspruch eines Entwurfstextes gegen den Bestand).
  // produkt:20261007:spaces: ähnliche Artikel/Widersprüche nur aus dem für den Prüfenden Sichtbaren.
  "POST /api/knowledge/check": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // SCRUM-491 Slice 5 (check-text-routes.ts): Session-Zweig erzwingt ko.read; der Add-on-Zweig verlangt
  // checktext.validated (Hook + Handler). Nur bei KLARWERK_ADDON_API registriert.
  // JOB 3216 (M3c): der Sitzungszweig entscheidet seit den Quellenfunden ZUSÄTZLICH je Zeile —
  // `sichtbarkeitsfilterFuer` (und derselbe Trim wie die Bibliothekssuche) begrenzt, aus welchem
  // fremden Volltext ein Ausschnitt ausgegeben werden darf. Dieselbe Lage und dieselbe Eintragung
  // wie bei `POST /api/ask` oben; der Add-on-Zweig derselben Route führt das Prädikat NICHT.
  "POST /api/check-text": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "GET /api/gaps/summary": { protection: "ko.read" },
  "GET /api/gaps": { protection: "ko.read" },
  // R-1663 / R-2178: Ansprechpartner zu einer Lücke — hinter Schalter `expertMatching`, Objekt-
  // grundlage je Zeile über `sichtbarkeitsfilterFuer` begrenzt.
  "GET /api/gaps/:id/ansprechpartner": {
    protection: "ko.assign",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // produkt:20261010:wissenskreislauf-schliessen: der fachliche Abschluss prüft den Eintrag gegen
  // die Sichtbarkeit des Abschliessenden (`sichtbarkeitsfilterFuer` über `beteiligterAus`); die
  // Rücknahme verlangt im Handler zusätzlich `ko.validate`.
  "PUT /api/gaps/:id": { protection: "ko.assign", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "DELETE /api/gaps/:id": { protection: "ko.validate" },
  // Der gemeinsame Vorgang: Beteiligung (fragend/zuständig/verwaltend) prüft der Dienst, Ergebnis
  // und Entwurf je Abruf über `sichtbarkeitsfilterFuer` des Betrachters.
  "GET /api/gaps/:id/vorgang": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "POST /api/gaps/:id/uebergeben": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gaps/:id/rueckfrage": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gaps/:id/rueckfrage/:rueckfrageId/antwort": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gaps/:id/entwurf": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gaps/:id/abschliessen": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // A5-G15: ask-routes.ts:2228 verlangt ko.create vor rejectBeanstandung; der Dienst prüft
  // Zuständigkeit. beteiligterAus/vorgangSenden binden Quelle und Antwort an die Betrachtersicht.
  "POST /api/gaps/:id/zurueckweisen": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Klara Status / Sitzung / Zustimmung (klara-ai-routes.ts, W1 S4) ---
  //
  // WARUM ÜBERALL `ko.read` UND KEIN EIGENES `klara.*`. Die Rechtematrix in
  // `services/rbac/src/policy.ts` ist abgeschlossen; ein neues Recht wäre eine Erweiterung der
  // Berechtigungsfläche, die dieser Auftrag ausdrücklich nicht vornehmen darf. `ko.read` ist genau
  // das Recht, das ein Klara-Nutzer für den Ask-Weg ohnehin trägt — also kein Rechtezuwachs.
  //
  // DIE FEINE BINDUNG LEISTET NICHT RBAC. Actor, Add-in-Instanz und Dokumentkontext prüft der
  // Sitzungsdienst (`klara-session-service.ts`). RBAC entscheidet nur, WER überhaupt fragen darf;
  // WELCHE Sitzung er sieht, entscheidet die registrierte Zuordnung. Die drei `x-klara-*`-Header
  // sind dabei Lookup, keine Attestierung (KW-S4-20 §102).
  //
  // Die Routen zerfallen in zwei Klassen, und die Unterscheidung ist der Grund für die
  // Einzelbegründungen unten:
  //   (a) Policy-/Statusmetadaten — Modus, Anbieter, Modell, Versionen. Konfigurationslage.
  //   (b) Sitzungs-/Zustimmungsmetadaten — an eine Zuordnung gebunden, aber ebenfalls ohne
  //       KO-Inhalt. Wissen fliesst über KEINE dieser sieben Routen.

  // (a) Statusmetadaten, aber NUR gegen eine registrierte Zuordnung (BEN ROT-5 korrigiert):
  // ohne gültige Sitzungsbindung antwortet die Route mit NOT_FOUND statt mit der Konfiguration.
  "GET /api/klara/ai-status": { protection: "ko.read" },
  // W3-C (JOB 541 D3): die kanonische Antwort-Erklaerung. `ko.read`, weil sie Kennungen und
  // Fassungen von Wissensobjekten zeigt; die Eigentumspruefung liegt zusaetzlich im Dienst.
  // R-1175 (Nacharbeit 3): die Belege fahren zusätzlich die EINE Sichtbarkeitsentscheidung.
  // aufnahme:20260922:gesamt-leserechte (Nacharbeit 19): Sperre je Beleg nach Lesepolicy.
  "GET /api/klara/answers/:answerId/explanation": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // (b) Registriert die Zuordnung autoritativ und vergibt die opake documentContextId. Legt nur
  // Sitzungsmetadaten an, liest und schreibt kein KO.
  "POST /api/klara/sessions": { protection: "ko.read" },
  // (b) Rebind des Dokumentkontexts (temporär → gespeichert). Entwertet die alte Auflösung und
  // eine bestehende Zustimmung; kein KO-Zugriff.
  "POST /api/klara/sessions/:sessionId/document-context": { protection: "ko.read" },
  // (b) Liest den eigenen Sitzungszustand. Eine fremde sessionId ergibt NOT_FOUND — die Kennung
  // ist kein Leserecht und keine Existenzauskunft.
  // Office-Kontext: ko.read, gebundene Sitzung, Herkunft und Metadaten vor Touch/Sequenz/Marke.
  // Touch kann schon vor stale409 wirken; Profilantwort folgt nach der Prozessmap ohne Rollback.
  "POST /api/klara/sessions/:sessionId/office-kontext": { protection: "ko.read" },
  // Ziel: ko.read, signierte Marke/Vorbindung und Herkunft; nach Sitzungsabruf Mapsequenz/Zielhash.
  // Bestätigt den zweiten Klick, ohne Office-Schreibvorgang oder globalen Snapshot zu belegen.
  "POST /api/klara/sessions/:sessionId/office-kontext/ziel": { protection: "ko.read" },
  // Verwerfen: ko.read, gebundene Sitzung und Herkunft vor dem Löschen der Prozessmap.
  // Beendet keine Sitzung; paralleles Melden kann neu setzen. Kein lokales G10-Zeilenprädikat.
  "DELETE /api/klara/sessions/:sessionId/office-kontext": { protection: "ko.read" },
  // E-Mail bestätigen: lokaler requireUser, body.token und echtes user.id vor confirmEmailChange.
  // Tokenverbrauch vor Kontovergleich/Audit-Update; spätere Fehler geben den Token nicht zurück.
  "POST /api/auth/me/email/confirm": { protection: "auth" },
  // Importbefunde: ko.read, dann je Kandidat der importierte darfKandidatSehen vor der Befundausgabe.
  // Dessen Sichtprüfung wirkt; G10 verfolgt importierte Helferrümpfe hier nicht als lokales Prädikat.
  "GET /api/library/import/candidates/befunde": { protection: "ko.read" },
  // vorFassungsschritt: ko.create, artikelOder404/darfSehen und direkter Schreibweg.
  "POST /api/kos/:id/office/:anhangId/zurueckholen": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/kos/:id/office/:anhangId/gesichert": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/kos/:id/office/:anhangId/nachbearbeitung": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // Office-Übernahme: ko.create; artikelOder404 prüft Anhang und darfSehen vor dem Host.
  // Host/KO binden die Übernahme an die Fassung; die Sitzungsbasis folgt nach dem KO-Schreibvorgang.
  "POST /api/kos/:id/office/:anhangId/uebernahme": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/klara/sessions/:sessionId": { protection: "ko.read" },
  // (b) Zustimmung zur externen KI. Erteilt kein Recht auf KO-Inhalt, sondern hebt ausschliesslich
  // die Sperre für den externen Weg auf — der derzeit ohnehin nicht ausführbar ist.
  "POST /api/klara/sessions/:sessionId/consent": { protection: "ko.read" },
  // (b) Widerruf, sofort wirksam. Reine Zustandsänderung an der eigenen Sitzung.
  "DELETE /api/klara/sessions/:sessionId/consent": { protection: "ko.read" },
  // (b) Schliesst die eigene Sitzung. Danach ist jeder Folgeaufruf CONFLICT.
  "POST /api/klara/sessions/:sessionId/close": { protection: "ko.read" },
  // JOB 3091 (klara-session-routes.ts): der Zuruf „Memo aus dieser Quelle". `ko.read` wie alle
  // Klara-Endpunkte — die Route liest validierte, nicht vertrauliche KOs (dropConfidential im
  // Erzeuger) und erzeugt einen Vorschlag; ob sie das darf, entscheidet das Sitzungstor je
  // Sitzung und Dokument (pruefeExterneAusfuehrung), nicht RBAC. Sie schreibt nichts.
  // R-1175 (Nacharbeit 3) / aufnahme:20260922:gesamt-leserechte: die Quellen fahren zusätzlich die
  // EINE Sichtbarkeitsentscheidung des Betrachters (Stufe, Autor, führender Space).
  "POST /api/klara/sessions/:sessionId/zuruf": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // R-0700 (KW-S4-24): Klaras eigener Ausführungszugang. `ko.read` wie alle Klara-Endpunkte, dazu
  // die Sitzungsbindung (getSession) und das Einwilligungstor; die Grundlage wird wie am
  // allgemeinen Frageweg je Betrachter gefiltert.
  "POST /api/klara/sessions/:sessionId/execute": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Library / Import / Analytics / Graph (library-routes.ts) ---
  // JOB 3507: requireUser öffnet die Auskunft; fehlendes ko.read liefert 200 + leere Liste.
  // Erst mit Leserecht wird der Bestand über SQL-Trim und sichtbareFuer gezählt (F2/F3/F6).
  "GET /api/categories": {
    protection: "auth",
    zeilenrecht: ["sichtbareFuer"],
    reason: "category-routes.ts: can(ko.read) vor jedem Bestandsabruf; ohne Recht keine Daten.",
  },
  "GET /api/library/search": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // R-0773: die eigenen Suchen ohne Treffer — gelesen nur unter der eigenen Kennung, kein Objekt.
  "GET /api/library/nulltreffer": { protection: "ko.read" },
  // produkt:20261011:peter-p14 · Existenzrecht: nur Bereichsnamen, je Bereich über `darfSehen`
  // mit dem auf genau diesen Space beschränkten Blick (existenzhinweis.ts).
  "GET /api/library/existenzhinweise": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // JOB 3095 · M5: Bildsuche — Kandidaten über `sichtbareFuer` (plus SQL-Trim), jeder geladene
  // Rumpf zusätzlich über `darfSehen` am vollen Objekt (library-routes.ts, `/api/library/images`).
  "GET /api/library/images": {
    protection: "ko.read",
    zeilenrecht: ["sichtbareFuer", "darfSehen"],
  },
  // ADMIN-07 (K3): der Export filtert zusätzlich je Objekt über `darfSehen` (führender Space);
  // seit aufnahme:20260922:gesamt-leserechte (Nacharbeit 19) auch nach Freigaberang (Variante B).
  "GET /api/library/export": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // R-1165 (Nacharbeit 1): die drei Kandidatenwege antworten über den lokalen Helfer
  // `kandidatenDtosFuer` (library-routes.ts, „NACHARBEIT 3 (bens F3): Trefferkennungen nur für
  // sichtbare Ziele"), dessen Rumpf `darfSehen` ruft — gemessen von g10-herkunft-zentrum-
  // vertraulich.test.ts. Ohne den Eintrag waren sie hier von Routen ohne Zeilenrecht nicht zu
  // unterscheiden. (Der Satz unter JOB 3363 „KEIN Zeilenrecht daneben" gilt für die Lesevariante.)
  "POST /api/library/import": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/library/import/candidates": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "GET /api/library/import/candidates": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "PUT /api/library/import/candidates/:id": { protection: "ko.validate" },
  // JOB 3363: die Leseübersetzung eines noch NICHT angenommenen Kandidaten (Prüfkarte, Stufe 2).
  // DASSELBE Recht wie die Warteschlange eine Zeile darüber und KEIN Zeilenrecht daneben — genau
  // wie dort: Import-Kandidaten sind eine Prüffläche und kein KO-Bestand, sie tragen weder
  // Vertraulichkeitsstufe noch Eigentümer, und `listImportCandidates` filtert deshalb nicht. Diese
  // Route zeigt nichts, was die Queue nicht zeigt: denselben Kandidatentext, nur übersetzt. Ein
  // WEICHERES Recht wäre eine Bestandsauskunft durch die Hintertür; ein STRENGERES wäre eine
  // Fläche, die dem Prüfer den übersetzten Titel derselben Karte vorenthält, die er gerade liest.
  // Gemessen: `kandidatenvariante-route.test.ts` (K6) fährt beide Routen ohne Anmeldung im selben
  // Fall gegeneinander.
  "GET /api/library/import/candidates/:id/lesevariante/:lang": { protection: "ko.read" },
  // Peter Nr. 20: die Widerspruchsmeldung an derselben Prüfkarte — dasselbe Recht wie der Abruf,
  // nur ein Protokolleintrag mit der Kandidaten-Kennung als Ziel; der Kandidat bleibt unverändert.
  "POST /api/library/import/candidates/:id/lesevariante/:lang/widerspruch": {
    protection: "ko.read",
  },
  "GET /api/analytics": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "GET /api/analytics/busfactor": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // Consultant-System (Experten-Matching): ENGER als die übrigen Analytics — nur ko.assign
  // (controller/admin), hinter Feature-Flag (Default AUS → 404). Datenschutzsensibel (BetrVG/DSGVO).
  "GET /api/analytics/expertise": { protection: "ko.assign" },
  "GET /api/graph": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // AUFTRAG-mega68: Nachbarschaft eines Wissensobjekts (Anwendersicht des Wissensnetzes) —
  // Leserecht wie das Objekt selbst; vertrauliche NACHBARN filtert die Route zusätzlich über die
  // SCRUM-506-Regel (nur ko.validate sieht sie), belegt in tests/app/mega68-nachbarschaft-route.
  "GET /api/kos/:id/neighbors": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Kuratierte Beziehungen (JOB 4151, kanten-routes.ts) ---
  //
  // ZWEI RECHTE, EIN ZEILENPRÄDIKAT. Lesen hängt an `ko.read`, Schreiben am neuen `ko.relate`
  // (controller/admin, `services/rbac/src/policy.ts`). ALLE DREI Türen fahren zusätzlich
  // `sichtbarkeitsfilterFuer` — und zwar nicht nur beim Lesen: wer ein Wissensobjekt nicht sehen
  // darf, darf es auch nicht verknüpfen, sonst wäre die BEZIEHUNG selbst die Existenzauskunft über
  // den unsichtbaren Gegenknoten (`kanten-service.ts:17-30`). Der Schreibdienst prüft deshalb
  // BEIDE Endpunkte vor dem Schreiben (`KantenSchreibService.erreichbar`).
  //
  // UND DAS PRÄDIKAT LIEGT AN BEIDEN ENDEN, AUCH BEIM LESEN (JOB 4151, BEN R2): `kantenFuer` prüft
  // seit der Korrektur zuerst den ANGEFRAGTEN Eintrag und antwortet leer, wenn der Abrufende ihn
  // nicht erreicht. Vorher genügte die Kennung eines vertraulichen Eintrags, um seine Beziehungen,
  // `total` und Fassungsdaten zu lesen.
  "GET /api/kos/:id/beziehungen": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/kos/:id/beziehungen": {
    protection: "ko.relate",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // Der Widerruf ist ein `POST` und kein `DELETE`: es wird nichts gelöscht, die Beziehung bleibt
  // mit `status: "widerrufen"` im Bestand (API-Vertrag der Steuerung, G5/G7).
  "POST /api/beziehungen/:beziehungId/widerruf": {
    protection: "ko.relate",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Lifecycle / Learning paths (lifecycle-routes.ts) ---
  // R-0477 / R-0082 (aufnahme:20260922:gesamt-wissen-metadaten): gekoppelt wird nur noch an ein
  // Objekt, das der Aufrufer sehen darf — `sichtbareEintraege` gegen die übergebene Kennung, sonst
  // 404 wie am Leseweg darunter. Davor koppelte der Weg an jede, auch erfundene Kennung.
  "POST /api/lifecycle/couple": { protection: "ko.create", zeilenrecht: ["sichtbareEintraege"] },
  // produkt:20261010:aenderungsfolgen-sichtbar: markiert wird jedes gekoppelte Objekt, HINAUS geht
  // nur die Teilmenge, die der Meldende sehen darf (`sichtbareEintraege`).
  "POST /api/lifecycle/asset-changed": {
    protection: "ko.validate",
    zeilenrecht: ["sichtbareEintraege"],
  },
  // produkt:20261010:aenderungsfolgen-sichtbar: die Folgeprüfungsübersicht — dasselbe Tor wie
  // `pending`, ein auslösender Eintrag nur, wenn auch er sichtbar ist.
  "GET /api/lifecycle/folgepruefung": {
    protection: "ko.read",
    zeilenrecht: ["sichtbareEintraege"],
  },
  // R-0554 / R-2128: Wissensübergabe beim Ausscheiden — Vorschau und Ausführung, nur Verwaltung.
  "POST /api/lifecycle/handover/preview": { protection: "users.manage" },
  "POST /api/lifecycle/handover": { protection: "users.manage" },
  // AUFTRAG-JOB2020 (G7b): die Liste faellliger Kennungen faehrt seit heute ein Zeilenrecht —
  // `sichtbareEintraege` ueber die Kennungen aus `pendingRevalidation()` (`lifecycle-routes.ts:98`).
  // Davor gingen die Kennungen vertraulicher Objekte an jeden `ko.read`-Inhaber, obwohl
  // `GET /api/kos` dieselben Objekte aus der Liste faellen laesst. Gemessenes Praedikat, nicht Torwache.
  "GET /api/lifecycle/pending": {
    protection: "ko.read",
    zeilenrecht: ["sichtbareEintraege"],
  },
  // R-1662: frühere Bestätigungen (`ko.revalidated`) zu den Quellen einer Antwort — dasselbe Tor
  // wie `pending`; hinaus gehen nur Kennung, Zeitpunkt und Fassung, nie Akteur oder Nutzlast.
  "GET /api/lifecycle/revalidiert": {
    protection: "ko.read",
    zeilenrecht: ["sichtbareEintraege"],
  },
  // AUFTRAG-JOB2017 (G7): dieser Weg faehrt seit D1 ein Zeilenrecht — `sichtbareEintraege` gegen
  // die angefragte Kennung, davor gab er die Kopplungen JEDES Objekts heraus
  // (`lifecycle-routes.ts:47`). Der Eintrag ist die Pflicht aus JOB 1331 D1: eine Route mit
  // Zeilenpraedikat, die hier nur ihr Routenrecht zeigt, ist von einer ungeschuetzten nicht zu
  // unterscheiden. Er nennt das GEMESSENE Praedikat, nicht die Torwache.
  "GET /api/lifecycle/couplings/:koId": {
    protection: "ko.read",
    zeilenrecht: ["sichtbareEintraege"],
  },
  "POST /api/learning-paths": { protection: "ko.create" },
  "GET /api/learning-paths/:role": { protection: "ko.read" },
  "POST /api/learning-paths/:pathId/complete": { protection: "ko.read" },
  "GET /api/learning-paths/:pathId/progress": { protection: "ko.read" },

  // --- Output (output-routes.ts) ---
  // R-1175 (Nacharbeit 3) / aufnahme:20260922:gesamt-leserechte: Quellen und Erzeugung fahren die
  // EINE Sichtbarkeitsentscheidung; nicht sichtbar antwortet wie eine unbekannte Kennung.
  "GET /api/output/sources": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "POST /api/output/generate": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // RECHERCHE:pmo-fea-0004: Wissensupdate fürs Teamgespräch (read-only, kein Versand). R-1175
  // (Nacharbeit 18): Grundmenge über dieselbe Sichtbarkeitsentscheidung wie die Quellenliste.
  "GET /api/output/wochenupdate": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Lernplattform-Übergabe (lms-export-routes.ts) ---
  // aufnahme:20260922:gesamt-leserechte: Objekte über `sichtbarkeitsfilterFuer`, Bilder über
  // dieselbe Anhangsregel wie `GET /api/objects/:id` (`beurteileAnhang`).
  "POST /api/output/scorm/pruefen": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang", "sichtbarkeitsfilterFuer"],
  },
  "POST /api/output/scorm/paket": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang", "sichtbarkeitsfilterFuer"],
  },

  // --- Management / Model-runs / External / Audit / Reasoner / Objects ---
  "GET /api/management/snapshot": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // R-1639 / R-2183 (Nacharbeit 3): Bereichsblick (Grundmenge getrimmt) und Pflege seiner Eingänge.
  "GET /api/management/risk-horizon": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/management/profiles": { protection: "users.manage" },
  "PUT /api/management/profiles/category": { protection: "users.manage" },
  "PUT /api/management/profiles/retirement/:userId": { protection: "users.manage" },
  // produkt:20261013:lagebild-reale-werte-eingabe: Lesen mit getrimmter Grundmenge; Schreiben mit
  // `ko.create` und danach dem Bereichsrecht aus der Space-Ablage (`gesamt`: users.manage).
  "GET /api/management/lagebild-werte": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "PUT /api/management/lagebild-werte/:bereich": { protection: "ko.create" },
  "GET /api/model-runs": { protection: "ko.read" },
  // Aufnahme gesamt-ki-laufprotokoll: Zeitraum-Auswertung (nur Summen) — dieselbe Lesestufe.
  "GET /api/model-runs/auswertung": { protection: "ko.read" },
  "GET /api/external/search": { protection: "ko.read" },
  // Der Feed wird über den lokalen Helfer `loadFeed` gebaut; dessen RUMPF ruft beide Prädikate
  // (notifications-routes.ts:116) — nachgeprüft, nicht dem Helfernamen geglaubt.
  // produkt:20261010:wissenskreislauf-schliessen: die Abschlussmeldungen einer Wissenslücke prüfen
  // ihren Eintrag je Abruf über `sichtbarkeitsfilterFuer` des Betrachters.
  "GET /api/notifications": {
    protection: "auth",
    zeilenrecht: ["sichtbareEintraege", "sichtbarePaare", "sichtbarkeitsfilterFuer"],
  },
  // Audit-P3 (SCRUM-397): eigenen Gelesen-Status markieren — jeder angemeldete Nutzer, nur eigene Sicht.
  "POST /api/notifications/seen": {
    protection: "auth",
    zeilenrecht: ["sichtbareEintraege", "sichtbarePaare", "sichtbarkeitsfilterFuer"],
  },
  // Audit-P4 (SCRUM-398): Live-Wall — read-only Aggregation aus KO-Bestand + Wirkungs-Audit.
  "GET /api/livewall": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // PMO-FEA-0003: Zustimmung zur Namensnennung auf der Wand — nur das EIGENE Konto (user.id aus
  // der Sitzung), lesen und setzen/widerrufen. Wie die Kenntnisnahme: kein zusätzliches Recht.
  "GET /api/livewall/consent": { protection: "auth" },
  "PUT /api/livewall/consent": { protection: "auth" },
  // PMO-FEA-0003: das freiwillige Foto — hinterlegen und widerrufen, nur für das EIGENE Konto.
  "PUT /api/livewall/photo": { protection: "auth" },
  "DELETE /api/livewall/photo": { protection: "auth" },
  // R-0466: das eigene Interaktionsgedächtnis — lesen, merken, einzeln und ganz löschen, jeweils
  // nur für das EIGENE Konto (user.id aus der Sitzung). Wie die Live-Wand: kein zusätzliches Recht.
  // Gedächtnisänderung: requireUser, eigene gültige Fassung; Audit und Herkunftsausgabe folgen.
  "PUT /api/me/gedaechtnis/:id": {
    protection: "auth",
  },
  "GET /api/me/gedaechtnis": { protection: "auth" },
  "POST /api/me/gedaechtnis": { protection: "auth" },
  "DELETE /api/me/gedaechtnis/:id": { protection: "auth" },
  "DELETE /api/me/gedaechtnis": { protection: "auth" },
  // produkt:20261008:klara-basis: die eigenen Klara-Gespräche — jeweils nur das EIGENE Konto
  // (user.id aus der Sitzung), fremd und unbekannt 404. Wie das Gedächtnis: kein zusätzliches Recht.
  "GET /api/me/klara/gespraech": { protection: "auth" },
  "POST /api/me/klara/gespraeche": { protection: "auth" },
  "GET /api/me/klara/gespraeche/:id": { protection: "auth" },
  "POST /api/me/klara/gespraeche/:id/nachrichten": { protection: "auth" },
  "PUT /api/me/klara/gespraeche/:id/schritt": { protection: "auth" },
  "PUT /api/me/klara/gespraeche/:id/einwilligung": { protection: "auth" },
  "DELETE /api/me/klara/gespraeche/:id": { protection: "auth" },
  // produkt:20261010:klara-office-mac-maskottchen: der Kontextkanal zwischen Word-Fenster und
  // Begleitapp — nur Fenster und Aktionen des EIGENEN Kontos (user.id aus der Sitzung), fremd und
  // unbekannt 404. Wie die Gespräche: kein zusätzliches Recht. (BPA-01 nacharbeit-19: aus ff96149e.)
  // Begleiter-Klärung: requireUser und Konto der Sitzung im synchronen, instanzgebundenen Kanal.
  "POST /api/me/klara/begleiter/auftraege/:schluessel/klaeren": {
    protection: "auth",
  },
  // Begleiter-Stopp: eigene Aktion; uebergeben bleibt bei angefordertem Abbruch unbestätigt.
  "POST /api/me/klara/begleiter/adapter/:instanz/aktionen/:aktion/stopp": {
    protection: "auth",
  },
  "POST /api/me/klara/begleiter/adapter": { protection: "auth" },
  "PUT /api/me/klara/begleiter/adapter/:instanz": { protection: "auth" },
  "DELETE /api/me/klara/begleiter/adapter/:instanz": { protection: "auth" },
  "GET /api/me/klara/begleiter/kontext": { protection: "auth" },
  "POST /api/me/klara/begleiter/adapter/:instanz/aktionen": { protection: "auth" },
  // BPA-01 AC10 (gesamt-browser-kontextkarten): Nutzer + Sitzungsfingerabdruck der EIGENEN
  // Anmeldung, nie das Merkmal selbst.
  "GET /api/me/klara/begleiter/sitzung": { protection: "auth" },
  // produkt:20261011:assistenz-programmadapter: Fähigkeitsübersicht je Programm — rein lesend, dazu
  // Name/Avatar aus dem EIGENEN Assistenzprofil (user.id); kein Wissensobjekt, kein Dateipfad.
  // (BPA-01 nacharbeit-19: aus 345b4467.)
  "GET /api/klara/programme": { protection: "auth" },
  // Die Hostwege: Bindung ausstellen und Ziel prüfen (Mandant/Nutzer aus der Sitzung), die
  // Markierung über die Bedienungshilfe lesen (nur passender Kontext zurück) — angemeldet genügt.
  // Die Dateiaufnahme legt ein Objekt an: dasselbe Recht wie `POST /api/objects`, Anmeldung vor dem
  // Parsen des großen Rumpfs.
  "POST /api/klara/programme/verbinden": { protection: "auth" },
  "POST /api/klara/programme/wirkung": { protection: "auth" },
  "POST /api/klara/programme/finder": { protection: "ko.create" },
  "POST /api/klara/programme/bedienungshilfe": { protection: "auth" },
  // Herkunft einer Finder-Aufnahme: angemeldet, und nur der Eigentümer am Objekt bekommt sie (sonst
  // 404 ohne Existenzauskunft).
  "GET /api/klara/programme/finder/:objektId": { protection: "auth" },
  // produkt:20261010:klara-eigener-kalender (AW-16): der eigene Kalender. Jede Tür nur mit Anmeldung;
  // welche Einträge jemand sieht und steuert, entscheidet der Dienst mit HEUTIGEN Rechten (eigenes
  // Konto, aktuelle Teammitgliedschaft, Sichtbarkeit der Quelle) — fremd und unbekannt 404.
  "GET /api/me/kalender": { protection: "auth" },
  "PUT /api/me/kalender/einstellungen": { protection: "auth" },
  "POST /api/me/kalender/eintraege": { protection: "auth" },
  "GET /api/me/kalender/eintraege/:id": { protection: "auth" },
  "PUT /api/me/kalender/eintraege/:id": { protection: "auth" },
  "DELETE /api/me/kalender/eintraege/:id": { protection: "auth" },
  "POST /api/me/kalender/eintraege/:id/folgen": { protection: "auth" },
  "POST /api/me/kalender/eintraege/:id/aktionen": { protection: "auth" },
  // produkt:20261008:klara-kalender (Klara 11): die eigene Kalenderanbindung. Jede Tür nur mit
  // Anmeldung; das Konto kommt aus der Sitzung, fremde Anbindungen und Zuordnungen antworten 404.
  "GET /api/me/klara/kalender": { protection: "auth" },
  // Kalenderanbindung entfernen: requireUser, Konto der Sitzung und ausdrückliche Bestätigung.
  "POST /api/me/klara/kalender/anbindungen/:id/entfernen": {
    protection: "auth",
  },
  "POST /api/me/klara/kalender/anbindungen": { protection: "auth" },
  "GET /api/me/klara/kalender/anbindungen/:id/termine": { protection: "auth" },
  "POST /api/me/klara/kalender/anbindungen/:id/termine": { protection: "auth" },
  "GET /api/me/klara/kalender/anbindungen/:id/zuordnungen": { protection: "auth" },
  "POST /api/me/klara/kalender/anbindungen/:id/abgleich": { protection: "auth" },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/loeschvorschau": { protection: "auth" },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/loeschen": { protection: "auth" },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/entscheidung": { protection: "auth" },
  "GET /api/me/klara/kalender/lauf": { protection: "auth" },
  // produkt:20261007:klara-erinnerungen-kalender (Klara 10): die eigenen Erinnerungen. Jede Tür nur
  // mit Anmeldung; das Konto kommt aus der Sitzung, fremd und unbekannt antworten gleich (404).
  "GET /api/me/klara/erinnerungen": { protection: "auth" },
  "GET /api/me/klara/erinnerungen/einstellungen": { protection: "auth" },
  "PUT /api/me/klara/erinnerungen/einstellungen": { protection: "auth" },
  // Wissenspflegevorschau: requireUser, Dienst prüft ausgewählte Quellen; keine Pflegeausführung.
  "POST /api/me/klara/erinnerungen/wissenspflege/vorschau": {
    protection: "auth",
  },
  "POST /api/me/klara/erinnerungen/vorschau": { protection: "auth" },
  "POST /api/me/klara/erinnerungen": { protection: "auth" },
  "GET /api/me/klara/erinnerungen/ueberwachung": { protection: "auth" },
  "GET /api/me/klara/erinnerungen/:id": { protection: "auth" },
  "PUT /api/me/klara/erinnerungen/:id": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/uebergabe": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/uebergabe/zurueckgeben": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/routine": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/ergebnis-zuruecknehmen": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/status": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/vorkommen/:termin": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/ab/:termin": { protection: "auth" },
  "POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/klaeren": { protection: "auth" },
  "DELETE /api/me/klara/erinnerungen/:id": { protection: "auth" },
  // G15 Wissen/Besprechung4: tatsächliche frühe Guards und gebundene Privat-/Speicherwege.
  // requirePermission(ko.create) vor aktuellem Space-Lese- und Schreibfilter.
  "GET /api/me/klara/notizen/:id/wissen/stand": { protection: "ko.read" },
  "GET /api/me/klara/wissen/ziele": { protection: "ko.create" },
  // requireUser vor privatem Import mit aktueller Quellprüfung im Dienst/Notiz-Wrapper.
  "POST /api/me/klara/wissen/import": { protection: "auth" },
  // requireUser vor kontogebundenem Import; Audioquelle und Notizspeicherung getrennt geprüft.
  "POST /api/me/klara/besprechungen/import": { protection: "auth" },
  // Feste skalare Pfadschleifen: sieben Anmeldungswachen und dreimal ko.create.
  "POST /api/me/klara/besprechungen/:id/lesen": { protection: "auth" },
  "POST /api/me/klara/besprechungen/:id/korrektur": { protection: "auth" },
  "POST /api/me/klara/besprechungen/:id/uebernehmen": { protection: "auth" },
  "POST /api/me/klara/besprechungen/:id/fristquelle": { protection: "auth" },
  "POST /api/me/klara/besprechungen/:id/teilschritt": { protection: "auth" },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/unterbrechen": { protection: "auth" },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/fortsetzen": { protection: "auth" },
  "POST /api/me/klara/notizen/:id/wissen/vorschau": { protection: "ko.create" },
  "POST /api/me/klara/notizen/:id/wissen/pruefen": { protection: "ko.create" },
  "POST /api/me/klara/notizen/:id/wissen/uebernehmen": { protection: "ko.create" },
  // requireUser vor quellgeschützter eigener Besprechungsnotiz und deren gespeichertem Audioanker.
  "GET /api/me/klara/besprechungen/:id/audio": { protection: "auth" },
  // G15 Quellrevision/Board2: tatsächliche frühe Leseguards und gemessene Zeilenrechte.
  // darfSehen am lebenden KO vor eigener historischer Nichtanhang-Quellrevision.
  "GET /api/kos/:id/quellrevisionen/:sourceRecordId": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // Sichtfilter im echten boardCount vor length der offenen body-freien Suchgrundmenge.
  "GET /api/validation/board/count": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // produkt:20261011:assistenz-ki-arbeitsbegleitung (BPA-13): KI-Aufträge am EIGENEN Gespräch —
  // Konto aus der Sitzung, fremd und unbekannt 404, Quellen nur nach `sichtbarkeitsfilterFuer`.
  // Die Verbindungsprobe ist ein echter Modellaufruf und trägt das Recht der vorhandenen Probe.
  "GET /api/me/klara/ki-faehigkeiten": { protection: "auth" },
  "POST /api/me/klara/ki-verbindung/:anbieter/pruefen": { protection: "users.manage" },
  "GET /api/me/klara/gespraeche/:id/ki-auftraege": {
    protection: "auth",
    // G15 KI10: liste → sicht: aktuelle Quellenrechte vor Inhaltsausgabe.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege": {
    protection: "auth",
    // G15 KI10: bereite → quellen: aktuelles KO-Leserecht vor Paket und Gesprächs-CAS.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/uebergabe": {
    protection: "auth",
    // G15 KI10: uebergib → pruefeFrisch: aktuelles Paket und Weg vor Sendestand/Übergabe.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/ergebnis": {
    protection: "auth",
    // G15 KI10: ergebnis → bereich/sicht: ursprüngliche Bindung und aktuelle Inhaltsausgabe.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/unterbrechen": {
    protection: "auth",
    // G15 KI10: unterbrich → sicht: Teilergebnis im Gespräch, Ausgabe mit aktuellen Quellenrechten.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/stopp": {
    protection: "auth",
    // G15 KI10: stoppe → sicht: Jobstopp mit aktueller Inhaltssicht; bereits Gesendetes bleibt.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/freigabe-schliessen": {
    protection: "auth",
    // G15 KI10: schliesseFreigabe → sicht: Quellenfreigabe am Job schließen, Ausgabe frisch prüfen.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/neu-binden": {
    protection: "auth",
    // G15 KI10: bindeNeu → quellen: aktuelle Quellen, geschlossene Freigaben bleiben geschlossen.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/codex": {
    protection: "auth",
    // G15 KI10: wendeCodexAn → paketJetzt: aktuelle Quellen vor begrenzten Dateieinzelwirkungen.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/me/klara/gespraeche/:id/ki-vergleich": {
    protection: "auth",
    // G15 KI10: vergleiche → lesbareQuellen: aktuelle Lesbarkeit vor gespeicherten Originalpassagen.
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // produkt:20261008:klara-aktionen (Klara 05): Ausführungsaufträge im EIGENEN Gespräch — dieselbe
  // Tür wie das Gespräch. Kein zusätzliches Recht: die Grenze kann nur verhindern; ob ein Schritt
  // wirkt, entscheidet der vorhandene Produktweg (`/api/drafts`, `/api/kos/:id`) mit seinen Rechten.
  "GET /api/me/klara/gespraeche/:id/auftraege": { protection: "auth" },
  "POST /api/me/klara/gespraeche/:id/auftraege": { protection: "auth" },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/fassungen": { protection: "auth" },
  "PUT /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel": {
    protection: "auth",
  },
  "PUT /api/me/klara/gespraeche/:id/auftraege/:auftragId/abbruch": { protection: "auth" },
  // Nacharbeit 2: die gebundene Ausführung/Rücknahme ruft die vorhandenen Türen MIT der Anmeldung
  // der Person auf (`/api/drafts`, `/api/kos/:id`, Aufgabenquellen) — deren Rechte gelten unverändert.
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel/ausfuehrung": {
    protection: "auth",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel/ruecknahme": {
    protection: "auth",
  },
  // produkt:20261010:assistenz-aktionen-verlauf-ruecknahme: die Prüfprotokolleinträge EINES eigenen
  // Auftrags (nur eigene Einträge, fremd/unbekannt 404) — keine zweite Auditverwaltung.
  "GET /api/me/klara/gespraeche/:id/auftraege/:auftragId/protokoll": { protection: "auth" },
  // produkt:20261011:assistenz-browser-aktionen (BPA-03): Browseraufträge im EIGENEN Gespräch
  // (klara-browser-aktion-routes.ts). Die Tür verlangt `ko.read` wie alle Klara-Wege; jede Wirkung
  // prüft der Dienst vor ihrem Schritt frisch zusätzlich mit `ko.create` (Anmeldung + Rolle).
  "POST /api/me/klara/browser-auftraege": { protection: "ko.read" },
  "GET /api/me/klara/browser-auftraege": { protection: "ko.read" },
  "GET /api/me/klara/browser-auftraege/:id": { protection: "ko.read" },
  "POST /api/me/klara/browser-auftraege/:id/takt": { protection: "ko.read" },
  "POST /api/me/klara/browser-auftraege/:id/steuerung": { protection: "ko.read" },
  // produkt:20261010:assistenz-name-avatar: das eigene Assistenzprofil — nur das EIGENE Konto
  // (user.id aus der Sitzung); eine fremde Kontokennung in Rumpf oder Adresse ergibt 403.
  "GET /api/me/assistenz": { protection: "auth" },
  "PUT /api/me/assistenz": { protection: "auth" },
  // produkt:20261008:klara-eigeninitiative: Unterstützungsmodus und ruhende Hinweise — derselbe
  // eigene Weg (user.id aus der Sitzung, fremde Kennung 403).
  "GET /api/me/assistenz/eigeninitiative": { protection: "auth" },
  "PUT /api/me/assistenz/eigeninitiative": { protection: "auth" },
  "POST /api/me/assistenz/eigeninitiative/hinweise": { protection: "auth" },
  // produkt:20261012:klara-setup-shortcuts-umsetzung: die Klara-Tastenkürzel — derselbe eigene Weg
  // (user.id aus der Sitzung, fremde Kennung 403).
  "GET /api/me/assistenz/tastenkuerzel": { protection: "auth" },
  "PUT /api/me/assistenz/tastenkuerzel": { protection: "auth" },
  // produkt:20261012:klara-ocr-fundstellen-korrekturen: berichtigter Bildtext — lesen nur das eigene
  // Konto; schreiben zusätzlich mit `ko.create` (Bearbeiten wie bei Entwürfen, `viewer` → 403).
  "GET /api/me/assistenz/bildkorrekturen": { protection: "auth" },
  "PUT /api/me/assistenz/bildkorrekturen": { protection: "ko.create" },
  // produkt:20261011:assistenz-skills-werkzeuge: Fähigkeiten der eigenen Assistenz — Übersicht,
  // Vormerkungen und eigene Aufträge nur über das Konto der Sitzung; Vorschau und Ausführung
  // zusätzlich mit `ko.read`, weil sie Arbeitsbereichskontext aus dem Bestand laden.
  "GET /api/me/faehigkeiten": { protection: "auth" },
  "POST /api/me/faehigkeiten/vormerkungen": { protection: "auth" },
  "POST /api/me/faehigkeiten/vormerkungen/:id/deaktivieren": { protection: "auth" },
  "POST /api/me/faehigkeiten/vorschau": { protection: "ko.read" },
  "POST /api/me/faehigkeiten/auftraege": { protection: "ko.read" },
  "GET /api/me/faehigkeiten/auftraege": { protection: "auth" },
  "GET /api/me/faehigkeiten/auftraege/:id": { protection: "auth" },
  "POST /api/me/faehigkeiten/auftraege/:id/abbrechen": { protection: "auth" },
  // FUNKE F1 (nacht24 Paket 6): persönliche Wirkungs-Zähler — jeder angemeldete Nutzer,
  // AUSSCHLIESSLICH über die eigene Identität (user.id) abgeleitet, nur Zahlen.
  "GET /api/me/impact": { protection: "auth" },
  // Autorenübergabe-Auftrag K3: Zahl der an MICH zurückgegebenen Entwürfe für das Kopfband —
  // dieselbe Tür und Grundmenge wie `GET /api/kos`, nur die Zahl, kein Titel, keine Kennung.
  "GET /api/me/returned-tasks/summary": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // Dieselbe Auswahl als Liste `[{ koId, at, verdict }]` für die Aufgabenseite — ohne
  // `GET /api/audit` (bleibt `ko.validate`), damit auch Experten ihre Rückgaben sehen.
  "GET /api/me/returned-tasks": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  // Autorenübergabe-Auftrag (R-0961): die wartenden Übergaben — nur Admins, die sie ausführen.
  // Gerechnet über dieselbe sichtbare Grundmenge wie `GET /api/kos` (Helfer `uebergaben`).
  "GET /api/me/author-transfers": { protection: "users.manage", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/me/author-transfers/summary": {
    protection: "users.manage",
    zeilenrecht: ["sichtbareFuer"],
  },
  // SCRUM-501 (nacht24 Paket 7.2): Simulationskorpus laden — nur Admin (users.manage), nie automatisch.
  "POST /api/admin/sim-corpus": { protection: "users.manage" },
  // Klara Stufe 2: KI-gestuetzte Hilfe-Antwort — jeder angemeldete Leser (viewer inkl.).
  "POST /api/help/explain": { protection: "ko.read" },
  // aufnahme:20260922:gesamt-leserechte (Nacharbeit 14/15): Liste, Prüfbericht, Export und
  // Befund-Kennungen nach dem Leserecht des Lesers (`leselage` → darfSehen).
  "GET /api/audit": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // produkt:20261009:admin-audit-verstaendlich: der Seitenweg der Verwalteransicht — dieselbe Tür;
  // seit Nacharbeit 20 (gesamt-leserechte) über dieselbe Leseransicht wie `/api/audit`.
  "GET /api/audit/seite": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // SCRUM-439: aktive Integritätsprüfung der Audit-Kette — Governance-Einsicht wie /api/audit.
  "GET /api/audit/verify": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // Aufnahme gesamt-auditprotokoll (R-0613): Export der Kette samt Kopf — dieselbe Einsicht.
  "GET /api/audit/export": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // Lauf 2 (R-0766): Befund-Kennungen eines Objekts für dessen Kette — dieselbe Einsicht.
  "GET /api/audit/ko/:koId/findings": { protection: "ko.validate", zeilenrecht: ["darfSehen"] },
  // WP-D11: PPTX-Folien-Konvertierung — Import-Guard (ko.create) wie der Datei-/Draft-Pfad;
  // großes bodyLimit mit Auth VOR dem Body-Parsing (onRequest requireUser).
  "POST /api/capture/slides": { protection: "ko.create" },
  // WP-RETEST7 R8: leichter Verfügbarkeits-Check vor dem großen Upload (gleicher Guard).
  "GET /api/capture/slides/availability": { protection: "ko.create" },
  // R-1175 (Nacharbeit 3): die Aufgabe `ask` fährt dieselbe Grundlage wie `/api/ask`.
  // aufnahme:20260922:gesamt-leserechte: die Aufgabe `ask` trägt die Lesepolicy des Fragenden.
  "POST /api/reasoner": { protection: "ko.read", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // WP-BILD-1c/1f: KI-Bildbeschreibungs-Vorschlag — eigene Route mit großem bodyLimit; gleicher
  // Guard wie der Text-Dispatcher, zusätzlich Auth VOR dem Body-Parsing (onRequest requireUser).
  "POST /api/reasoner/describe": { protection: "ko.read" },
  // SCRUM-426: Public-KI-Anreicherung — Schreibberechtigte; zusätzlich Stufen-Gate „offen".
  "POST /api/reasoner/enrich": { protection: "ko.create" },
  // SCRUM-428: Key-Test für den lokalen LLM — nur Admin (echter Mini-Aufruf).
  "POST /api/reasoner/test-local": { protection: "users.manage" },
  // WP-VIP2-GATE-2 (bens Fix 3): Provider-/Modellnamen sind echte Admin-Sicht (users.manage);
  // normale Nutzer sehen nur den abstrahierten Status (/api/reasoner/status).
  "GET /api/reasoner/config": { protection: "users.manage" },
  "PUT /api/reasoner/config": { protection: "users.manage" },
  // KI-WAHL-BETRIEBSABNAHME · Antwort 13: wer je Aufgabe tatsächlich arbeitet — für Angemeldete
  // mit Leserecht, geheimnisfrei (Anbieterkennung, Verfügbarkeit, Einschränkungen).
  "GET /api/reasoner/ausfuehrung": { protection: "ko.read" },
  // produkt:20261009:referenzki-adminauswahl (REF-03): der Einstieg „Referenzprüfung" — Lage
  // lesen, erlaubte Liste setzen, bewusster Funktionscheck. Alles nur Admin.
  "GET /api/reasoner/referenzpruefung": { protection: "users.manage" },
  "PUT /api/reasoner/referenzpruefung": { protection: "users.manage" },
  "POST /api/reasoner/referenzpruefung/funktionscheck": { protection: "users.manage" },
  // SCRUM-386: kundeneigene KI-Assist-Presets — lesen alle Rollen (Palette), pflegen nur Admin.
  "GET /api/reasoner/assist-presets": { protection: "ko.read" },
  "PUT /api/reasoner/assist-presets": { protection: "users.manage" },
  // R-0468: optionale Admin-Regeln; beide ganzen Handler in reasoner-routes.ts:1826–1867
  // prüfen zuerst users.manage. GET liest geltende Fassungen und den Verlauf getrennt.
  "GET /api/reasoner/verhaltensartefakte": { protection: "users.manage" },
  // POST validiert die Angaben und schreibt eine neue Fassung; Freigabe ist kein Ausleitungsrecht.
  "POST /api/reasoner/verhaltensartefakte": { protection: "users.manage" },
  // Key-Test (Pedi 02.07.): echter Mini-Modellaufruf — nur Admin, kein Secret in der Antwort.
  "POST /api/reasoner/test": { protection: "users.manage" },
  // SCRUM-493: End-to-End-Selbsttest der Konflikterkennung — nur Admin (echte Erkennungskette).
  "POST /api/reasoner/conflict-self-test": { protection: "users.manage" },
  "POST /api/reasoner/duplicate-self-test": { protection: "users.manage" },
  "POST /api/objects": { protection: "ko.create" },
  "GET /api/objects/:id": { protection: "ko.read", zeilenrecht: ["beurteileAnhang"] },
  "GET /api/objects/:id/raw": { protection: "ko.read", zeilenrecht: ["beurteileAnhang"] },
  // R-0095: Rückverweis vom Anhang — Anhang wie /raw, je Träger zusätzlich der Lesefilter.
  "GET /api/objects/:id/traeger": {
    protection: "ko.read",
    zeilenrecht: ["beurteileAnhang", "sichtbareFuer"],
  },

  // --- media (media-routes.ts, SCRUM-382) ---
  "GET /api/media/status": { protection: "auth" },
  // JOB 2021 (G8): dritte Tür in DENSELBEN Objektspeicher wie die beiden Routen darüber
  // (media/src/service.ts:92). Sie trägt deshalb dasselbe Zeilenrecht — ohne es war sie ein
  // Existenzorakel: 404/400/200 unterschieden für einen Unbefugten, ob ein Anhang existiert.
  "POST /api/media/analyze": { protection: "ko.read", zeilenrecht: ["beurteileAnhang"] },
  // Aufnahme gesamt-sprachassistent (R-0104): Sprachaufnahme aus dem Rumpf, kein Objektbezug —
  // deshalb kein Zeilenrecht; die Aufnahme wird nicht gespeichert.
  "POST /api/media/transcribe": { protection: "ko.read" },

  // --- i18n (i18n-routes.ts) ---
  "GET /api/i18n/locales": {
    protection: "public",
    reason: "UI-Sprachstrings sind öffentlich lesbar.",
  },
  "GET /api/i18n/:locale/:key": {
    protection: "public",
    reason: "UI-Sprachstrings sind öffentlich lesbar.",
  },
  // R-1034 / FR-I18N-02: die im Betrieb gepflegten Texte einer Sprache — dieselbe Klasse wie die
  // beiden Lesewege darüber; die Anmeldemaske braucht sie vor jeder Sitzung.
  "GET /api/i18n/:locale": {
    protection: "public",
    reason: "Im Betrieb gepflegte UI-Sprachstrings sind öffentlich lesbar wie die mitgelieferten.",
  },
  // Pflegen ist Verwaltung — dieselbe Schranke wie die Markenwahl.
  "PUT /api/admin/i18n/:locale/:key": { protection: "users.manage" },
  "DELETE /api/admin/i18n/:locale/:key": { protection: "users.manage" },
  "PUT /api/admin/i18n-sprachen/:locale": { protection: "users.manage" },

  // --- Betriebsschalter (features-routes.ts) ---
  // AUFTRAG-mega46 Block F: Ja/Nein je Schalter, sonst nichts. BEWUSST nur „auth" und nicht
  // öffentlich (welche Flächen ein Betrieb freigeschaltet hat, geht niemanden vor der Anmeldung an)
  // und BEWUSST kein weitergehendes Recht (auch eine Betrachterin muss wissen, welche Flächen es
  // gibt, sonst rendert die Oberfläche für sie tote Knöpfe).
  "GET /api/features": { protection: "auth" },

  // --- Supportweg dieser Installation (support-routes.ts, R-1064) ---
  // Rein lesend: der vom Betreiber festgelegte, serverseitig geprüfte Kontakt für die Hilfeseite.
  // Angemeldete Nutzung genügt (requireUser) — dieselbe Tür wie /api/features; die Hilfe steht
  // jeder Rolle offen, ein Adminrecht würde den Supportweg genau vor Betrachterinnen verstecken.
  "GET /api/support": { protection: "auth" },

  // --- Erscheinungsbild der Instanz (branding-routes.ts, JOB 3510) ---
  // Die Markenwahl ist Darstellungslage, kein Bestand: ein Profilname, zwei Logofarben, ein
  // Logopfad und eine Änderungszahl. Sie ist BEWUSST weiter offen als `/api/features` darüber, und
  // der Grund ist eine Anforderung, keine Bequemlichkeit: Word-Taskpane und Chrome-Panel färben
  // ihre eigene Oberfläche, bevor sich jemand angemeldet hat, und die Anmeldemaske selbst ist die
  // erste Fläche, die der Kunde sieht. Sie verrät weder, welche Fähigkeiten ein Betrieb gebucht
  // hat, noch irgendeine Nutzer- oder Wissensangabe — dieselbe Klasse wie `/api/i18n`.
  "GET /api/branding": {
    protection: "public",
    reason: "Erscheinungsbild der Instanz (Profil, zwei Logofarben, Logopfad); keine Nutzerdaten.",
  },
  // Umschalten ist Verwaltung — dieselbe Schranke wie jeder Weg in admin-routes.ts.
  "GET /api/admin/produktwissen": { protection: "auth" },
  "PUT /api/admin/produktwissen/paket": { protection: "auth" },
  "PUT /api/admin/produktwissen/leser": { protection: "auth" },
  "POST /api/admin/produktwissen/laden": { protection: "auth" },
  "GET /api/produktwissen/artikel": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "PUT /api/admin/branding": { protection: "users.manage" },

  // --- Unternehmensprofil und interne Richtlinien (unternehmen-routes.ts, ADMIN-15) ---
  // Lesen und die EIGENE Kenntnisnahme/Zustimmung: jedes angemeldete Konto. Anders als die
  // Markenwahl NICHT öffentlich — Unternehmensname, Logo und interne Regeln gehören hinter die
  // Anmeldung. Welche Richtlinie jemand sieht, entscheidet die Geltung der Fassung (404 sonst).
  "GET /api/unternehmensprofil": { protection: "auth" },
  "GET /api/richtlinien": { protection: "auth" },
  "POST /api/richtlinien/:id/handlungen": { protection: "auth" },
  // Pflege, Wirkungsvorschau und Protokoll: Verwaltung — dieselbe Schranke wie die Markenwahl.
  "GET /api/admin/unternehmensprofil": { protection: "users.manage" },
  "PUT /api/admin/unternehmensprofil": { protection: "users.manage" },
  "GET /api/admin/richtlinien": { protection: "users.manage" },
  "GET /api/admin/richtlinien/:id/protokoll": { protection: "users.manage" },
  "POST /api/admin/richtlinien/wirkung": { protection: "users.manage" },
  "POST /api/admin/richtlinien": { protection: "users.manage" },
  "POST /api/admin/richtlinien/:id/fassungen": { protection: "users.manage" },

  // --- Kommunikationsregeln (kommunikation-routes.ts, ADMIN-12) ---
  // Übersicht und EIGENE Meldungseinstellungen: jedes angemeldete Konto. Unternehmensvorgabe
  // ändern und ihre Fassungen lesen: Verwaltung — dieselbe Schranke wie das Unternehmensprofil.
  "GET /api/kommunikation/regeln": { protection: "auth" },
  "GET /api/meldungsregeln/meine": { protection: "auth" },
  "PUT /api/meldungsregeln/meine": { protection: "auth" },
  "PUT /api/admin/kommunikation/regeln": { protection: "users.manage" },
  "GET /api/admin/kommunikation/fassungen": { protection: "users.manage" },

  // --- Firmenwörterbuch (begriffe-routes.ts) ---
  // Nachschlagen und der deterministische Abgleich eines eigenen Textes: wer Wissen lesen darf.
  "GET /api/begriffe": { protection: "ko.read" },
  "GET /api/begriffe/:id": { protection: "ko.read" },
  "GET /api/begriffe/:id/fassungen/:version": { protection: "ko.read" },
  "POST /api/begriffe/pruefen": { protection: "ko.read" },
  // Pflegen wirkt auf alle Texte des Hauses — dieselben Rollen, die über fremde Beiträge urteilen.
  "POST /api/begriffe": { protection: "ko.validate" },
  "PUT /api/begriffe/:id": { protection: "ko.validate" },

  // --- Betroffenenrechte (datenschutz-routes.ts) ---
  // Die EIGENEN Daten und der EIGENE Löschantrag: jede angemeldete Person. Welche Objekttitel in
  // der Auskunft erscheinen, entscheidet der Sichtbarkeitsfilter des Betrachters.
  "GET /api/me/daten": { protection: "auth", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  "GET /api/me/loeschantrag": { protection: "auth" },
  "POST /api/me/loeschantrag": { protection: "auth" },
  "POST /api/me/loeschantrag/:id/zurueckziehen": { protection: "auth" },
  // Fremde Konten und das Verzeichnis: dieselbe Schranke wie das Löschen eines Kontos.
  "GET /api/datenschutz/loeschantraege": { protection: "users.manage" },
  "POST /api/datenschutz/loeschantraege/:id/erledigen": { protection: "users.manage" },
  "POST /api/datenschutz/loeschantraege/:id/ablehnen": { protection: "users.manage" },
  "GET /api/datenschutz/auskunft/:nutzerId": {
    protection: "users.manage",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/datenschutz/verarbeitungsverzeichnis": { protection: "users.manage" },

  // --- Ausgangsprüfung (ausgangspruefung-routes.ts, R-1646) ---
  // Der ausgehende Text vor der Freigabe und die Entscheidung darüber: wer über fremde Beiträge urteilt.
  "GET /api/ausgangspruefung": { protection: "ko.validate" },
  "POST /api/ausgangspruefung/:id/freigeben": { protection: "ko.validate" },
  "POST /api/ausgangspruefung/:id/ablehnen": { protection: "ko.validate" },

  // --- Spaces (spaces-routes.ts, produkt:20261007:spaces) ---
  // Lesen: wer Wissen lesen darf; welche Artikel erscheinen, entscheidet je Zeile `darfSehen`
  // samt führendem Space. Den Space selbst sieht, wer seine Inhalte liest oder Konten verwaltet.
  "GET /api/spaces": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/spaces/konten": { protection: "ko.read" },
  "GET /api/spaces/:id": { protection: "ko.read" },
  "GET /api/spaces/:id/artikel": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/spaces/kontext/artikel/:koId": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // Anlegen wie das Firmenwörterbuch; Bearbeiten prüft zusätzlich Zuständigkeit/Kontoverwaltung
  // am Space selbst (403), Verschieben das Schreibrecht in Quell- und Zielspace.
  "POST /api/spaces": { protection: "ko.validate" },
  "PUT /api/spaces/:id": { protection: "ko.read" },
  "POST /api/spaces/verschiebung/vorschau": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/spaces/verschiebung": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // aufnahme:20260922:gesamt-wissensprojekte: Löschen wie Bearbeiten (Zuständige/Kontoverwaltung,
  // sonst 403); Titel betroffener Artikel nur, wenn `darfSehen` sie freigibt, sonst nur die Zahl.
  "POST /api/spaces/:id/loeschung/vorschau": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // Firmenfilter (Frage 51): Artikel je Firmen-/Partner-/öffentlichem Kontext, je Zeile getrimmt.
  "GET /api/spaces/artikel": { protection: "ko.read", zeilenrecht: ["sichtbareFuer"] },
  "POST /api/spaces/:id/loeschung": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // produkt:20261009:admin-teams: wählbare Teams für die Spacepflege (ohne Mitgliedernamen).
  "GET /api/spaces/teams": { protection: "ko.read" },
  // produkt:20261007:spaces:admin-20261009 (ADMIN-07): Zugriffsherkunft lesen wie den Space;
  // Archivieren/Wiederaufnehmen prüfen Zuständigkeit/Kontoverwaltung am Space selbst (403);
  // die Bestandszuordnung ist der Kontoverwaltung vorbehalten.
  "GET /api/spaces/:id/zugriff": { protection: "ko.read" },
  "POST /api/spaces/:id/archivierung/vorschau": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/spaces/:id/archivieren": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/spaces/:id/wiederaufnehmen": { protection: "ko.read" },
  "POST /api/spaces/bestand/vorschau": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "POST /api/spaces/bestand/zuordnung": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "GET /api/spaces/bestand/protokoll": { protection: "users.manage" },

  // --- Freigaberegeln (freigaberegeln-routes.ts, produkt:20261009:admin-freigaberegeln, ADMIN-09) ---
  // Lesen wie den Space (404 sonst), Vorgangstitel nur über `darfSehen`; Ändern nur die
  // Kontoverwaltung; Fristlauf prüft Zuständigkeit/Kontoverwaltung am Space selbst (403).
  "GET /api/spaces/:id/freigaberegel": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/spaces/:id/freigaberegel/vorschau": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "PUT /api/spaces/:id/freigaberegel": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "POST /api/spaces/:id/freigaberegel/fristlauf": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },

  // --- Teams (teams-routes.ts, produkt:20261009:admin-teams) ---
  // Ausschliesslich die Kontoverwaltung: Teams anlegen, ändern, Mitglieder, Wirkung, Archiv.
  "GET /api/teams": { protection: "users.manage" },
  "GET /api/teams/:id": { protection: "users.manage" },
  "POST /api/teams": { protection: "users.manage" },
  "POST /api/teams/:id/vorschau": { protection: "users.manage" },
  "PUT /api/teams/:id": { protection: "users.manage" },
  "POST /api/teams/:id/archivieren": { protection: "users.manage" },

  // --- Interner Chat (chat-routes.ts, produkt:20261007:interner-chat) ---
  // Jede Tür verlangt `ko.read`; welche Gespräche und Inhalte erscheinen, entscheidet je Zeile
  // Teilnahme, Space-Leserecht und `darfSehen` (Artikelgespräche, Verweise, Ausschnitte, Anhänge).
  // Die Wissensübernahme legt einen Entwurf an und verlangt deshalb `ko.create`.
  "GET /api/chat/konten": { protection: "ko.read" },
  "GET /api/chat/gespraeche": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/chat/gespraeche": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/chat/gespraeche/:id": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "POST /api/chat/gespraeche/:id/nachrichten": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/chat/nachrichten/:id/wissen": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  // Nacharbeit 3: die Zielnachricht einer Erwähnung, unabhängig von der jüngsten Verlaufsseite.
  "GET /api/chat/nachrichten/:id": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // Nacharbeit 6: angezeigte ältere Nachrichten je Leser neu gegen die Rechte halten.
  "POST /api/chat/gespraeche/:id/auffrischen": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/chat/erwaehnungen": { protection: "ko.read", zeilenrecht: ["darfSehen"] },

  // --- Gemeinsamer Artikelentwurf (gemeinsam-routes.ts, produkt:20261007:artikel-gemeinsam) ---
  // Dasselbe Recht wie Bearbeiten (`ko.create`), nur an einem sichtbaren Artikel (`darfSehen`,
  // sonst 404). Wer nur liest, sieht den Entwurf nicht.
  "GET /api/kos/:id/gemeinsam": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/gemeinsam": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "PUT /api/kos/:id/gemeinsam": { protection: "ko.create", zeilenrecht: ["darfSehen"] },
  "POST /api/kos/:id/gemeinsam/angleichen": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/kos/:id/gemeinsam/abschluss": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },

  // --- Vorlagen (vorlagen-routes.ts, produkt:20261007:templates-default / ADMIN-08) ---
  // Lesen wie Wissen; welche Vorlage erscheint, entscheidet ihre Geltung (persönlich, Space-Lese-
  // recht, unternehmensweit). Anlegen/Ändern/Standard braucht `ko.create`, Space-Vorgaben die
  // Spacezuständigkeit/Kontoverwaltung am Space (403), Verwaltung und Begriffspflege `users.manage`.
  "GET /api/vorlagen": { protection: "ko.read" },
  "GET /api/vorlagen/start": { protection: "ko.read" },
  "PUT /api/vorlagen/standard": { protection: "ko.create" },
  "POST /api/vorlagen/pruefung": { protection: "ko.read" },
  "GET /api/vorlagen/nutzung/:koId": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  "GET /api/vorlagen/verwaltung": { protection: "users.manage", zeilenrecht: ["sichtbareFuer"] },
  "GET /api/vorlagen/space-vorgaben/:spaceId": { protection: "ko.read" },
  "PUT /api/vorlagen/space-vorgaben/:spaceId": { protection: "ko.read" },
  "POST /api/vorlagen/begriffe/vorschau": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/vorlagen/begriffe/ausfuehren": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/vorlagen/:id": { protection: "ko.read" },
  "POST /api/vorlagen": { protection: "ko.create" },
  "POST /api/vorlagen/:id/vorschau": { protection: "ko.create" },
  "PUT /api/vorlagen/:id": { protection: "ko.create" },
  "POST /api/vorlagen/:id/ausmustern": { protection: "ko.create" },

  // --- Qualitätsaufgaben (qualitaetsaufgaben-routes.ts, produkt:20261009:admin-qualitaetsaufgaben)
  // Verwaltung; jede Zeile nur, wenn der Sichtbarkeitsfilter das betroffene Objekt freigibt.
  "GET /api/qualitaetsaufgaben": {
    protection: "users.manage",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/qualitaetsaufgaben/rueckmeldungen/:meldungId/uebernehmen": {
    protection: "users.manage",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Wissenskennzahlen (wissenskennzahlen-routes.ts, produkt:20261009:admin-wissenskennzahlen)
  // Verwaltung; Detailzeilen sind die Vorgänge aus ADMIN-10 hinter demselben Sichtbarkeitsfilter.
  "GET /api/wissenskennzahlen": {
    protection: "users.manage",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // --- Hauptverantwortung übergeben (verantwortung-routes.ts, produkt:20261007:ownership-uebergabe)
  // Kontoverwaltung wie die bestehende Autorenübergabe. Titel nur, wo `darfSehen` es erlaubt; die
  // Liste ohne aktive Verantwortung nennt je Person nur eine Anzahl.
  "GET /api/verantwortung/person/:id": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  // aufnahme:20260922:gesamt-wissensvermaechtnis: das Vermächtnis-Buch einer Person — nur
  // einsehbare, validierte, nicht vertrauliche Beiträge; der Rest steht nur als Anzahl darin.
  "GET /api/verantwortung/person/:id/vermaechtnis": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "GET /api/verantwortung/ungeklaert": { protection: "users.manage" },
  // ADMIN-04 (aus main): Kontenübersicht nur mit Anzahlen; die Vorgänge einer Person mit Titeln
  // von Prüfaufgaben nur über `titelFuer` → `darfSehen` (verantwortung-routes.ts).
  "GET /api/verantwortung/uebersicht": { protection: "users.manage" },
  "GET /api/verantwortung/person/:id/vorgaenge": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/verantwortung/vorschau": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "POST /api/verantwortung/uebergabe": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "POST /api/verantwortung/deaktivierung": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  // ADMIN-05: der gemeinsame Übergabeablauf — dieselbe Kontoverwaltung, Titel nur über `darfSehen`;
  // die Bilanzen aus dem Prüfprotokoll tragen nur Kennungen und Anzahlen.
  "POST /api/verantwortung/ablauf/vorschau": {
    protection: "users.manage",
    zeilenrecht: ["darfSehen"],
  },
  "POST /api/verantwortung/ablauf": { protection: "users.manage", zeilenrecht: ["darfSehen"] },
  "GET /api/verantwortung/person/:id/ablaeufe": { protection: "users.manage" },

  // --- Zugangs-Zustand des Imports (import-access-routes.ts) ---
  // AUFTRAG-mega67 Block C/D: rein LESEND — Schalter-Zustand, die BENANNTEN Zugangsvariablen mit
  // Ja/Nein und der HTTPS-Riegel. Niemals ein Wert, niemals eine Maske mit Länge; kein Aufruf an
  // Confluence, kein Schreibweg. `users.manage` wie JEDE Confluence-Import-Route — der Import ist
  // ohnehin admin-gebunden, eine weichere Tür für seinen Zustand wäre eine Rechte-Ausweitung durch
  // die Hintertür. Die Route liegt bewusst NICHT hinter dem `confluenceImport`-Schalter: sie muss
  // den Zustand „ausgeschaltet" melden können, und hinter dem Schalter gäbe es nur einen 404,
  // ununterscheidbar von „kaputt".
  "GET /api/import/confluence/zugang": { protection: "users.manage" },
  // R-0134 / R-1005: der Betreiberschalter — nimmt genau ein Ja/Nein entgegen (keine Zugangsdaten),
  // dasselbe Recht wie jede Confluence-Importroute. Liegt wie die Auskunft VOR dem Schalter.
  "PUT /api/import/confluence/schalter": { protection: "users.manage" },
  // JOB 4086: dieselbe Auskunft für SharePoint/OneDrive, dieselbe Tür und derselbe Grund, warum
  // sie VOR ihrem Schalter steht — sie muss „ausgeschaltet" melden können.
  "GET /api/import/sharepoint/zugang": { protection: "users.manage" },
  // ADMIN-02: der bewusst gestartete Verbindungstest — liest eine Listenseite (nur Merkmale) und
  // hält das Ergebnis im Prüfprotokoll fest. Dieselbe Tür wie die Auskunft, ebenfalls VOR dem
  // Schalter, damit „ausgeschaltet"/„nicht eingerichtet" ohne Abruf als Ergebnis kommen.
  "POST /api/import/sharepoint/verbindungstest": { protection: "users.manage" },
  // ADMIN-02: derselbe Verbindungstest für Confluence — eine Seite des Space, ohne Inhalt.
  "POST /api/import/confluence/verbindungstest": { protection: "users.manage" },
  // JOB 4086: die zwei Türen des SharePoint-Imports (Adapter #2 des quellneutralen
  // Import-Vertrags). `users.manage` wie JEDE Import-Route; nur bei aktivem
  // `KLARWERK_SHAREPOINT_IMPORT` registriert. `files` ist READ-ONLY (Dateiliste der Bibliothek),
  // `apply` stellt die gewählten Dateien in die Review-Queue — nie ein Wissensobjekt.
  //
  // gesamt-nutzerverwaltung · FRAGE 6 (Peter, 11.10.2026): „Normale Fachrolle mit begrenzten
  // Importrechten auf eigene Testbibliothek." Das ROUTENRECHT dieser drei Türen ist deshalb
  // `ko.create`; dahinter steht eine zweite, engere Schranke (`bibliothekFuer` in
  // sharepoint-import-routes.ts): `users.manage` arbeitet wie bisher gegen die Instanzbibliothek,
  // jedes andere Konto NUR, wenn ihm `KLARWERK_SHAREPOINT_TESTBIBLIOTHEKEN` eine eigene Bibliothek
  // zuordnet — und dann ausschliesslich gegen diese. Ohne Zuordnung bleibt es beim 403 wie vorher
  // (gemessen in tests/demo-testbibliothek/fachkonto-import-und-word-am-draht.test.ts).
  // Frage 6: die Auskunft der Erfassungsseite, ob DIESES Konto eine eigene Testbibliothek hat —
  // zwei Ja/Nein, kein Graph-Abruf, keine Laufwerkskennung. Dasselbe Routenrecht wie die Türen.
  "GET /api/import/sharepoint/testbibliothek": { protection: "ko.create" },
  "POST /api/admin/import/sharepoint/files": { protection: "ko.create" },
  "POST /api/admin/import/sharepoint/apply": { protection: "ko.create" },
  // R-0145/R-0190: die dritte Tür — einen ganzen Ordner in Losen übernehmen, ein Los je Aufruf.
  // Derselbe Übernahmeweg wie `apply`, also dieselbe Schranke.
  "POST /api/admin/import/sharepoint/folder-apply": { protection: "ko.create" },
  // R-0170: der Jira-Import — Zugangsauskunft VOR dem Schalter, dazu die drei Türen hinter
  // `KLARWERK_JIRA_IMPORT`. `issues` ist READ-ONLY (Vorgangsliste des Projekts); `apply` und
  // `project-apply` stellen Vorgänge in die Review-Queue — nie ein Wissensobjekt.
  "GET /api/import/jira/zugang": { protection: "users.manage" },
  "POST /api/admin/import/jira/issues": { protection: "users.manage" },
  "POST /api/admin/import/jira/apply": { protection: "users.manage" },
  "POST /api/admin/import/jira/project-apply": { protection: "users.manage" },

  // --- Admin (admin-routes.ts) ---
  // AUFTRAG-mega14 Block H (SCRUM-437): LESENDER Demodaten-Stand für die Bereitschafts-Zeile.
  // Bewusst dieselbe Schranke wie Laden/Entfernen — die Auskunft „hier stehen Demodaten" ist
  // Verwaltungswissen und gehört nicht in jede Rolle.
  "GET /api/admin/funktionen": { protection: "users.manage" },
  "GET /api/admin/demo-seed": { protection: "users.manage" },
  "POST /api/admin/demo-seed": { protection: "users.manage" },
  "DELETE /api/admin/demo-seed": { protection: "users.manage" },
  // JOB 3277 (DEMOPAKET-ADVISOR): der paketbezogene Weg neben dem Gesamt-Purge. Dieselbe Schranke
  // wie oben, und zwar auch für die LESENDE Übersicht: sie nennt, wie viele Bausteine eines
  // Demopakets in dieser Instanz liegen und wie viele davon bearbeitet wurden — Verwaltungswissen.
  "GET /api/admin/demo-packages": { protection: "users.manage" },
  "GET /api/admin/demo-packages/:id/preview": { protection: "users.manage" },
  "POST /api/admin/demo-packages/:id/load": { protection: "users.manage" },
  "POST /api/admin/demo-packages/:id/reset": { protection: "users.manage" },
  "DELETE /api/admin/demo-packages/:id": { protection: "users.manage" },
  // Pedi 05.07. (Beta): Werksreset — Verfügbarkeit lesen + ausführen, beides nur Nutzerverwaltung.
  "GET /api/admin/factory-reset": { protection: "users.manage" },
  "POST /api/admin/factory-reset": { protection: "users.manage" },
  // P08-AC05 (Nacharbeit 4): die zweimalige SSO-Wiederanmeldung des Firmenresets — Start (Umleitung
  // zum Anbieter) und Rückruf/Abbruch. Dieselbe Schranke wie der Reset selbst.
  "GET /api/admin/factory-reset/sso/start": { protection: "users.manage" },
  "POST /api/admin/factory-reset/sso": { protection: "users.manage" },
  // Aufnahme gesamt-bestandsreset (Nacharbeit 2): Folgenvorschau lesen + Bestandsreset ausführen.
  // Dieselbe Schranke wie der Werksreset; die Ausführung verlangt zusätzlich zweimal das Passwort,
  // das Häkchen und die unveränderte Vorschaukennung (`admin-routes.ts`).
  "GET /api/admin/bestandsreset": { protection: "users.manage" },
  "POST /api/admin/bestandsreset": { protection: "users.manage" },
  // JOB 4025 (KUNDENBETRIEB-BACKUP): die LESENDE Sicherungsauskunft. Dieselbe Schranke wie jeder
  // andere Weg in `admin-routes.ts`, und das ist hier keine Formsache: die Antwort nennt den
  // ABSOLUTEN Pfad des Sicherungsverzeichnisses, die Namen der Dumps samt Zeitstempel und ihre
  // Prüfsummen. Das ist Wissen über die Betriebsumgebung — wer es lesen darf, verwaltet die
  // Instanz. Geschrieben wird über diesen Weg nichts (kein Auslösen, kein Löschen, kein
  // Herunterladen, Auftrag §10), deshalb steht hier nur GET und keine mutierende Zwillingszeile.
  "GET /api/admin/sicherungen": { protection: "users.manage" },
  // produkt:20261013:produktbudget-anwender-admin: Produktbudgets lesen und ändern — allein der
  // Admin, am Server geprüft (PBE-05).
  "GET /api/admin/produktbudget": { protection: "users.manage" },
  "PUT /api/admin/produktbudget/:bereich": { protection: "users.manage" },
  // PBE-12: Zuweisung je Konto allein die Verwaltung; das eigene Unterlimit jedes lesende Konto für
  // sich (Konto aus der Sitzung).
  "PUT /api/admin/produktbudget/:bereich/konten/:konto": { protection: "users.manage" },
  "GET /api/me/produktbudget": { protection: "ko.read" },
  "PUT /api/me/produktbudget/:bereich": { protection: "ko.read" },
  // ==============================================================================================
  // JOB 4154 (WIKI-GESAMTANWEISUNG) · die zehn Wege der zusammengesetzten Anweisung.
  // ==============================================================================================
  //
  // DIE RECHTEZUORDNUNG IST DIE BESTEHENDE — keine neue Rolle, keine Vier-Augen-Regel. Sie stammt
  // wörtlich aus dem Startvertrag, Abschnitt „Entscheidung": „direkte Freigabe durch Berechtigte,
  // Einreichen ohne Freigaberecht". Also:
  //   `ko.read`      lesen, Stände auflisten, vergleichen
  //   `ko.create`    anlegen, Kopf ändern, Baustein aufnehmen, ordnen, Voraussetzung, VORLEGEN
  //   `ko.validate`  entscheiden — und NUR das. Ein einreichendes Konto entscheidet nicht.
  //
  // DAS ZEILENRECHT IST HIER NICHT ZIERRAT, sondern der Kern des Gegenstands: eine Anweisung bindet
  // FREMDE Wissenseinträge. Das Routenrecht sagt nur, wer die Tür aufbekommt; ob dieser Mensch die
  // einzelnen gebundenen Fassungen sehen darf, entscheidet `darfSehen` an JEDEM Baustein
  // (`gesamtanweisung-routes.ts` reicht die Entscheidung als `sichtbarFuer(user)` in den Dienst,
  // der sie je Baustein anwendet). Lesen trimmt, Schreiben und Vergleichen verweigern.
  //
  // `POST /api/gesamtanweisungen` trägt als EINZIGE kein Zeilenrecht, und das ist kein Versehen:
  // sie legt eine LEERE Anweisung an. Es gibt in diesem Augenblick keinen gebundenen Baustein, an
  // dem eine Zeilenentscheidung fallen könnte, und ihre Antwort trägt nichts als den eigenen,
  // gerade selbst eingegebenen Kopf.
  "POST /api/gesamtanweisungen": { protection: "ko.create" },
  // JOB 4357: der gespeicherte BESTAND. Dasselbe Routenrecht und dasselbe Zeilenrecht wie der
  // Einzelabruf darunter — die Zählung der sichtbaren und der verborgenen Bausteine entsteht in
  // `lesestand` und damit in derselben `darfSehen`-Entscheidung je gebundener Fassung
  // (`GesamtanweisungDienst.auflisten` → `listeneintrag` → `lesestand`). Baustein-Titel,
  // Fassungskennungen und Rümpfe verlassen diesen Weg gar nicht: `AnweisungListeneintrag` hat
  // dafür kein Feld.
  //
  // R-1175 (Nacharbeit 4): `sichtbarFuer` bildet die Entscheidung seither über die gemeinsame Fabrik
  // `sichtbarkeitsfilterFuer` (die `darfSehen` anwendet) statt über ein eigenes Literal — das
  // gemessene Prädikat dieser Routen heisst deshalb `sichtbarkeitsfilterFuer`.
  "GET /api/gesamtanweisungen": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/gesamtanweisungen/:id": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "PUT /api/gesamtanweisungen/:id": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gesamtanweisungen/:id/bausteine": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "PUT /api/gesamtanweisungen/:id/reihenfolge": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "PUT /api/gesamtanweisungen/:id/bausteine/:bausteinId/voraussetzung": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/gesamtanweisungen/:id/staende": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "GET /api/gesamtanweisungen/:id/vergleich": {
    protection: "ko.read",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gesamtanweisungen/:id/vorlegen": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  "POST /api/gesamtanweisungen/:id/entscheiden": {
    protection: "ko.validate",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // QUELLENÄNDERUNGEN (aufnahme:20260928): bewusste Übernahme einer neueren Fassung. Dieselbe Lage
  // wie die Aufnahme — darfSehen am Bestand UND an der neu gebundenen Fassung.
  "POST /api/gesamtanweisungen/:id/bausteine/:bausteinId/uebernehmen": {
    protection: "ko.create",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // A5-G15: assistenz-lernen-routes.ts — requireUser jeweils vor persönlichem Zugriff/Wirkung;
  // Konto aus user.id, eigene Routine im Dienst. Schreib-/Fassungs-/Hostprüfungen bleiben zusätzlich.
  // :245–290 — eigener Lauf, aktuelles Schreibrecht im Plan, wiederholgeschützter eigener Auftrag.
  "POST /api/me/vormachen/routinen/:id/lauf": { protection: "auth" },
  // :300–313 — Zustand der eigenen Routine; konkurrierende Änderungen überschreibt der Dienst nicht.
  "PUT /api/me/vormachen/routinen/:id/zustand": { protection: "auth" },
  // :323–374 — Zeitplan und Laufgespräch am eigenen Konto, begrenzte/validierte Eingaben.
  "PUT /api/me/vormachen/routinen/:id/zeitplan": { protection: "auth" },
  // :385–398 — Übergabeart der eigenen Routine, Einschränkungen bei Word und Zeitplan im Dienst.
  "PUT /api/me/vormachen/routinen/:id/ausfuehrung": { protection: "auth" },
  // :411–434 — kontoabhängige Übersicht, daraus nur eigene Word-Routinen und deren Metadaten.
  "GET /api/me/vormachen/word-routinen": { protection: "auth" },
  // :447–477 — eigenes Konto/Routine, gesiegelter aktueller Host und ausdrückliche Hostfreigabe.
  "PUT /api/me/vormachen/routinen/:id/host": { protection: "auth" },
  // :495–630 — eigene Word-Routine; Bindung, Textprüfsummen, Fassung und fälliger Termin vor Laufweg.
  "POST /api/me/vormachen/routinen/:id/word-lauf": { protection: "auth" },
  // :646–673 — eigene Routine, erwartete Fassung und gültige Korrektur vor vergleichendem Schreiben.
  "POST /api/me/vormachen/routinen/:id/korrektur": { protection: "auth" },

  // A5-G15: klara-notiz-routes.ts — requireUser vor jedem persönlichen Zugriff, Konto aus user.id.
  // Ausgabe zusätzlich über build-app.ts:6290–6310 / klaraWissen.original und aktuelle Quellrechte.
  // :93–108 — eigene Liste; Quellschutz und lesbar filtern vor der Ausgabe.
  "GET /api/teamworkflows/wissenspruefungen": { protection: "ko.read" },
  "GET /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag": {
    protection: "ko.read",
  },
  "POST /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag": {
    protection: "ko.read",
  },
  "POST /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag/entscheiden":
    { protection: "ko.validate" },
  "GET /api/teamworkflows": { protection: "ko.read" },
  "GET /api/teamworkflows/:id": { protection: "ko.read" },
  "GET /api/teamworkflows/:id/laeufe": { protection: "ko.read" },
  "POST /api/teamworkflows/:id/laeufe": { protection: "ko.read" },
  "GET /api/teamworkflows/:id/laeufe/:laufId": { protection: "ko.read" },
  "POST /api/teamworkflows/:id/laeufe/:laufId/weiter": { protection: "ko.read" },
  "POST /api/teamworkflows": { protection: "ko.create" },
  "PUT /api/teamworkflows/:id": { protection: "ko.create" },
  "DELETE /api/teamworkflows/:id": { protection: "ko.create" },
  "POST /api/teamworkflows/:id/pruefen": { protection: "ko.create" },
  "POST /api/teamworkflows/:id/freigeben": { protection: "ko.create" },
  "POST /api/teamworkflows/:id/zurueckziehen": { protection: "ko.create" },
  "GET /api/teamassistenten": { protection: "ko.read" },
  "GET /api/teamassistenten/:id": { protection: "ko.read" },
  "POST /api/teamassistenten": { protection: "ko.create" },
  "PUT /api/teamassistenten/:id": { protection: "ko.create" },
  "DELETE /api/teamassistenten/:id": { protection: "ko.create" },
  "POST /api/teamassistenten/:id/pruefen": { protection: "ko.create" },
  "POST /api/teamassistenten/:id/freigeben": { protection: "ko.create" },
  "POST /api/teamassistenten/:id/zurueckziehen": { protection: "ko.create" },
  "POST /api/teamassistenten/:id/fragen": { protection: "ko.read" },
  "POST /api/office/teamassistenten/:id/fragen": { protection: "ko.read" },
  "GET /api/me/klara/notizen": { protection: "auth" },
  // :110–133 — eigener Vorgang/gespeicherte Gesprächsquelle; Ausgabe und Audit nach möglichem Anlegen.
  "POST /api/me/klara/notizen": { protection: "auth" },
  // :135–146 — id und Konto im Repo; fremde oder unlesbare Notiz wird nicht ausgegeben.
  "GET /api/me/klara/notizen/:id": { protection: "auth" },
  // :148–174 — eigene Notiz, geprüfte Fassung und CAS; Quelle/Rücklink bleiben erhalten.
  "PUT /api/me/klara/notizen/:id": { protection: "auth" },
  // :178–201 — produktiv klaraBesprechung.loesche:748–769; eigene Besprechungsdaten, danach Audit.
  "DELETE /api/me/klara/notizen/:id": { protection: "auth" },

  // A5-G15: klara-fristen-routes.ts — requireUser vor Dienst; eigener Stand und frische Quellrechte.
  // Produktiv fristenQuellen.lies; gespeicherte Herkunft wird auch bei der Ausgabe erneut geprüft.
  // :27–34 — eigener Stand, nur aktuell lesbare Herkunft, interne Normereignisse entfernt.
  "GET /api/me/klara/fristen": { protection: "auth" },
  // :36–43 — validierte Vorschau aus eigenen/lesbaren Quellen, ohne Speichern.
  "POST /api/me/klara/fristen/vorschau": { protection: "auth" },
  // :45–62 — eigene Regel, Fassung und aktuelle Quellenbedingungen vor vergleichendem Speichern.
  "PUT /api/me/klara/fristen/regel": { protection: "auth" },
  // :64–78 — aktive eigene Regel, aktuelle Quellen/Importidentität und Stand-/Quell-CAS.
  "POST /api/me/klara/fristen/aktualisieren": { protection: "auth" },
  // :80–98 — eigene lesbare Frist, Fassung/Aktion/Datum und Quell-CAS; nur id/fassung/stand zurück.
  "POST /api/me/klara/fristen/:id/aktion": { protection: "auth" },

  // A5-G15: persoenliche-funktionen-routes.ts — requireUser vor Fachzugriff, Konto nur aus user.id.
  // Produktiv build-app.ts:6512–6521 / RoutinenFunktionenRepo; eigene Fassungen und Läufe bleiben.
  // :134–145 — eigener Routinenbestand; gespeicherte Altquellen werden hier nicht erneut geprüft.
  "GET /api/me/funktionen": { protection: "auth" },
  // :149–164 — eigener Gesprächsfall, aktuelle sichtbare Quellen und Entwurf ohne Speichern.
  "POST /api/me/funktionen/entwurf": {
    protection: "auth",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },
  // :166–197 — Vorschau/Gespräch/Fassung und heutige Quellen, eigener neuer Datensatz per CAS.
  "POST /api/me/funktionen": { protection: "auth", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // :199–210 — id/Konto im Repo, fremd und unbekannt gleich; eigene historische Fassungen enthalten.
  "GET /api/me/funktionen/:id": { protection: "auth" },
  // :212–234 — eigene rev, neue Quellen jetzt lesbar, begrenzter Standwechsel und Datensatz-CAS.
  "PUT /api/me/funktionen/:id": { protection: "auth", zeilenrecht: ["sichtbarkeitsfilterFuer"] },
  // :236–264 — eigene rev/zulässiger Stand, validierte Serie und Zeitzone, danach Audit/Vorschau.
  "PUT /api/me/funktionen/:id/zeitauftrag": { protection: "auth" },
  // :266–286 — eigene Funktion und exakte rev; nur deren Zeitauftrag per CAS entfernen.
  "DELETE /api/me/funktionen/:id/zeitauftrag": { protection: "auth" },
  // :289–323 — eigene aktive Funktion, neue Parameter, aktuelle Quellen/Rolle; Lauf ohne Außenwirkung.
  "POST /api/me/funktionen/:id/laeufe": {
    protection: "auth",
    zeilenrecht: ["sichtbarkeitsfilterFuer"],
  },

  // A5-G15: klara-normereignis-routes.ts — echte Wache jeweils vor dem Fachzugriff.
  // Produktiv build-app.ts:4356–4371/6350, eigene Fristenablage und aktuelle FristenQuellen.
  // :46–59 — eigenes sichtbares Ereignis und Originalnotizplan; eigener Gesprächs-/Aufgabenbezug.
  "GET /api/me/klara/normereignisse/:id/ereignisse/:ereignisId/pruefauftrag": {
    protection: "auth",
  },
  // :60–78 — gewählter eigener Originalauftrag, Fassung/Quellbelege und CAS; nur Referenz binden.
  "POST /api/me/klara/normereignisse/:id/ereignisse/:ereignisId/pruefauftrag": {
    protection: "auth",
  },
  // :79–87 — eigener Stand, historische Herkunft heute lesbar, Fachannahmerecht aus aktueller Rolle.
  "GET /api/me/klara/normereignisse": { protection: "auth" },
  // :88–99 — ausdrücklich erlaubte begrenzte Quellen, Vorschau mit heutigen Belegen ohne Speichern.
  "POST /api/me/klara/normereignisse/vorschau": { protection: "auth" },
  // :100–124 — eigene Erfassung, aktuelle Quellbedingungen im Stand-CAS; Audit nach möglichem Schreiben.
  "POST /api/me/klara/normereignisse/erfassen": { protection: "auth" },
  // :125–138 — ko.validate und frische Dienstrolle; lesbare belegte Anleitungsfassungen als Metadaten.
  "GET /api/me/klara/normereignisse/:id/fachoptionen": { protection: "ko.validate" },
  // :139–162 — ko.validate, explizite belegte Konfliktauswahl, aktuelle Rolle/Quellen und Fassungs-CAS.
  "POST /api/me/klara/normereignisse/:id/klaerung": { protection: "ko.validate" },
  // :163–186 — ko.validate, konkrete validierte Ablösung/Freigabebelege und Quellen-/Snapshot-CAS.
  "POST /api/me/klara/normereignisse/:id/annahme": { protection: "ko.validate" },
  // :187–205 — Auth plus konkrete Annahme-/Fachbindung und heutiges Leserecht; liefert auch Aussage.
  "GET /api/me/klara/normereignisse/:id/fassungen/:koId/:fassung": { protection: "auth" },

  // A5-G15: klara-aufgabe-routes.ts — requireUser jeweils vor Fachzugriff, Konto nur aus user.id.
  // Produktiv build-app.ts:6312–6333 mit geschützter Notiz-/Antwortherkunft und eigener Ablage.
  // :100–114 — eigener Bestand; gesperrte Notizherkunft auslassen, ungeklärte Felder redigieren.
  "GET /api/me/klara/aufgaben": { protection: "auth" },
  // :116–145 — eigene Notiz/eigener Plan, serverseitige Schreibfreigabe, Wiederholung; dann Audit/Readback.
  "POST /api/me/klara/aufgaben": { protection: "auth" },
  // :147–158 — id und Konto im Repo, heutige Notizherkunft; gesperrt404, ungeklärt redigiert.
  "GET /api/me/klara/aufgaben/:id": { protection: "auth" },
  // :160–192 — eigene gesehene Fassung/CAS, eigene Textfelder erhalten; Audit/Readback nach Änderung.
  "PUT /api/me/klara/aufgaben/:id": { protection: "auth" },
  // :195–214 — id/Konto löschen ohne erneute Quelllesung, Nachweis erst nach dem Löschen.
  "DELETE /api/me/klara/aufgaben/:id": { protection: "auth" },

  // A5-G15: vormachen-routes.ts — tatsächliche Wache vor Fachzugriff, Konto nur aus user.id.
  // Produktiv build-app.ts:6522–6588; Sitzung flüchtig, Routinen über eigenen Memory-/PG-Bestand.
  // :149–181 — eigener Bestand und Anzeige pro Konto/Host/Tokenhash; Fristenbereinigung möglich, Rohwerte nur gezählt.
  "GET /api/me/vormachen": { protection: "auth" },
  // :183–227 — Lernauftrag/Host/Vorgänge klären und eigene Sitzung begrenzt anlegen; Audit danach.
  "POST /api/me/vormachen": { protection: "auth" },
  // :230–247 — eigene Löschmarkierung vor Sitzungs-/Routinenlöschung; spätere Fehler können nach Teilwirkung liegen.
  "DELETE /api/me/vormachen": { protection: "auth" },
  // :249–265 — eigene offene Sitzung, lernt/Host/gewählter Clientvorgang und sichtbarer Tokenhash-Client.
  "POST /api/me/vormachen/:id/beobachtungen": { protection: "auth" },
  // :267–287 — eigene offene Sitzung, nur lernt/pausiert; Zustand schreiben, danach Audit.
  "PUT /api/me/vormachen/:id/zustand": { protection: "auth" },
  // :289–303 — eigene offene Sitzung und Vorschau mit Standhash, ohne Rohwert-Array; Fristen können wirken.
  "GET /api/me/vormachen/:id/vorschau": { protection: "auth" },
  // :305–320 — eigene Sitzung, vorhandene Beobachtung/Ableitung korrigieren; neue Vorschau zur Prüfung.
  "PUT /api/me/vormachen/:id/korrektur": { protection: "auth" },
  // :322–343 — eigene Vorschau exakt bestätigt, neue Routine per CAS, dann Sitzung entfernen und Audit.
  "POST /api/me/vormachen/:id/bestaetigung": { protection: "auth" },
  // :345–365 — eigene Abbruchregel: verwerfen oder abbrechen und Rohdaten entfernen; Audit danach.
  "POST /api/me/vormachen/:id/abbruch": { protection: "auth" },
  // :367–383 — Sitzung über id und Konto entfernen; fremd/unbekannt404, Audit nach Löschung.
  "DELETE /api/me/vormachen/:id": { protection: "auth" },
  // :385–417 — eigene Routine/Schritt/Fassung, kurzlebige einmalige Bestätigung; Freigabe führt nichts aus.
  "POST /api/me/vormachen/routinen/:id/schritte/:schrittId/freigabe": { protection: "auth" },
  // :419–457 — ko.create, eigene Routine, vertraulicher Capture-Entwurf mit user.id; Vermerk/Audit danach.
  "POST /api/me/vormachen/routinen/:id/firmenuebergabe": { protection: "ko.create" },

  // A5-G15: Präsentationswege — tatsächliches Routenrecht vor Fachzugriff, Verdrahtung build-app.ts:5409–5440.
  // Änderungsrouter importiert die Rechtekette; genau die drei Datenrouter-Wege führen lokal darfSehen.
  // Änderungsrouter362–398 — aktuelles Office-Schreibtor, KO-/Dateifassung und heutige Quellen; nur Vorschau.
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/vorschau": { protection: "ko.create" },
  // Änderungsrouter399–457 — konkrete Vorschau/Quellabdrücke erneut prüfen; Datei vor Daten-CAS, Teilwirkung möglich.
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/uebernehmen": { protection: "ko.create" },
  // Änderungsrouter458–519 — heutige importierte Leserechte, Übernahme-/historische Datenfassungen; Momentaufnahme.
  "GET /api/kos/:id/office/:anhangId/datenaktualisierung/stand": { protection: "ko.read" },
  // Änderungsrouter520–641 — belegte Ausgangsdatei und Vor-/Nachstände; neue ungeprüfte Rücknahmefassungen.
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/ruecknahme": { protection: "ko.create" },
  // Änderungsrouter642–772 — Quellen/Leserkreis und Readbacks je privater Fassung; zwei Dateien können teilweise entstehen.
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/fassungen": { protection: "ko.create" },
  // Datenrouter335–357 — lokale datenUmgebung mit darfSehen, Snapshot-UND und lesbare Quellen; reine Ergänzungsvorschau.
  "POST /api/kos/:id/office/:anhangId/ergaenzung/vorschau": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // Datenrouter358–395 — aktueller sichtbarer Anhang und lesbare gebundene Daten/Fassungen; nur Vortragsauswertung.
  "POST /api/kos/:id/office/:anhangId/vortrag": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // Datenrouter397–476 — heutige Rechte/Snapshot und exakte KO-/Dateifassung; reine Projektion ohne Speicherung.
  "POST /api/kos/:id/office/:anhangId/aenderungsvorschau": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },

  // A5-G15: office-routes.ts — direktes Routenrecht vor Fachzugriff, lokale artikelOder404/rechteFuer.
  // Produktiv build-app.ts:5409–5426; WOPI und nicht zugeteilte Helferregistrierungen bleiben offen.
  // :399–434 — sichtbarer Anhang, Schreibweg und Verlauf; vertagter Sitzungsabschluss kann sichern und löschen.
  "GET /api/kos/:id/office/:anhangId": { protection: "ko.read", zeilenrecht: ["darfSehen"] },
  // :436–501 — sichtbarer Anhang, Discovery edit/view und gebundene Marke; hier keine WOPI-Sitzungsanlage.
  "POST /api/kos/:id/office/:anhangId/sitzung": {
    protection: "ko.read",
    zeilenrecht: ["darfSehen"],
  },
  // :628–737 — heutiges direktes Schreibtor und konkrete Vorschau; Dokument vor Daten-CAS, ehrliche Teilwirkung.
  "POST /api/kos/:id/office/:anhangId/ergaenzung/uebernehmen": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
  // :985–1019 — sichtbarer Anhang, eigener laufender Prozessauftrag; nur Stoppflag vor nächster Wirkung.
  "POST /api/kos/:id/office/:anhangId/nachbearbeitung/:laufId/stopp": {
    protection: "ko.create",
    zeilenrecht: ["darfSehen"],
  },
};
