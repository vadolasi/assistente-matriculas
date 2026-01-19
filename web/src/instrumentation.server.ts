import * as Sentry from '@sentry/sveltekit';

export async function register() {
  Sentry.init({
    dsn: 'https://e71cc02d8c868c9aaefbf05970491e39@o4509896925642752.ingest.us.sentry.io/4510734006288384',

    tracesSampleRate: 1.0,

    // Enable logs to be sent to Sentry
    enableLogs: true,

    // uncomment the line below to enable Spotlight (https://spotlightjs.com)
    // spotlight: import.meta.env.DEV,
  });
}
