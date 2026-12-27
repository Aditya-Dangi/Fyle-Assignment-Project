/*
 * The optional AI reader. Nothing here is downloaded until the visitor asks for it.
 *
 * 1. MiniLM, a small language model, runs in the browser through Transformers.js.
 *    It compares the meaning of the brief with a few examples of each kind of business.
 * 2. If the browser ships its own language model (Chrome's Prompt API),
 *    that model also writes the words for the draft.
 *
 * The brief never leaves the visitor's device.
 */
(function () {
  'use strict';

  const LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1';
  const MODEL = 'Xenova/all-MiniLM-L6-v2';
  const LOUD = 'loud, bold, energetic, playful and fun';
  const QUIET = 'calm, quiet, gentle, elegant and minimal';

  const UNSURE = 0.26; // Below this, the closest match is a guess.

  let ready = null;

  function load(onProgress) {
    if (ready) return ready;
    ready = (async () => {
      const { pipeline } = await import(LIBRARY);
      const embed = await pipeline('feature-extraction', MODEL, {
        dtype: 'q8',
        progress_callback: (event) => {
          if (event.status === 'progress' && /\.onnx$/.test(event.file || '')) {
            onProgress(Math.round(event.progress || 0));
          }
        }
      });
      const toVectors = async (texts) =>
        (await embed(texts, { pooling: 'mean', normalize: true })).tolist();
      const { TRADES } = window.FyleDrafts;
      const vectors = await toVectors([LOUD, QUIET, ...TRADES.flatMap((t) => t.examples)]);
      const [loud, quiet] = vectors.splice(0, 2);
      const known = TRADES.map((trade) => ({ trade, vectors: vectors.splice(0, trade.examples.length) }));
      return { toVectors, known, loud, quiet };
    })();
    // Allow another try if the download fails.
    ready.catch(() => { ready = null; });
    return ready;
  }

  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

  async function read(brief, onProgress) {
    const { GENERAL, readByWords, weigh } = window.FyleDrafts;
    const { toVectors, known, loud, quiet } = await load(onProgress || (() => {}));
    const [vector] = await toVectors([brief]);
    const ranked = known
      .map(({ trade, vectors }) => ({ trade, score: Math.max(...vectors.map((v) => dot(vector, v))) }))
      .sort((a, b) => b.score - a.score);
    // An exact word is good evidence too, so it settles close calls.
    const words = readByWords(brief);
    const total = ({ trade, score }) => score + (trade === words.trade ? Math.min(0.2, weigh(words.found) * 0.12) : 0);
    const best = ranked.reduce((a, b) => (total(b) > total(a) ? b : a));
    const mood = dot(vector, loud) - dot(vector, quiet);
    return {
      by: 'model',
      trade: total(best) >= UNSURE ? best.trade : GENERAL,
      ranked: ranked.slice(0, 3),
      loud: Math.min(1, Math.max(0, 0.45 + mood * 4))
    };
  }

  const SHAPE = {
    type: 'object',
    required: ['headline', 'items'],
    properties: {
      headline: { type: 'string' },
      items: {
        type: 'array', minItems: 3, maxItems: 3,
        items: {
          type: 'object', required: ['title', 'line'],
          properties: { title: { type: 'string' }, line: { type: 'string' } }
        }
      }
    }
  };

  // Returns { headline, items } or null when the browser has no model of its own.
  async function write(brief) {
    if (!('LanguageModel' in window)) return null;
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 20000);
    let session;
    try {
      const options = { expectedOutputs: [{ type: 'text', languages: ['en'] }] };
      if (await window.LanguageModel.availability(options) !== 'available') return null;
      session = await window.LanguageModel.create({ ...options, signal: timeout.signal });
      const answer = await session.prompt(
        'Write words for a small business website. Headline: at most five plain words. ' +
        'Then three things they offer, each with a title of one to three words and one short sentence. ' +
        'Do not invent prices, awards, numbers or reviews. The business: ' + JSON.stringify(brief),
        { responseConstraint: SHAPE, signal: timeout.signal }
      );
      const { headline, items } = JSON.parse(answer);
      if (!headline || !Array.isArray(items) || items.length !== 3) return null;
      return {
        headline: String(headline).slice(0, 60),
        items: items.map((i) => [String(i.title).slice(0, 40), String(i.line).slice(0, 140)])
      };
    } catch (error) {
      return null;
    } finally {
      clearTimeout(timer);
      if (session) session.destroy();
    }
  }

  window.FyleReader = { read, write };
})();
