import { afterEach, describe, expect, it } from 'vitest';
import { QUICK_TRADE_REPLIES, translateTradeMessage } from '@/lib/translation';

describe('translateTradeMessage', () => {
  const origGemini = process.env.GEMINI_API_KEY;
  const origOpenAi = process.env.TRANSLATION_API_KEY;

  afterEach(() => {
    if (origGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemini;
    if (origOpenAi === undefined) delete process.env.TRANSLATION_API_KEY;
    else process.env.TRANSLATION_API_KEY = origOpenAi;
  });

  it('returns identity when source and target language match', async () => {
    const res = await translateTradeMessage({
      text: 'Hello factory',
      sourceLang: 'en',
      targetLang: 'en',
    });
    expect(res.provider).toBe('identity');
    expect(res.translatedText).toBe('Hello factory');
  });

  it('resolves exact quick-reply trade dictionary phrases instantaneously', async () => {
    const samplesReply = QUICK_TRADE_REPLIES[0];
    const res = await translateTradeMessage({
      text: samplesReply.textAr,
      sourceLang: 'ar',
      targetLang: 'zh',
    });
    expect(res.provider).toBe('trade_dictionary');
    expect(res.translatedText).toBe(samplesReply.textZh);
  });

  it('falls back to semantic trade terminology when no live API key is configured', async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.TRANSLATION_API_KEY;
    const res = await translateTradeMessage({
      text: 'Please confirm ACID customs paperwork',
      sourceLang: 'en',
      targetLang: 'zh',
    });
    expect(res.provider).toBe('semantic_trade_model');
    expect(res.translatedText).toContain('ACID');
  });
});
