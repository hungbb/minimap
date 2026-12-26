// Fetch and live-update helpers shared by all pages.
import type { CelebrateView } from '../../shared/celebrate.ts';
import type { FundPerson } from '../../shared/fund.ts';
import type { PetView } from '../../shared/pet.ts';
import type { PointsView } from '../../shared/points.ts';
import type { PresentView } from '../../shared/present.ts';
import type { ShopView } from '../../shared/shop.ts';
import type { TetView } from '../../shared/tet.ts';
import type { TeamState } from '../../shared/types.ts';
import type { VoteView } from '../../shared/vote.ts';
import { PING, PONG } from '../../shared/live.ts';

export class ApiFailure extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(
  method: string,
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure(0, 'Could not reach the server. Check your connection and try again.');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiFailure(res.status, json.error || 'Something went wrong.');
  return json as T;
}

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;

// How long a map waits between pings. One that wasn't answered by the next means the connection is
// dead, which a browser may not notice for many minutes by itself.
const PING_EVERY_MS = 30_000;

// The Node.js server sends live updates as a stream (EventSource). On Cloudflare a stream would keep
// the Durable Object awake, and billed, all day, so there they come over a WebSocket.
export type Transport = 'stream' | 'socket';

// The handlers come as one object, so a new feature adds a name instead of another position.
export interface Listeners {
  onState: (state: TeamState) => void;
  onConnection: (online: boolean) => void;
  onVotes?: (votes: VoteView[]) => void;
  onFund?: (people: FundPerson[]) => void;
  onCelebrate?: (view: CelebrateView) => void;
  onPet?: (pet: PetView) => void;
  onPoints?: (points: PointsView) => void;
  onShop?: (shop: ShopView) => void;
  onTet?: (tet: TetView) => void;
  onPresents?: (presents: PresentView) => void;
}

/** Opens a connection. `onLost` is called once, when it has ended for good and a new one is needed. */
type Connect = (onEvent: (event: string, data: unknown) => void, onConnection: (online: boolean) => void, onLost: () => void) => () => void;

// EventSource retries a dropped connection by itself, but gives up for good on an HTTP error, such
// as a proxy's 502 during a restart. Only then is it lost.
function connectStream(events: string[]): Connect {
  return (onEvent, onConnection, onLost) => {
    const source = new EventSource('/api/events');
    source.onopen = () => onConnection(true);
    source.onerror = () => {
      onConnection(false);
      if (source.readyState === EventSource.CLOSED) onLost();
    };
    // The team's state has no event name of its own.
    source.onmessage = (event) => onEvent('state', JSON.parse(event.data as string));
    for (const name of events) source.addEventListener(name, (event) => onEvent(name, JSON.parse((event as unknown as { data: string }).data)));
    return () => source.close();
  };
}

// Read through globalThis because the tests are checked without the browser's types.
const pageOrigin = () => (globalThis as unknown as { location: { origin: string } }).location.origin;

const connectSocket: Connect = (onEvent, onConnection, onLost) => {
  const socket = new WebSocket(`${pageOrigin().replace(/^http/, 'ws')}/api/events`);
  let pinger: ReturnType<typeof setInterval> | undefined;
  let waiting = false;

  function stop() {
    clearInterval(pinger);
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
  }
  function lost() {
    stop();
    onConnection(false);
    onLost();
  }
  socket.onopen = () => {
    onConnection(true);
    pinger = setInterval(() => {
      if (waiting) return lost();
      waiting = true;
      socket.send(PING);
    }, PING_EVERY_MS);
  };
  socket.onmessage = ({ data }) => {
    waiting = false;
    if (data === PONG) return;
    const update = JSON.parse(data as string) as { event: string; data: unknown };
    onEvent(update.event, update.data);
  };
  socket.onclose = lost;
  return stop;
};

// Calls onState with each new state. Votes, the fund and the other features come as their own
// events, sent when the connection opens and after each change, so a reconnect always catches up.
export function subscribe(listeners: Listeners, transport: Transport = 'stream'): () => void {
  const { onState, onConnection, onVotes, onFund, onCelebrate, onPet, onPoints, onShop, onTet, onPresents } = listeners;
  const handlers = new Map<string, ((data: never) => void) | undefined>([
    ['vote', onVotes],
    ['fund', onFund],
    ['celebrate', onCelebrate],
    ['pet', onPet],
    ['points', onPoints],
    ['shop', onShop],
    ['tet', onTet],
    ['present', onPresents],
  ]);
  const open = transport === 'socket' ? connectSocket : connectStream([...handlers.keys()]);
  let close: () => void;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = RETRY_MIN_MS;

  function connect() {
    close = open(
      (event, data) => {
        if (event === 'state') {
          onConnection(true);
          onState(data as never);
        } else handlers.get(event)?.(data as never);
      },
      (online) => {
        if (online) retryMs = RETRY_MIN_MS;
        onConnection(online);
      },
      () => {
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
      },
    );
  }

  connect();
  return () => {
    clearTimeout(retryTimer);
    close();
  };
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong.';
}
