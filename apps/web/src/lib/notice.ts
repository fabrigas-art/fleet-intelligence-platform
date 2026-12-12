export function notifyUser(message: string) {
  window.dispatchEvent(new CustomEvent("fleet-notice", { detail: message }));
}
