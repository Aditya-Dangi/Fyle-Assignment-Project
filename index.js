(function () {
  'use strict';

  const {
    create, variables, markup, svg, picture, cornerOf, toDocument, fontUrl,
    CSS, PALETTES, PALETTE_NAMES, PICTURES, SECTIONS, FONTS, LAYOUTS, TRADES, GENERAL
  } = window.FyleDrafts;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scrollStyle = () => (calm.matches ? 'auto' : 'smooth');

  const draftStyles = document.createElement('style');
  draftStyles.textContent = CSS;
  // Before styles.css, so the site's own rules can restyle a draft.
  document.head.insertBefore(draftStyles, document.querySelector('link[href="styles.css"]'));

  /* ---------- Shared drawing ---------- */

  const loadedFonts = new Set();
  function loadFont(index) {
    if (loadedFonts.has(index)) return;
    loadedFonts.add(index);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = fontUrl(FONTS[index]);
    document.head.append(link);
  }

  function setVariables(element, draft) {
    Object.entries(variables(draft)).forEach(([key, value]) => element.style.setProperty(key, value));
  }

  // Gives an element a draft's look. `dress` also fetches its typeface.
  function wear(element, draft) {
    element.className = 'fd fd-' + draft.layout;
    setVariables(element, draft);
  }
  function dress(element, draft) {
    loadFont(draft.font);
    wear(element, draft);
  }

  function drawPicture(element, draft) {
    element.innerHTML = picture(draft);
    setVariables(element, draft);
  }

  function scrollToPart(root, scroller, name) {
    const part = root.querySelector('.' + name);
    const top = part
      ? part.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      : 0;
    scroller.scrollTo({ top, behavior: scrollStyle() });
  }

  // Makes the links and the form inside a draft work, without touching this page.
  function bringToLife(root, scroller, onEnquiry) {
    root.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#fd-"]');
      if (!link) return;
      event.preventDefault();
      scrollToPart(root, scroller, link.getAttribute('href').slice(1));
    });
    root.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.target;
      const name = form.elements.name.value.trim();
      const need = form.elements.need.value.trim();
      if (!name || !need) return;
      form.reset();
      form.querySelector('p').textContent = `Thank you, ${name}. This is a preview, so nothing was sent.`;
      onEnquiry(name, need);
    });
  }

  /* ---------- Files ---------- */

  // The folder colours belong to the theme, so they change with it.
  const FOLDER_COLOURS = [1, 2, 3, 4, 5].map((n) => [`var(--f${n})`, `var(--f${n}t)`]);

  const SAMPLES = [
    ['Dentist', 'A children’s dentist in Delhi called Milk Teeth'],
    ['Ramen', 'A ramen bar in Pune called Slow Broth'],
    ['Accounts', 'An accountant for freelancers called Plain Figures'],
    ['Pottery', 'A pottery studio in Udaipur called Kiln Nine'],
    ['Records', 'A record shop and gig night in Shillong called Side B, loud'],
    ['Bakery', 'A bakery in Jaipur called Nightjar that opens at 5am'],
    ['Dogs', 'A dog walking service in Bengaluru called Long Lead'],
    ['Boxing', 'A boxing gym in Mumbai called Southpaw, loud and proud'],
    ['Plants', 'A plant shop in Kochi called Damp Fern'],
    ['Guesthouse', 'A guesthouse in Manali called Last Bend, calm and quiet']
  ];
  const FIRST_FILE = 5;
  const STORE = 'fyle-files';
  const MAX_SAVED = 3;

  function savedBriefs() {
    try {
      const list = JSON.parse(localStorage.getItem(STORE));
      return Array.isArray(list) ? list.filter((b) => typeof b === 'string').slice(-MAX_SAVED) : [];
    } catch (error) {
      return [];
    }
  }

  function saveBriefs() {
    try {
      localStorage.setItem(STORE, JSON.stringify(files.filter((f) => f.own).map((f) => f.brief)));
    } catch (error) { /* Private windows may refuse. The drawer still works. */ }
  }

  let colourCount = 0;
  function makeFile(label, brief, own) {
    const draft = create(brief);
    const [colour, ink] = FOLDER_COLOURS[colourCount++ % FOLDER_COLOURS.length];
    return { label: label || 'Yours', brief, own, draft, colour, ink, past: [], future: [], drop: 0, lift: 0 };
  }

  const files = SAMPLES.map(([label, brief]) => makeFile(label, brief, false));
  savedBriefs().forEach((brief) => files.push(makeFile('', brief, true)));

  /* ---------- The drawer ---------- */

  const scene = $('drawerScene');
  let position = 0;
  let speed = 0;
  let target = FIRST_FILE;
  let shown = -1;
  let frame = 0;
  let lastTime = 0;
  let sway = 0;
  let wantedSway = 0;
  let rise = 200;
  let shapes = [];

  const last = () => files.length - 1;
  const active = () => clamp(target, 0, last());

  function buildFolders() {
    scene.style.setProperty('--count', last());
    scene.style.setProperty('--step', Math.min(20, 200 / last()) + 'px');
    scene.replaceChildren(...files.map((file, i) => {
      const group = document.createElement('div');
      const sheet = document.createElement('div');
      const page = document.createElement('div');
      const folder = document.createElement('button');
      const tab = document.createElement('span');
      group.className = 'file';
      group.style.setProperty('--i', i);
      group.style.setProperty('--at', i / last());
      group.style.setProperty('--c', file.colour);
      group.style.setProperty('--ct', file.ink);
      sheet.className = 'sheet';
      sheet.setAttribute('aria-hidden', 'true');
      sheet.append(page);
      folder.type = 'button';
      folder.className = 'folder';
      tab.className = 'folder-tab';
      tab.textContent = file.label;
      folder.append(tab);
      folder.addEventListener('focus', () => {
        if (folder.matches(':focus-visible')) lookAt(i);
      });
      group.append(sheet, folder);
      Object.assign(file, { group, sheet, page, folder, tab });
      paintSheet(file);
      return group;
    }));
    measureDrawer();
    shown = -1;
  }

  // The page inside a folder is the top of that file's real website, made small.
  function paintSheet(file) {
    const template = document.createElement('template');
    template.innerHTML = markup(file.draft).replace(/ (?:id|data-edit|href)="[^"]*"/g, '');
    file.page.replaceChildren(...[...template.content.children].slice(0, 2));
    wear(file.page, file.draft);
    file.folder.setAttribute('aria-label', `See the website for ${file.draft.name}: ${file.draft.sub}`);
    if (files[shown] === file) writeCard();
  }

  // Where every folder rests. Picking from these, and not from the moving folders,
  // means a folder never slides away from the pointer that raised it.
  function measureDrawer() {
    const width = scene.clientWidth;
    if (!width) return;
    const base = width < 600 ? 620 : 900;
    const sheet = files[0].sheet;
    scene.style.setProperty('--base', base + 'px');
    scene.style.setProperty('--shrink', sheet.offsetWidth / base);
    rise = sheet.offsetHeight - 24;
    shapes = files.map(({ group, tab }) => ({
      top: group.offsetTop,
      tabTop: group.offsetTop - tab.offsetHeight,
      left: group.offsetLeft + tab.offsetLeft,
      right: group.offsetLeft + tab.offsetLeft + tab.offsetWidth
    }));
  }

  // The front-most folder at a point, by its tab or its body. -1 above them all.
  function fileAt(event) {
    const box = scene.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    for (let i = shapes.length - 1; i >= 0; i--) {
      const shape = shapes[i];
      if (y >= shape.top || (y >= shape.tabTop && x >= shape.left && x <= shape.right)) return i;
    }
    return -1;
  }

  function paintDrawer() {
    files.forEach((file, i) => {
      const near = Math.max(0, 1 - Math.abs(i - position));
      const open = near * near * (3 - 2 * near);
      const lean = clamp(i - position + 1, 0, 1);
      const apart = clamp(i - position, 0, 1);
      const up = open * (rise + 16) + file.lift * 26 - 16;
      file.group.style.transform = file.drop > 0.001 ? `translateY(${-file.drop * 520}px)` : '';
      file.sheet.style.visibility = open > 0.01 ? 'visible' : 'hidden';
      file.sheet.style.transform = `translateX(-50%) perspective(1100px) translateY(${-up}px) ` +
        `rotateX(${(open - 1) * 20}deg) rotateY(${sway * 9}deg) scale(${1 + file.lift * 0.05})`;
      file.folder.style.transform = `perspective(1200px) translateY(${apart * 12}px) rotateX(${-lean * 10}deg)`;
    });
  }

  function tick(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    // A light spring, so the pages overshoot a little and settle.
    speed += ((target - position) * 190 - speed * 23) * dt;
    position += speed * dt;
    sway += (wantedSway - sway) * Math.min(1, dt * 9);
    let busy = Math.abs(speed) > 0.002 || Math.abs(target - position) > 0.002 || Math.abs(wantedSway - sway) > 0.004;
    files.forEach((file) => {
      const wantedLift = file.pulled ? 1 : 0;
      file.lift += (wantedLift - file.lift) * Math.min(1, dt * 11);
      file.drop -= file.drop * Math.min(1, dt * 7);
      if (Math.abs(wantedLift - file.lift) > 0.003 || file.drop > 0.001) busy = true;
      else { file.lift = wantedLift; file.drop = 0; }
    });
    paintDrawer();
    frame = busy ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (calm.matches) {
      position = target;
      speed = 0;
      sway = 0;
      files.forEach((file) => { file.drop = 0; file.lift = 0; });
      paintDrawer();
    } else if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function writeCard() {
    $('drawerName').textContent = files[shown].draft.name;
    $('drawerBrief').textContent = files[shown].draft.sub;
  }

  // The card changes at once, without waiting for the folders to finish moving.
  function updateCard() {
    if (active() === shown) return;
    shown = active();
    writeCard();
    files.forEach((file, i) => { file.folder.tabIndex = i === shown ? 0 : -1; });
    [shown - 1, shown, shown + 1].forEach((i) => { if (files[i]) loadFont(files[i].draft.font); });
  }

  function lookAt(i) {
    target = i;
    updateCard();
    wake();
  }

  function openFile(i) {
    const file = files[i];
    lookAt(i);
    file.pulled = true;
    wake();
    setTimeout(() => { file.pulled = false; wake(); }, 900);
    showDraft(file);
    setTimeout(() => {
      $('draft').scrollIntoView({ behavior: scrollStyle(), block: 'start' });
      $('draftTitle').focus({ preventScroll: true });
    }, calm.matches ? 0 : 420);
  }

  // A mouse raises whatever it points at. A finger taps to raise, taps again to open,
  // or swipes sideways to flip through. Up and down still scrolls the page.
  let touch = null;

  scene.addEventListener('pointerdown', (event) => {
    touch = event.pointerType === 'mouse' ? null : { x: event.clientX, from: active(), moved: false };
  });
  scene.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      const box = scene.getBoundingClientRect();
      const i = fileAt(event);
      wantedSway = clamp((event.clientX - box.left) / box.width * 2 - 1, -1, 1);
      lookAt(i < 0 ? active() : i);
    } else if (touch) {
      const moved = event.clientX - touch.x;
      if (Math.abs(moved) > 10) touch.moved = true;
      if (touch.moved) lookAt(clamp(touch.from - Math.round(moved / 34), 0, last()));
    }
  });
  scene.addEventListener('pointerleave', () => { wantedSway = 0; wake(); });
  scene.addEventListener('click', (event) => {
    const onSheet = event.target.closest('.sheet');
    // The keyboard sends clicks with no pointer position.
    if (event.detail === 0) {
      const i = files.findIndex((file) => file.folder === event.target.closest('.folder'));
      if (i >= 0) openFile(i);
      return;
    }
    if (touch && touch.moved) return;
    const i = onSheet ? active() : fileAt(event);
    if (i < 0) return;
    if (!touch || i === active()) openFile(i);
    else lookAt(i);
  });
  const turn = (by) => lookAt((active() + by + files.length) % files.length);
  scene.addEventListener('keydown', (event) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    turn(by);
    files[active()].folder.focus({ preventScroll: true });
  });
  $('drawerOpen').addEventListener('click', () => openFile(active()));
  $('drawerBack').addEventListener('click', () => turn(-1));
  $('drawerNext').addEventListener('click', () => turn(1));
  window.addEventListener('resize', () => { measureDrawer(); paintDrawer(); });

  /* ---------- The draft ---------- */

  const preview = $('preview');
  const passPreview = $('passPreview');
  const scroller = $('windowScroll');
  const reading = $('reading');
  const askModel = $('askModel');
  const ASK = 'Not right? Let AI read your line';
  let current = null;
  let draft = null;

  const address = (name) =>
    (name.toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '') || 'your-name') + '.example';

  /* Undo and redo. Every change calls remember() first. */

  const MAX_STEPS = 60;
  let lastTag = '';
  let lastChange = 0;

  const copyOf = (d) => ({ ...structuredClone({ ...d, reading: null }), reading: d.reading });

  function drawHistory() {
    $('undo').disabled = !current.past.length;
    $('redo').disabled = !current.future.length;
  }

  // Changes with the same tag in quick succession, like a moving slider, count as one step.
  function remember(tag = '') {
    const now = Date.now();
    if (!tag || tag !== lastTag || now - lastChange > 900) {
      current.past.push(copyOf(draft));
      if (current.past.length > MAX_STEPS) current.past.shift();
    }
    lastTag = tag;
    lastChange = now;
    current.future = [];
    drawHistory();
  }

  function finishTyping() {
    if (preview.contains(document.activeElement)) document.activeElement.blur();
  }

  function travel(from, to) {
    finishTyping();
    if (!current[from].length) return;
    current[to].push(copyOf(draft));
    draft = current.draft = current[from].pop();
    lastTag = '';
    refresh();
  }
  $('undo').addEventListener('click', () => travel('past', 'future'));
  $('redo').addEventListener('click', () => travel('future', 'past'));
  $('editor').addEventListener('keydown', (event) => {
    // While typing, the browser's own undo is the right one.
    if (!(event.ctrlKey || event.metaKey) || event.target.isContentEditable || event.target.matches('.fd :is(input, textarea)')) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) travel('future', 'past');
    else travel('past', 'future');
  });

  /* Look */

  function addChoice(parent, label, onPick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onPick);
    parent.append(button);
    return button;
  }

  const paletteButtons = PALETTES.map(([bg, , main, second], i) => {
    const button = addChoice($('swatches'), PALETTE_NAMES[i], () => {
      remember();
      draft.palette = i;
      draft.main = '';
      restyle();
    });
    button.title = PALETTE_NAMES[i];
    button.style.setProperty('--one', main);
    button.style.setProperty('--two', second);
    button.style.setProperty('--three', bg);
    return button;
  });

  const ownColour = document.createElement('label');
  const ownInput = document.createElement('input');
  const ownMark = document.createElement('span');
  ownColour.className = 'own-colour';
  ownColour.title = 'Your own colour';
  ownInput.type = 'color';
  ownInput.setAttribute('aria-label', 'Your own colour');
  ownMark.textContent = '+';
  ownMark.setAttribute('aria-hidden', 'true');
  ownColour.append(ownInput, ownMark);
  $('swatches').append(ownColour);
  ownInput.addEventListener('input', () => {
    remember('colour');
    draft.main = ownInput.value;
    restyle();
  });

  const fontButtons = FONTS.map((font, i) => {
    const button = addChoice($('types'), font.head, () => {
      remember();
      draft.font = i;
      restyle();
    });
    const sample = document.createElement('b');
    const name = document.createElement('span');
    sample.style.fontFamily = `'${font.head}', sans-serif`;
    name.textContent = font.head;
    button.append(sample, name);
    return button;
  });

  const layoutButtons = [...document.querySelectorAll('[data-layout]')];
  layoutButtons.forEach((button) => button.addEventListener('click', () => {
    remember();
    draft.layout = button.dataset.layout;
    restyle();
  }));

  $('loud').addEventListener('input', (event) => {
    remember('loud');
    draft.loud = event.target.value / 100;
    restyle();
  });
  $('corner').addEventListener('input', (event) => {
    remember('corner');
    draft.corner = Number(event.target.value);
    restyle();
  });

  // A random choice that is never the one already showing.
  const other = (count, now) => (now + 1 + Math.floor(Math.random() * (count - 1))) % count;
  $('shuffle').addEventListener('click', () => {
    finishTyping();
    remember();
    draft.palette = other(PALETTES.length, draft.palette);
    draft.font = other(FONTS.length, draft.font);
    draft.layout = LAYOUTS[other(LAYOUTS.length, LAYOUTS.indexOf(draft.layout))];
    draft.loud = Math.round(Math.random() * 100) / 100;
    draft.corner = null;
    draft.main = '';
    restyle();
  });

  // The type samples need every face, so fetch them only when the controls come near.
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    FONTS.forEach((_, i) => loadFont(i));
    observer.disconnect();
  }, { rootMargin: '300px' }).observe($('editor'));

  /* Picture */

  const pictureButtons = Object.entries(PICTURES).map(([id, name]) => {
    const button = addChoice($('pictures'), name, () => {
      remember();
      draft.picture = id;
      draft.photo = '';
      refresh();
    });
    button.className = 'pic';
    button.title = name;
    button.innerHTML = svg({ picture: id });
    button.dataset.picture = id;
    return button;
  });

  // Shrinks a photo so it can travel inside the downloaded page.
  async function readPhoto(blob) {
    const image = await createImageBitmap(blob);
    const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  async function usePhoto(blob) {
    if (!blob) return;
    const file = current;
    $('photoNote').textContent = 'Reading your photo';
    try {
      const photo = await readPhoto(blob);
      $('photoNote').textContent = '';
      if (current !== file) return;
      finishTyping();
      remember();
      draft.photo = photo;
      refresh();
      scrollToPart(preview, scroller, 'fd-top');
    } catch (error) {
      $('photoNote').textContent = 'That file could not be opened as a photo. Try a JPG or PNG.';
    }
  }
  $('photo').addEventListener('change', (event) => {
    usePhoto(event.target.files[0]);
    event.target.value = '';
  });
  $('upload').addEventListener('dragover', (event) => {
    event.preventDefault();
    $('upload').classList.add('is-over');
  });
  $('upload').addEventListener('dragleave', () => $('upload').classList.remove('is-over'));
  $('upload').addEventListener('drop', (event) => {
    event.preventDefault();
    $('upload').classList.remove('is-over');
    usePhoto(event.dataTransfer.files[0]);
  });
  $('removePhoto').addEventListener('click', () => {
    remember();
    draft.photo = '';
    refresh();
    $('photo').focus();
  });

  /* Sections */

  const ARROWS = { up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6' };

  function drawSections() {
    $('sections').replaceChildren(...draft.sections.map((section, i) => {
      const name = SECTIONS[section.id];
      const row = document.createElement('li');
      const jump = document.createElement('button');
      const toggle = document.createElement('input');
      jump.type = 'button';
      jump.className = 'section-name';
      jump.textContent = name;
      jump.disabled = !section.on;
      jump.addEventListener('click', () => scrollToPart(preview, scroller, 'fd-' + section.id));
      row.append(jump);
      [['up', -1], ['down', 1]].forEach(([way, by]) => {
        const move = document.createElement('button');
        move.type = 'button';
        move.className = 'tool ' + way;
        move.setAttribute('aria-label', `Move ${name} ${way}`);
        move.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROWS[way]}"/></svg>`;
        move.disabled = !draft.sections[i + by];
        move.addEventListener('click', () => {
          remember();
          draft.sections.splice(i + by, 0, ...draft.sections.splice(i, 1));
          refresh();
          scrollToPart(preview, scroller, 'fd-' + section.id);
          const moved = $('sections').children[i + by];
          (moved.querySelector(`.${way}:enabled`) || moved.querySelector('.tool:enabled')).focus();
        });
        row.append(move);
      });
      toggle.type = 'checkbox';
      toggle.className = 'switch';
      toggle.setAttribute('role', 'switch');
      toggle.setAttribute('aria-label', `Show ${name}`);
      toggle.checked = section.on;
      // Every button on the page leads to the contact form, so it always stays.
      toggle.disabled = section.id === 'visit';
      if (toggle.disabled) toggle.title = 'Your buttons lead here, so this part stays on';
      toggle.addEventListener('change', () => {
        remember();
        section.on = toggle.checked;
        refresh();
        if (section.on) scrollToPart(preview, scroller, 'fd-' + section.id);
        $('sections').children[i].querySelector('.switch').focus();
      });
      row.append(toggle);
      return row;
    }));
  }

  /* Business */

  const kindButtons = [...TRADES, GENERAL].map((trade) => {
    const label = trade === GENERAL ? 'Something else' : trade.label;
    const button = addChoice($('kinds'), label, () => {
      finishTyping();
      remember();
      const { sections, photo } = draft;
      draft = current.draft = Object.assign(
        create(current.brief, { by: 'you', trade, loud: draft.loud }), { sections, photo }
      );
      refresh();
      scroller.scrollTop = 0;
    });
    const picture = document.createElement('span');
    const name = document.createElement('span');
    picture.className = 'pic';
    drawPicture(picture, { picture: trade.id, palette: trade.palette, font: trade.font, loud: 0.4 });
    name.textContent = label;
    button.append(picture, name);
    button.dataset.kind = trade.id;
    return button;
  });

  /* Tabs */

  const tabs = [...document.querySelectorAll('.panel [role="tab"]')];
  function openTab(tab) {
    tabs.forEach((t) => {
      t.setAttribute('aria-selected', t === tab);
      t.tabIndex = t === tab ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = t !== tab;
    });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => openTab(tab));
    tab.addEventListener('keydown', (event) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!by) return;
      const next = tabs[(i + by + tabs.length) % tabs.length];
      openTab(next);
      next.focus();
    });
  });

  /* Screen sizes. A page is laid out at its real width, then scaled to fit the canvas. */

  const REAL_WIDTH = { desktop: 1080, tablet: 768, phone: 0 };
  const smallScreen = window.matchMedia('(max-width: 600px)');
  const deviceButtons = [...document.querySelectorAll('.devices button')];
  let device = 'desktop';

  function fitPreview() {
    const room = scroller.clientWidth;
    if (!room) return;
    const width = Math.max(REAL_WIDTH[smallScreen.matches ? 'phone' : device], room);
    const scale = room / width;
    preview.style.width = width + 'px';
    preview.style.minHeight = scroller.clientHeight / scale + 'px';
    preview.style.transform = scale < 1 ? `scale(${scale})` : '';
    $('fit').style.height = scale < 1 ? preview.offsetHeight * scale + 'px' : '';
  }
  const fitter = new ResizeObserver(fitPreview);
  fitter.observe(scroller);
  fitter.observe(preview);

  function setDevice(next) {
    device = next;
    $('window').dataset.device = next;
    deviceButtons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.device === next));
    fitPreview();
  }
  deviceButtons.forEach((b) => b.addEventListener('click', () => setDevice(b.dataset.device)));
  setDevice(device);

  /* Drawing */

  // Everything on the page that shows the current draft's words or picture.
  function showEverywhere() {
    $('draftName').textContent = draft.name;
    document.querySelectorAll('[data-name]').forEach((element) => { element.textContent = draft.name; });
    fontButtons.forEach((button) => { button.firstChild.textContent = draft.name; });
    $('address').textContent = address(draft.name);
    $('resultUrl').textContent = address(draft.name);
    $('resultTitle').textContent = `${draft.name}: ${draft.headline.replace(/[.!?]$/, '')}`;
    $('resultText').textContent = `${draft.sub} ${draft.about}`;
    $('chatTitle').textContent = draft.name;
    $('chatText').textContent = draft.sub;
    drawPicture($('chatPicture'), draft);
    drawPicture($('attachPicture'), draft);
    fillDraftField();
    dress(passPreview, draft);
    passPreview.innerHTML = markup(draft).replace(/ (?:id|data-edit)="[^"]*"/g, '');
    paintSheet(current);
  }

  function setRange(input, value) {
    input.value = value;
    input.style.setProperty('--v', (value / input.max) * 100 + '%');
  }

  function restyle() {
    dress(preview, draft);
    dress(passPreview, draft);
    wear(current.page, draft);
    [$('chatPicture'), $('attachPicture'), $('pictures')].forEach((element) => setVariables(element, draft));
    const press = (buttons, isOn) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', isOn(b, i)));
    press(paletteButtons, (_, i) => i === draft.palette && !draft.main);
    press(fontButtons, (_, i) => i === draft.font);
    press(layoutButtons, (b) => b.dataset.layout === draft.layout);
    press(pictureButtons, (b) => b.dataset.picture === draft.picture && !draft.photo);
    press(kindButtons, (b) => b.dataset.kind === draft.trade);
    ownColour.classList.toggle('is-on', Boolean(draft.main));
    ownColour.style.setProperty('--own', draft.main || '');
    ownInput.value = draft.main || PALETTES[draft.palette][2];
    setRange($('loud'), Math.round(draft.loud * 100));
    setRange($('corner'), cornerOf(draft));
  }

  function drawReading() {
    reading.replaceChildren();
    askModel.disabled = false;
    askModel.textContent = ASK;
    askModel.hidden = draft.reading.by === 'model';
    if (draft.reading.by !== 'model') return;
    const intro = document.createElement('p');
    intro.textContent = draft.trade === 'general'
      ? 'The AI wasn’t sure. These came closest, or you can pick one below.'
      : 'Closest matches, by meaning and words:';
    reading.append(intro);
    draft.reading.ranked.forEach(({ trade, score }) => {
      const row = document.createElement('div');
      const name = document.createElement('span');
      const value = document.createElement('span');
      const bar = document.createElement('i');
      const percent = Math.round(clamp(score, 0, 1) * 100);
      row.className = 'match';
      name.textContent = trade.label;
      value.textContent = percent + '%';
      bar.style.width = Math.max(2, percent) + '%';
      row.append(name, value, bar);
      reading.append(row);
    });
  }

  // Redraws the page and the controls from the draft, keeping the reader's place.
  function refresh() {
    const top = scroller.scrollTop;
    preview.innerHTML = markup(draft);
    preview.querySelectorAll('[data-edit]').forEach((element) => {
      element.contentEditable = 'true';
      element.spellcheck = false;
    });
    $('removePhoto').hidden = !draft.photo;
    drawReading();
    drawSections();
    drawHistory();
    showEverywhere();
    restyle();
    fitPreview();
    scroller.scrollTop = top;
  }

  function showDraft(file) {
    // Finish any edit in progress before its draft is replaced.
    finishTyping();
    current = file;
    draft = file.draft;
    lastTag = '';
    $('draft').style.setProperty('--file', file.colour);
    $('photoNote').textContent = '';
    refresh();
    scroller.scrollTop = 0;
    if (!calm.matches && $('window').animate) {
      $('window').animate(
        [{ transform: 'translateY(60px) rotate(-1.5deg)' }, { transform: 'none' }],
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    }
  }

  // Editing: plain text only, and Enter finishes instead of adding a line.
  preview.addEventListener('paste', (event) => {
    if (!event.target.isContentEditable && !event.target.closest('[data-edit]')) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ');
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(text));
    selection.collapseToEnd();
  });
  preview.addEventListener('drop', (event) => event.preventDefault());
  preview.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.isContentEditable) {
      event.preventDefault();
      event.target.blur();
    }
  });
  preview.addEventListener('focusout', (event) => {
    const path = event.target.dataset.edit;
    if (!path) return;
    const keys = path.split('.');
    const lastKey = keys.pop();
    const owner = keys.reduce((object, key) => object[key], draft);
    const text = event.target.textContent.trim();
    // An emptied line gets its old words back, so nothing becomes impossible to click.
    if (!text) event.target.textContent = owner[lastKey];
    else if (text !== owner[lastKey]) {
      remember();
      owner[lastKey] = text;
      if (path === 'name') preview.querySelector('.fd-foot span').textContent = text;
      showEverywhere();
    }
  });

  // An enquiry sent from any draft lands in the example inbox further down.
  function receive(name, need) {
    const mail = $('mail');
    $('mailFrom').textContent = name;
    $('mailText').textContent = need;
    mail.classList.remove('is-new');
    void mail.offsetWidth; // Restarts the animation.
    mail.classList.add('is-new');
  }
  bringToLife(preview, scroller, receive);
  bringToLife(passPreview, $('passScroll'), receive);

  function pageUrl() {
    const copy = preview.cloneNode(true);
    copy.querySelectorAll('[data-edit]').forEach((element) => {
      ['data-edit', 'contenteditable', 'spellcheck'].forEach((name) => element.removeAttribute(name));
    });
    copy.querySelector('.fd-form p').textContent = '';
    const url = URL.createObjectURL(new Blob([toDocument(draft, copy.innerHTML)], { type: 'text/html' }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  }
  $('openFull').addEventListener('click', () => window.open(pageUrl(), '_blank'));
  $('download').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = pageUrl();
    link.download = address(draft.name).replace(/\.example$/, '.html');
    document.body.append(link);
    link.click();
    link.remove();
  });

  /* ---------- Writing a new brief ---------- */

  const status = $('briefStatus');

  $('briefForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const brief = $('brief').value.trim().replace(/\s+/g, ' ');
    if (brief.length < 4) {
      status.textContent = 'Write a few words about your business first.';
      $('brief').focus();
      return;
    }
    const file = makeFile('', brief, true);
    const own = files.filter((f) => f.own);
    if (own.length >= MAX_SAVED) files.splice(files.indexOf(own[0]), 1);
    file.drop = 1;
    files.push(file);
    saveBriefs();
    buildFolders();
    lookAt(files.length - 1);
    status.textContent = `Your website for ${file.draft.name} is ready below.`;
    setTimeout(() => openFile(files.indexOf(file)), calm.matches ? 0 : 900);
  });

  askModel.addEventListener('click', async () => {
    const file = current;
    askModel.disabled = true;
    askModel.textContent = 'Fetching the AI model';
    try {
      const result = await window.FyleReader.read(file.brief, (percent) => {
        askModel.textContent = percent < 100 ? `Fetching the AI model, ${percent}%` : 'Starting the AI model';
      });
      const next = create(file.brief, result);
      const words = await window.FyleReader.write(file.brief);
      if (words) Object.assign(next, words);
      if (current === file) finishTyping();
      Object.assign(next, { sections: file.draft.sections, photo: file.draft.photo });
      file.past.push(copyOf(file.draft));
      file.future = [];
      file.draft = next;
      if (current === file) showDraft(file);
      else paintSheet(file);
    } catch (error) {
      console.warn('The AI reader could not run.', error);
      askModel.disabled = false;
      askModel.textContent = 'The AI model did not load. Try again';
    }
  });

  /* ---------- How it works ---------- */

  const how = $('how');
  const pass = $('pass');
  const steps = [...document.querySelectorAll('#steps button')];
  let stage = 0;

  function updateStage() {
    const box = how.getBoundingClientRect();
    const progress = clamp(-box.top / (box.height - window.innerHeight), 0, 0.999);
    const next = Math.floor(progress * 4) + 1;
    if (next === stage) return;
    stage = next;
    pass.dataset.stage = stage;
    // Only the finished site can be used.
    passPreview.inert = stage !== 4;
    $('passScroll').scrollTop = 0;
    steps.forEach((step, i) => {
      if (i === stage - 1) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', updateStage, { passive: true });
  window.addEventListener('resize', updateStage);
  steps.forEach((step, i) => step.addEventListener('click', () => {
    const top = how.getBoundingClientRect().top + window.scrollY;
    const travel = how.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + travel * ((i + 0.5) / 4), behavior: scrollStyle() });
  }));
  updateStage();

  /* ---------- Load time ---------- */

  window.addEventListener('load', () => setTimeout(() => {
    const page = performance.getEntriesByType('navigation')[0];
    if (page && page.domContentLoadedEventEnd) {
      $('readyTime').textContent = (page.domContentLoadedEventEnd / 1000).toFixed(2) + ' seconds';
    }
  }, 0));

  /* ---------- Starting a project ---------- */

  function fillDraftField() {
    $('draftField').value = $('attach').checked && draft
      ? `${draft.name}: ${current.brief} (headline: ${draft.headline})`
      : '';
  }
  $('attach').addEventListener('change', fillDraftField);

  /* ---------- Menu ---------- */

  function setMenu(isOpen) {
    $('menu').classList.toggle('is-open', isOpen);
    $('menuButton').setAttribute('aria-expanded', isOpen);
    $('menuButton').textContent = isOpen ? 'Close' : 'Menu';
  }
  $('menuButton').addEventListener('click', () => setMenu(!$('menu').classList.contains('is-open')));
  $('menu').addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && $('menu').classList.contains('is-open')) {
      setMenu(false);
      $('menuButton').focus();
    }
  });

  /* ---------- Themes ---------- */

  const THEMES = {
    light: 'Light', dark: 'Dark', beige: 'Beige', brown: 'Brown', nordic: 'Nordic', contrast: 'Contrast', system: 'System'
  };
  const THEME_STORE = 'fyle-theme';
  const page = document.documentElement;
  const themeButton = $('themeButton');
  const themeMenu = $('themeMenu');
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  let themeChoice = 'system';
  let wipe = null;
  try {
    const saved = localStorage.getItem(THEME_STORE);
    if (Object.hasOwn(THEMES, saved)) themeChoice = saved;
  } catch (error) { /* Storage is off, so follow the device. */ }

  const themeItems = Object.entries(THEMES).map(([id, label]) => {
    const item = document.createElement('button');
    const dot = document.createElement('span');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.tabIndex = -1;
    dot.className = 'theme-dot';
    if (id !== 'system') dot.dataset.theme = id;
    item.append(dot, label);
    item.addEventListener('click', (event) => {
      const box = themeButton.getBoundingClientRect();
      // The keyboard sends clicks with no pointer position, so start from the button.
      const from = event.detail === 0
        ? [box.left + box.width / 2, box.top + box.height / 2]
        : [event.clientX, event.clientY];
      themeChoice = id;
      try { localStorage.setItem(THEME_STORE, id); } catch (error) { /* It lasts for this visit. */ }
      openThemes(false);
      themeButton.focus({ preventScroll: true });
      applyTheme(from);
    });
    themeMenu.append(item);
    return item;
  });

  function paintTheme(theme) {
    page.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content =
      getComputedStyle(page).getPropertyValue('--ground').trim();
  }

  function applyTheme(from) {
    const theme = themeChoice === 'system' ? (systemDark.matches ? 'dark' : 'light') : themeChoice;
    themeButton.setAttribute('aria-label', `Change theme, now ${THEMES[themeChoice]}`);
    themeItems.forEach((item, i) => item.setAttribute('aria-checked', Object.keys(THEMES)[i] === themeChoice));
    if (page.dataset.theme === theme || calm.matches || !from) {
      paintTheme(theme);
    } else if (document.startViewTransition) {
      const [x, y] = from;
      const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const change = document.startViewTransition(() => {
        page.classList.add('theme-wipe');
        paintTheme(theme);
      });
      wipe = change;
      change.ready.then(() => page.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: '::view-transition-new(root)' }
      )).catch(() => { /* A newer change took over. */ });
      change.finished.catch(() => {}).then(() => {
        if (wipe === change) page.classList.remove('theme-wipe');
      });
    } else {
      page.classList.add('theme-fade');
      paintTheme(theme);
      setTimeout(() => page.classList.remove('theme-fade'), 300);
    }
  }

  function openThemes(isOpen) {
    themeMenu.hidden = !isOpen;
    themeButton.setAttribute('aria-expanded', isOpen);
    if (isOpen) {
      setMenu(false);
      themeItems[Object.keys(THEMES).indexOf(themeChoice)].focus({ preventScroll: true });
    }
  }
  themeButton.addEventListener('click', () => openThemes(themeMenu.hidden));
  themeMenu.addEventListener('keydown', (event) => {
    const now = themeItems.indexOf(document.activeElement);
    const count = themeItems.length;
    const next = {
      ArrowDown: (now + 1) % count, ArrowUp: (now - 1 + count) % count, Home: 0, End: count - 1
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      themeItems[next].focus();
    } else if (event.key === 'Escape') {
      openThemes(false);
      themeButton.focus();
    } else if (event.key === 'Tab') {
      openThemes(false);
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!themeMenu.hidden && !$('theme').contains(event.target)) openThemes(false);
  });
  systemDark.addEventListener('change', () => { if (themeChoice === 'system') applyTheme(); });
  applyTheme();

  /* ---------- Start ---------- */

  buildFolders();
  showDraft(files[FIRST_FILE]);
  updateCard();
  paintDrawer();
  wake();
})();
