export function sendMessage(message) {
  return chrome.runtime.sendMessage(message);
}