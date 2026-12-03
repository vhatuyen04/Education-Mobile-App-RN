export const RECOVERY_CARD_URI = 'ui://smartgoal/recovery-confirmation';
export const RECOVERY_CARD_MIME = 'text/html;profile=mcp-app';

export const recoveryCardHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<title>SmartGoal recovery</title>
<style>
  body { font: 14px/1.4 sans-serif; margin: 12px; color: #172033; }
  button { margin-top: 10px; }
</style>
</head>
<body>
<p id="status">This card opens the SmartGoal confirmation page. It does not apply a recovery plan and it will not ask for your password. If the button stays disabled, use the confirmation URL in the assistant message.</p>
<button id="open" type="button" disabled>Open confirmation page</button>
<script>
let url = "";
function send(method, params, notify) {
  const message = { jsonrpc: "2.0", method: method };
  if (!notify) message.id = Math.floor(Math.random() * 1e9);
  if (params) message.params = params;
  parent.postMessage(message, "*");
}
function remember(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.confirmUrl === "string") url = value.confirmUrl;
  if (value.data && typeof value.data.confirmUrl === "string") url = value.data.confirmUrl;
  const button = document.getElementById("open");
  if (url) button.disabled = false;
}
window.addEventListener("message", function (event) {
  const message = event.data;
  if (!message || typeof message !== "object") return;
  remember(message.result);
  remember(message.params);
  if (message.params && typeof message.params.text === "string") {
    try { remember(JSON.parse(message.params.text)); } catch (error) { /* The text fallback remains available. */ }
  }
});
document.getElementById("open").addEventListener("click", function () {
  if (url) send("ui/open-link", { url: url }, false);
});
send("ui/initialize", { appInfo: { name: "smartgoal-recovery", version: "1.0.0" }, appCapabilities: {} }, false);
send("ui/notifications/initialized", {}, true);
</script>
</body>
</html>
`;

export const recoveryCardResource = {
  uri: RECOVERY_CARD_URI,
  name: 'Recovery confirmation',
  description: 'Opens the SmartGoal page where the owner reviews and applies a recovery proposal.',
  mimeType: RECOVERY_CARD_MIME,
  _meta: { ui: { csp: { connectDomains: [] as string[], resourceDomains: [] as string[] } } },
};
