/*
 * The draft engine: turns a one-line brief into a small website.
 * No DOM access here except in the strings it returns, so it can be reused anywhere.
 */
(function () {
  'use strict';

  /* ---------- Small helpers ---------- */

  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function luminance(hex) {
    const channel = (start) => {
      const v = parseInt(hex.slice(start, start + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  }

  // Black or white, whichever reads better on the given colour.
  function textOn(hex) {
    const l = luminance(hex);
    return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#111111' : '#ffffff';
  }

  /* ---------- Colours: [background, ink, main, second, soft] ---------- */

  const PALETTES = [
    ['#FFF6E9', '#33170B', '#D9541E', '#F5B83D', '#FBDDB4'], // 0 oven
    ['#F3F7F2', '#0F2A1D', '#1E7A4C', '#F28C6A', '#CFE5D3'], // 1 leaf
    ['#F2F8FC', '#0D2540', '#1C6FD1', '#FF9E80', '#CBE3F6'], // 2 clinic
    ['#FFF3F6', '#3B0A22', '#D81E5B', '#FFC145', '#FBCFDD'], // 3 raspberry
    ['#F4F4EF', '#17181A', '#E23D28', '#2B50AA', '#DAD9CF'], // 4 poster
    ['#F7F5FB', '#1F1642', '#5A3FC0', '#F2A541', '#DAD2F2'], // 5 dusk
    ['#F0F6F6', '#06282B', '#0B7A75', '#F4D35E', '#C2E0DE'], // 6 lagoon
    ['#FBF7F0', '#2A211C', '#8C4A2F', '#7C9A92', '#E6D8C7'], // 7 clay
    ['#F5F7FA', '#111C2D', '#27406B', '#D9A441', '#D3DCE8']  // 8 ledger
  ];

  const PALETTE_NAMES = ['Oven', 'Leaf', 'Sky', 'Raspberry', 'Poster', 'Dusk', 'Lagoon', 'Clay', 'Ledger'];

  /* ---------- Type: `scale` evens out wide and narrow faces ---------- */

  const FONTS = [
    { head: 'Bagel Fat One', query: 'Bagel+Fat+One', scale: 1 },
    { head: 'Newsreader', query: 'Newsreader:wght@400..700', scale: 1.08 },
    { head: 'Anton', query: 'Anton', scale: 1.12 },
    { head: 'Unbounded', query: 'Unbounded:wght@300..800', scale: 0.7 },
    { head: 'Syne', query: 'Syne:wght@400..800', scale: 0.86 },
    { head: 'Young Serif', query: 'Young+Serif', scale: 0.94 },
    { head: 'Familjen Grotesk', query: 'Familjen+Grotesk:wght@400..700', scale: 1 },
    { head: 'Gloock', query: 'Gloock', scale: 1 }
  ];

  const LAYOUTS = ['split', 'poster', 'side'];

  const fontUrl = (font) =>
    `https://fonts.googleapis.com/css2?family=${font.query}&family=Figtree:wght@400..700&display=swap`;

  /* ---------- Pictures. a = main, b = second, c = ink, d = background ---------- */

  const ART = {
    cup: '<circle class="b" cx="284" cy="116" r="54"/><path class="lc" d="M150 128c-16-20 16-34 0-56M198 128c-16-20 16-34 0-56"/><path class="a" d="M84 160h200v66c0 58-42 92-100 92S84 284 84 226z"/><path class="la" d="M284 184h22a34 34 0 0 1 0 68h-26"/><rect class="c" x="52" y="318" width="264" height="16" rx="8"/>',
    care: '<circle class="b" cx="298" cy="104" r="44"/><path class="a" d="M200 326C92 254 60 204 60 158c0-44 34-74 72-74 30 0 54 16 68 42 14-26 38-42 68-42 38 0 72 30 72 74 0 46-32 96-140 168z"/><path class="ld" d="M200 160v84M158 202h84"/>',
    bag: '<circle class="b" cx="290" cy="110" r="56"/><path class="a" d="M92 146h216l20 176H72z"/><path class="lc" d="M148 178v-46a52 52 0 0 1 104 0v46"/><rect class="c" x="44" y="320" width="312" height="16" rx="8"/><path class="ld" d="M160 252q40 30 80 0"/>',
    bakery: '<circle class="b" cx="292" cy="112" r="56"/><path class="a" d="M58 304C44 184 122 148 200 148s156 36 142 156z"/><path class="ld" d="M128 184l-22 62M186 172l-18 74M246 176l-14 70M300 198l-10 48"/><rect class="c" x="28" y="304" width="344" height="16" rx="8"/>',
    restaurant: '<path class="lc" d="M236 60L176 214M282 66L206 214"/><circle class="b" cx="136" cy="196" r="36"/><path class="a" d="M52 206h296c0 88-58 134-148 134S52 294 52 206z"/><rect class="c" x="36" y="194" width="328" height="20" rx="10"/><path class="ld" d="M96 256h208"/><rect class="c" x="146" y="336" width="108" height="16" rx="8"/>',
    clinic: '<circle class="b" cx="296" cy="106" r="46"/><path class="d" d="M200 118c-34-30-112-22-112 58 0 70 26 154 56 154 26 0 22-78 56-78s30 78 56 78c30 0 56-84 56-154 0-80-78-88-112-58z"/><circle class="c" cx="160" cy="188" r="10"/><circle class="c" cx="240" cy="188" r="10"/><path class="lc" d="M170 216q30 26 60 0"/><path class="la" d="M54 80v44M32 102h44"/>',
    animals: '<rect class="b" x="60" y="292" width="280" height="44" rx="22"/><path class="a" d="M108 300V160c0-56 40-84 92-84s92 28 92 84v140z"/><path class="c" d="M112 104c-46-8-64 40-54 100 32 6 58-12 62-44zM288 104c46-8 64 40 54 100-32 6-58-12-62-44z"/><ellipse class="d" cx="200" cy="208" rx="52" ry="42"/><ellipse class="c" cx="200" cy="190" rx="19" ry="13"/><circle class="c" cx="162" cy="146" r="9"/><circle class="c" cx="238" cy="146" r="9"/><path class="lc" d="M200 202v18M178 224q22 16 44 0"/>',
    fitness: '<circle class="b" cx="200" cy="200" r="128"/><rect class="c" x="40" y="188" width="320" height="24" rx="12"/><rect class="a" x="84" y="104" width="46" height="192" rx="14"/><rect class="a" x="270" y="104" width="46" height="192" rx="14"/><rect class="c" x="56" y="140" width="28" height="120" rx="10"/><rect class="c" x="316" y="140" width="28" height="120" rx="10"/>',
    advice: '<rect class="d" x="104" y="52" width="192" height="260" rx="6"/><path class="lc" d="M136 100h128M136 136h128M136 172h76"/><rect class="a" x="136" y="238" width="26" height="42"/><rect class="b" x="174" y="216" width="26" height="64"/><rect class="a" x="212" y="194" width="26" height="86"/><rect class="c" x="60" y="312" width="280" height="18" rx="9"/><circle class="b" cx="304" cy="84" r="34"/>',
    craft: '<circle class="b" cx="280" cy="126" r="64"/><path class="a" d="M150 120h92c-4 36 46 60 46 122 0 50-38 80-92 80s-92-30-92-80c0-62 50-86 46-122z"/><rect class="c" x="138" y="104" width="116" height="20" rx="10"/><path class="ld" d="M112 218q42 26 84 0t84 0M108 252q44 26 88 0t88 0"/><rect class="c" x="60" y="320" width="280" height="16" rx="8"/>',
    plants: '<circle class="b" cx="108" cy="112" r="50"/><path class="lc" d="M200 262V110"/><path class="a" d="M200 214c-14-66-66-88-118-78 4 58 54 92 118 78zM200 174c6-66 56-96 114-92 2 60-46 100-114 92z"/><path class="c" d="M200 128c-24-26-22-60 0-84 22 24 24 58 0 84z"/><path class="d" d="M134 258h132l-18 88h-96z"/><rect class="c" x="122" y="246" width="156" height="22" rx="8"/>',
    music: '<circle class="c" cx="184" cy="204" r="140"/><path class="ring" d="M184 92a112 112 0 0 1 112 112M184 120a84 84 0 0 1 84 84M184 316a112 112 0 0 1-112-112M184 288a84 84 0 0 1-84-84"/><circle class="a" cx="184" cy="204" r="50"/><circle class="d" cx="184" cy="204" r="9"/><path class="lb" d="M344 64v124l-76 72"/><circle class="b" cx="344" cy="64" r="24"/>',
    learning: '<circle class="b" cx="200" cy="106" r="54"/><path class="a" d="M200 180c-42-28-94-34-148-26v156c54-8 106-2 148 26z"/><path class="c" d="M200 180c42-28 94-34 148-26v156c-54-8-106-2-148 26z"/><path class="ld" d="M84 196q48-2 86 18M84 236q48-2 86 18M316 196q-48-2-86 18M316 236q-48-2-86 18"/>',
    software: '<rect class="c" x="44" y="82" width="312" height="222" rx="18"/><rect class="d" x="60" y="122" width="280" height="166" rx="8"/><circle class="a" cx="72" cy="102" r="7"/><circle class="b" cx="96" cy="102" r="7"/><rect class="a" x="82" y="146" width="104" height="118" rx="8"/><rect class="b" x="204" y="146" width="114" height="50" rx="8"/><path class="lc" d="M210 224h100M210 252h60"/>',
    stay: '<circle class="b" cx="296" cy="102" r="44"/><path class="a" d="M12 316L136 118l92 146 46-66 114 118z"/><path class="d" d="M136 118l-34 54 24 14 18-14 24 18z"/><path class="c" d="M168 316v-68l52-44 52 44v68z"/><rect class="b" x="206" y="266" width="28" height="50"/><rect class="c" x="0" y="312" width="400" height="16"/>',
    repair: '<circle class="b" cx="200" cy="200" r="132"/><path class="a" d="M262 78a66 66 0 0 0-82 84L84 258a34 34 0 0 0 0 48l10 10a34 34 0 0 0 48 0l96-96a66 66 0 0 0 84-82l-44 44-46-12-12-46z"/><circle class="d" cx="114" cy="286" r="14"/>',
    general: '<rect class="a" x="60" y="172" width="150" height="150"/><circle class="b" cx="262" cy="138" r="80"/><path class="c" d="M210 322l68-118 68 118z"/>'
  };

  const PICTURES = {
    bakery: 'Bread', cup: 'Coffee', restaurant: 'Noodles', clinic: 'Tooth', care: 'Heart', animals: 'Dog',
    fitness: 'Weights', advice: 'Papers', craft: 'Pot', bag: 'Shopping bag', plants: 'Plant', music: 'Record',
    learning: 'Book', software: 'App', stay: 'Mountains', repair: 'Spanner', general: 'Shapes'
  };

  /* ---------- What the engine knows about each kind of business ---------- */

  const TRADES = [
    {
      id: 'bakery', label: 'Bakery or café',
      about: 'We bake in small batches and sell until the shelf is empty. Come early for the best of it, or tell us what you need and we will keep it aside.',
      examples: ['a bakery selling fresh bread', 'a coffee shop', 'I bake cakes to order', 'pastries and desserts'],
      words: ['bakery', 'baker', 'bakes', 'bread', 'sourdough', 'cake', 'cakes', 'pastry', 'pastries', 'cookies', 'coffee', 'cafe', 'café', 'tea', 'dessert'],
      names: ['Nightjar', 'Second Rise', 'Warm Crumb', 'Early Loaf'], palette: 0, font: 0, layout: 'split',
      timed: 'Warm by {time}.', placed: 'Fresh every day in {place}.', plain: ['Still warm.', 'Worth getting up for.'],
      items: [['Bread', 'Baked through the night, sliced if you ask.'], ['Something sweet', 'A short counter that changes with the season.'], ['To order', 'Tell us the day and we will have it ready.']],
      action: 'Reserve a loaf'
    },
    {
      id: 'restaurant', label: 'Restaurant',
      about: 'We cook a short list of dishes and we cook them well. Come alone, come with everyone, or take it home.',
      examples: ['a restaurant', 'a food truck selling street food', 'home cooked meals delivered', 'a pizza place', 'catering for parties'],
      words: ['restaurant', 'ramen', 'noodle', 'noodles', 'pizza', 'biryani', 'thali', 'food', 'kitchen', 'diner', 'bar', 'chef', 'meals', 'tiffin', 'burger', 'sushi', 'catering', 'curry'],
      names: ['Slow Broth', 'Table Nine', 'Low Flame', 'The Long Spoon'], palette: 4, font: 2, layout: 'poster',
      timed: 'Kitchen opens at {time}.', placed: 'Come hungry, {place}.', plain: ['Come hungry.', 'Pull up a chair.'],
      items: [['The menu', 'One page, cooked properly.'], ['Big tables', 'Bring everyone. We will push two together.'], ['Take it home', 'Packed so it still tastes right when you get there.']],
      action: 'Book a table'
    },
    {
      id: 'clinic', label: 'Clinic',
      about: 'We explain things in plain words and never rush you. Bring your questions, and bring someone with you if it helps.',
      examples: ['a dentist', 'a doctor treating patients', 'a therapist offering counselling', 'physiotherapy for injuries', 'an eye clinic'],
      words: ['clinic', 'dentist', 'dental', 'doctor', 'therapy', 'therapist', 'physio', 'health', 'hospital', 'teeth', 'medical', 'patients', 'skin', 'nurse', 'pharmacy', 'eye'],
      names: ['Kind Hands', 'Good Morrow', 'Clear Day', 'Well Again'], palette: 2, font: 6, layout: 'split',
      timed: 'Seen from {time}.', placed: 'Gentle care in {place}.', plain: ['Nothing to be scared of.', 'We listen first.'],
      items: [['First visit', 'A chat, a check, and no surprises.'], ['Ongoing care', 'The same faces every time you come back.'], ['Something urgent', 'Call us and we will find you a slot.']],
      action: 'Book a visit'
    },
    {
      id: 'animals', label: 'Pets and animals',
      about: 'We treat every animal as if it lived with us. You get a message and a photo after each visit.',
      examples: ['dog walking', 'a vet for cats and dogs', 'pet grooming', 'an animal shelter'],
      words: ['dog', 'dogs', 'cat', 'cats', 'pet', 'pets', 'vet', 'grooming', 'puppy', 'kennel', 'animal', 'animals', 'fish', 'horse'],
      names: ['Long Lead', 'Good Boy', 'Muddy Paws', 'Sit & Stay'], palette: 6, font: 0, layout: 'side',
      timed: 'First walk at {time}.', placed: 'Best walks in {place}.', plain: ['They will sleep well tonight.', 'Walkies, sorted.'],
      items: [['Daily walks', 'Small groups and proper distance.'], ['While you are away', 'Fed, brushed and fussed over.'], ['Meet us first', 'Your pet decides if we are any good.']],
      action: 'Meet the team'
    },
    {
      id: 'fitness', label: 'Fitness',
      about: 'You do not need to be fit to start. Come as you are, and we will show you what to do and why.',
      examples: ['a gym', 'yoga classes', 'a personal trainer', 'a football club', 'a dance studio'],
      words: ['gym', 'boxing', 'yoga', 'fitness', 'pilates', 'trainer', 'training', 'workout', 'running', 'cricket', 'football', 'climbing', 'dance', 'sport', 'sports', 'swim', 'cycling'],
      names: ['Strong Start', 'Heavy Day', 'Second Wind', 'Hold Steady'], palette: 4, font: 2, layout: 'poster',
      timed: 'Warm-up at {time}.', placed: 'Get moving, {place}.', plain: ['Show up. Work hard.', 'One more round.'],
      items: [['Beginners', 'Never done it before? Start here.'], ['Open floor', 'Come in and get on with it.'], ['One to one', 'A coach who learns how you move.']],
      action: 'Try a session'
    },
    {
      id: 'advice', label: 'Professional advice',
      about: 'We explain where you stand and what to do next, without the jargon. You always know what we are working on.',
      examples: ['an accountant', 'a lawyer giving legal advice', 'a tax consultant', 'insurance and financial planning', 'a marketing agency'],
      words: ['accountant', 'accounting', 'accounts', 'tax', 'law', 'lawyer', 'legal', 'finance', 'consultant', 'consulting', 'insurance', 'invoices', 'bookkeeping', 'bank', 'property', 'agency', 'marketing'],
      names: ['Plain Figures', 'Clear Terms', 'Fold & File', 'Even Keel'], palette: 8, font: 1, layout: 'side',
      timed: 'Answers from {time}.', placed: 'Straight answers in {place}.', plain: ['Paperwork, dealt with.', 'In plain words.'],
      items: [['Get set up', 'We sort the forms so you can start.'], ['Year round', 'Ask a question whenever you have one.'], ['Untangle it', 'Bring the shoebox. We have seen worse.']],
      action: 'Ask a question'
    },
    {
      id: 'craft', label: 'Maker or shop',
      about: 'Everything here is chosen or made with care, and built to be used. Ask us how any of it was made.',
      examples: ['handmade pottery', 'a clothing boutique', 'a jewellery shop', 'handmade furniture for sale', 'an artist selling paintings'],
      words: ['pottery', 'ceramics', 'ceramic', 'craft', 'handmade', 'jewellery', 'jewelry', 'clothes', 'clothing', 'fashion', 'furniture', 'art', 'studio', 'candles', 'bags', 'shoes', 'textile', 'boutique', 'shop', 'store', 'sarees'],
      names: ['Made Here', 'Slow Hands', 'Thumbprint', 'Good Shelf'], palette: 7, font: 5, layout: 'side',
      timed: 'Doors open at {time}.', placed: 'Made in {place}.', plain: ['Made slowly.', 'No two alike.'],
      items: [['On the shelf', 'What came out of the studio this week.'], ['Made for you', 'Tell us the size, the colour and the date.'], ['Come and make', 'Sleeves up. We will show you how.']],
      action: 'See the shelf'
    },
    {
      id: 'plants', label: 'Plants and growing',
      about: 'We only sell what we would grow ourselves. Tell us about your light and your habits, and we will match you with something that lasts.',
      examples: ['a plant shop', 'a florist selling bouquets', 'a garden designer', 'an organic vegetable farm'],
      words: ['plant', 'plants', 'garden', 'gardening', 'flower', 'flowers', 'florist', 'nursery', 'farm', 'farming', 'organic', 'vegetables', 'tree', 'trees', 'landscaping'],
      names: ['Damp Fern', 'Tall Weeds', 'Root & Stem', 'Green Corner'], palette: 1, font: 5, layout: 'split',
      timed: 'Watered by {time}.', placed: 'A greener {place}.', plain: ['Hard to kill.', 'Something to look after.'],
      items: [['For dark rooms', 'Plants that forgive a north window.'], ['For busy people', 'Water them when you remember.'], ['Plant doctor', 'Bring a sad leaf and we will take a look.']],
      action: 'Find your plant'
    },
    {
      id: 'music', label: 'Music and events',
      about: 'We are here for good sound and good company. Come for one song and stay for the rest.',
      examples: ['a live music venue', 'a record shop selling vinyl', 'a wedding DJ', 'a festival or party organiser', 'a wedding photographer'],
      words: ['music', 'record', 'records', 'vinyl', 'gig', 'gigs', 'band', 'concert', 'festival', 'dj', 'event', 'events', 'wedding', 'weddings', 'party', 'theatre', 'comedy', 'film', 'podcast'],
      names: ['Side B', 'Back Room', 'Low Ceiling', 'Encore Hall'], palette: 3, font: 3, layout: 'poster',
      timed: 'Doors at {time}.', placed: '{place} after dark.', plain: ['Play it loud.', 'You had to be there.'],
      items: [['What is on', 'The next few nights, in order.'], ['Dig around', 'Crates by the door, turntable at the back.'], ['Hire the room', 'Your night, our speakers.']],
      action: 'See what is on'
    },
    {
      id: 'learning', label: 'Teaching',
      about: 'We teach until it makes sense, then we practise until it sticks. Questions are always welcome.',
      examples: ['a school for children', 'a maths tutor', 'language lessons online', 'a coding course for beginners', 'a public library'],
      words: ['school', 'tutor', 'tutoring', 'course', 'courses', 'teacher', 'teaching', 'lessons', 'classes', 'students', 'learn', 'learning', 'coaching', 'kids', 'education', 'library', 'books', 'language'],
      names: ['Spare Pencil', 'Show Your Working', 'Long Division', 'Front Row'], palette: 5, font: 4, layout: 'split',
      timed: 'Class starts at {time}.', placed: 'Learn it in {place}.', plain: ['Ask the obvious question.', 'It clicks here.'],
      items: [['Small groups', 'Enough people to talk, few enough to be heard.'], ['One to one', 'We go at your speed.'], ['Try a class', 'Sit in on one and see if it suits you.']],
      action: 'Join a class'
    },
    {
      id: 'software', label: 'Software',
      about: 'We built this because the old way took too long. It does one job, and it gets out of your way.',
      examples: ['a mobile app', 'a software company', 'an online tool for teams', 'an AI startup', 'a video game'],
      words: ['app', 'apps', 'software', 'saas', 'platform', 'tool', 'startup', 'ai', 'website', 'dashboard', 'api', 'data', 'tech', 'online', 'game', 'games', 'automation', 'robot'],
      names: ['Tabstop', 'Quiet Build', 'Offcut', 'Smallwork'], palette: 5, font: 6, layout: 'poster',
      timed: 'Done by {time}.', placed: 'Built in {place}.', plain: ['Less clicking.', 'It just gets done.'],
      items: [['Start quickly', 'Open it, name something, begin.'], ['Work together', 'Everyone sees the same thing at the same time.'], ['Leave when you like', 'Your data comes with you.']],
      action: 'Try it now'
    },
    {
      id: 'stay', label: 'Travel and stays',
      about: 'A small place, looked after by the people who live here. We will point you to the good food and the quiet paths.',
      examples: ['a hotel', 'a homestay in the mountains', 'guided tours for travellers', 'a trekking company', 'a holiday villa'],
      words: ['hotel', 'guesthouse', 'homestay', 'hostel', 'travel', 'tour', 'tours', 'trek', 'trekking', 'trip', 'trips', 'resort', 'holiday', 'camping', 'cabin', 'rooms', 'villa', 'beach', 'mountain'],
      names: ['Last Bend', 'Far Window', 'Second Kettle', 'Halfway House'], palette: 6, font: 7, layout: 'split',
      timed: 'Breakfast from {time}.', placed: 'Wake up in {place}.', plain: ['Stay another night.', 'Leave your watch at home.'],
      items: [['The rooms', 'Clean sheets, a good view, a door that shuts.'], ['The table', 'Whatever is cooking, there is enough for you.'], ['Out the door', 'We will draw you a map of the good walks.']],
      action: 'Check dates'
    },
    {
      id: 'repair', label: 'Repairs and building',
      about: 'We look first, tell you what it needs, and then do the work. No job is left half finished.',
      examples: ['a plumber', 'an electrician', 'I repair phones and watches', 'a car mechanic', 'house cleaning', 'a builder renovating homes', 'we fix broken things'],
      words: ['plumber', 'plumbing', 'electrician', 'repair', 'repairs', 'builder', 'building', 'construction', 'mechanic', 'garage', 'cleaning', 'cleaner', 'carpenter', 'painter', 'interior', 'architect', 'car', 'cars', 'bike', 'bikes', 'bicycle', 'bicycles', 'fix', 'fixes', 'mend', 'mends', 'mending', 'servicing', 'laundry'],
      names: ['Tight Fit', 'Steady Ladder', 'Fixed Up', 'Spare Fuse'], palette: 8, font: 2, layout: 'side',
      timed: 'On the job by {time}.', placed: 'Fixed fast in {place}.', plain: ['Fixed properly.', 'We turn up.'],
      items: [['Something broke', 'Send a photo and we will say what it needs.'], ['Something new', 'Measured, agreed and built.'], ['Keep it going', 'A yearly look so it does not break again.']],
      action: 'Send a photo'
    }
  ];

  const GENERAL = {
    id: 'general', label: 'No clear match',
      about: 'This is where your story goes. Say who you are, what you care about, and why people come to you.', examples: [], words: [],
    names: ['Open File', 'First Page', 'Good Start', 'New Leaf'], palette: 4, font: 4, layout: 'split',
    timed: 'Open from {time}.', placed: 'New in {place}.', plain: ['Now open.', 'Here we are.'],
    items: [['What we do', 'The short version, in one sentence.'], ['Who it is for', 'The people who will be glad you exist.'], ['How to start', 'One clear next step.']],
    action: 'Get in touch'
  };

  // Words many kinds of business share, so they only break ties.
  const WEAK_WORDS = new Set(['shop', 'store', 'studio', 'online', 'website', 'ai', 'app', 'tool', 'data', 'food', 'classes', 'kids', 'building', 'bar', 'agency', 'event', 'events']);
  const weigh = (found) => found.reduce((sum, w) => sum + (WEAK_WORDS.has(w) ? 0.4 : 1), 0);

  const LOUD_WORDS = ['loud', 'bold', 'proud', 'fun', 'energetic', 'playful', 'bright', 'wild', 'boxing', 'party'];
  const QUIET_WORDS = ['calm', 'quiet', 'gentle', 'minimal', 'simple', 'soft', 'slow', 'peaceful', 'elegant', 'luxury'];

  // One kind of business can cover several pictures.
  function pictureFor(trade, brief) {
    if (trade.id === 'bakery' && /coffee|caf[eé]|\btea\b|chai/i.test(brief)) return 'cup';
    if (trade.id === 'clinic' && !/dent|teeth|tooth/i.test(brief)) return 'care';
    if (trade.id === 'craft' && !/potter|ceramic|clay/i.test(brief)) return 'bag';
    return trade.id;
  }

  // Parts of the page, by the names their owner sees.
  const SECTIONS = {
    offer: 'What you offer', about: 'About', prices: 'Prices', faq: 'Questions', visit: 'Contact and hours'
  };
  const LINKS = { offer: 'What we do', about: 'About', prices: 'Prices', faq: 'Questions' };

  /* ---------- Reading the brief ---------- */

  const wordsIn = (text) => text.toLowerCase().match(/[\p{L}\d]+/gu) || [];

  function readByWords(brief) {
    const words = new Set(wordsIn(brief));
    const ranked = TRADES
      .map((trade) => ({ trade, found: trade.words.filter((w) => words.has(w)) }))
      .filter((r) => r.found.length)
      .sort((a, b) => weigh(b.found) - weigh(a.found));
    const loud = LOUD_WORDS.filter((w) => words.has(w)).length;
    const quiet = QUIET_WORDS.filter((w) => words.has(w)).length;
    return {
      by: 'words',
      trade: ranked.length ? ranked[0].trade : GENERAL,
      found: ranked.length ? ranked[0].found : [],
      loud: loud > quiet ? 0.85 : quiet > loud ? 0.1 : 0.4
    };
  }

  function details(brief) {
    const name = brief.match(/\b(?:called|named)\s+["“]?([A-Z][\p{L}\d&'’]*(?:\s(?:&|[A-Z\d])[\p{L}\d&'’]*)*)/u);
    const place = brief.match(/\bin\s+([A-Z]\p{L}+(?:\s[A-Z]\p{L}+)?)/u);
    const time = brief.match(/\b(\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/i);
    return {
      name: name && name[1],
      place: place && place[1],
      time: time && time[1].toLowerCase().replace(/\s/g, '')
    };
  }

  // The line under the headline is the visitor's own brief, tidied up.
  function tidyBrief(brief) {
    let text = brief.trim()
      .replace(/^(?:i|we)(?:\s+(?:want|need|would like)|['’]d like)\s+(?:an?\s+)?(?:new\s+)?(?:web\s?site|site|page)\s+for\s+(?:my|our|an?|the)\s+(\S)/i,
        (_, first) => (/[aeiou]/i.test(first) ? 'An ' : 'A ') + first)
      .replace(/,?\s*\b(?:called|named)\s+["“]?[A-Z][\p{L}\d&'’]*(?:\s(?:&|[A-Z\d])[\p{L}\d&'’]*)*["”]?/u, '')
      .replace(/,\s*(?:loud|calm|quiet|bold|playful|minimal|fun)\b.*$/i, '')
      .replace(/\s+/g, ' ').trim();
    if (!text) text = brief.trim();
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return /[.!?]$/.test(text) ? text : text + '.';
  }

  function create(brief, reading) {
    const read = reading || readByWords(brief);
    const { trade } = read;
    const seed = hash(brief.toLowerCase());
    const info = details(brief);
    const template = info.time ? trade.timed : info.place ? trade.placed : trade.plain[seed % trade.plain.length];
    return {
      brief,
      reading: read,
      trade: trade.id,
      picture: pictureFor(trade, brief),
      name: info.name || trade.names[seed % trade.names.length],
      place: info.place || '',
      headline: template.replace('{time}', info.time || '').replace('{place}', info.place || ''),
      sub: tidyBrief(brief),
      items: trade.items.map((item) => item.slice()),
      aboutTitle: 'About us',
      about: trade.about,
      visitTitle: info.place ? `Find us in ${info.place}` : 'Get in touch',
      facts: [
        ['Where', info.place || 'Add your address'],
        ['Open', info.time ? `From ${info.time}` : 'Add your hours'],
        ['Phone', 'Add your number']
      ],
      pricesTitle: 'Prices',
      prices: trade.items.map(([title]) => [title, 'Add a price']),
      faqTitle: 'Questions',
      faq: [
        ['How do I get in touch?', 'Fill in the form on this page and we will write back.'],
        ['Where are you?', info.place ? `We are in ${info.place}. Add your full address here.` : 'Add your address here.'],
        ['When are you open?', info.time ? `From ${info.time}. Add your closing time here.` : 'Add your hours here.']
      ],
      sections: [
        { id: 'offer', on: true }, { id: 'about', on: true }, { id: 'prices', on: false },
        { id: 'faq', on: false }, { id: 'visit', on: true }
      ],
      action: trade.action,
      palette: trade.palette,
      main: '',        // The visitor's own colour, in place of the palette's main one.
      photo: '',       // The visitor's own photo, in place of the drawing.
      corner: null,    // Corner size in pixels. Follows the mood until it is set.
      font: trade.font,
      layout: trade.layout,
      loud: read.loud
    };
  }

  /* ---------- Drawing the draft ---------- */

  const CSS = `
.fd{container-type:inline-size;min-height:100%;background:var(--g);color:var(--t);font-family:Figtree,system-ui,sans-serif;font-size:16px;line-height:1.55;font-synthesis:none;transition:background-color .4s,color .4s}
.fd *{box-sizing:border-box;margin:0}
.fd a{color:inherit;text-decoration:none}
.fd :is(b,h1,h2,h3){font-family:var(--head);font-weight:var(--w);text-wrap:balance}
.fd-nav{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 4cqw}
.fd-nav b{font-size:22px;line-height:1.1}
.fd-nav div{display:flex;align-items:center;gap:22px;font-size:15px}
.fd-nav a:not(.fd-btn):hover,.fd-foot a:hover{text-decoration:underline;text-underline-offset:4px}
.fd-hero{display:grid;gap:4cqw;padding:2cqw 4cqw 5cqw;align-items:center}
.fd h1{font-size:calc((5.6cqw + var(--loud)*5.4cqw)*var(--fs)*var(--ls));line-height:1.02;letter-spacing:-.015em;overflow-wrap:break-word}
.fd-sub{margin-top:18px;max-width:36ch;font-size:clamp(16px,1.9cqw,21px)}
.fd .fd-btn{display:inline-block;padding:13px 22px;border:0;border-radius:var(--r);background:var(--btn);color:var(--btn-t);font:600 16px/1.2 Figtree,system-ui,sans-serif;cursor:pointer;transition:transform .2s}
.fd .fd-btn:hover{transform:translateY(-2px)}
.fd .fd-btn:active{transform:translateY(1px)}
.fd-hero .fd-btn{margin-top:26px}
.fd .fd-nav .fd-btn{padding:10px 16px;font-size:15px}
.fd-art{background:var(--soft);border-radius:calc(var(--r)*1.5);overflow:hidden;position:relative;display:grid;place-items:center}
.fd-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fd svg{display:block;width:100%;height:100%;max-height:100%}
:is(.fd,.pic) .a{fill:var(--main)}:is(.fd,.pic) .b{fill:var(--second)}:is(.fd,.pic) .c{fill:var(--ink)}:is(.fd,.pic) .d{fill:var(--bg)}
:is(.fd,.pic) :is(.la,.lb,.lc,.ld,.ring){fill:none;stroke-width:10;stroke-linecap:round}
:is(.fd,.pic) .la{stroke:var(--main)}:is(.fd,.pic) .lb{stroke:var(--second)}:is(.fd,.pic) .lc{stroke:var(--ink)}:is(.fd,.pic) .ld{stroke:var(--bg)}
:is(.fd,.pic) .ring{stroke:var(--bg);stroke-width:2;opacity:.5}
.fd-split{--ls:.7}.fd-side{--ls:.7}.fd-poster{--ls:1}
.fd-split .fd-hero{grid-template-columns:1fr 1fr}
.fd-side .fd-hero{grid-template-columns:.8fr 1fr}
.fd-side .fd-art{order:-1}
.fd-split .fd-art,.fd-side .fd-art{aspect-ratio:1}
.fd-poster .fd-art{aspect-ratio:16/6}
.fd-offer{display:grid;grid-template-columns:repeat(3,1fr);gap:3cqw;padding:5cqw 4cqw;background:var(--bg);color:var(--ink)}
.fd-crop{aspect-ratio:4/3;margin-bottom:16px;background:var(--soft);border-radius:var(--r);overflow:hidden}
.fd h2{font-size:clamp(26px,4cqw,46px);line-height:1.08}
.fd h3{font-size:clamp(20px,2.3cqw,27px);line-height:1.15}
.fd-offer p{margin-top:6px;max-width:34ch}
.fd-about{display:grid;grid-template-columns:.8fr 1.2fr;gap:4cqw;padding:6cqw 4cqw;background:var(--soft);color:var(--ink)}
.fd-about p{max-width:46ch;font-size:clamp(17px,2.1cqw,23px);line-height:1.45}
.fd-prices,.fd-faq{display:grid;grid-template-columns:.8fr 1.2fr;gap:4cqw;padding:6cqw 4cqw;background:var(--bg);color:var(--ink)}
.fd-list div{display:flex;justify-content:space-between;gap:24px;padding:15px 0;border-top:1px solid color-mix(in srgb,currentColor 30%,transparent);font-size:clamp(17px,1.9cqw,20px)}
.fd-list div:last-child{border-bottom:1px solid color-mix(in srgb,currentColor 30%,transparent)}
.fd-list dd{font-weight:600;text-align:right}
.fd-answers{display:grid;gap:26px}
.fd-answers p{margin-top:6px;max-width:52ch}
.fd-visit{display:grid;grid-template-columns:1fr 1fr;gap:5cqw;padding:6cqw 4cqw;background:var(--ink);color:var(--ink-t)}
.fd-facts{margin-top:22px}
.fd-facts div{display:grid;grid-template-columns:80px 1fr;gap:12px;padding:10px 0;border-top:1px solid color-mix(in srgb,currentColor 30%,transparent)}
.fd-form{display:grid;gap:14px;align-content:start}
.fd-form label{display:grid;gap:5px;font-weight:600}
.fd-form :is(input,textarea){width:100%;padding:11px 13px;border:0;border-radius:calc(var(--r)*.6);background:#fff;color:#111;font:400 16px/1.4 Figtree,system-ui,sans-serif;resize:vertical}
.fd .fd-form .fd-btn{background:var(--second);color:var(--second-t);justify-self:start}
.fd-form p:empty{display:none}
.fd-foot{display:flex;justify-content:space-between;gap:20px;padding:20px 4cqw;background:var(--ink);color:var(--ink-t);font-size:15px}
.fd :focus-visible{outline:3px solid currentColor;outline-offset:3px}
@container (max-width:560px){
.fd-nav div a:not(.fd-btn){display:none}
.fd-nav,.fd-hero,.fd-offer,.fd-about,.fd-prices,.fd-faq,.fd-visit,.fd-foot{padding-left:22px;padding-right:22px}
.fd-split .fd-hero,.fd-side .fd-hero,.fd-offer,.fd-about,.fd-prices,.fd-faq,.fd-visit{grid-template-columns:minmax(0,1fr)}
.fd-hero{gap:28px;padding-bottom:36px}
.fd-side .fd-art{order:0}
.fd h1{font-size:calc((11.5cqw + var(--loud)*4.5cqw)*var(--fs))}
.fd-split .fd-art,.fd-side .fd-art,.fd-poster .fd-art{aspect-ratio:4/3}
.fd-offer{gap:30px;padding-top:36px;padding-bottom:36px}
.fd-about,.fd-prices,.fd-faq,.fd-visit{gap:20px;padding-top:40px;padding-bottom:40px}
}
@media (prefers-reduced-motion:reduce){.fd,.fd *{transition:none!important}}
`;

  const cornerOf = (draft) => draft.corner ?? Math.round(18 - draft.loud * 14);

  function variables(draft) {
    const [bg, ink, paletteMain, second, soft] = PALETTES[draft.palette];
    const main = draft.main || paletteMain;
    const font = FONTS[draft.font];
    const isLoud = draft.loud > 0.6;
    const ground = isLoud ? main : bg;
    const button = isLoud ? ink : main;
    return {
      '--bg': bg, '--ink': ink, '--main': main, '--second': second, '--soft': soft,
      '--g': ground, '--t': isLoud ? textOn(main) : ink,
      '--btn': button, '--btn-t': textOn(button),
      '--ink-t': textOn(ink), '--second-t': textOn(second),
      '--head': `'${font.head}', system-ui, sans-serif`,
      '--fs': font.scale,
      '--w': Math.round(450 + draft.loud * 300),
      '--r': cornerOf(draft) + 'px',
      '--loud': draft.loud
    };
  }

  const svg = (draft, box) =>
    `<svg viewBox="${box || '0 0 400 400'}" aria-hidden="true">${ART[draft.picture]}</svg>`;

  // The visitor's photo if there is one, or the drawing.
  const picture = (draft) =>
    (draft.photo ? `<img src="${escapeHtml(draft.photo)}" alt="">` : svg(draft));

  // `data-edit` names the part of the draft each piece of text belongs to.
  function markup(draft) {
    const e = escapeHtml;
    const crops = ['40 60 200 150', '180 50 200 150', '100 200 200 150'];
    const items = draft.items.map(([title, line], i) => `
<div><div class="fd-crop">${svg(draft, crops[i])}</div><h3 data-edit="items.${i}.0">${e(title)}</h3><p data-edit="items.${i}.1">${e(line)}</p></div>`).join('');
    const facts = draft.facts.map(([title, line], i) => `
<div><dt>${e(title)}</dt><dd data-edit="facts.${i}.1">${e(line)}</dd></div>`).join('');
    const prices = draft.prices.map(([title, price], i) => `
<div><dt data-edit="prices.${i}.0">${e(title)}</dt><dd data-edit="prices.${i}.1">${e(price)}</dd></div>`).join('');
    const answers = draft.faq.map(([question, answer], i) => `
<div><h3 data-edit="faq.${i}.0">${e(question)}</h3><p data-edit="faq.${i}.1">${e(answer)}</p></div>`).join('');
    const parts = {
      offer: `<div class="fd-offer" id="fd-offer">${items}</div>`,
      about: `<div class="fd-about" id="fd-about"><h2 data-edit="aboutTitle">${e(draft.aboutTitle)}</h2><p data-edit="about">${e(draft.about)}</p></div>`,
      prices: `<div class="fd-prices" id="fd-prices"><h2 data-edit="pricesTitle">${e(draft.pricesTitle)}</h2><dl class="fd-list">${prices}</dl></div>`,
      faq: `<div class="fd-faq" id="fd-faq"><h2 data-edit="faqTitle">${e(draft.faqTitle)}</h2><div class="fd-answers">${answers}</div></div>`,
      visit: `<div class="fd-visit" id="fd-visit"><div><h2 data-edit="visitTitle">${e(draft.visitTitle)}</h2><dl class="fd-facts">${facts}</dl></div>
<form class="fd-form"><label>Your name<input name="name" required autocomplete="off"></label><label>What do you need?<textarea name="need" rows="3" required></textarea></label><button class="fd-btn" type="submit">${e(draft.action)}</button><p role="status"></p></form></div>`
    };
    const showing = draft.sections.filter((section) => section.on);
    const links = showing.filter(({ id }) => LINKS[id]).map(({ id }) => `<a href="#fd-${id}">${LINKS[id]}</a>`).join('');
    return `
<div class="fd-nav" id="fd-top"><b data-edit="name">${e(draft.name)}</b><div>${links}<a class="fd-btn" href="#fd-visit">Contact</a></div></div>
<div class="fd-hero"><div><h1 data-edit="headline">${e(draft.headline)}</h1><p class="fd-sub" data-edit="sub">${e(draft.sub)}</p><a class="fd-btn" href="#fd-visit">${e(draft.action)}</a></div>
<div class="fd-art">${picture(draft)}</div></div>
${showing.map(({ id }) => parts[id]).join('\n')}
<div class="fd-foot"><span>${e(draft.name)}</span><a href="#fd-top">Back to top</a></div>`;
  }

  // A complete page the visitor can keep. `inner` is the edited markup from the preview.
  function toDocument(draft, inner) {
    const style = Object.entries(variables(draft)).map(([k, v]) => `${k}:${v}`).join(';');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(draft.name)}</title>
<link rel="stylesheet" href="${escapeHtml(fontUrl(FONTS[draft.font]))}">
<style>
body{margin:0}
${CSS}
.fd{min-height:100vh}
</style>
</head>
<body>
<div class="fd fd-${draft.layout}" style="${escapeHtml(style)}">${inner}</div>
<script>
// Opens the visitor's email app. Put your own address between the quotes.
const EMAIL = '';
document.querySelector('.fd-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Enquiry from ' + form.get('name')) +
    '&body=' + encodeURIComponent(form.get('need'));
});
</script>
</body>
</html>`;
  }

  window.FyleDrafts = {
    CSS, TRADES, GENERAL, PALETTES, PALETTE_NAMES, PICTURES, SECTIONS, FONTS, LAYOUTS,
    create, readByWords, weigh, variables, cornerOf, markup, svg, picture, toDocument, fontUrl
  };
})();
