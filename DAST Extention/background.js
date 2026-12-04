const headerNames = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy"
];

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== "GET_RESPONSE_HEADERS" || !message.url) {
    return false;
  }

  fetch(message.url, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    redirect: "follow"
  }).then((response) => {
    const headers = {};
    for (const name of headerNames) {
      headers[name] = response.headers.get(name);
    }
    sendResponse({ ok: true, status: response.status, headers });
  }).catch((error) => {
    sendResponse({ ok: false, error: error.message });
  });

  return true;
});
