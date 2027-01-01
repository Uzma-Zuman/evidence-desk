// Vercel Node function entry point. All routes are rewritten here (see
// vercel.json) so the existing handler serves both the API and the static
// allowlist exactly as the local server does. Database access goes to Turso
// when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set in the Vercel project.
import { createApp } from "../server.js";

const { handler } = createApp();

export default handler;
