export function workspaceKey() {
  if (typeof document === "undefined") return "guest";
  return document.cookie.match(/(?:^|; )worker_space=([a-f0-9]{64})(?:;|$)/)?.[1] || "guest";
}
