const secretPatterns = [
  { name: "AWS access key", pattern: /AKIA[0-9A-Z]{16}/g },
  { name: "Bearer token", pattern: /Bearer\s+[A-Za-z0-9._~+/=-]{20,}/gi },
  { name: "Private key material", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: "Generic API key", pattern: /(?:api[_-]?key|secret)\s*[:=]\s*["'][^"']{16,}["']/gi }
];

const creditCardPatterns = [
  /\b(?:4\d{3}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}|5[1-5]\d{2}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}|3[47]\d{2}[- ]?\d{6}[- ]?\d{5}|6(?:011|5\d{2})[- ]?\d{4}[- ]?\d{4}[- ]?\d{4})\b/g,
  /\b(?:\d[ -]?){13,19}\b/g
];

function addFinding(findings, severity, title, detail) {
  findings.push({ severity, title, detail });
}

function hasCreditCardPattern(sourceText) {
  for (const pattern of creditCardPatterns) {
    if (pattern.test(sourceText)) {
      pattern.lastIndex = 0;
      return true;
    }
    pattern.lastIndex = 0;
  }
  return false;
}

function scanPage() {
  const findings = [];
  const pageSource = document.documentElement?.outerHTML || "";
  const sourceDocument = new DOMParser().parseFromString(pageSource, "text/html");
  const pageUrl = new URL(location.href);
  const isHttps = pageUrl.protocol === "https:";

  if (hasCreditCardPattern(pageSource)) {
    addFinding(findings, "high", "Credit card pattern found", "The page source appears to contain a credit card number or a card-like sequence. Review whether it is a real value that should be removed.");
  }

  if (location.protocol === "http:") {
    addFinding(findings, "high", "Page is served over HTTP", "The active page and any submitted data can be intercepted in transit.");
  }

  sourceDocument.querySelectorAll("form").forEach((form, index) => {
    const action = form.getAttribute("action") || location.href;
    const actionUrl = new URL(action, location.href);
    const hasSensitiveField = [...form.elements].some((element) => /pass(word)?|token|secret|card|ssn/i.test(`${element.name} ${element.id}`));
    if (actionUrl.protocol === "http:") {
      addFinding(findings, "high", "Form submits over HTTP", `Form ${index + 1} sends data without transport encryption.`);
    } else if (isHttps && actionUrl.origin !== pageUrl.origin && actionUrl.protocol !== "https:") {
      addFinding(findings, "high", "Secure page submits to an insecure origin", `Form ${index + 1} crosses from HTTPS to HTTP.`);
    }
    if (hasSensitiveField && (form.method || "get").toLowerCase() === "get") {
      addFinding(findings, "medium", "Sensitive field uses GET", `Form ${index + 1} may place credentials or secrets in the URL and browser history.`);
    }
  });

  sourceDocument.querySelectorAll("a[target='_blank']").forEach((link) => {
    const rel = (link.getAttribute("rel") || "").split(/\s+/);
    if (!rel.includes("noopener") || !rel.includes("noreferrer")) {
      addFinding(findings, "low", "New-window link lacks opener protection", "Links opened in a new tab should include rel=\"noopener noreferrer\".");
    }
  });

  sourceDocument.querySelectorAll("script[src]").forEach((script) => {
    const source = new URL(script.getAttribute("src"), location.href);
    if (isHttps && source.protocol === "http:") {
      addFinding(findings, "high", "Mixed-content script", "An HTTP script is loaded by an HTTPS page.");
    }
    if (source.origin !== pageUrl.origin && !script.integrity) {
      addFinding(findings, "medium", "Third-party script has no integrity attribute", "A cross-origin script cannot be checked for unexpected changes by the browser.");
    }
  });

  sourceDocument.querySelectorAll("img[src], iframe[src], link[href]").forEach((element) => {
    const value = element.getAttribute("src") || element.getAttribute("href");
    if (value && isHttps && new URL(value, location.href).protocol === "http:") {
      addFinding(findings, "medium", "Mixed-content resource", "An HTTP resource is embedded by an HTTPS page.");
    }
  });

  if (document.cookie) {
    addFinding(findings, "medium", "Cookies are readable by page JavaScript", "At least one cookie is missing the HttpOnly attribute. Review whether these cookies need script access.");
  }

  const inlineText = [...sourceDocument.scripts].filter((script) => !script.src).map((script) => script.textContent).join("\n");
  for (const secret of secretPatterns) {
    if (secret.pattern.test(inlineText)) {
      addFinding(findings, "high", `Possible ${secret.name} exposed in inline script`, "Review the matching client-side code and rotate any real credential found there.");
    }
    secret.pattern.lastIndex = 0;
  }

  const formsWithoutCsrfHint = [...sourceDocument.forms].filter((form) => (form.method || "get").toLowerCase() === "post" && !form.querySelector("input[name*='csrf' i], input[name*='token' i]")).length;
  if (formsWithoutCsrfHint > 0) {
    addFinding(findings, "medium", "POST form has no obvious CSRF token", `${formsWithoutCsrfHint} POST form(s) have no field named like a CSRF token. This is a heuristic and may be a false positive.`);
  }

  return {
    url: location.href,
    title: sourceDocument.title,
    scannedAt: new Date().toISOString(),
    findings
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "SCAN_PAGE") {
    sendResponse({ ok: true, report: scanPage() });
  }
  return true;
});
