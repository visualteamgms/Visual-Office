import * as harbour from './harbour.js';
import * as gun from './gun.js';
import * as school from './school.js';
import * as globe from './globe.js';
import * as throne from './throne.js';
import * as gate from './gate.js';
import * as letter from './letter.js';
import * as street from './street.js';
import * as book from './book.js';
import * as dawn from './dawn.js';
import * as portrait from './portrait.js';
import * as map from './map.js';
import * as herd from './herd.js';
import * as arrive from './arrive.js';
import * as scatter from './scatter.js';
import * as chase from './chase.js';
import * as hill from './hill.js';
/** Register new scene modules here; each exports build(renderer, options) -> {scene, camera, look, sunDir, update(t, dur, params)} */
export const SCENES = { harbour, gun, school, globe, throne, gate, letter, street, book, dawn, portrait, map, herd, arrive, scatter, chase, hill };
