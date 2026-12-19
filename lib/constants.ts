// Limits shared by the browser and the server.

/** Serverless hosts such as Vercel refuse request bodies over 4.5 MB, so the app stops earlier and says why. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
