const scanButton = document.querySelector("#scan");
const status = document.querySelector("#status");
const pageLabel = document.querySelector("#page");
const summary = document.querySelector("#summary");
const results = document.querySelector("#results");
const domainForm = document.querySelector("#domain-form");
const domainInput = document.querySelector("#domain-input");
const domainList = document.querySelector("#domain-list");
const domainCount = document.querySelector("#domain-count");
const domainStorageKey = "allowedDomains";

let allowedDomains = [];
let domainsReady = false;

function normalizeDomain(value) {
  let domain = value.trim().toLowerCase();
  if (!domain) return null;
  try {
    if (!domain.includes("://")) domain = `https://${domain}`;
    const url = new URL(domain);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) return null;
    return url.hostname.replace(/^www\./, "");
  } catch (_error) {
    return null;
  }
}

function isAllowedDomain(hostname) {
  const normalizedHostname = hostname.toLowerCase().replace(/^www\./, "");
  return allowedDomains.some((domain) => normalizedHostname === domain || normalizedHostname.endsWith(`.${domain}`));
}

function renderDomains() {
  domainCount.textContent = String(allowedDomains.length);
  domainList.innerHTML = allowedDomains.map((domain) => `<li class="domain-item"><span>${escapeHtml(domain)}</span><button type="button" data-domain="${escapeHtml(domain)}" aria-label="Remove ${escapeHtml(domain)}">Remove</button></li>`).join("");
}

async function loadDomains() {
  try {
    const stored = await chrome.storage.local.get({ [domainStorageKey]: [] });
    allowedDomains = Array.isArray(stored[domainStorageKey]) ? stored[domainStorageKey].map(normalizeDomain).filter(Boolean) : [];
    allowedDomains = [...new Set(allowedDomains)].sort();
    renderDomains();
    domainsReady = true;
  } catch (error) {
    status.textContent = "Storage error";
    status.classList.add("error");
    results.innerHTML = `<p class="empty error">Unable to load allowed domains: ${escapeHtml(error.message)}</p>`;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function formatHeaderName(name) {
  return name.replace(/-/g, " ");
}

function render(report, headerResult) {
  const findings = [...report.findings];
  if (headerResult?.ok) {
    const missing = Object.entries(headerResult.headers).filter(([, value]) => !value);
    for (const [name] of missing) {
      findings.push({ severity: ["content-security-policy", "strict-transport-security"].includes(name) ? "medium" : "low", title: `Missing ${formatHeaderName(name)}`, detail: "The response did not include this commonly recommended security header." });
    }
  }
  const counts = { high: 0, medium: 0, low: 0 };
  findings.forEach((finding) => counts[finding.severity]++);
  summary.hidden = false;
  summary.innerHTML = ["high", "medium", "low"].map((level) => `<div class="metric ${level}"><strong>${counts[level]}</strong><span>${level}</span></div>`).join("");
  results.innerHTML = findings.length ? findings.map((finding) => `<article class="finding ${escapeHtml(finding.severity)}"><h2>${escapeHtml(finding.title)}</h2><p>${escapeHtml(finding.detail)}</p></article>`).join("") : '<p class="empty">No passive findings detected on this page.</p>';
  status.textContent = `${findings.length} finding${findings.length === 1 ? "" : "s"}`;
}

async function scan() {
  scanButton.disabled = true;
  await domainsReadyPromise;
  if (!domainsReady) {
    scanButton.disabled = false;
    return;
  }
  status.classList.remove("error");
  status.textContent = "Scanning...";
  results.innerHTML = '<p class="empty">Inspecting DOM and response headers...</p>';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  pageLabel.textContent = tab?.url || "This page cannot be scanned";
  if (!tab?.id || !/^https?:/.test(tab.url || "")) {
    status.textContent = "Unavailable";
    status.classList.add("error");
    results.innerHTML = '<p class="empty error">Chrome internal pages and extensions cannot be scanned.</p>';
    scanButton.disabled = false;
    return;
  }
  const tabUrl = new URL(tab.url);
  if (!isAllowedDomain(tabUrl.hostname)) {
    status.textContent = "Blocked";
    status.classList.add("error");
    results.innerHTML = '<p class="empty error">This domain is not allowed. Add it to the list of allowed domains.</p>';
    scanButton.disabled = false;
    return;
  }
  try {
    const contentResponse = await chrome.tabs.sendMessage(tab.id, { type: "SCAN_PAGE" });
    const headerResponse = await chrome.runtime.sendMessage({ type: "GET_RESPONSE_HEADERS", url: tab.url });
    if (!contentResponse?.ok) throw new Error("The page did not respond to the scanner.");
    render(contentResponse.report, headerResponse);
  } catch (error) {
    status.textContent = "Error";
    status.classList.add("error");
    results.innerHTML = `<p class="empty error">${escapeHtml(error.message)} Reload the page and try again.</p>`;
  } finally {
    scanButton.disabled = false;
  }
}

domainForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await domainsReadyPromise;
  if (!domainsReady) return;
  const domain = normalizeDomain(domainInput.value);
  if (!domain) {
    domainInput.setCustomValidity("Enter a hostname such as example.com.");
    domainInput.reportValidity();
    return;
  }
  domainInput.setCustomValidity("");
  if (!allowedDomains.includes(domain)) {
    allowedDomains = [...allowedDomains, domain].sort();
    await chrome.storage.local.set({ [domainStorageKey]: allowedDomains });
    renderDomains();
  }
  domainInput.value = "";
});

domainList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-domain]");
  if (!button) return;
  await domainsReadyPromise;
  if (!domainsReady) return;
  allowedDomains = allowedDomains.filter((domain) => domain !== button.dataset.domain);
  await chrome.storage.local.set({ [domainStorageKey]: allowedDomains });
  renderDomains();
});

scanButton.addEventListener("click", scan);
const domainsReadyPromise = loadDomains();
chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => { pageLabel.textContent = tab?.url || "Open an HTTP(S) page"; });
