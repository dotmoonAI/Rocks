// Writes the drawings of the home screen widgets: his ball, his eyes and how they move. A widget can't run our engine,
// so his eyes are worked out here with the same math and saved as an Android animation. Run: node tools/widgets.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const res = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/gen/android/app/src/main/res'), save = (n, t) => { fs.mkdirSync(path.dirname(path.join(res, n)), { recursive: true }); fs.writeFileSync(path.join(res, n), '<?xml version="1.0" encoding="utf-8"?>\n<!-- Made by tools/widgets.mjs -->\n' + t); };
const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"', BOX = 320, MID = 160, R = 100, EYE = 23.5, f = v => String(+v.toFixed(2));   // the box leaves room for a hat and a laptop
const vector = (inside, ns = NS, box = BOX) => `<vector ${ns} android:width="96dp" android:height="96dp" android:viewportWidth="${box}" android:viewportHeight="${box}">\n${inside}\n</vector>\n`;
const circle = (x, y, r) => `M${f(x - r)},${f(y)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0z`, fill = (d, c) => `  <path android:fillColor="${c}" android:pathData="${d}"/>`;
save('drawable/ball.xml', vector(fill(circle(MID, MID, R), '#ffffff')));
// ---- where an eye is, when he looks somewhere
const at = ({ yaw = 0, pitch = 0, lid = 1, size = 1 }, side) => { const lon = yaw + side * .38, lat = pitch - .06; return { x: MID + R * Math.sin(lon) * Math.cos(lat), y: MID + R * Math.sin(lat), w: size * Math.cos(lon), h: size * Math.cos(lat) * lid }; };
const still = (n, pose) => save(`drawable/eyes_${n}.xml`, vector([-1, 1].map(s => { const e = at(pose, s), a = EYE * e.w, b = EYE * e.h; return fill(`M${f(e.x - a)},${f(e.y)}a${f(a)},${f(b)} 0 1,0 ${f(2 * a)},0a${f(a)},${f(b)} 0 1,0 ${f(-2 * a)},0z`, '#1d1d1d'); }).join('\n')));
still('awake', { pitch: -.05, yaw: .08 });
save('drawable/eyes_rest.xml', vector([-1, 1].map(s => { const x = MID + s * 37, y = MID + 6; return `  <path android:strokeColor="#1d1d1d" android:strokeWidth="9" android:strokeLineCap="round" android:pathData="M${x - 19},${y}Q${x},${y + 15} ${x + 19},${y}"/>`; }).join('\n')));
// ---- loops. Every look is a critically damped spring, and the end is the beginning
const loop = (n, dur, looks, blinks) => {
  const spring = u => u <= 0 ? 0 : 1 - (1 + 9 * u) * Math.exp(-9 * u), go = (t, i) => { let v = looks.at(-1)[i], was = v; for (const round of [-dur, 0]) for (const l of looks) { v += (l[i] - was) * spring(t - round - l[0]); was = l[i]; } return v; };
  const lid = t => Math.min(...blinks.map(b => { const u = Math.abs(((t - b) % dur + dur) % dur - .11); return u > .11 ? 1 : .06 + .94 * u / .11; })), N = Math.round(dur * 40);
  const every = side => Array.from({ length: N + 1 }, (_, i) => { const t = i / N * dur + .7; return at({ yaw: go(t, 1), pitch: go(t, 2), size: go(t, 3), lid: lid(t) }, side); });
  // straight parts need no points in between
  const thin = v => { const keep = [0]; let a = 0; for (let i = 2; i < v.length; i++) for (let k = a + 1; k < i; k++) if (Math.abs(v[a] + (v[i] - v[a]) * (k - a) / (i - a) - v[k]) > (Math.max(...v) > 3 ? .5 : .012)) { a = i - 1; keep.push(a); break; } return [...keep, v.length - 1]; };
  const move = v => { const k = thin(v); return k.map(i => `        <keyframe android:fraction="${+(i / N).toFixed(4)}" android:value="${+v[i].toFixed(3)}" android:interpolator="@android:anim/linear_interpolator"/>`).join('\n'); };
  const eye = (name, L) => `  <target android:name="${name}"><aapt:attr name="android:animation">\n    <objectAnimator android:duration="${dur * 1000}" android:repeatCount="infinite" android:repeatMode="restart" android:interpolator="@android:anim/linear_interpolator">\n${[['translateX', 'x'], ['translateY', 'y'], ['scaleX', 'w'], ['scaleY', 'h']].map(([p, k]) => `      <propertyValuesHolder android:propertyName="${p}" android:valueType="floatType">\n${move(L.map(e => e[k]))}\n      </propertyValuesHolder>`).join('\n')}\n    </objectAnimator>\n  </aapt:attr></target>`;
  const L = every(-1), Q = every(1), part = (name, e) => `    <group android:name="${name}" android:translateX="${f(e.x)}" android:translateY="${f(e.y)}" android:scaleX="${e.w.toFixed(3)}" android:scaleY="${e.h.toFixed(3)}">\n  ${fill(circle(0, 0, EYE), '#1d1d1d')}\n    </group>`;
  save(`drawable/eyes_${n}.xml`, `<animated-vector ${NS} xmlns:aapt="http://schemas.android.com/aapt">\n  <aapt:attr name="android:drawable">\n${vector(part('left', L[0]) + '\n' + part('right', Q[0]), '')}  </aapt:attr>\n${eye('left', L)}\n${eye('right', Q)}\n</animated-vector>\n`);
};
//           when, yaw, pitch, size
loop('work', 6.4, [[0, -.32, .2, 1], [.85, 0, .22, 1], [1.6, .3, .2, 1], [2.5, -.32, .3, 1], [3.35, 0, .32, 1], [4.05, .28, .3, 1], [4.9, .12, -.3, 1.08]], [2.42, 4.82, 6.3]);   // two lines of something, then a thought
loop('look', 7, [[0, -.56, -.1, 1], [1.5, .56, -.14, 1], [2.9, .2, .22, 1], [3.6, .48, .24, 1], [4.3, -.3, .3, 1], [5.1, .05, .1, 1.14], [6.2, -.1, 0, 1]], [1.42, 4.22, 6.9]);       // one side, the other side, then he found something
loop('need', 4, [[0, 0, -.12, 1.16], [2.6, 0, .02, 1.02]], [.7, 1.05, 3.1]);                                                                                                                 // straight at you
// ---- the light that runs round the ring while somebody works
save('drawable/ring_track.xml', vector('  <path android:strokeColor="#2b2b31" android:strokeWidth="5" android:pathData="' + circle(100, 100, 97) + '"/>', NS, 200));
save('drawable/ring_run.xml', `<animated-vector ${NS} xmlns:aapt="http://schemas.android.com/aapt">\n  <aapt:attr name="android:drawable">\n${vector(`    <group android:name="turn" android:pivotX="100" android:pivotY="100">\n      <path android:name="light" android:strokeColor="#ffffff" android:strokeWidth="5" android:strokeLineCap="round" android:trimPathEnd="0.12" android:pathData="M100,3a97,97 0 1,1 0,194a97,97 0 1,1 0,-194"/>\n    </group>`, '', 200)}  </aapt:attr>
  <target android:name="turn"><aapt:attr name="android:animation">\n    <objectAnimator android:propertyName="rotation" android:duration="5200" android:valueFrom="0" android:valueTo="360" android:repeatCount="infinite" android:interpolator="@android:anim/linear_interpolator"/>\n  </aapt:attr></target>
  <target android:name="light"><aapt:attr name="android:animation">\n    <objectAnimator android:propertyName="trimPathEnd" android:duration="2600" android:valueFrom="0.06" android:valueTo="0.3" android:repeatCount="infinite" android:repeatMode="reverse" android:interpolator="@android:interpolator/fast_out_slow_in"/>\n  </aapt:attr></target>\n</animated-vector>\n`);
// ---- the little mark on his side: green for news, orange when he needs you. The dark rim is the widget's own colour
for (const [n, c, more] of [['new', '#43c463', ''], ['need', '#ffb02e', '  <path android:strokeColor="#17171a" android:strokeWidth="8" android:strokeLineCap="round" android:pathData="M236,216v16M236,246v0.1"/>']]) save(`drawable/mark_${n}.xml`, vector([fill(circle(236, 230, 41), '#17171a'), fill(circle(236, 230, 31), c), more].filter(Boolean).join('\n')));
// ---- one Rock: ball, eyes, whatever he wears, mark. Always the same ids, so the code only fills them in
const all = 'android:layout_width="match_parent" android:layout_height="match_parent"', pic = (id, src = '') => `  <ImageView android:id="@+id/${id}" ${all} android:scaleType="fitCenter"${src && ` android:src="@drawable/${src}"`} android:importantForAccessibility="no"/>`;
const rock = (n, eyes, mark = '') => save(`layout/rock_${n}.xml`, `<FrameLayout ${NS} android:id="@+id/rock" ${all}>\n${[pic('ball', 'ball'), eyes, pic('gear'), mark && pic('mark', mark)].filter(Boolean).join('\n')}\n</FrameLayout>\n`);
const alive = n => `  <ProgressBar android:id="@+id/eyes" ${all} android:indeterminateOnly="true" android:indeterminateDrawable="@drawable/eyes_${n}" android:importantForAccessibility="no"/>`;
rock('work', alive('work')); rock('look', alive('look')); rock('need', alive('need'), 'mark_need'); rock('new', pic('eyes', 'eyes_awake'), 'mark_new'); rock('awake', pic('eyes', 'eyes_awake')); rock('rest', pic('eyes', 'eyes_rest'));
// ---- the pages of the carousel. Each has its own ids, so one line can change without the rest starting over
const text = (id, size, colour, more = '') => `<TextView android:id="@+id/${id}" android:layout_width="wrap_content" android:layout_height="wrap_content" android:textSize="${size}sp" android:textColor="${colour}" android:fontFamily="sans-serif-medium" android:includeFontPadding="false" android:maxLines="1" android:ellipsize="end" ${more}/>`, watch = (id, size, more = '') => `<Chronometer android:id="@+id/${id}" android:layout_width="wrap_content" android:layout_height="wrap_content" android:textSize="${size}sp" android:textColor="#d2d2d8" android:fontFamily="sans-serif-medium" android:fontFeatureSettings="tnum" android:includeFontPadding="false" android:maxLines="1" ${more}/>`;
for (let i = 0; i < 8; i++) save(`layout/page_${i}.xml`, `<LinearLayout ${NS} android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="horizontal" android:gravity="center_vertical" android:baselineAligned="false">
  <FrameLayout android:id="@+id/before_${i}" android:layout_width="68dp" android:layout_height="68dp" android:layout_marginStart="6dp" android:layout_marginBottom="28dp"/>
  <LinearLayout android:id="@+id/page_${i}" android:layout_width="0dp" android:layout_weight="1" android:layout_height="match_parent" android:orientation="vertical" android:gravity="center_horizontal" android:paddingTop="6dp" android:paddingBottom="18dp">
    <FrameLayout android:id="@+id/seat_${i}" android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1"/>
    <LinearLayout android:layout_width="wrap_content" android:layout_height="wrap_content" android:orientation="horizontal" android:gravity="center_vertical" android:layout_marginTop="2dp">
      ${text('name_' + i, 17, '#ffffff', 'android:layout_weight="1"')}
      ${watch('time_' + i, 15, 'android:layout_marginStart="8dp"')}
    </LinearLayout>
    ${text('doing_' + i, 14, '#9b9ba6', 'android:layout_marginTop="5dp"')}
  </LinearLayout>
  <FrameLayout android:id="@+id/after_${i}" android:layout_width="68dp" android:layout_height="68dp" android:layout_marginEnd="6dp" android:layout_marginBottom="28dp"/>
</LinearLayout>\n`);
// ---- the five widgets
const card = (kind, inside, more = '') => `<${kind} ${NS} android:id="@android:id/background" ${all} android:background="@drawable/widget_card" android:clipToOutline="true" ${more}>\n${inside}\n</${kind}>\n`;
save('drawable/widget_card.xml', `<shape ${NS} android:shape="rectangle"><solid android:color="#17171a"/><corners android:radius="@dimen/widget_corner"/></shape>\n`);
save('values/widget.xml', '<resources><dimen name="widget_corner">28dp</dimen></resources>\n'); save('values-v31/widget.xml', '<resources><dimen name="widget_corner">@android:dimen/system_app_widget_background_radius</dimen></resources>\n');
save('layout/widget_ring.xml', card('FrameLayout', `  <FrameLayout android:id="@+id/hoop" ${all}>
    <ImageView ${all} android:src="@drawable/ring_track" android:importantForAccessibility="no"/>
    <ProgressBar android:id="@+id/run" ${all} android:indeterminateOnly="true" android:indeterminateDrawable="@drawable/ring_run" android:visibility="gone" android:importantForAccessibility="no"/>
  </FrameLayout>
  <LinearLayout android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_gravity="center" android:orientation="vertical" android:gravity="center_horizontal">
    ${text('count', 40, '#ffffff', 'android:fontFeatureSettings="tnum"')}
    ${text('say', 13, '#9b9ba6')}
  </LinearLayout>
  <FrameLayout android:id="@+id/seats" ${all}/>`));
save('layout/widget_seat.xml', `<FrameLayout ${NS} android:id="@+id/seat" ${all}/>\n`);
save('drawable/rock_small.xml', `<vector ${NS} android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#ffffff" android:fillType="evenOdd" android:pathData="${circle(12, 12, 10)}${circle(8.4, 11.4, 2.2)}${circle(15.6, 11.4, 2.2)}"/></vector>\n`);
save('layout/widget_carousel.xml', card('FrameLayout', `  <ViewFlipper android:id="@+id/pages" ${all} android:autoStart="true" android:flipInterval="4500" android:inAnimation="@anim/page_in" android:outAnimation="@anim/page_out" android:animateFirstView="false"/>`));
save('layout/widget_one.xml', card('LinearLayout', `  <FrameLayout android:id="@+id/seats" android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1"/>
  ${text('name', 17, '#ffffff')}
  ${text('doing', 14, '#9b9ba6', 'android:layout_marginTop="4dp"')}
  ${watch('time', 14, 'android:layout_marginTop="4dp"')}`, 'android:orientation="vertical" android:gravity="center_horizontal"'));
save('layout/widget_row.xml', card('LinearLayout', '', 'android:orientation="horizontal" android:gravity="center" android:paddingStart="8dp" android:paddingEnd="8dp" android:baselineAligned="false"').replace('@android:id/background', '@+id/seats'));
save('layout/seat.xml', `<LinearLayout ${NS} android:id="@+id/tap" android:layout_width="0dp" android:layout_weight="1" android:layout_height="match_parent" android:orientation="vertical" android:gravity="center_horizontal">
  <FrameLayout android:id="@+id/face" android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1"/>
  ${watch('time', 13)}
</LinearLayout>\n`);
save('layout/widget_list.xml', card('LinearLayout', `  ${text('say', 15, '#9b9ba6', 'android:layout_marginStart="22dp" android:layout_marginTop="18dp" android:layout_marginBottom="4dp"')}
  <LinearLayout android:id="@+id/rows" android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical"/>
  <ListView android:id="@+id/list" android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" android:divider="@null" android:listSelector="@android:color/transparent" android:scrollbars="none" android:layout_marginBottom="8dp"/>`, 'android:orientation="vertical"'));
save('layout/row.xml', `<FrameLayout ${NS} android:layout_width="match_parent" android:layout_height="wrap_content"><LinearLayout android:id="@+id/tap" android:layout_width="match_parent" android:layout_height="60dp" android:orientation="horizontal" android:gravity="center_vertical" android:paddingStart="8dp" android:paddingEnd="22dp" android:baselineAligned="false">
  <FrameLayout android:id="@+id/face" android:layout_width="64dp" android:layout_height="match_parent"/>
  <LinearLayout android:layout_width="0dp" android:layout_weight="1" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:orientation="vertical">
    ${text('name', 16, '#ffffff')}
    ${text('doing', 14, '#9b9ba6', 'android:layout_marginTop="4dp"')}
  </LinearLayout>
  ${watch('time', 14, 'android:layout_marginStart="10dp"')}
  ${text('when', 13, '#9b9ba6', 'android:layout_marginStart="10dp"')}
</LinearLayout></FrameLayout>\n`);
const slide = (n, x0, x1, a0, a1) => save(`anim/page_${n}.xml`, `<set ${NS} android:duration="620" android:interpolator="@android:interpolator/fast_out_slow_in"><translate android:fromXDelta="${x0}" android:toXDelta="${x1}"/><alpha android:fromAlpha="${a0}" android:toAlpha="${a1}"/></set>\n`); slide('in', '36%', '0', 0, 1); slide('out', '0', '-36%', 1, 0);
// ---- what the phone needs to know about each
const W = [['ring', 2, 2, 'Ring', 'Everyone on a ring. A light runs round while they work.'], ['carousel', 4, 2, 'Carousel', 'One at a time, and what he is doing.'], ['list', 4, 3, 'List', 'Everyone, busy ones first.'], ['one', 2, 2, 'One Rock', 'Whoever is busy right now.'], ['row', 4, 1, 'Row', 'Awake means working.']];
for (const [n, w, h] of W) save(`xml/widget_${n}.xml`, `<appwidget-provider ${NS} android:initialLayout="@layout/widget_wait" android:previewImage="@drawable/preview_${n}" android:description="@string/widget_${n}_say" android:minWidth="${70 * w - 30}dp" android:minHeight="${70 * h - 30}dp" android:targetCellWidth="${w}" android:targetCellHeight="${h}" android:minResizeWidth="${n === 'one' ? 40 : n === 'ring' ? 110 : 180}dp" android:minResizeHeight="${n === 'one' || n === 'row' ? 40 : 110}dp" android:resizeMode="horizontal|vertical" android:updatePeriodMillis="1800000" android:widgetCategory="home_screen"/>\n`);
save('layout/widget_wait.xml', card('FrameLayout', '  ' + `<include layout="@layout/rock_rest"/>`));
const WORDS = { '': W.map(w => [w[3], w[4]]), '-pt': [['Anel', 'Todos num anel. Uma luz corre enquanto eles trabalham.'], ['Carrossel', 'Um de cada vez, e o que ele está fazendo.'], ['Lista', 'Todos, os ocupados primeiro.'], ['Um Rock', 'Quem está ocupado agora.'], ['Fila', 'Acordado quer dizer trabalhando.']], '-fr': [['Anneau', "Tous sur un anneau. Une lumière tourne pendant qu'ils travaillent."], ['Carrousel', "Un à la fois, et ce qu'il fait."], ['Liste', "Tout le monde, les occupés d'abord."], ['Un Rock', 'Celui qui travaille en ce moment.'], ['Rangée', 'Éveillé veut dire au travail.']] };
for (const [l, list] of Object.entries(WORDS)) save(`values${l}/widget_words.xml`, `<resources>\n${list.map(([a, b], i) => `  <string name="widget_${W[i][0]}">${a}</string>\n  <string name="widget_${W[i][0]}_say">${b.replace(/'/g, "\\'")}</string>`).join('\n')}\n  <string name="widget_nobody">${{ '': 'All asleep', '-pt': 'Todos dormindo', '-fr': 'Tous endormis' }[l]}</string>\n  <string name="widget_at_work">${{ '': '%s is working', '-pt': '%s está trabalhando', '-fr': '%s travaille' }[l]}</string>\n  <string name="widget_working">${{ '': 'Rocks at work', '-pt': 'Rocks trabalhando', '-fr': 'Rocks au travail' }[l]}</string>\n</resources>\n`);
console.log('widgets written');
