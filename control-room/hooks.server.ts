import { building } from "$app/env";
import type { Handle } from "@sveltejs/kit/hooks";

// The launcher serves a prerendered shell. Dev/preview and unexpected SSR
// fallback do not expose an alternate runtime or even a pairing form.
export const handle: Handle = ({ event, resolve }) =>
  building ? resolve(event) : new Response(null, { status: 404 });
