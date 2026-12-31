import type { RoomRate } from '../../shared/points.ts';
import type { TeamState, TeamUser } from '../../shared/types.ts';
import type { LatestResult, VoteView } from '../../shared/vote.ts';
import type { SelectHandler } from '../components/Badge.tsx';
import type { Ambience } from '../lib/ambience.ts';
import type { CatCall, PetShown } from '../lib/petLook.ts';
import type { Reaction } from '../lib/voteReactions.ts';
import type { Season } from '../lib/season.ts';
import type { MapWishes } from '../lib/tetWishes.ts';

/** Asks the map to bring a person into view. `at` lets the same person be requested twice. */
export interface FocusRequest {
  username: string;
  at: number;
}

/** What the map shows about votes beyond the notice board. Each screen can turn them off. */
export interface VoteMarks {
  /** People invited to an open vote shown on the map who haven't voted yet. */
  waiting: ReadonlySet<string>;
  /** A vote that closed in the last 3 hours, for the banner. */
  result: LatestResult | null;
}

/** Reactions to play once (lib/voteReactions.ts). A new `id` plays a new set. */
export interface ReactionPlay {
  id: number;
  list: Reaction[];
}

export interface MapProps {
  state: TeamState;
  /** What an hour in each room earns, for the room names. Empty before the points have loaded. */
  rates: RoomRate[];
  isDimmed: (user: TeamUser) => boolean;
  selected: string | null;
  focus: FocusRequest | null;
  onSelect: SelectHandler;
  onPicker: (trigger: HTMLElement) => void;
  onAssemble: (trigger: HTMLElement) => void;
  onArcade: (trigger: HTMLElement) => void;
  /** The office cat, or null before it has loaded. */
  pet: PetShown | null;
  /** A click on the office cat itself, to call it over. */
  onCallCat: (trigger: HTMLElement) => void;
  /** A click on the office cat's name, to open its card. */
  onPet: (trigger: HTMLElement) => void;
  /** The latest time the person using this browser called the cat over. Null before the first. */
  catCall: CatCall | null;
  /** The cat reached them and greets them now (or greets from where it is, when it can't come). */
  onCatHere: () => void;
  /** At Tết, the wishes on the mai tree: their cards, the new ones and the bubble's, worked out once for both maps. Null outside Tết or before they load. */
  wishes: MapWishes | null;
  /**
   * Whether the map shows the wish bubble now, so the page can show the wish in the side panel
   * when it doesn't (no room on the map, or the 3D camera looking elsewhere).
   */
  onWishBubbleShown: (shown: boolean) => void;
  /** A click on the mai tree, or on its bubble with that wish's writer, to open the wishes dialog. */
  onTet: (trigger: HTMLElement, focus?: string) => void;
  /** The New Year clock tower in the park: from the last hour of the old year, then all January. Null when it isn't there. */
  tower: { playing: boolean } | null;
  /** A click on the clock tower, to play or stop its song. */
  onTower: () => void;
  /** Whether presents may fall and lie on the map: the first minutes of the year (lib/newYearLook.ts). */
  presents: boolean;
  /** A click on a present. */
  onPresent: () => void;
  /** The time of day and weather to show (lib/ambience.ts). */
  look: Ambience;
  /** The town's seasonal look: Christmas, New Year, Tết or none (lib/season.ts). */
  season: Season;
  /** The team's votes, as anyone may see them. The notice board shows the open ones. */
  votes: VoteView[];
  /** Markers over people who haven't voted, and the latest result's banner. Null when turned off. */
  voteMarks: VoteMarks | null;
  /** Characters hop when they vote, and cheer, clap or get confetti when a vote closes. */
  reactions: ReactionPlay | null;
  /** The person logged in on this browser, who may drag their own character to another room. Null for nobody. */
  mover: string | null;
  /** The mover dropped their character on another room: its place, or null for Not checked in. */
  onMove: (place: string | null) => void;
}
