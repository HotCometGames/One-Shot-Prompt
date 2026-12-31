// Public configuration only. Keep API_URL empty until a staging Worker is ready.
// Never place service-role, inference or other server secrets in this file.
export const GAME_CONFIG = Object.freeze({
  googleClientId: '772441997109-i4v3b068r57al36doqp344305ioq8jvt.apps.googleusercontent.com',
  apiUrl: 'https://one-shot-prompt-staging-api.hotcometgames.workers.dev',
  contentOrigin: 'https://one-shot-prompt-staging-content.hotcometgames.workers.dev',
  mode: 'release'
});
