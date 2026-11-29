/* Word can wait for onReady before showing the pane. Start that handshake as soon as its
   async SDK arrives, even if the rest of the interface is still loading. */
(() => {
  "use strict";
  const sdkId = "kw-office-sdk";
  const retryDelays = [800, 2500, 6000];
  let waitingFor = null;
  let readyOffice = null;
  let notify = null;
  let reportedDocument;
  let downloadFailed = false;
  let retry = 0;
  let timer = 0;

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

  function connect() {
    const office = window.Office;
    if (!office || typeof office.onReady !== "function" || waitingFor === office) return;
    if (readyOffice === office) {
      report();
      return;
    }
    waitingFor = office;
    function failed() {
      if (waitingFor !== office) return;
      waitingFor = null;
      scheduleRetry();
    }
    try {
      const promise = office.onReady(() => {
        if (waitingFor !== office || window.Office !== office) return;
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

  function recover() {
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
      connect();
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
  function wake() {
    if (document.hidden || timer) return;
    if (retry === retryDelays.length) retry = 0;
    recover();
  }
  window.addEventListener("online", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", wake);

  window.kwWordOfficeStart = (callback) => {
    notify = callback;
    connect();
  };
})();
