/* Word can wait for onReady before showing the pane. Start that handshake as soon as its
   async SDK arrives, even if the rest of the interface is still loading. */
(() => {
  const sdkId = "kw-office-sdk";
  const retryDelays = [800, 2500, 6000];
  let waitingFor = null;
  let readyOffice = null;
  let notify = null;
  let foreground = null;
  let reportedDocument;
  let downloadFailed = false;
  let retry = 0;
  let timer = 0;
  let background = !visible();
  let framePending = false;

  function visible() {
    return !document.hidden && window.innerWidth !== 0 && window.innerHeight !== 0;
  }

  function report() {
    if (!notify || !readyOffice) return;
    const current = readyOffice.context?.document ?? null;
    if (current !== reportedDocument) {
      reportedDocument = current;
      notify();
    }
  }

  function scheduleRetry() {
    if (!timer && retry < retryDelays.length) {
      timer = window.setTimeout(() => {
        timer = 0;
        recover();
      }, retryDelays[retry++]);
    }
  }

  function connect(renewPending = false) {
    const office = window.Office;
    if (!office || typeof office.onReady !== "function") return;
    if (readyOffice === office) {
      report();
      return;
    }
    if (waitingFor?.office === office && !renewPending) return;
    const attempt = { office, retried: waitingFor?.office === office };
    waitingFor = attempt;
    function failed() {
      if (waitingFor !== attempt) return;
      waitingFor = null;
      scheduleRetry();
    }
    try {
      const promise = office.onReady(() => {
        // After suspension either registration may be the first to hear from the same host.
        if (window.Office !== office) return;
        waitingFor = null;
        readyOffice = office;
        retry = 0;
        report();
      });
      promise?.catch?.(failed);
    } catch {
      failed();
    }
  }

  function recover(renewPending = false) {
    if (downloadFailed) {
      const previous = document.getElementById(sdkId);
      if (!previous) return;
      const next = document.createElement("script");
      next.id = sdkId;
      next.async = true;
      next.src = previous.src;
      downloadFailed = false;
      previous.replaceWith(next);
    } else {
      connect(renewPending);
    }
  }

  function resource(event) {
    if (event.target.id !== sdkId) return;
    downloadFailed = event.type === "error" || typeof window.Office?.onReady !== "function";
    if (downloadFailed) scheduleRetry();
    else connect();
  }
  // Capture on the document before the browser even starts parsing the SDK element.
  document.addEventListener("load", resource, true);
  document.addEventListener("error", resource, true);
  function onPaint() {
    framePending = false;
    if (!visible()) return;
    const returning = background;
    background = false;
    const sameDocument =
      readyOffice === window.Office &&
      reportedDocument &&
      readyOffice.context?.document === reportedDocument;
    if (returning) {
      window.clearTimeout(timer);
      timer = 0;
      retry = 0;
    }
    if (!timer) {
      if (retry === retryDelays.length) retry = 0;
      // Focus can repeat within one visit. Keep at most one renewed handshake for that visit.
      recover(returning || !waitingFor?.retried);
    }
    if (returning) foreground?.(Boolean(sameDocument));
  }
  function wake(event) {
    if (!visible() || event?.persisted) background = true;
    if (framePending) return;
    // WKWebView may send focus while the pane still has no drawable viewport.
    // A pending animation frame resumes when Word can paint again.
    framePending = true;
    if (window.requestAnimationFrame) window.requestAnimationFrame(onPaint);
    else onPaint();
  }
  window.addEventListener("online", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("pagehide", () => {
    background = true;
  });
  window.addEventListener("resize", () => {
    if (background || !visible()) wake();
  });
  if (background) wake();

  window.kwWordOfficeStart = (callback, onForeground) => {
    notify = callback;
    foreground = onForeground;
    connect();
  };
})();
