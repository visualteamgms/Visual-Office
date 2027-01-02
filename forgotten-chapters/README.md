# Forgotten Chapters: short-form history video generator

One config file in, one finished 1080 x 1920 short out: narration, measured word timings, 3D scenes, captions, sound, score, MP4, SRT and a QC report.

```bash
./setup.sh                              # once: Node + Python packages, free voice and speech models (~500 MB)
npm run make -- anglo-zanzibar-war      # everything
npm run new  -- my-topic "My Title"     # start a new video from the template
```

Results land in `output/<slug>/`. Only shots whose settings or code changed are re-rendered, so edits are quick.

| Command | Use |
|---|---|
| `npm run make -- <slug>` | full video plus QC |
| `npm run make -- <slug> --audio-only` | voice, sound and SRT only: do this first to settle the script |
| `npm run make -- <slug> --stills 1.5,20,44` | look at single frames (seconds) before a full render |
| `npm run thumb -- <slug>` | cover image |

`WORKERS=n` sets the number of parallel browsers. `GL=angle` uses a real GPU, which is far faster than the software rendering default.

## Styles

| Style | Start a project with | Feel |
|---|---|---|
| Classroom (default) | `npm run new -- my-topic "My Title"` | quick, punchy, big captions |
| **Forgotten Chapters – Soothing History** | `npm run new -- my-topic "My Title" soothing-history` | slow warm narrator, piano and strings, gentle captions, navy, gold, crimson and parchment |

A style lives in `templates/<name>.json`. A project that says `"template": "soothing-history"` inherits its voice, pace check (125-140 wpm), captions, score, mix and branding, so episodes match; anything written in the project's own config overrides it. The template itself is clean: strong language belongs to the scripts of the Great Emu War and Bermuda Triangle episodes.

The soothing score is composed by `pipeline/soothing.py` from moods placed on story beats: `"music": {"sections": [[0, "mystery"], ["reveal", "still"], ["battle", "motion"], ["end-8", "finale"]]}`. Moods: `mystery still warm curious motion wistful finale`. It is played by FluidSynth (`sudo apt-get install fluidsynth fluid-soundfont-gm`).

For a tense, driving score instead, use `"music": {"style": "epic", "bpm": 128, "sections": [[0, "ignite"], ["boom", "blast"], ...]}` (`pipeline/epic.py`): string pulse, war drums, low brass and choir, one steady tempo that loops. Moods: `ignite blast march choice assault hide run doom question`. Louder music needs a deeper dip under the voice, e.g. `"mix": {"music": 0.42, "duckMusic": 0.72}`.

## Making a new video

Everything is in `projects/<slug>/config.json`:

- **narration**: one entry per line. `text` is shown, `say` is spoken (spell numbers out here), plus `pause`, `speed`, `gain`, `emphasis` (yellow words). If a displayed word is spoken as several, such as `1914` -> "nineteen fourteen", add `"spokenCounts": {"1914": 2}`.
- **natural voice**: `"voice": {"engine": "pocket", "reference": "assets/voices/vctk_p254.wav", "takes": 7, ...}` records several takes of each line with Pocket TTS and keeps the one that speech recognition hears best and that moves most naturally. See `projects/bermuda-triangle/config.json`. Clone only voices you have permission to use.
- **recorded voice** (Episodes 5, 6, 7 and 8): `"voice": {"engine": "recorded", "file": "assets/voices/<take>.mp3", "tone": "human"}` uses one finished performance of the whole script. Nothing is cut or moved; speech recognition only measures when each word is said, so pauses stay exactly as performed. Optional `"gaps": {"line": seconds}` adds quiet after a line (Episode 8); the speech itself is never touched. Mark words spoken as several (such as `1659,`) with `say` and `spokenCounts`.
- **shots**: `scene`, when it starts (`at`), `build` options, `transition` (`cut fade smoke whip zoom flash`), `sfx`.
- **cards**: on-screen titles (`title place slam dial`, and the calmer `stat` and `brand`).
- **voice, subtitles, branding, duration, music, mix, export**.

Times are anchored to speech, so nothing needs retiming when the script changes: `"refused"` is the start of that line, `"bombard:3"` its 4th word, `"over:end+0.2"` just after it ends, `"end-0.6"` relative to the end. Inside a shot, `"@bombard:3"` means the same moment measured from that shot's start.

### Scene library (`src/scenes`)

| Scene | Views | Reusable options |
|---|---|---|
| `gun` | naval gun on deck | `fireAt`, `sky` |
| `school` | `clock`, `desk` | clock `from`/`hours`, blackboard `lines` |
| `globe` | spin and dive | `lat`, `lon`, `label`, map `labels` |
| `harbour` | `aerial fleet broadside strike after` | `sky`, `volleys`, `hits`, `damaged` |
| `throne` | `empty claim ruin` | |
| `gate` | `closing shut` | `shutAt`, `slamAt` |
| `letter` | `deliver read watch` | letter `lines`, watch `from`/`to` |
| `street` | figures fleeing | `speed` |
| `dawn` | `far near`: emu in sunrise wheat | |
| `portrait` | `act`: `reveal eat final`: emu close-up | `blink`, `tilt`, `sky` |
| `map` | antique map of Australia, farm grows from the paper | |
| `herd` | `wide crops farmer` | `hat` |
| `arrive` | `truck men guns ammo hat pack go` | `retreat` |
| `scatter` | `line over` | `fire` |
| `chase` | `pursuit gunner race` | |
| `hill` | emu at sunset | |
| `air` | `act`: `descend formation turn vanish empty mariner cloudglow light storm modern memory sunrise`: everything above the open ocean | `gone`, `dark`, `loop` |
| `earth` | `act`: `triangle hurricane stream traffic madagascar samoa`: globe, western Atlantic map, zooms to Madagascar and Samoa | `draw`, `labels`, `fade` |
| `deep` | `act`: `wreck portal city`: underwater | |
| `football` | `act`: `hook stare walk over why ref huddle kickoff turn net front board watch final letter four`: own-goal match, scoreboard, disciplinary letter, silhouettes. `hook` with `params.loop` plays up to its own first frame for a seamless replay | `params`: `hit` (score change or stamp), `from`/`to`/`steps` (score climb), `side`, `out` |
| `isle` | `act: now` with `params.view`: `hook back why wtf between share ring lower empty thumb`, or `act: 1659`: miniature river island, towns, flag that changes country, flip calendar, 12-month ring, seasons, dog, duck. `hook` with `params.loop` plays up to its own first frame |
| `europe` | raised Natural Earth map, flies from western Europe to the Bidasoa; `params.pin` sets when the marker lands |
| `treaty` | `params.view`: `sign kick seal`: negotiation pavilion with invented 1659 diplomats, parchment, quill, wax seal |
| `square` | `params.view`: `hook rise dog groups feet odd meet glance thumb`: cobbled German square in two halves that slide apart, big football boots, miniature town in the gap, townspeople with blue or red shoes, stretching dachshund. `hook` with `loopIn` plays up to its own first frame |
| `aurach` | `act: town` (`lights ask`): river town from the air, roofs and lamps turn blue and red; `act: fab` (`adi rudi same`): two shoe factories, old boot becomes a modern shoe, chimneys outgrow each other |
| `workshop` | `params.view`: `wide cut plates shelf nudge tear apart`: 1920s shoe workshop, leather cutting, sewing machines, partnership paper, room that splits in two |
| `bedroom` | `params.view`: `clock wake check pages ping phone grin loop thumb`: bedside split-flap calendar clock, sleeper, calendar pages that crumple, payday, night loop back to the first frame |
| `apia` | `act: day` (`island hammocks`) or `act: night` (`midnight hop flaps shrug`): toy Samoan island, clock tower crowd, an island that jumps out of the sea, date board, fireworks |
| `offices` | `act: rooms` (`both ignored`): Friday office above, empty Saturday office and beach below; `act: week`: two working weeks that slide into line |
| `pacific` | `params.view`: `ships line wide`: South Pacific relief map, trade ships, International Date Line moving round Samoa, calendars by country |
| `domus` | `build.door` false: upstairs, `params.view`: `hook boom shut sip ceiling loop thumb`: first-person room with shutters, lamp, wine cup and Vesuvius outside. `build.door` true: `choose end`: front room and street door |
| `via` | `build.m`: `day` (`crowd thief`), `ash` (`rain catch pillows`), `flee`, `dawn` (`engulf`): Pompeian street. `rev` and `rate` play a shot backwards |
| `cutaway` | `params.fall`: house sliced open, pumice piling up until half the roof gives way |
| `vesuvio` | `params.view`: `night flow`: Vesuvius over the rooftops, eruption column collapse, ground-hugging current |
| `airfield` | `act`: `line takeoff`: 1945 Florida airfield | |
| `cockpit` | `act`: `panel pilot`: inside an Avenger | |
| `radio` | 1945 radio room, signal needle sinks | `lost` |
| `book` | pop-up book sign-off | `left`, `right`, `sub`; `diorama: false` plus `plate: ["left", "right"]` replaces the harbour model with printed plates |

**What is and is not automatic.** Voice, timing, captions, sound, music, titles, render and QC work for any topic. The pictures come from this library: globe, clock, letter, watch, school and book fit any story, while the harbour, palace and costumes are 19th-century coastal. The outback set (`dawn` to `hill`) covers rural Australia around 1932. A story set elsewhere needs new scene modules: add a file exporting `build(renderer, options)`, register it in `src/scenes/index.js`, and reuse the figures, ships, materials, water, smoke and debris in `src/engine`. Research and script writing are not automated: check facts before you render.

## Licences

- **Remotion** is free for individuals and companies of up to three people. Larger companies need a paid company licence: https://remotion.dev/license
- FluidR3 soundfont (piano, strings, celesta): MIT.
- Pocket TTS (Kyutai) weights and the VCTK reference recording: CC BY 4.0, so credit both when publishing (wording in `projects/bermuda-triangle/PUBLISH.md`).
- `assets/voices/pheasant-island_clyde.mp3`, `assets/voices/adidas-puma_clyde.mp3` and `assets/voices/samoa-friday_clyde.mp3` were made with ElevenLabs (voice Clyde, model eleven_v4) on a free plan. Check the current ElevenLabs terms before using it commercially or monetising the video: free-plan audio normally needs attribution and is for non-commercial use.
- Kokoro voice model: Apache 2.0. Three.js and React: MIT. Fonts (Nunito, Alfa Slab One, Old Standard TT, IM Fell English): SIL Open Font Licence. Map outlines: Natural Earth, public domain.
- Adidas and Puma names appear in Episode 6 in plain lettering only. No official logos are used and the film is not affiliated with either company.
- `subtitles.colors` in a project config gives chosen words their own caption colour, e.g. `{"puma": "#ff5b4d"}`.
- All 3D models, textures, sound effects and music are generated by the code here.
