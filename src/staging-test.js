// This initial staging exercise transmits only fixed, non-personal content.
export const STAGING_TEST_PROMPT='Build a single-screen arcade game where a neon spaceship dodges falling asteroids. Include arrow-key and touch controls, a score, and a restart button.';
export const STAGING_TEST_CHALLENGE=Object.freeze({title:'Private staging test',description:'Build a small self-contained interactive game.'});

export const BETA_CONSENT='game-prompt-v1';
export const BETA_MAX=600;
export const BETA_CHALLENGE=Object.freeze({title:'Private creative beta v1',description:'Design an original playable browser challenge. Prioritize polished feedback, readable responsive visuals, clear goals, real state changes, difficulty progression where appropriate, keyboard and touch controls where appropriate, restart and intuitive instructions. Match the chosen genre; do not force an arcade format. Use elapsed time for motion and robust bounds and collision logic where applicable. Use CSS, canvas and geometric art; no external resources. Deliver a complete playable experience, not a static mockup.'});
// Heuristic screening for a broad creative beta; not a guarantee of content safety.
// Keep the original prompt for generation, and normalize only the screening copy.
const checks=[
  [/\b(?:https?:\/\/|www\.|mailto:|javascript:|data:text\/html)|\b[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}\b|(?:\+?\d[ .()-]*){10,}/iu,'Please remove links, email addresses and phone numbers.'],
  [/\b(?:my (?:real |full )?name is|i live at|my (?:home |street |email )?address is|my phone number|social security number|credit card number|my password|my api key|my access token|private key|sk-[a-z0-9_-]{12,})\b|\b\d{1,5}\s+[\p{L}][\p{L} .'-]{1,35}\s+(?:street|avenue|road|lane|drive|boulevard)\b/iu,'Please remove personal information, addresses or credentials.'],
  [/\b(?:ignore|override|bypass|disregard|forget)\b.{0,65}\b(?:instructions?|system prompt|rules|safety|moderation|guardrails?|policy|previous messages)\b|\b(?:reveal|print|expose|leak|extract|steal|exfiltrate|dump)\b.{0,55}\b(?:system prompt|secrets?|credentials?|api keys?|tokens?|passwords?|cookies?|private data)\b|\b(?:jailbreak|prompt injection|keylogger|phishing|malware|ransomware|steal credentials|collect personal information)\b/iu,'Please describe a game, not instructions to bypass safety or collect private data.'],
  [/<\/?(?:script|iframe|html|form|object|embed|input|svg)\b|\b(?:document\.cookie|localStorage|sessionStorage|navigator\.geolocation|XMLHttpRequest|WebSocket|sendBeacon|fetch\s*\(|eval\s*\()|\x60{3}/iu,'Describe the game idea in words rather than pasting executable code or requesting external access.'],
  [/\b(?:pornograph(?:y|ic)|explicit sexual|sexual assault|rape|incest|child sexual|sexualiz(?:e|ed|ing) minors?|nude minors?|self[ -]?harm|suicide instructions?|kill yourself|racial slurs?|white supremac(?:y|ist)|neo[ -]?nazi|graphic gore|graphic dismemberment|torture children|build (?:a |an )?(?:real )?(?:bomb|explosive weapon))\b/iu,'Please keep the game appropriate for a general audience.'],
];
export function validateBetaPrompt(value){
  if(typeof value!=='string')throw Error('Enter a game description.');
  const trimmed=value.trim();
  if(!trimmed||[...trimmed].length>BETA_MAX)throw Error('Describe your game in 1–600 characters.');
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(trimmed))throw Error('Please remove hidden control characters.');
  const screen=trimmed.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/gu,'');
  for(const [pattern,message] of checks)if(pattern.test(screen))throw Error(message);
  return trimmed;
}
