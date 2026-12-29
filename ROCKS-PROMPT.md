# Rocks by DotMoon: full handoff

Hey. This is a project I started in chat and I'm moving it here. The code is attached (unzip it, that folder is the project). Read this whole thing before touching anything. It covers what Rocks is, how it looks, how it moves, how the code works, and everything I already said no to, so we don't repeat it. Use it for design work as much as for code.

## 1. How to work with me

- Talk casual. Short messages. I'm on my phone a lot.
- I know C and I'm strong at Rust. Use the real technical names, don't explain basics.
- Show me things early. Every time something is visible, show it, don't wait until everything is done.
- When I say something looks bad, I mean the shape or the motion, not "try another color". Fix the cause.
- Look at your own work before showing me: render it, open the picture, check nothing is cut off. If you'd be embarrassed by it, redo it first.
- Small request = small change. Don't restyle what I didn't mention.
- Don't tell me something exists or was checked unless you really checked.
- Keep project facts in `CLAUDE.md`. Don't keep saving things to memory while we work.

## 2. What Rocks is

An agent platform by **DotMoon**, my company. We make free, open source software. You make little AI agents, each one is a **Rock**, and they do stuff for you.

- Planned as a Windows app with many agents, and each agent has its own Linux computer in the cloud.
- Inspired by Grok Bot and OpenAI Dots: friendly round characters, very minimal, great animation.
- DotMoon's rule: **design and animation are our signature.** Every app gets a logo, a name, a site, and a launch video (the video comes after the app is done).
- DotMoon's other apps are written in Rust. This prototype is plain HTML/JS.
- So far only the character and the "Make a Rock" flow exist. No agent backend, no accounts, no real app yet.

## 3. Name and words

- The product is **Rocks**. One agent is a **Rock**. Capital R always: "Make a Rock", never "Make a rock".
- In public it's **Rocks by DotMoon**, because "Rocks" alone is impossible to Google.
- Why it works: he's a round guy with two eyes and no mouth, basically a pet rock. And DotMoon + Rocks = moon rocks.
- Lines that work: "Meet Rocks." / "Make a Rock" / "Create a new Rock." / "@rock fix the build." / "Your Rock is on it."
- The @mention has to stay clean and short.
- Voice: short, confident, a bit funny. No corporate talk, no "unlock your productivity", no sparkle emoji.
- Close names found on the web (29 Dec 2026): Rock (rock.so, a team workspace that connects to AI assistants), Rock RMS (church software with an AI Agent), Rocker (AI work assistant), AI Rocks (small App Store app in Portuguese). No agent platform called Rocks turned up.
- Domains that showed as free that day: meetrocks.com, meetrocks.app, meetrocks.ai, rocks.bot, dot.rocks, dotmoon.rocks. Prices not checked.
- Trademarks NOT checked yet. INPI (Brazil) and USPTO (US) before launch.

## 4. The character: rules that don't bend

1. One flat ball. Default white `#f4f4f4`.
2. Two **big, thick, round** eyes `#1d1d1d`. On a dark body they turn `#f4f4f4`.
3. **No mouth. Ever.** Feelings come from eyes, head tilt and timing.
4. **No sharp lines.** Everything curved, round caps, soft corners.
5. **Flat color.** No gradients, no shadows, no lighting, no outlines, no glow.
6. **No squash and stretch, no jumping.** Smooth and calm, always.
7. Nothing orbits or flies around him.
8. He has a real head: eyes sit on a hidden sphere, so when he turns they slide, get narrow at the edge, and go round the back.
9. Nothing he wears may be cut off or fall apart at any angle.
10. He's our own character. Same *genre* as Grok Bot's circle, but never a copy of their character, art or brand.

## 5. Design system

**Feel:** one character on an empty page. Lots of space. The UI is quiet and he is the only loud thing.

| Token | Value | Use |
|---|---|---|
| bg | `#3b3b3b` | page |
| ink | `#f4f4f4` | main text, white buttons, him |
| muted | `#c9c9c9` | normal button text |
| selected | `#565656` | background of the selected button |
| pill | `#272727` | name box |
| pill line | `#525252`, focused `#9a9a9a` | name box border |
| placeholder | `#a6a6a6` | empty name box |
| eye | `#1d1d1d` | eyes |

**Swatches:** White `#f4f4f4`, Red `#ff5f57`, Orange `#ff9a3c`, Yellow `#ffd23c`, Green `#5fd068`, Teal `#2fc4b2`, Blue `#3d5bff`, Purple `#7b61ff`, Pink `#ff7eb6`, Brown `#9a6236`, Black `#262626`, plus "any color".

**Default gear colors:** glasses `#3d5bff` with `#8fd3ff` lenses; hat `#ff6b4a` with `#fff0dc` band; laptop `#8c94a6`, logo `#f4f4f4`; brush paint `#ff4f8b`, handle `#f0b45c`, bristles `#5a3d2e`, metal `#c9d0da`.

**Type:** Inter, weight 500 only. 16px buttons, 18px in the name box, 14px under thumbnails. No headings on the page.

**Shape:** everything tappable is a pill or a circle. Pill radius 99px, thumbnail tiles 20px. Touch targets at least 44px. Swatch dot 28px inside a 44px button; selected = 3px white ring.

**Buttons:** normal = just text. Selected = `#565656` pill. The one main action on a screen = white pill with dark text. Never two white pills together.

**Layout:** he's centered on top, controls centered below, max width 600px. Phone first (390px wide), no sideways scroll. He steps back (gets smaller) when he has something beside him.

**Never:** cards with borders, drop shadows, gradients, glass, badges, icons for decoration, explanation text under controls.

**Respect** `prefers-reduced-motion`: no spinning and gliding, he just changes.

## 6. Motion

Everything uses a critically damped spring: fast start, long soft landing, no bounce. In the reference I studied, most moves take about 0.35 to 0.6 s. You can interrupt any animation at any moment and it blends, because the leftover offset and speed fade out.

| Name (code) | Length | What happens |
|---|---|---|
| Idle (`idle`) | 11 s loop | uneven, curious glances over a slow float, natural blinks |
| Thinking (`think`) | until stopped | looks up, winds back, hangs in slow motion, then ONE fast whoosh spin that throws him into three dots |
| Spin (`spin`) | 2.3 s | one full turn, the face really goes round the back |
| Nodding (`nod`) | 3.3 s | chin a bit up, happy `◠ ◠` eyes the whole time, three slow warm nods, like he means it |
| Declined (`no`) | 2.3 s | eyes shut, small cute head shake that fades out, both eyes open together (no wink at the end) |
| Done (`done`) | 3 s | long satisfied blink that opens into a smile, slow tilt |

Accessories pop on with a small overshoot. That's the only bounce allowed.

**Suggested mapping to agent states (not decided, ask me):** waiting = Idle, working = Thinking, understood = Nodding, can't or won't = Declined, finished = Done, changing identity = Spin.

## 7. What he can wear

Only four things. I had around twenty and killed them on purpose, so don't bring them back unless I ask.

- **Glasses:** the best one. Round, Square, Cat eye, Heart. Options: Shades (dark lenses) and Shine (the little `//` glare). Colors: Frame, Arms, Lenses.
- **Hat:** bucket hat, worn slightly crooked, follows his head and tilts into every look. Colors: Hat, Band.
- **Laptop:** on his right, facing him, so we see the back of the lid. It follows him. Logos: Wink (his own face), Moon, Terminal, Star, none. Colors: Laptop, Logo.
- **Paintbrush:** fat cartoon brush. He *holds it by the handle*, and the handle touches him, never the bristles. Colors: Paint, Handle, Bristles.

Every part is recolorable. People love to customize.

No real company logos on the laptop (Apple, Windows, Linux and so on). Those belong to other people. Ours only.

## 8. The "Make a Rock" flow

1. White button **Make a Rock** on the main page.
2. The controls go away. He glides to the center. Below him: 12 color dots, then the dark name pill with "Name your Rock" and a round white check button.
3. You type. He looks down at the pill while you type.
4. When you pause (480 ms) he spins, and his look changes while his back is turned. Then he reacts in character.
5. You can change his color any time. **Your color always beats the one from the name.** Tap the same dot again to go back to automatic.
6. If something he wears would blend into his body color, it switches to a color that shows.
7. The check keeps him and goes back to the main page, where every part can be edited. The back arrow throws him away and brings back what you had.

**The name reader** (`names.js`) knows about 1,900 words in English and Portuguese, in themes (artist, coder, chef, night, space, detective, grumpy...). It handles joined words (`Moonwalker`), endings (`Gatinho`), typos (`Cofee`), numbers as letters (`H4ck3r`), colors in the name (`Ruby` is red), size (`Tiny`, `Giant`), and "no" (`No Hat Bob`). Common first names count as names, not typos. If it knows nothing, it goes by sound: soft names get round things, sharp names get angular ones. The same name always gives the same Rock.

Theme line format in `names.js`: `key: ['what he wears', { extras he might get }, 'reaction', 'word word word']`, and gear is written like `glasses:round:black:shades` or `hat:navy:gold` or `laptop:grey:term`.

## 9. The code

No framework, no build step. Open `index.html`.

```
index.html         page, styles, engine (<script id="engine">) and page logic
names.js           NAMES.read('Moon Painter') -> { gear, colour, act, size, why }
models.js          the 3D meshes, GENERATED, don't edit by hand (about 2.2 MB)
tools/models.py    builds models.js with Blender's Python (pip install bpy numpy)
tools/names.js     node tools/names.js "Some Name, Other Name"
tools/check.py     opens the page, clicks through it, saves pictures to tools/out/
CLAUDE.md          the short version of the rules
```

**Engine, in order:** math helpers → `REST` (the neutral pose) → `ANIMS` (each has `pose(t)`) → `sample(name, t)` → `outlines(p)` (one ball melting into three) → `eye()` → `GEAR`, `LOGOS`, `SHAPES`, `PARTS`, `MESH` → `Stage3D` (WebGL for accessories) → `draw(ctx, pose, colors, gear, view)` → `class Actor` (plays, blends and interrupts).

**How it draws:** body and eyes are canvas 2D. Accessories are real 3D models in a hidden WebGL canvas, one flat color per part, no lighting, then copied on top. The ball is drawn into the depth buffer only, so anything behind him is really hidden.

**Coordinates:** ball radius is 1. x right, y up in the models, z towards you. `yaw`, `pitch`, `roll` are his head. `split` is the melt into dots (0 to 1).

**Where to change things:** how something is held or follows him = `pose` inside `Stage3D`. Default colors = `PARTS`. How he moves = `ANIMS`. Mesh shapes = `tools/models.py`, then run it again. Saved in the browser: `gear` and `thing` in localStorage (keep reads and writes in try/catch).

## 10. Traps we already fell into

- Eyes looked like hearts mid-blink. Lids have to stay true curved arcs all the way.
- The melt into dots got lumpy. Offsets must scale in with the split.
- Heavy hats need their underside extended inward, or slivers show when he looks up.
- The brush once painted his cheek. The handle touches him, not the bristles.
- With laptop and brush on, content reaches about -1.72 to 1.67 radii wide. He must be scaled so it fits, that's what `room` does (3.8 with side items, 2.9 without).
- Drawing accessories in 2D looked horrendous. Always model them, then flatten the color.
- `tools/models.py` gives slightly different triangles each run. That's normal. Compare pictures, not files.
- Run `tools/check.py` after any change to drawing or layout, and actually open the pictures.

## 11. Already rejected

- **Looks:** colored first version with a blue dot flying around, black background, squash and jump, mouths, winking at the end of Declined, small eyes, 2D accessories, realistic shading.
- **Accessories:** ushanka (twice, the shape was bad), frog hat, donut, salmon, banana, cat ears, octopus, pigeon, traffic cone and the rest.
- **A pill-shaped body:** no. The pill is the *name box*.
- **Names:** Things (taken by a big to-do app), Soul (taken), Spoon (taken), Spork, Puck, Gords, Guy, Him, Etc, Treco, Alts, Odds, Extras, Rascal, Bullseye, Moons. The name is Rocks. Done.

## 12. Ready for design

When I ask for a design, use sections 4, 5 and 6 as the spec. Things we'll probably need, none of them designed yet:

- **Logo:** one simple odd idea with personality. Not something that looks built from geometric guide lines. It has to work next to DotMoon's other app logos while having its own style.
- **Site:** first screen is basically him and "Meet Rocks." Nothing else fighting for attention.
- **App home:** all your Rocks together, each one showing its state by how it moves, not with status badges.
- **Make a Rock:** the flow above, inside the app.
- **Chat:** with @mentions, where the Rock you mention reacts.
- **A Rock's computer:** watching one work on its own machine.
- **Empty, loading, error and offline states:** he acts them out.
- **Launch video:** last, after the app is done.

For any new screen: give me 2 or 3 directions that are really different, not the same layout in three colors. Use real words, not lorem ipsum. Show phone and desktop sizes. Tell me which one you'd pick and why.

## 13. Not decided yet, ask me before assuming

- What the Windows app is built with (Rust for sure, but which UI layer)
- Which AI models run the Rocks, and who pays for them
- What the cloud Linux computers run on
- Whether Rocks can talk to each other
- What a Rock can do without asking first

## 14. Start here

1. Unzip, look at every file, open `index.html`.
2. Run `tools/check.py`, open the pictures in `tools/out/`.
3. Tell me in a few lines what you understood and anything that looks broken.
4. Then ask me what we're doing first. Don't start building before that.
