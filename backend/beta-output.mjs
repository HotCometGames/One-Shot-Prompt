// Defense in depth, not a proof of safety or playability. Preview remains sandboxed.
export function screenBetaOutput(html){
  if(typeof html!=='string'||!/<script(?:\s|>)/i.test(html)||!/<(?:canvas|button|div|svg)(?:\s|>)/i.test(html))throw Error('Interactive game markup required.');
  if(/<(?:iframe|frame|object|embed|form|input|textarea|link|base|video|audio|a|meta\b[^>]*http-equiv)\b/i.test(html)||/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|postMessage|importScripts|serviceWorker|localStorage|sessionStorage|indexedDB|document\.cookie|window\.open|eval)\s*(?:\(|\.|\[|=)/i.test(html)||/\b(?:href|src|srcset|action)\s*=|\b(?:location|navigator)\s*(?:\.|\[|=)/i.test(html)||/\bFunction\s*(?:\(|\.|\[|=)/.test(html)||/https?:\/\/|javascript:|data:text\/html|@import/i.test(html))throw Error('External or sensitive capabilities are prohibited.');
  if(/\b(?:pornograph(?:y|ic)|explicit sexual|sexual assault|child sexual|sexualiz(?:e|ed|ing) minors?|nude minors?|suicide instructions?|self[ -]?harm|kill yourself|racial slurs?|white supremac(?:y|ist)|neo[ -]?nazi|graphic gore|graphic dismemberment|credit card number|password|social security number)\b/i.test(html))throw Error('Inappropriate content detected.');
  return html;
}
