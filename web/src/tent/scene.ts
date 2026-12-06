import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { aurora } from "./aurora";
import {
	campKitchen,
	car,
	chair,
	cot,
	cuttingBoard,
	dryingLine,
	duffel,
	ecoflow,
	fridge,
	goBox,
	hide,
	husky,
	type Item,
	lantern,
	PIPE_X,
	person,
	pulk,
	type Stove,
	skis,
	stove,
	table,
	waterBowl,
	woodBox,
} from "./gear";
import { buildLandscape, SEASONS, type Season } from "./landscape";
import { buildLighting, type TimeOfDay } from "./lighting";
import { COT, cm, FURNITURE, GAMME_6, PEOPLE, STOVE, TENT } from "./specs";
import {
	buildHeadroomLines,
	buildTent,
	FABRIC_LAYER,
	heightAt,
	inOpenDoor,
	onWall,
	type Tent,
} from "./tent";
import { touchOnly } from "./touch";
import { buildWalk } from "./walk";

// ---------------------------------------------------------------- scene

const canvas = document.querySelector("#scene") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Phones have very dense screens and modest GPUs: 1.5 looks as sharp there
// and keeps it smooth.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, touchOnly ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Nothing casting a shadow moves on its own, so shadows are only redrawn
// when something changes: see `redrawShadows`.
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

function redrawShadows() {
	renderer.shadowMap.needsUpdate = true;
}

const scene = new THREE.Scene();

// Near plane of 2 cm so you can put your face right up to the fabric.
// Degrees up and down; resize() widens it on an upright phone.
const FOV = 70;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 30000);
camera.position.set(7, 3.2, 6);
camera.layers.enable(FABRIC_LAYER);

// Floor plan: straight down, without perspective, north (-z) up.
const plan = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
plan.position.set(0, 20, 0);
plan.up.set(0, 0, -1);
plan.lookAt(0, 0, 0);
plan.layers.enable(FABRIC_LAYER);

const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 0.9, 0);
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.minDistance = 0.3;
orbit.maxDistance = 300;
orbit.enableDamping = true;

const planControls = new OrbitControls(plan, canvas);
planControls.enableRotate = false;
planControls.screenSpacePanning = true;
planControls.enabled = false;

const landscape = buildLandscape();
const tent = buildTent();
scene.add(landscape.group, tent.group);

// The Gamme 6, to compare: pitched beside the Gamme 8 when switched on in
// the panel. As it is the Gamme 8 scaled down (see GAMME_6), it is the same
// tent, built again at its size. Only to look at: dragging, headroom and
// the walking read-out are all for the Gamme 8.
const beside = new THREE.Group();
const besideTent = buildTent();
besideTent.group.scale.setScalar(GAMME_6.scale);
beside.add(besideTent.group);
beside.position.z = GAMME_6.z;
beside.rotation.y = THREE.MathUtils.degToRad(GAMME_6.turn);
beside.visible = false;
scene.add(beside);

const headroom = buildHeadroomLines();
scene.add(headroom);

// 10 cm grid, shown with the floor plan and the see-through tent.
const grid = new THREE.GridHelper(5, 50, "#6c6c66", "#9a9a90");
grid.position.y = 0.006;
(grid.material as THREE.Material).transparent = true;
(grid.material as THREE.Material).opacity = 0.35;
grid.visible = false;
scene.add(grid);

// ---------------------------------------------------------------- gear

const BAG = "#8e2a22";
const theStove = stove();
const cots = [cot(false, BAG), cot(false, BAG)];
// Each cot on its leg extensions, built up front: the switch swaps the
// insides of the two rather than rebuilding, so there is nothing to free
// and nothing new to compile.
const raisedCots = [cot(true, BAG), cot(true, BAG)];
let onLegKit = false;
const yourChair = chair("#3e5872");
const partnersChair = chair("#7a4b2a");

// You both sit in your chairs: each person is part of their chair, so
// dragging the chair takes them along.
const you = person("You", PEOPLE.you, "#2f6f8f");
const partner = person("Your partner", PEOPLE.partner, "#b0342b");
yourChair.add(you);
partnersChair.add(partner);

const theCar = car();
const theFridge = fridge();
const theEcoflow = ecoflow();
const theSkis = skis();
const pulks = [pulk("#2f4d3c"), pulk("#3d4652")];
const theWoodBox = woodBox();
const bigTable = table(
	"Camp table (Helinox Table Two size)",
	FURNITURE.bigTable,
);
// Summer cooking on it: the camp kitchen at one end, facing in, and a
// cutting board at the other. Part of the table, so they move with it. You
// sit across its long sides.
{
	const top = FURNITURE.bigTable.height + 0.005;
	const kitchen = campKitchen(top);
	kitchen.position.set(-0.24, top, 0);
	const board = cuttingBoard();
	board.position.set(0.24, top, -0.12);
	bigTable.add(kitchen, board);
}
const smallTable = table();
const theHusky = husky();

const jack = onWall(Math.PI, TENT.stoveJackHeight);

// Default layout, in metres and degrees. Doors are at +x (front) and -x
// (back). The stove stands in front of the back door with its pipe straight
// up through the jack above that door; its glass door faces into the tent.
// The cots run along both side walls, leaving an aisle from the front door
// to the stove.
const LAYOUT: [Item, x: number, z: number, turn: number][] = [
	[theStove, jack.point.x - PIPE_X, 0, 0],
	// Head end (+x on a cot) turned towards the stove: you sleep with your
	// heads by the fire.
	[cots[0], 0.15, 1.1, 180],
	[cots[1], 0.15, -1.1, 180],
	[yourChair, 0.75, 0.47, 180],
	[partnersChair, 0.75, -0.47, 180],
	[smallTable, 0.75, 0, 0], // between the chairs
	[theWoodBox, -0.91, 0, 90], // just behind the stove
	[bigTable, -0.25, 0, 90], // in summer, where the stove stands
	[hide(), 0.3, 0, 90], // in the aisle
	// Your partner's duffel, in the corner by the closed back door at the
	// head of her cot.
	[duffel("#26282b"), -1.15, -1.1, -60],
	[theFridge, -1.55, 0.45, 90], // by the closed back door, your side
	[theEcoflow, -1.55, 0.97, 90], // power station beside the fridge, in the corner by the wall
	// Stowed between the cots and the walls, where the roof is too low to
	// stand but plenty for gear.
	[goBox(), 0.15, 1.75, 0], // behind your cot
	[duffel("#26282b"), -0.6, 1.65, 0], // your duffel, beside the GoBox
	[theHusky, -1.5, -0.33, 0], // by the closed back door; turned to face your partner below
	[waterBowl(), -1.7, -0.85, 0], // his water, on the far side of him from the fridge
	[theCar, 4.2, -3.6, -35], // parked outside
	[theSkis, 3.0, 0.9, 0], // in winter, planted in the snow by the front door
	[pulks[0], 0.4, -4.0, 5], // in winter, off to the side, past the guy lines
	[pulks[1], 0.2, -4.75, 12],
];
const items = LAYOUT.map(([it]) => it);

// The same gear in the Gamme 6: copies that follow the gear in the Gamme 8,
// pulled in towards the middle as the tent is smaller, so moving something
// in one moves it in both, every frame while it is pitched. The copies
// share the gear's shapes and materials, so they cost little. Each cot has
// a copy low and one on leg extensions (see raisedCots), whichever is in
// use is shown.
//
// The stove is a stove of its own, with its own fire: it burns like the
// real one, but flickers out of step with it (see keepBesideInStep). Its
// light reaches about across the Gamme 6, not the Gamme 8 (see
// TENT.lightReach), and it casts no shadows. It stays under its jack,
// which is lower and so further in.
const besideStove = stove();
for (const fire of besideStove.fires) fire.distance *= GAMME_6.scale;
beside.add(besideStove);
const OUTSIDE: Item[] = [theCar, theSkis, ...pulks];
const copies: [Item, copy: THREE.Object3D, raised?: boolean][] = [
	[theStove, besideStove],
];
function copyOf(it: THREE.Object3D) {
	const copy = it.clone();
	beside.add(copy);
	return copy;
}
for (const it of items) {
	if (it === theStove || OUTSIDE.includes(it)) continue;
	const i = cots.indexOf(it);
	if (i < 0) {
		copies.push([it, copyOf(it)]);
		continue;
	}
	copies.push([it, copyOf(it), false], [it, copyOf(raisedCots[i]), true]);
}
const stoveShift = jack.point.x * (GAMME_6.scale - 1);
function followGear() {
	for (const [it, copy, raised] of copies) {
		copy.position.copy(it.position).multiplyScalar(GAMME_6.scale);
		if (it === theStove) copy.position.x = it.position.x + stoveShift;
		copy.rotation.copy(it.rotation);
		copy.visible = it.visible && (raised === undefined || raised === onLegKit);
	}
	besideLantern.group.position
		.copy(hanging.group.position)
		.multiplyScalar(GAMME_6.scale);
}

// The gear that comes and goes with the season, and the seasons it's there
// in. Fall and winter: the stove and its firewood. Summer: no stove, a big
// table in its place. In winter we come on skis and pulks, not by car,
// and leave the fridge and the power station at home.
const SEASONAL: [Item, Season[]][] = [
	[theStove, ["fall", "winter"]],
	[theWoodBox, ["fall", "winter"]],
	[smallTable, ["fall", "winter"]],
	[bigTable, ["summer"]],
	[theCar, ["summer", "fall"]],
	[theFridge, ["summer", "fall"]],
	[theEcoflow, ["summer", "fall"]],
	[theSkis, ["winter"]],
	...pulks.map((p): [Item, Season[]] => [p, ["winter"]]),
];

// In summer there's no fire to watch: you sit across the table from each
// other, you on the front door side, your partner on the back door side.
const SUMMER_CHAIRS: [Item, x: number, z: number, turn: number][] = [
	[yourChair, 0.33, 0, 180],
	[partnersChair, -0.83, 0, 0],
];
const CHAIRS: Item[] = [yourChair, partnersChair];
let season: Season = "fall";
const stoveUp = (s: Season) => s !== "summer";

function showFor(s: Season) {
	for (const [it, seasons] of SEASONAL) it.visible = seasons.includes(s);
}

function setSeason(next: Season) {
	season = next;
	showFor(next);
	landscape.setSeason(next);
	if (selected && !selected.visible) select(null);
	for (const spot of next === "summer"
		? SUMMER_CHAIRS
		: LAYOUT.filter(([it]) => CHAIRS.includes(it))) {
		place(spot);
	}
	if (selected) outline.setFromObject(selected);
	hangLantern();
	lighting.setStove(stoveUp(next));
	lighting.setWinter(next === "winter");
	// Seated, follow your chair to its new spot.
	if (view === "sit") setView("sit");
	redrawShadows();
	showInfo();
}

// Where each of you rests your head on your cot: the head-end corner on
// the aisle side. (On a cot, local +x is the head end; the cots are turned,
// so the aisle is local +z on the first and -z on the second.)
function pillow(mine: number): THREE.Vector3 {
	return cots[mine].localToWorld(
		new THREE.Vector3(0.92, 0, mine === 0 ? 0.22 : -0.22),
	);
}

function place([it, x, z, turn]: [Item, number, number, number]) {
	it.position.set(x, 0, z);
	it.rotation.y = THREE.MathUtils.degToRad(turn);
}

function placeDefaults() {
	for (const spot of LAYOUT) place(spot);
	if (season === "summer") for (const spot of SUMMER_CHAIRS) place(spot);
	// The dog lies with his face towards your partner on her cot.
	const her = pillow(1).sub(theHusky.position);
	theHusky.rotation.y = Math.atan2(-her.z, her.x);
	redrawShadows();
}
placeDefaults();
scene.add(...items);

const hanging = lantern(TENT.radius);
scene.add(hanging.group);
// And one in the Gamme 6, hung in the same place in it (see followGear)
// and as bright (see keepBesideInStep), its light reaching about across
// that tent.
const besideLantern = lantern(GAMME_6.radius);
besideLantern.light.distance *= GAMME_6.scale;
beside.add(besideLantern.group);

let line: THREE.Group;
// An optional line to dry clothes on (off at start; a switch in the panel),
// across the tent between the walls at 1.9 m,
// in the warm air from the stove but well clear of its pipe, and clear of
// the lantern wherever it hangs.
{
	const x = 0.25;
	const y = 1.9;
	// Where the wall is 1.9 m high, on each side: halve the gap to it.
	const wall = (side: number) => {
		let inside = 0;
		let outside = side * TENT.radius;
		for (let i = 0; i < 30; i++) {
			const mid = (inside + outside) / 2;
			if (heightAt(x, mid) > y) inside = mid;
			else outside = mid;
		}
		return new THREE.Vector3(x, y, inside);
	};
	line = dryingLine(wall(-1), wall(1));
	line.visible = false;
	scene.add(line);
}

// The lantern hangs from the roof: at the top with the stove up, and in summer
// right above the big table, to light it for cooking and eating. It is
// built hanging from the apex, so lower it by how much lower the roof is
// where it hangs. With the table carried outside, back to the top.
function hangLantern() {
	let at = season === "summer" ? bigTable.position : new THREE.Vector3();
	if (heightAt(at.x, at.z) <= 0) at = new THREE.Vector3();
	hanging.group.position.set(at.x, heightAt(at.x, at.z) - TENT.radius, at.z);
}

// The stove jack: a silicone ring in the fabric above the back door, lying
// on the tent wall.
const jackRing = new THREE.Mesh(
	new THREE.RingGeometry(STOVE.pipeDiameter / 2, 0.17, 32),
	new THREE.MeshStandardMaterial({
		color: "#5a5c5e",
		roughness: 0.6,
		side: THREE.DoubleSide,
	}),
);
jackRing.position.copy(jack.point);
jackRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), jack.out);
scene.add(jackRing);

// ---------------------------------------------------------------- lights

const northernLights = aurora();
northernLights.visible = false;
scene.add(northernLights);
const lighting = buildLighting(renderer, scene, {
	stove: theStove,
	lantern: hanging.light,
	stars: landscape.stars,
	snow: landscape.snow,
	northernLights,
});

// ---------------------------------------------------------------- views

export type View = "outside" | "walk" | "sit" | "lie" | "plan";
type Who = keyof typeof PEOPLE;

let view: View = "outside";
let walkingAs: Who = "you";
const walk = buildWalk(camera, canvas);

// Walking, sitting and lying are all seen through your own eyes.
function firstPerson() {
	return view === "walk" || view === "sit" || view === "lie";
}

// Seen through your own eyes, you are the camera, so hide whoever you are.
function showPeople() {
	you.visible = !firstPerson() || walkingAs !== "you";
	partner.visible = !firstPerson() || walkingAs !== "partner";
	redrawShadows();
}

function setView(next: View) {
	view = next;
	// Send the walking read-out afresh, in case nothing was listening yet.
	lastHud = "";
	orbit.enabled = next === "outside";
	planControls.enabled = next === "plan";
	showPeople();
	// Walking: near the middle, in front of the drying line, looking at the
	// stove by the back door.
	// Sitting: in your chair, over the middle of its seat, looking at the
	// stove in fall and winter and across the table at the other one of you
	// in summer.
	const stoveFront = theStove.localToWorld(new THREE.Vector3(0.3, 0.4, 0));
	const other = walkingAs === "you" ? partnersChair : yourChair;
	const across = other.position.clone().setY(1.0);
	if (next === "walk") {
		// Beside the lantern rather than under it, looking almost level
		// towards the back wall, with the stove in the lower half of the view.
		walk.enter(
			new THREE.Vector3(0.05, 0, 0.45),
			new THREE.Vector3(-2, 1.4, 0),
			"standing",
			false,
		);
	} else if (next === "sit") {
		const chair = walkingAs === "you" ? yourChair : partnersChair;
		const seat = chair.localToWorld(new THREE.Vector3(-0.05, 0, 0));
		walk.enter(
			seat,
			season === "summer" ? across : stoveFront,
			"sitting",
			true,
		);
	} else if (next === "lie") {
		// On your back on your cot, head on the pillow corner, so you look
		// out past your sleeping bag's hood.
		const head = pillow(walkingAs === "you" ? 0 : 1);
		// Look across at the dog and the other one of you in their chair.
		const look = theHusky.position.clone().lerp(other.position, 0.5).setY(0.4);
		walk.enter(head, look, "lying", true);
	} else {
		if (walk.active) walk.exit();
		lastHud = "";
		listeners.hud(null);
	}
	if (next === "plan") {
		plan.zoom = 1;
		planControls.target.set(0, 0, 0);
		plan.position.set(0, 20, 0);
	}
	if (next === "outside") {
		camera.position.set(7, 3.2, 6);
		orbit.target.set(0, 0.9, 0);
	}
}

// ---------------------------------------------------------------- drag

// In the outside view and the plan, drag any item across the floor. Q and E
// turn the selected item by 15°.
const raycaster = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointer = new THREE.Vector2();
const grabOffset = new THREE.Vector3();
// The fabric is on its own layer; picking tests it too, so it hides what
// is behind it.
raycaster.layers.enable(FABRIC_LAYER);
let selected: Item | null = null;
// The pointer (mouse button or finger) dragging the selected item.
let dragPointer: number | null = null;
const outline = new THREE.BoxHelper(new THREE.Object3D(), "#f2c14e");
outline.visible = false;
scene.add(outline);

function activeCamera(): THREE.Camera {
	return view === "plan" ? plan : camera;
}

// Aims the raycaster at the pointer and returns the floor point under it.
function floorPoint(e: PointerEvent): THREE.Vector3 | null {
	const rect = canvas.getBoundingClientRect();
	pointer.set(
		((e.clientX - rect.left) / rect.width) * 2 - 1,
		-((e.clientY - rect.top) / rect.height) * 2 + 1,
	);
	raycaster.setFromCamera(pointer, activeCamera());
	return raycaster.ray.intersectPlane(floor, new THREE.Vector3());
}

function select(it: Item | null) {
	selected = it;
	outline.visible = it !== null;
	if (it) outline.setFromObject(it);
	showInfo();
}

// After an item moved or turned.
function moved(it: Item) {
	if (it === bigTable) hangLantern();
	outline.setFromObject(it);
	redrawShadows();
	showInfo();
}

// Only the left button or a first finger picks: the other buttons pan,
// and a second finger pinches to zoom.
canvas.addEventListener("pointerdown", (e) => {
	if (firstPerson() || !e.isPrimary || e.button !== 0) return;
	const at = floorPoint(e);
	const shown: THREE.Object3D[] = items.filter((it) => it.visible);
	// Opaque fabric hides the gear inside, except through an open door.
	if (!seeThrough && view !== "plan") shown.push(tent.fabric);
	const hit = raycaster
		.intersectObjects(shown, true)
		.find((h) => h.object !== tent.fabric || !inOpenDoor(h.point));
	select(hit && hit.object !== tent.fabric ? owner(hit.object) : null);
	if (selected && at) {
		grabOffset.copy(selected.position).sub(at);
		dragPointer = e.pointerId;
		orbit.enabled = false;
		planControls.enabled = false;
		canvas.setPointerCapture(e.pointerId);
	}
});

canvas.addEventListener("pointermove", (e) => {
	if (e.pointerId !== dragPointer || !selected) return;
	const at = floorPoint(e);
	if (!at) return;
	selected.position.set(at.x + grabOffset.x, 0, at.z + grabOffset.z);
	moved(selected);
});

// Cancelled too, as when iOS takes over the touch for a swipe.
function drop(e: PointerEvent) {
	if (e.pointerId !== dragPointer) return;
	dragPointer = null;
	orbit.enabled = view === "outside";
	planControls.enabled = view === "plan";
}
canvas.addEventListener("pointerup", drop);
canvas.addEventListener("pointercancel", drop);

// Turn the selected item, in steps of 15°: Q and E on a keyboard, buttons
// in the panel on a touch screen.
function turnSelected(direction: 1 | -1) {
	if (!selected || firstPerson()) return;
	selected.rotation.y += direction * THREE.MathUtils.degToRad(15);
	moved(selected);
}

window.addEventListener("keydown", (e) => {
	if (!selected || firstPerson()) return;
	if (e.code === "KeyQ") turnSelected(1);
	else if (e.code === "KeyE") turnSelected(-1);
	else if (e.code === "Escape") select(null);
});

// The item a clicked mesh belongs to.
function owner(object: THREE.Object3D): Item {
	let o = object;
	while (!items.includes(o as Item) && o.parent) o = o.parent;
	return o as Item;
}

// What the panel shows: the selected item, if any.
export type Info = { name: string; size: string; fabricAbove: string } | null;

// What the walk view shows: how much room there is above your head.
export type Hud = {
	pose: string;
	eye: number;
	inside: boolean;
	// Standing or sitting: from the top of your head to the
	// fabric. Lying: from your face. Negative when it presses in.
	clearance: number;
	looking: boolean;
	// Sitting or lying: you can look round but not walk.
	seated: boolean;
};

export const listeners = {
	info: (_: Info) => {},
	hud: (_: Hud | null) => {},
};

const centimetre = (m: number) => Math.round(m * 100) / 100;

// The panel only re-renders when a rounded value changes, not on every
// pointer move of a drag.
let lastInfo = "";
function showInfo() {
	const p = selected?.position;
	const above = p ? heightAt(p.x, p.z) : 0;
	const info: Info =
		selected && p
			? {
					name: selected.userData.name,
					size: selected.userData.size,
					fabricAbove: above > 0 ? cm(above) : "outside the tent",
				}
			: null;
	const key = JSON.stringify(info);
	if (key === lastInfo) return;
	lastInfo = key;
	listeners.info(info);
}

let lastHud = "";
function showHud() {
	const p = camera.position;
	const fabric = heightAt(p.x, p.z);
	const hud: Hud = {
		pose: walk.pose,
		eye: centimetre(p.y),
		inside: fabric > 0,
		// The top of the head is about 12 cm above the eyes; lying on your
		// back, the tip of your nose about 3 cm.
		clearance: centimetre(fabric - p.y - (walk.pose === "lying" ? 0.03 : 0.12)),
		looking: walk.isLocked(),
		seated: view !== "walk",
	};
	const key = JSON.stringify(hud);
	if (key === lastHud) return;
	lastHud = key;
	listeners.hud(hud);
}

// ---------------------------------------------------------------- controls

// See-through tents: a faint fabric on both the Gamme 8 and the Gamme 6
// that lets you see the layout from outside. Opaque fabric stays out of
// the transparent pass, so it hides everything inside it for free.
function setSeeThrough(on: boolean) {
	seeThrough = on;
	for (const m of [tent.fabric.material, besideTent.fabric.material]) {
		m.transparent = on;
		m.opacity = on ? 0.18 : 1;
		m.depthWrite = !on;
		m.needsUpdate = true;
	}
	grid.visible = on;
}

// High quality: render with 4× multisampling, then add ambient occlusion,
// the soft darkening where things meet: under the cots, in the corners
// where the fabric meets the floor, round feet and legs. Only for the
// perspective views; the floor plan is drawn directly. Built during the
// warm-up after start-up (see warmUp), so switching it on is instant.
let composer: EffectComposer | null = null;
let highQuality = true;

// High quality also lets the brightest things glow softly into what is
// around them: the flames, the lantern, sparks, the fabric lit from inside.
// Only at night, when they are the brightest things in view; by day and
// in the evening the sky, the low sun and snow would glow instead.
const BLOOM: Record<TimeOfDay, number> = { day: 0, evening: 0, night: 0.6 };
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0.5, 1);

function buildComposer(): EffectComposer {
	const c = new EffectComposer(
		renderer,
		new THREE.WebGLRenderTarget(1, 1, {
			type: THREE.HalfFloatType,
			samples: 4,
		}),
	);
	// The composer draws into two buffers in turn. The scene always lands in
	// the same one: the passes after it, GTAO and the output, swap twice a
	// frame. The other only gets full-screen copies, where 4× multisampling
	// smooths nothing and costs a full resolve per copy.
	c.renderTarget1.samples = 0;
	const ao = new GTAOPass(scene, camera, 1, 1);
	ao.updateGtaoMaterial({
		radius: 0.35,
		distanceExponent: 1.5,
		thickness: 1,
		scale: 1,
	});
	ao.blendIntensity = 0.85;
	// The occlusion is worked out from a picture of the scene's depth and
	// normals. Drawn one-sided, the inside of the tent fabric is missing
	// from it, and the mountains beyond darken the fabric instead.
	ao.normalMaterial.side = THREE.DoubleSide;
	const sizeAo = ao.setSize.bind(ao);
	ao.setSize = (width, height) => sizeAo(width / 2, height / 2);
	// That picture should only hold what is in the depth buffer. Smoke,
	// steam, sparks, snowflakes, the northern lights, the see-through
	// fabric: drawn with that plain material they would be solid surfaces
	// darkening what is behind them. Leave out whatever doesn't write depth.
	const occlude = ao.render.bind(ao);
	const hidden: THREE.Object3D[] = [];
	ao.render = (...args) => {
		scene.traverseVisible((o) => {
			const m = o instanceof THREE.Mesh ? o.material : null;
			if (m && !Array.isArray(m) && !m.depthWrite) hidden.push(o);
		});
		for (const o of hidden) o.visible = false;
		occlude(...args);
		for (const o of hidden) o.visible = true;
		hidden.length = 0;
	};
	c.addPass(new RenderPass(scene, camera));
	c.addPass(ao);
	c.addPass(bloom);
	c.addPass(new OutputPass());
	return c;
}

export const controls = {
	setView,
	turnSelected,
	setStick: walk.setStick,
	setGyro: walk.setGyro,
	setSeason,
	setTime(time: TimeOfDay) {
		lighting.set(time);
		bloom.strength = BLOOM[time];
		bloom.enabled = bloom.strength > 0;
		redrawShadows();
	},
	setSeeThrough,
	setDryingLine(on: boolean) {
		line.visible = on;
		redrawShadows();
	},
	setBeside(on: boolean) {
		beside.visible = on;
		landscape.snow.material.uniforms.beside.value = Number(on);
		redrawShadows();
	},
	setHeadroom(on: boolean) {
		headroom.visible = on;
	},
	setDoors(front: boolean, back: boolean) {
		tent.setDoors(front, back);
		doorsShut = !front && !back;
		redrawShadows();
	},
	setWalkAs(who: Who) {
		walkingAs = who;
		walk.height = PEOPLE[who];
		// Sitting or lying, move to their chair or cot; walking, just change
		// eye height.
		if (view === "sit" || view === "lie") setView(view);
		else showPeople();
	},
	// Swap the insides of each cot with its spare (see raisedCots), so
	// everything holding on to the cots keeps working.
	setLegKit(on: boolean) {
		if (on === onLegKit) return;
		onLegKit = on;
		walk.bedHeight = on ? COT.heightWithLegs : COT.heightLow;
		cots.forEach((shown, i) => {
			const spare = raisedCots[i];
			const parts = [...shown.children];
			shown.clear().add(...spare.children);
			spare.add(...parts);
			[shown.userData, spare.userData] = [spare.userData, shown.userData];
		});
		if (selected) moved(selected);
		else redrawShadows();
	},
	reset() {
		placeDefaults();
		hangLantern();
		select(null);
	},
	refresh: () => {
		lastInfo = "";
		showInfo();
	},
	setHighQuality(on: boolean) {
		highQuality = on;
		if (on && !composer) {
			composer = buildComposer();
			resize();
		}
		// Only the light out of the door glass casts shadows: every lit pixel
		// samples each shadow map, so one is a third of the cost of three.
		// The door glass faces the chairs, where its shadows show most.
		theStove.fires[0].castShadow = on;
		redrawShadows();
	},
};

// ---------------------------------------------------------------- loop

function resize() {
	const w = canvas.clientWidth;
	const h = canvas.clientHeight;
	const aspect = w / h;
	renderer.setSize(w, h, false);
	camera.aspect = aspect;
	// On an upright phone 70° up and down leaves only a narrow slice
	// sideways, as if zoomed in: widen it to show at least 65° across, but
	// no more than 95° up and down, or the edges stretch and you see the
	// roof and your feet at once.
	const across = THREE.MathUtils.degToRad(65);
	const fitAcross = THREE.MathUtils.radToDeg(
		2 * Math.atan(Math.tan(across / 2) / aspect),
	);
	camera.fov = THREE.MathUtils.clamp(fitAcross, FOV, 95);
	camera.updateProjectionMatrix();
	// Plan shows 5.4 m across the short side of the screen.
	const half = 2.7;
	plan.left = -half * Math.max(aspect, 1);
	plan.right = half * Math.max(aspect, 1);
	plan.top = half / Math.min(aspect, 1);
	plan.bottom = -half / Math.min(aspect, 1);
	plan.updateProjectionMatrix();
	// High quality renders as sharp as the normal view, up to 1.5 pixels
	// per point. The ambient occlusion, the costly part, is worked out at
	// half that (see buildComposer); it is soft anyway.
	composer?.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.5));
	composer?.setSize(w, h);
}
// Watch the canvas rather than the window: turning an iPhone fires the
// window's resize before the canvas has its new size, leaving the view
// squashed to the old shape.
new ResizeObserver(resize).observe(canvas);

// Inside with both doors shut and the fabric opaque, nothing outside can be
// seen: skip drawing the landscape altogether.
let seeThrough = false;
let doorsShut = false;
let sealedIn = false;
function hideOutsideWhenSealedIn() {
	const p = camera.position;
	const sealed =
		firstPerson() && doorsShut && !seeThrough && heightAt(p.x, p.z) > 0;
	if (sealed === sealedIn) return;
	sealedIn = sealed;
	landscape.group.visible = !sealed;
	// Keep the shadow map whole for when you step back out.
	if (!sealed) redrawShadows();
}

// Tell a tent's fabric where its lights inside are and how bright they are
// now, so it glows with them from outside (see lampUniforms in tent.ts).
function shineThroughFabric(t: Tent, s: Stove, lamp: THREE.PointLight) {
	const fire = s.visible
		? s.fires.reduce((sum, light) => sum + light.intensity, 0)
		: 0;
	const { firePosition, fireLight, lanternPosition, lanternLight } = t.lamps;
	t.group.worldToLocal(s.localToWorld(firePosition.value.copy(s.fireCentre)));
	fireLight.value.copy(s.fires[0].color).multiplyScalar(fire);
	t.group.worldToLocal(lamp.getWorldPosition(lanternPosition.value));
	lanternLight.value.copy(lamp.color).multiplyScalar(lamp.intensity);
}

// The Gamme 6, while it is pitched: its gear follows the Gamme 8's, and its
// stove and lantern burn as theirs do. Its fire runs on a clock of its own,
// a little faster and well ahead, so the two fires flicker out of step.
function keepBesideInStep(seconds: number) {
	followGear();
	besideStove.fireLevel = theStove.fireLevel;
	besideStove.smoke.material.uniforms.colour.value.copy(
		theStove.smoke.material.uniforms.colour.value,
	);
	besideStove.sparks.visible = theStove.sparks.visible;
	besideStove.burn(seconds * 1.13 + 17);
	besideLantern.light.intensity = hanging.light.intensity;
	shineThroughFabric(besideTent, besideStove, besideLantern.light);
}

const clock = new THREE.Clock();
function frame() {
	const dt = Math.min(clock.getDelta(), 0.1);
	theStove.burn(clock.elapsedTime);
	landscape.snow.material.uniforms.time.value = clock.elapsedTime;
	northernLights.material.uniforms.time.value = clock.elapsedTime;
	shineThroughFabric(tent, theStove, hanging.light);
	if (beside.visible) keepBesideInStep(clock.elapsedTime);
	if (view === "outside") orbit.update();
	if (view === "plan") planControls.update();
	walk.update(dt);
	if (firstPerson()) showHud();
	hideOutsideWhenSealedIn();
	if (composer && highQuality && view !== "plan") composer.render(dt);
	else renderer.render(scene, activeCamera());
	requestAnimationFrame(frame);
}

// Compile the shaders for the other modes right after start-up, while
// nothing changes on screen, so switching to summer or to high quality later
// doesn't freeze the view for a moment while the GPU compiles. Summer has
// different lights (no stove), high quality adds the firelight's shadow and
// the ambient occlusion passes, rendered once off screen.
function warmUp() {
	showFor(stoveUp(season) ? "summer" : "fall");
	renderer.compile(scene, camera);
	showFor(season);
	// Work out every season's ground colours now, not on the first switch.
	for (const s of SEASONS) landscape.prepare(s);
	const fire = theStove.fires[0];
	fire.castShadow = true;
	// And what only shows in winter or at night: snow, the northern lights
	// (see lighting.ts) and the night glow.
	const snow = landscape.snow;
	const glowing = bloom.enabled;
	const shimmering = northernLights.visible;
	snow.visible = northernLights.visible = bloom.enabled = true;
	// And the Gamme 6, whose stove's lights add to the count.
	const pitched = beside.visible;
	beside.visible = true;
	renderer.compile(scene, camera);
	if (!composer) {
		composer = buildComposer();
		resize();
	}
	// One off-screen frame with the firelight shadow drawn, too.
	redrawShadows();
	composer.renderToScreen = false;
	composer.render(0);
	composer.renderToScreen = true;
	snow.visible = season === "winter";
	northernLights.visible = shimmering;
	beside.visible = pitched;
	bloom.enabled = glowing;
	fire.castShadow = highQuality;
	redrawShadows();
	// Everything is ready: fade out the loading screen in tent.html.
	const loading = document.getElementById("loading");
	if (loading) {
		loading.style.opacity = "0";
		loading.addEventListener("transitionend", () => loading.remove());
	}
}

resize();
lighting.set("day");
setSeason("fall");
// Start in your chair by the stove.
setView("sit");
frame();
requestAnimationFrame(() => setTimeout(warmUp));
