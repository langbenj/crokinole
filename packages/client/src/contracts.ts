/** Client module contracts. Frozen: additive changes only, and tell the integrator. World space = board space of constants.ts (metres, y = 0 is the playing surface). */
import type * as THREE from 'three';
import type { AimPreview, Disc, DiscId, EnvironmentId, GameState, Pose, Reaction, RoundScore, Ruling, Seat, ShotGrade, Shot, SimResult, SkinId } from '@crok/shared';

export type Quality = 'high' | 'low';

/** board/index.ts -> createBoard(skin, quality): Promise<BoardView> */
export interface BoardView {
  root: THREE.Group;
  setSkin(skin: SkinId): Promise<void>;
  /** The discs each seat has chosen. Two that look alike are told apart. */
  setDiscs?(ids: [DiscId, DiscId], mine?: Seat, /** the seats are swapped: owner 0 is the game's seat 1, and keeps that seat's colour */ turned?: boolean): void;
  /** The option clearPieces: a hair line on the edge of every disc. */
  setClear?(on: boolean): void;
  /** 1 = lamps do not shine in the polish: for looking straight down on the board. */
  setDull?(k: number): void;
  /** Warm light round the lip of the hole, 0 = none: game/twenty.ts. */
  setTwenty?(k: number): void;
  /** Parts of the player's hand and their size: it shades the board under it. */
  setHand?(balls: { o: THREE.Object3D; r: number }[]): void;
  /** A disc mesh, origin at its centre, lying flat with its underside at y = -DISC.h/2. Seat picks the colour. */
  makeDisc(owner: Seat): THREE.Object3D;
  dispose(): void;
}

/** rooms/index.ts -> createRoom(env, quality): Promise<RoomView>. Table top is at y = -0.052 (board base thickness under the playing surface); floor at tableTop - HUMAN.tableHeight. */
export interface RoomView {
  root: THREE.Group;          // room, table, both chairs, lights
  environment: THREE.Texture; // PMREM-ready reflection map
  background: THREE.Color | THREE.Texture;
  exposure: number;
  /** Runs ambient life and gags. calm = a player is pulling back: start no gag. */
  update(dt: number, ctx: { calm: boolean; gags: 'full' | 'less' | 'off'; /** Reduced motion: filmed people stand still. */ still?: boolean; /** The eyes will go up to the room in a moment: whatever has to wake for that wakes now. */ soon?: boolean }): void;
  /** A big moment that may trigger a gag. */
  cue(kind: 'twenty' | 'miss' | 'win'): void;
  dispose(): void;
}

/** people/index.ts -> createOpponent(quality): Promise<PersonView>; createHand(quality): Promise<HandView> */
export type Mood = 'waiting' | 'aiming' | 'watching' | 'happy' | 'gutted' | 'thinking';
export interface PersonView {
  /** Built as if seated in seat 0 (at +z facing -z). The scene rotates it by PI for the far chair, so both sit on one line through the centre. */
  root: THREE.Object3D;
  setPose(pose: Pose): void;                 // lean, already clamped; pelvis stays on the chair
  setAim(aim: AimPreview | null): void;      // hand goes to the disc; drag curls the finger
  setCarry(p: { x: number; y: number; z: number } | null): void; // middle of the disc held between finger and thumb, seat-0 frame
  flick(): void;
  setMood(mood: Mood): void;
  react(r: Reaction): void;
  /** Face and body react to how good a finished shot was. own = he took it; otherwise the player did. Strength follows grade.q. */
  reactToShot(grade: ShotGrade, own: boolean): void;
  /** While discs are moving: live anticipation, 0 calm .. 1 breath held (e.g. a disc creeping at the 20 hole). */
  anticipate(tension: number): void;
  lookAt(target: THREE.Vector3 | null): void; // in root's parent space
  /** A shot, a round or a match as he takes it: people/moments.ts. Goes before reactToShot where it is there. */
  feel?(m: import('./people/moments.ts').Moment): void;
  /** All discs on the board, every picture, and the eyes of the player: he follows what moves and looks the player in the eye. Root's parent space. */
  watch?(discs: readonly import('./people/gaze.ts').Seen[], you: THREE.Vector3 | null): void;
  /** Seconds his hands are still busy with what just happened, before he takes his next disc. */
  pause?(): number;
  /** Reduced motion: his face lives on, his body and hands keep still. */
  setStill?(on: boolean): void;
  update(dt: number): void;
  dispose(): void;
}
export interface HandView {
  root: THREE.Object3D;                      // player's right forearm and hand, seat-0 frame
  setAim(aim: AimPreview | null): void;
  setCarry(p: { x: number; y: number; z: number } | null): void;
  /** Fingertips pointing down round a pinch of powder instead of a disc: 0 closed .. 1 open. */
  setPinch?(open: number | null): void;
  flick(): void;
  setIdle(): void;
  update(dt: number): void;
  dispose(): void;
}

/** game/scene.ts -> createScene(canvas, opts): Promise<SceneApi>. Owns renderer, camera, picking, disc playback. */
export interface SceneApi {
  setSeat(seat: Seat): void;                 // camera at that seat, opponent at the other
  setSkin(skin: SkinId): Promise<void>;
  setRoom(env: EnvironmentId): Promise<void>;
  setBoard(discs: Disc[]): void;
  play(before: Disc[], seat: Seat, discId: number, sim: SimResult, ruling: Ruling, /** the disc was rubbed in powder */ wax?: boolean): Promise<void>;
  setTurn(mine: boolean, nextDiscId: number | null): void;
  setOpponent(o: { pose?: Pose; aim?: AimPreview | null; mood?: Mood; reaction?: Reaction; moment?: import('./people/moments.ts').Moment; present?: boolean }): void;
  showScoring(score: RoundScore, state: GameState): void; // the eyes go over the board and stay there until endScoring
  endScoring?(): void;
  /** The discs being counted: exactly these are lit. */
  light?(l: Lit | null): void;
  setView(view: 'match' | 'home' | 'boards' | 'place'): void;
  setOptions(o: Partial<SceneOptions>): void;
  on<K extends keyof SceneEvents>(k: K, fn: SceneEvents[K]): () => void;
  dispose(): void;
}
/** ids: discs on the board. trays: how many of the sunk ones, by seat, in the order in which they lie there. */
export interface Lit { ids: number[]; trays: [number, number] }
export interface SceneOptions { /** Who sits across the table at first. */ who?: import('./people/cast.ts').WhoId; /** Thin contrasting edges on the discs, for boards on which they are hard to see. */ clearPieces: boolean; /** Leaves out the lines that say what to do. */ briefHints: boolean; quality: Quality; pathLine: boolean; realFlick: boolean; /** how the player aims and shoots; real flick, when on, goes before it */ control?: 'lock' | 'point' | 'pull' | 'meter'; gags: 'full' | 'less' | 'off'; reducedMotion: boolean; sensitivity: number; leftHanded: boolean }
export interface SceneEvents {
  shot: (s: Shot) => void;
  pose: (p: Pose, aim: AimPreview | null) => void; // throttled to 15/s by the scene
  sound: (e: { kind: 'disc' | 'peg' | 'hole' | 'rim' | 'ditch' | 'rail' | 'flick' | 'slide' | /** set down by hand */ 'down' | /** only felt */ 'notch'; /** m/s */ speed: number; pan: number; /** seconds after the first of the hits that are handed over together */ after?: number; /** the player's own doing: his phone may let him feel it */ feel?: boolean }) => void;
}

/** ui/index.ts -> createUi(root, actions): UiApi. Plain DOM, no framework. */
export interface Settings extends SceneOptions { /** the character across the table */ who: import('./people/who.ts').WhoId; /** the character I am in a game against a real person */ me: import('./people/who.ts').WhoId; /** my discs, and those of the computer */ disc: DiscId; disc2: DiscId; name: string; skin: SkinId; env: EnvironmentId; /** effects */ volume: number; /** the sounds of the room */ ambience: number }
export interface UiActions {
  quick(): void; cancelQuick(): void; createRoom(): void; joinRoom(code: string): void;
  /** To the table, where the chair across is still empty. */ sit(): void;
  /** Against the computer: this one is fetched, sits down, and plays as well as he or she does. */ practice(who: import('./people/who.ts').WhoId): void;
  leave(): void; /** The pause menu is open: against the computer the game stands still. */ hold(on: boolean): void; rematch(): void; react(r: Reaction): void; pet(): void; /** Pinch of powder from the dish into the gutter. */ pour(): void; /** Rub the disc in it. */ rub(): void;
  settings(s: Partial<Settings>): void; previewBoards(on: false | 'board' | 'place' | 'person'): void;
  /** The discs being counted at the end of a round. */ light?(l: Lit | null): void; /** Start the next round now; false if that is not this player's to decide. */ goOn?(): boolean;
}
export type Screen = 'loading' | 'home' | 'queue' | 'lobby' | 'match' | 'result' | 'error';
export interface MatchHud { state: GameState; me: Seat; names: [string, string]; deadline: number | null; clockSkew: number; connected: [boolean, boolean]; /** a real person across the table: the server decides when it goes on */ online?: boolean }
export interface UiApi {
  /** Ties the interface to the things on the table that show it. */
  wire?(t: import('./game/tabletop.ts').TabletopApi): void;
  show(s: Screen, data?: { code?: string; link?: string; message?: string; progress?: number }): void;
  hud(h: MatchHud): void;
  ruling(text: string | null, /** the player it is about: his disc is shown beside it */ who?: Seat): void;
  roundEnd(score: RoundScore, h: MatchHud): void;
  gameEnd(h: MatchHud, rematchWanted: boolean): void;
  reaction(from: Seat, r: Reaction): void;
  sound(e: Parameters<SceneEvents['sound']>[0]): void;
  settings(): Settings;
}
