// Team Minimap on Cloudflare Workers.
//
// Cloudflare serves the built pages in dist/ by itself. Everything else comes here:
// /me, /admin, /vote, /points and /shop get the same page as /, and /api/ goes to one Durable Object that holds
// the whole team. It runs the same API as the Node.js server (server/core.ts and each
// feature's folder), keeps the data in its own storage (one key for the team and one for
// each feature), and sends live updates to every open map.
//
// Cloudflare bills the object for all the time it is awake, so it must be able to sleep while maps
// are open. That is why maps connect with a WebSocket that Cloudflare holds for us, and why nothing
// here may use setInterval or a long setTimeout: either would keep it awake. It forgets its memory
// each time it sleeps and runs the constructor again when it wakes, so anything worth keeping
// goes into storage.

import { DurableObject } from 'cloudflare:workers';
import { createBasketball, takeOldBasketball, type Basketball } from '../server/basketball/core.ts';
import { createVote, type Votes } from '../server/vote/core.ts';
import { createFund, type Fund } from '../server/fund/core.ts';
import { createPet, type Pet } from '../server/pet/core.ts';
import { createCelebrate, type Celebrate } from '../server/celebrate/core.ts';
import { createPoints, type Points } from '../server/points/core.ts';
import { createPresent, type Present } from '../server/present/core.ts';
import { createShop, takeOldWearing, type Shop } from '../server/shop/core.ts';
import { createTet, type Tet } from '../server/tet/core.ts';
import { ApiError, createCore, MAX_BODY, type ApiRequest, type Core, type CoreMemory, type JsonBody } from '../server/core.ts';
import { dateIn } from '../shared/celebrate.ts';
import { PING, PONG } from '../shared/live.ts';

interface Env {
  ASSETS: Fetcher;
  MINIMAP: DurableObjectNamespace<Minimap>;
  ADMIN_PASSWORD?: string;
  RESET_AT?: string;
  TZ?: string;
}

// React decides which page to show, so these serve the same file as /.
const PAGES = new Set(['/me', '/account', '/admin', '/vote', '/points', '/shop']);
// How often the object wakes while a map is open. Each wake is billed for about 10 seconds, so
// going below a minute would keep it awake, and use up the free plan's daily limit.
const WAKE_EVERY_MS = 5 * 60 * 1000;

// One live update. The team's state is `state`; each feature has its own name, so maps tell them apart.
function message(event: string, data: unknown): string {
  return JSON.stringify({ event, data });
}

function json(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Answers, without waking the object, live-update requests that shouldn't reach it.
function refuseEvents(request: Request, url: URL): Response | null {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    // A page from before WebSockets, still open. An error would make it try again every 30 seconds,
    // so it gets an empty stream and is told to wait an hour. It shows it is offline until reloaded.
    return new Response('retry: 3600000\n\n', { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } });
  }
  // Browsers let any website open a WebSocket here with the visitor's cookies, so with Cloudflare
  // Access in front another site could read the map. Only our own pages may.
  const origin = request.headers.get('origin');
  return origin && URL.parse(origin)?.host !== url.host ? json(403, { error: 'Open the map from its own address.' }) : null;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (!env.ADMIN_PASSWORD) {
        return json(500, { error: 'ADMIN_PASSWORD is not set. Run `npx wrangler secret put ADMIN_PASSWORD`.' });
      }
      if (url.pathname === '/api/events') {
        const refused = refuseEvents(request, url);
        if (refused) return refused;
      }
      return env.MINIMAP.get(env.MINIMAP.idFromName('team')).fetch(request);
    }
    if (PAGES.has(url.pathname)) return env.ASSETS.fetch(new Request(new URL('/', url), request));
    // Files in dist/ never reach the Worker, so anything else does not exist.
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  },
} satisfies ExportedHandler<Env>;

async function readJson(request: Request, maxBytes = MAX_BODY): Promise<JsonBody> {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new ApiError(413, 'Request too large.');
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > maxBytes) throw new ApiError(413, 'Request too large.');
  try {
    const body: unknown = bytes.byteLength ? JSON.parse(new TextDecoder().decode(bytes)) : {};
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body as JsonBody;
  } catch {
    throw new ApiError(400, 'Invalid JSON.');
  }
}

export class Minimap extends DurableObject<Env> {
  private core!: Core;
  private basketball!: Basketball;
  private votes!: Votes;
  private fund!: Fund;
  private pet!: Pet;
  private celebrate!: Celebrate;
  private tet!: Tet;
  // Missing until the constructor creates it, after the core.
  private points: Points | undefined;
  private shop!: Shop;
  private present!: Present;
  // The day the open maps were last told about, and when the alarm is set for.
  private shownDay = '';
  private alarmAt: number | null | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answers the maps' pings without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<string>('data');
      const teamSaved = saved ? JSON.parse(saved) : null;
      const oldBasketball = takeOldBasketball(teamSaved);
      const oldWearing = takeOldWearing(teamSaved);
      this.core = createCore({
        saved: teamSaved,
        // Not awaited: Cloudflare holds back the reply until the write is safely stored.
        save: (data) => void ctx.storage.put('data', JSON.stringify(data)),
        onChange: (state) => {
          this.sendAll('state', state);
          this.syncAlarm();
          // Points start and end stays when people move.
          if (this.points) this.ctx.waitUntil(this.points.observe());
        },
        memory: await ctx.storage.get<CoreMemory>('memory'),
        onMemory: (memory) => void ctx.storage.put('memory', memory),
        adminPassword: env.ADMIN_PASSWORD ?? '',
        resetAt: env.RESET_AT || '05:00',
        timeZone: env.TZ || 'UTC',
      });

      const basketballSaved = await ctx.storage.get<string>('basketball');
      this.basketball = createBasketball({
        saved: basketballSaved ? JSON.parse(basketballSaved) : oldBasketball,
        // Awaited by the game, so it only says a score is stored once it is.
        save: (data) => ctx.storage.put('basketball', JSON.stringify(data)),
        team: this.core.team,
      });
      this.core.attach(this.basketball.feature);
      // Scores from the team's value get their own key before the team's is written without them.
      if (!basketballSaved && oldBasketball) await this.basketball.save();

      const voteSaved = await ctx.storage.get<string>('vote');
      this.votes = createVote({
        saved: voteSaved ? JSON.parse(voteSaved) : null,
        // Awaited, so a reply only says a vote or ballot is stored once it is.
        save: (data) => ctx.storage.put('vote', JSON.stringify(data)),
        team: this.core.team,
        onChange: (views) => this.sendAll('vote', views),
      });
      this.core.attach(this.votes.feature);

      const fundSaved = await ctx.storage.get<string>('fund');
      this.fund = createFund({
        saved: fundSaved ? JSON.parse(fundSaved) : null,
        // Awaited, so a reply only says a change is stored once it is.
        save: (data) => ctx.storage.put('fund', JSON.stringify(data)),
        team: this.core.team,
        onChange: (people) => this.sendAll('fund', people),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.fund.feature);

      const petSaved = await ctx.storage.get<string>('pet');
      this.pet = createPet({
        saved: petSaved ? JSON.parse(petSaved) : null,
        // Awaited, so a reply only says a feed is stored once it is.
        save: (data) => ctx.storage.put('pet', JSON.stringify(data)),
        team: this.core.team,
        onChange: (view) => this.sendAll('pet', view),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.pet.feature);

      const celebrateSaved = await ctx.storage.get<string>('celebrate');
      this.celebrate = createCelebrate({
        saved: celebrateSaved ? JSON.parse(celebrateSaved) : null,
        // Awaited, so a reply only says a date or wish is stored once it is.
        save: (data) => ctx.storage.put('celebrate', JSON.stringify(data)),
        team: this.core.team,
        onChange: (view) => this.sendAll('celebrate', view),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.celebrate.feature);

      const tetSaved = await ctx.storage.get<string>('tet');
      this.tet = createTet({
        saved: tetSaved ? JSON.parse(tetSaved) : null,
        // Awaited, so a reply only says a wish is stored once it is.
        save: (data) => ctx.storage.put('tet', JSON.stringify(data)),
        team: this.core.team,
        onChange: (view) => this.sendAll('tet', view),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.tet.feature);

      const pointsSaved = await ctx.storage.get<string>('points');
      this.points = createPoints({
        saved: pointsSaved ? JSON.parse(pointsSaved) : null,
        // Awaited, so a reply only says a change is stored once it is.
        save: (data) => ctx.storage.put('points', JSON.stringify(data)),
        team: this.core.team,
        onChange: (view) => this.sendAll('points', view),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.points.feature);

      // Christmas presents hold reward points, so they come after them.
      const presentSaved = await ctx.storage.get<string>('present');
      this.present = createPresent({
        saved: presentSaved ? JSON.parse(presentSaved) : null,
        // Awaited, so a reply only says a present is opened once it is stored.
        save: (data) => ctx.storage.put('present', JSON.stringify(data)),
        team: this.core.team,
        wallet: this.points,
        onChange: (view) => this.sendAll('present', view),
        timeZone: env.TZ || 'UTC',
      });
      this.core.attach(this.present.feature);

      // The shop pays with reward points and hands cat food to the cat, so it comes after both.
      const shopSaved = await ctx.storage.get<string>('shop');
      this.shop = createShop({
        saved: shopSaved ? JSON.parse(shopSaved) : null,
        // Awaited, so a reply only says a purchase is stored once it is.
        save: (data) => ctx.storage.put('shop', JSON.stringify(data)),
        team: this.core.team,
        wallet: this.points,
        cat: this.pet,
        oldWearing,
        onChange: (view) => this.sendAll('shop', view),
      });
      this.core.attach(this.shop.feature);
      // Hats and glasses from the team's value get their own key before the team's is written without them.
      if (oldWearing) await this.shop.save();

      this.shownDay = (await ctx.storage.get<string>('shownDay')) ?? '';
      this.core.save();
      this.catchUp();
    });
  }

  // Wakes the object for the next scheduled change, even with no map open, and every few minutes
  // while one is.
  override async alarm(): Promise<void> {
    this.alarmAt = undefined; // It has gone off, so the next one must be set even for the same time.
    this.catchUp();
  }

  // Everything that comes due with time. It runs at every wake and on every request.
  private catchUp(): void {
    this.runTimedChanges();
    this.ctx.waitUntil(this.core.refreshWeatherIfDue());
    // The sheet is read again when someone looks and the last read is an hour old.
    this.ctx.waitUntil(this.fund.refreshIfDue());
    this.syncAlarm();
  }

  // The reset goes first, so it wins over schedules that are overdue. A new day for
  // celebrations needs no alarm: nobody sees it until a map is open, and open maps tick. The
  // cat's new day needs none either: what it shows is worked out from the date, and this saves
  // it when someone looks.
  private runTimedChanges(): void {
    this.core.runResetIfDue();
    this.core.runScheduledIfDue();
    this.celebrate.tick();
    this.ctx.waitUntil(this.pet.tick());
    // Points need no alarm either: time in the office is worked out from when a stay began.
    if (this.points) this.ctx.waitUntil(this.points.tick());
    // Nor do Tết wishes: those of a past season are hidden at once, and this deletes them.
    this.ctx.waitUntil(this.tet.tick());
    // Presents that came due while nobody was looking drop now, so they need no alarm.
    this.ctx.waitUntil(this.present.tick());
    this.tellNewDay();
  }

  // Features tell open maps about a new day by noticing it change in memory, which a sleep across
  // midnight wipes. So the day the maps know is stored, and they hear about a new one from here.
  private tellNewDay(): void {
    const day = dateIn(new Date(), this.env.TZ || 'UTC');
    if (day === this.shownDay) return;
    this.shownDay = day;
    void this.ctx.storage.put('shownDay', day);
    this.sendAll('celebrate', this.celebrate.view());
    this.sendAll('tet', this.tet.view());
    this.sendAll('present', this.present.view());
  }

  // The object has one alarm, so it goes to whichever comes first: the next scheduled change, or
  // the next wake for open maps. Those wakes fall on round clock times (:00, :05, ...), so the
  // morning reset, midnight and the end of office hours are shown on time.
  private syncAlarm(): void {
    const scheduled = this.core.nextScheduledAt();
    const times = scheduled ? [Date.parse(scheduled)] : [];
    if (this.ctx.getWebSockets().length) times.push((Math.floor(Date.now() / WAKE_EVERY_MS) + 1) * WAKE_EVERY_MS);
    const next = times.length ? Math.min(...times) : null;
    if (next === this.alarmAt) return;
    this.alarmAt = next;
    void (next === null ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(next));
  }

  override async fetch(request: Request): Promise<Response> {
    // Only alarms run while nobody is looking, so catch up first.
    this.catchUp();

    const url = new URL(request.url);
    if (url.pathname === '/api/events') return this.openEvents();

    const req: ApiRequest = {
      method: request.method,
      url,
      header: (name) => request.headers.get(name) ?? undefined,
      readJson: (maxBytes) => readJson(request, maxBytes),
    };
    const { status, body, headers } =
      (await this.basketball.handle(req)) ?? (await this.votes.handle(req)) ?? (await this.fund.handle(req)) ?? (await this.celebrate.handle(req))
      ?? (await this.pet.handle(req)) ?? (await this.points!.handle(req)) ?? (await this.shop.handle(req)) ?? (await this.tet.handle(req))
      ?? (await this.present.handle(req))
      ?? (await this.core.handle(req));
    return new Response(JSON.stringify(body), { status, headers });
  }

  private openEvents(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    this.send(server, message('state', this.core.publicState()));
    this.send(server, message('vote', this.votes.views()));
    this.send(server, message('fund', this.fund.people()));
    this.send(server, message('celebrate', this.celebrate.view()));
    this.send(server, message('pet', this.pet.view()));
    this.send(server, message('points', this.points!.view()));
    this.send(server, message('shop', this.shop.view()));
    this.send(server, message('tet', this.tet.view()));
    this.send(server, message('present', this.present.view()));
    // The first open map starts the regular wakes.
    this.syncAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  // Maps only send pings, which are answered above. Cloudflare needs these handlers to exist. The
  // regular wakes stop by themselves: the next alarm finds no map open and sets no other.
  override webSocketMessage(): void {}
  override webSocketClose(): void {}
  override webSocketError(): void {}

  private send(socket: WebSocket, text: string): void {
    try {
      socket.send(text);
    } catch {} // The browser has just gone away.
  }

  private sendAll(event: string, data: unknown): void {
    const text = message(event, data);
    for (const socket of this.ctx.getWebSockets()) this.send(socket, text);
  }
}
