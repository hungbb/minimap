// The 3D map: React draws the controls and badges around a three.js scene.
import { officeAssembly } from '../lib/assembly.ts';
import { RoomRate } from '../components/RoomRate.tsx';
import { AssemblePlay } from '../components/AssemblyDecor.tsx';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import styled, { css } from 'styled-components';
import { mapSummary, resultText, type VoteView } from '../../shared/vote.ts';
import { moodText } from '../../shared/pet.ts';
import { voteLink } from '../lib/noticeBoard.ts';
import { Badge, BadgeName } from '../components/Badge.tsx';
import { PICKER_LABELS } from '../lib/pickerAppearance.ts';
import { useElementSize, useReducedMotion } from '../lib/hooks.ts';
import { media, theme } from '../styles/theme.ts';
import { Button } from '../styles/ui.ts';
import { createScene3D, type CameraState, type Scene3D, type WishBubble3D, type ZoneLabelSlot } from './scene3d.ts';
import { maiTagText, maiTreeLabel } from '../lib/tetWishes.ts';
import { MaiTag } from './Tet2D.tsx';
import { WishBubble } from '../components/WishBubble.tsx';
import type { MapProps } from './types.ts';
import { ArcadePlay } from './ArcadeCabinet.tsx';
import { NoticeBoardLink } from './NoticeBoard2D.tsx';
import { hasWeather, WeatherOverlay } from './WeatherOverlay.tsx';
import { MAP_LAYERS } from './layers.ts';
import { isFestive, isTet } from '../lib/season.ts';
import { MaiSprig } from './TetTown2D.tsx';
import { Holly } from './Christmas2D.tsx';

const View = styled.div<{ $namesOff: boolean }>`
  isolation: isolate;
  position: absolute;
  inset: 0;
  overflow: hidden;
  border: ${theme.line};
  border-radius: 22px;
  /* The sky follows the time of day at the office (lib/ambience.ts). */
  background: linear-gradient(var(--sky-top), var(--sky-bottom) 70%);
  box-shadow: 0 5px 0 ${theme.ink};

  ${media.phone} {
    [data-arcade-play], [data-picker-play], [data-market-stall] {
      width: 44px;
      min-width: 44px;
      min-height: 44px;
      padding: 3px;
      font-size: 9px;
      white-space: normal;
    }
  }

  ${({ $namesOff }) =>
    $namesOff &&
    css`
      /* Your own name stays, so you can still find yourself, and the cat's, which opens its card. */
      ${BadgeName}:not([data-me], [data-office-cat] *) {
        display: none;
      }
    `}
`;

// The mai tree's tag over its crown: bigger than the 2D one, like people's names in 3D.
const MaiTag3D = styled(MaiTag)`
  padding: 0 8px;
  border-width: 2px;
  border-radius: 9px;
  font-size: 13px;

  ${media.phone} { font-size: 11px; }
`;

// A present's tag: small, so it never hides a name, with a bigger area to tap round it.
const PresentTag = styled(ArcadePlay)`
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 1px 6px;
  background: ${theme.butter};

  &::before {
    content: '';
    position: absolute;
    inset: -24px -6px -6px;
  }
`;

// The cat's name above its head, drawn like a team member's name, and its button.
const PetName = styled.button`
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  pointer-events: auto;
`;

const ZoneLabel = styled.div`
  position: relative;
  padding: 0 10px;
  border: ${theme.line};
  border-radius: 12px;
  background: ${theme.paper};
  font: 800 15px/1.4 ${theme.displayFont};
  white-space: nowrap;
  pointer-events: none;

  ${media.phone} {
    padding: 0 6px;
    border-width: 2px;
    border-radius: 8px;
    font-size: 11px;
  }
`;

const SceneStage = styled.div`
  position: absolute;
  inset: 0;
  z-index: ${MAP_LAYERS.scene};

  canvas {
    display: block;
  }

  /* The room someone is about to drop themselves into. */
  [data-drop-target] > ${ZoneLabel} {
    outline: 4px dashed ${theme.focus};
    outline-offset: 2px;
    background: ${theme.butter};
  }

  /* Your own name can be grabbed to drag yourself, also by touch. */
  [data-mover] [data-badge] {
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
`;

const ZoneLabelCount = styled.span`
  margin-left: 5px;
  font-weight: 500;
`;

const CameraBar = styled.div`
  position: absolute;
  left: 12px;
  right: 12px;
  top: 12px;
  z-index: ${MAP_LAYERS.controls};
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  pointer-events: none;

  ${Button} {
    pointer-events: auto;
  }
  ${Button}[aria-pressed='true'] {
    background: ${theme.butter};
  }

  ${media.phone} {
    flex-wrap: nowrap;
    left: 0;
    right: 0;
    top: 0;
    padding: 8px 10px 10px;
    overflow-x: auto;
    pointer-events: auto;
    scrollbar-width: none;

    ${Button} {
      flex: none;
    }
  }
`;

const CameraHint = styled.p`
  position: absolute;
  left: 14px;
  bottom: 10px;
  z-index: ${MAP_LAYERS.controls};
  margin: 0;
  color: ${theme.ink};
  font-size: 13px;
  font-weight: 700;
  pointer-events: none;

  /* Stays readable against a dark sky. */
  [data-daylight='night'] &,
  [data-daylight='dawn'] &,
  [data-daylight='dusk'] & {
    padding: 0 8px;
    border-radius: 8px;
    background: rgb(255 254 250 / 0.85);
  }

  ${media.phone} {
    display: none;
  }
`;

const ResultLink = styled.a`
  position: absolute;
  left: 12px;
  bottom: 36px;
  z-index: ${MAP_LAYERS.controls + 1};
  padding: 2px 10px;
  border: ${theme.thinLine};
  border-radius: 10px;
  background: ${theme.butter};
  font-weight: 800;
  text-decoration: none;

  &:not(:focus) {
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
    white-space: nowrap;
  }
`;

/** The notice board's links for keyboards and screen readers, side by side under the board. */
const BoardLinks = styled.div`
  display: flex;
  gap: 6px;
`;

function boardLabel(votes: VoteView[]): string {
  const open = mapSummary(votes, new Date()).length;
  return `Notice board: ${open || 'no'} open ${open === 1 ? 'vote' : 'votes'}. Open team votes`;
}

interface Map3DProps extends MapProps {
  /** The 3D map can't keep drawing, so show something else. */
  onFail: () => void;
}

export default function Map3D({
  state, rates,
  isDimmed,
  selected,
  focus,
  onSelect,
  onArcade,
  onPet,
  onCallCat,
  pet,
  catCall,
  onCatHere,
  wishes,
  onTet,
  onWishBubbleShown,
  onPicker,
  presents,
  onPresent,
  onAssemble,
  look,
  season,
  votes,
  voteMarks,
  reactions,
  mover,
  onMove,
  onFail,
}: Map3DProps) {
  const attendance = officeAssembly(state);
  const officeIds = new Set(state.places.map(place=>place.id));
  const stageRef = useRef<HTMLDivElement>(null);
  const viewport = useElementSize(stageRef);
  const portrait = viewport.height > 0 && viewport.width / viewport.height < 0.95;
  const sceneRef = useRef<Scene3D | null>(null);
  const [pickerSlot, setPickerSlot] = useState<HTMLElement | null>(null);
  const onPickerRef = useRef(onPicker);
  onPickerRef.current = onPicker;
  const [arcadeSlot, setArcadeSlot] = useState<HTMLElement | null>(null);
  const [shopSlot, setShopSlot] = useState<HTMLElement | null>(null);
  const [boardSlot, setBoardSlot] = useState<HTMLElement | null>(null);
  const onArcadeRef = useRef(onArcade);
  onArcadeRef.current = onArcade;
  const [petSlot, setPetSlot] = useState<HTMLElement | null>(null);
  const onCallCatRef = useRef(onCallCat);
  onCallCatRef.current = onCallCat;
  const onCatHereRef = useRef(onCatHere);
  onCatHereRef.current = onCatHere;
  // A call from before this map opened was the other map's to answer.
  const answeredCall = useRef(catCall?.id);
  const [maiSlot, setMaiSlot] = useState<HTMLElement | null>(null);
  const [bubbleSlot, setBubbleSlot] = useState<HTMLElement | null>(null);
  const [bubble3d, setBubble3d] = useState<WishBubble3D | null>(null);
  const [presentSlots, setPresentSlots] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const onPresentRef = useRef(onPresent);
  onPresentRef.current = onPresent;
  const onTetRef = useRef(onTet);
  onTetRef.current = onTet;
  const onWishBubbleShownRef = useRef(onWishBubbleShown);
  onWishBubbleShownRef.current = onWishBubbleShown;
  // The page works out the cards and the bubble's wish once, so this map and the 2D one agree.
  const bubble = wishes?.bubble ?? null;
  const [personLabels, setPersonLabels] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const [zoneLabels, setZoneLabels] = useState<ZoneLabelSlot[]>([]);
  const [camera, setCamera] = useState<CameraState>({ presets: [], active: 'overview' });
  const [namesOn, setNamesOn] = useState(true);
  const [wanderOn, setWanderOn] = useState(true);
  const reduced = useReducedMotion();

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const scene = createScene3D(stage, {
      onCamera: setCamera,
      onPicker: trigger => onPickerRef.current(trigger),
      onPresent: (id, trigger) => onPresentRef.current(id, trigger),
      onArcade: (trigger) => onArcadeRef.current(trigger),
      onCallCat: (trigger) => onCallCatRef.current(trigger),
      onCatHere: () => onCatHereRef.current(),
      onMai: (trigger) => onTetRef.current(trigger),
      onWishBubble: setBubble3d,
      onWishBubbleVisible: (visible) => onWishBubbleShownRef.current(visible),
      onLink: (link) => location.assign(link),
      onContextGone: () => onFailRef.current(),
      onMove: (place) => onMoveRef.current(place),
      // Clicking a character opens the same card as clicking its badge.
      onPick: (username, label) =>
        onSelectRef.current(username, label.querySelector<HTMLElement>('[data-badge]') ?? label),
    });
    sceneRef.current = scene;
    return () => {
      scene.destroy();
      sceneRef.current = null;
      setPersonLabels(new Map());
      setZoneLabels([]);
      setPickerSlot(null);
      setArcadeSlot(null);
      setShopSlot(null);
      setBoardSlot(null);
      setPetSlot(null);
      setMaiSlot(null);
      setBubbleSlot(null);
      setPresentSlots(new Map());
    };
  }, []);

  // Before the update below, which lays the town out and builds it in its seasonal look.
  useEffect(() => {
    sceneRef.current?.setSeason(season);
  }, [season]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const { people, zones, arcade, picker, shop, board, pet: petLabel, mai, wishBubble } = scene.update(state, isDimmed);
    setMaiSlot(mai);
    setBubbleSlot(wishBubble);
    setPersonLabels(people);
    setZoneLabels(zones);
    setPickerSlot(picker);
    setArcadeSlot(arcade);
    setShopSlot(shop);
    setBoardSlot(board);
    setPetSlot(petLabel);
  }, [state, isDimmed, portrait, season]);

  useEffect(() => {
    sceneRef.current?.setPet(pet);
  }, [pet, petSlot]);

  useEffect(() => {
    if (!catCall || catCall.id === answeredCall.current) return;
    answeredCall.current = catCall.id;
    sceneRef.current?.callCat(catCall.username);
  }, [catCall]);

  // After the update above, which lays out the town the boxes lie in.
  useEffect(() => {
    if (sceneRef.current) setPresentSlots(sceneRef.current.setPresents(presents));
  }, [presents]);

  useEffect(() => {
    sceneRef.current?.setVotes(votes);
  }, [votes]);

  useEffect(() => {
    sceneRef.current?.setWishes(wishes?.cards ?? [], wishes?.fresh ?? new Set());
  }, [wishes?.cards, wishes?.fresh, maiSlot]);

  useEffect(() => {
    sceneRef.current?.setWishBubble(Boolean(bubble));
  }, [bubble]);

  useEffect(() => {
    sceneRef.current?.setVoteMarks(voteMarks);
  }, [voteMarks]);

  useEffect(() => {
    if (reactions) sceneRef.current?.react(reactions.list);
  }, [reactions]);

  useEffect(() => {
    if (focus) sceneRef.current?.focus(focus.username);
  }, [focus]);

  useEffect(() => {
    sceneRef.current?.setMover(mover);
  }, [mover]);

  useEffect(() => {
    sceneRef.current?.setWandering(wanderOn);
  }, [wanderOn]);

  useEffect(() => {
    sceneRef.current?.setAmbience(look);
  }, [look]);

  return (
    <View
      data-map-root
      data-layout={portrait ? 'portrait' : 'landscape'}
      data-daylight={look.phase}
      $namesOff={!namesOn}
      style={{ '--sky-top': look.sky.top, '--sky-bottom': look.sky.bottom } as CSSProperties}
    >
      <SceneStage ref={stageRef} />
      {(hasWeather(look) || isFestive(season)) && <WeatherOverlay look={look} reduced={reduced} festive={isFestive(season)} />}

      <CameraBar data-camera-bar>
        {camera.presets.map((preset) => (
          <Button
            key={preset.id}
            $small
            type="button"
            aria-pressed={preset.id === camera.active}
            onClick={() => sceneRef.current?.applyPreset(preset.id)}
          >
            {preset.name}
          </Button>
        ))}
        <Button $small type="button" aria-pressed={namesOn} onClick={() => setNamesOn(!namesOn)}>
          Names
        </Button>
        <Button $small type="button" aria-pressed={wanderOn} onClick={() => setWanderOn(!wanderOn)}>
          Wander
        </Button>
      </CameraBar>

      <CameraHint>
        Drag to rotate, scroll to zoom, click someone for details{mover && ', drag yourself to another room to move'}
      </CameraHint>

      {arcadeSlot &&
        createPortal(
          <ArcadePlay
            data-arcade-play
            data-arcade-cabinet="3d"
            aria-label="Open basketball arcade"
            aria-haspopup="dialog"
            onClick={(event) => onArcade(event.currentTarget)}
          >
            Play
          </ArcadePlay>,
          arcadeSlot,
        )}

      {/* The cat's name opens its card. A click on the cat itself calls it over. */}
      {petSlot && pet &&
        createPortal(
          <PetName
            type="button"
            data-office-cat
            aria-haspopup="dialog"
            aria-label={`${pet.name}, the office cat. ${moodText(pet.mood, pet.name)}`}
            onClick={(event) => onPet(event.currentTarget)}
          >
            <BadgeName>{pet.name}</BadgeName>
          </PetName>,
          petSlot,
        )}

      {/* The mai tree's name tag, which is also its button for keyboards and screen readers. */}
      {maiSlot && wishes &&
        createPortal(
          <PetName
            type="button"
            data-mai-tree
            aria-haspopup="dialog"
            aria-label={maiTreeLabel(wishes.count)}
            onClick={(event) => onTet(event.currentTarget)}
          >
            <MaiTag3D>{maiTagText(wishes.count)}</MaiTag3D>
          </PetName>,
          maiSlot,
        )}

      {/* The bubble, in its own layer under every name; the scene moves it to its spot. */}
      {bubbleSlot && bubble3d && bubble && (() => {
        const writer = state.users.find((u) => u.username === bubble.wish.username) ?? { username: bubble.wish.username, nickname: bubble.wish.username, look: null };
        return createPortal(
          <WishBubble
            text={bubble.wish.text}
            writer={writer}
            nickname={writer.nickname || writer.username}
            size={bubble3d.size}
            width={bubble3d.width}
            tailX={bubble3d.mode === 'tree' ? bubble3d.tailX : null}
            style={{ left: 0, top: 0 }}
            turn={bubble.turn}
            more={bubble.more}
            onOpen={(trigger) => onTet(trigger, bubble.wish.username)}
          />,
          bubbleSlot,
        );
      })()}

      {/* Each present's tag, which is also its button for keyboards and screen readers. */}
      {[...presentSlots].map(([id, slot]) =>
        createPortal(
          <PresentTag type="button" data-present={id} aria-label="Open a Christmas present" onClick={(event) => onPresent(id, event.currentTarget)}>
            Open
          </PresentTag>,
          slot,
          id,
        ),
      )}

      {pickerSlot && createPortal(
        <ArcadePlay data-picker-play disabled={!state.users.length} aria-label={!state.users.length ? 'Random picker unavailable: no team members' : 'Open random picker'} aria-haspopup="dialog" onClick={event => onPicker(event.currentTarget)} style={{background: theme.bubblegum, maxWidth: 64}}>{PICKER_LABELS.start}</ArcadePlay>, pickerSlot)}
      {shopSlot && createPortal(
        <ArcadePlay as="a" href="/shop" data-market-stall="3d" aria-label="Open the marketplace" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>Shop</ArcadePlay>, shopSlot)}
      {boardSlot &&
        createPortal(
          <BoardLinks>
            <NoticeBoardLink href="/vote" data-notice-board="3d" aria-label={boardLabel(votes)}>
              Votes
            </NoticeBoardLink>
          </BoardLinks>,
          boardSlot,
        )}

      {/* The blimp's banner for keyboards and screen readers: it shows when focused. */}
      {voteMarks?.result && (
        <ResultLink data-vote-result href={voteLink(voteMarks.result.vote.id)}>{resultText(voteMarks.result)}</ResultLink>
      )}

      {zoneLabels.map((zone) =>
        createPortal(
          <ZoneLabel style={attendance.unlocked && officeIds.has(zone.id) && zone.count>0 ? {background:'#fff0bf',borderColor:'#bd913c'} : undefined}>
            <span>{zone.name}</span>
            <ZoneLabelCount>{zone.count}</ZoneLabelCount> <RoomRate rates={rates} place={zone.id} />
            {isFestive(season) && <Holly />}
            {/* Main Office's own trim at Tết is the câu đối on its back wall, under this name. */}
            {isTet(season) && zone.id !== state.places[0]?.id && <MaiSprig />}
            {attendance.unlocked && officeIds.has(zone.id) && zone.count>0 && <AssemblePlay data-assemble-play aria-label={`Assemble team from ${zone.name}`} aria-haspopup="dialog" style={{marginLeft:8}} onClick={event=>onAssemble(event.currentTarget)}>✦ Assemble</AssemblePlay>}
          </ZoneLabel>,
          zone.element,
          zone.id,
        ),
      )}

      {state.users.map((user) => {
        const label = personLabels.get(user.username);
        if (!label) return null;
        return createPortal(
          <Badge
            user={user}
            floating
            dimmed={isDimmed(user)}
            selected={selected === user.username}
            me={user.username === mover}
            onSelect={onSelect}
          />,
          label,
          user.username,
        );
      })}
    </View>
  );
}
