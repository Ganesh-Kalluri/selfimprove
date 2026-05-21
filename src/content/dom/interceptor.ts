/**
 * interceptor.ts
 * Injected script running in the MAIN world.
 * Hooks fetch and XMLHttpRequest to capture raw JSON data before page rendering.
 * Communicates with content script via CustomEvents.
 * Implements non-blocking transparent proxy patterns to prevent webpage loading hangs.
 */

(function () {
  const originalFetch = window.fetch;
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  function isQuestionData(obj: any): boolean {
    if (!obj || typeof obj !== "object") return false;
    try {
      const str = JSON.stringify(obj).toLowerCase();
      return (
        (str.includes("question") && (str.includes("option") || str.includes("choice"))) ||
        str.includes("testseries") ||
        str.includes("questiontext") ||
        str.includes("correctoption")
      );
    } catch (_) {
      return false;
    }
  }

  function dispatchData(url: string, data: any) {
    try {
      const event = new CustomEvent("mct-network-data", {
        detail: { url, data },
      });
      window.dispatchEvent(event);
    } catch (_) {}
  }

  // Hook fetch using a completely transparent non-blocking pattern
  window.fetch = function () {
    const firstArg = arguments[0];
    const url = typeof firstArg === "string" ? firstArg : (firstArg && (firstArg as any).url) || "";
    const fetchPromise = originalFetch.apply(this, arguments as any);

    // Process the response in the background so we do not block or delay the page load
    fetchPromise
      .then((response) => {
        try {
          const clone = response.clone();
          const contentType = clone.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            clone
              .json()
              .then((json) => {
                if (isQuestionData(json)) {
                  dispatchData(url, json);
                }
              })
              .catch(() => {});
          }
        } catch (_) {}
      })
      .catch(() => {});

    return fetchPromise;
  };

  // Hook XMLHttpRequest open to capture the URL
  XMLHttpRequest.prototype.open = function (method: string, url: any) {
    try {
      (this as any)._url = typeof url === "string" ? url : (url && (url.href || url.toString())) || "";
    } catch (_) {}
    return originalOpen.apply(this, arguments as any);
  };

  // Hook XMLHttpRequest send to capture responses asynchronously
  XMLHttpRequest.prototype.send = function () {
    try {
      this.addEventListener("load", function () {
        // Run in setTimeout to avoid blocking the synchronous load event handlers of the page
        setTimeout(() => {
          try {
            const contentType = this.getResponseHeader("content-type");
            if (contentType && contentType.includes("application/json")) {
              const json = JSON.parse(this.responseText);
              if (isQuestionData(json)) {
                dispatchData((this as any)._url, json);
              }
            }
          } catch (_) {}
        }, 0);
      });
    } catch (_) {}
    return originalSend.apply(this, arguments as any);
  };
})();
