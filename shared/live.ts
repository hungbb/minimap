// What browsers and the Cloudflare Worker agree on for live updates over a WebSocket.
// The Worker sends each update as JSON: { event, data }.

/** A map sends this now and then, to notice a dead connection. Cloudflare answers for the sleeping Durable Object. */
export const PING = 'ping';
export const PONG = 'pong';
