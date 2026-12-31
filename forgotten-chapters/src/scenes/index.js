import * as harbour from './harbour.js';
import * as gun from './gun.js';
import * as school from './school.js';
import * as globe from './globe.js';
import * as throne from './throne.js';
import * as gate from './gate.js';
import * as letter from './letter.js';
import * as street from './street.js';
import * as book from './book.js';
/** Register new scene modules here; each exports build(renderer, options) -> {scene, camera, look, sunDir, update(t, dur, params)} */
export const SCENES = { harbour, gun, school, globe, throne, gate, letter, street, book };
