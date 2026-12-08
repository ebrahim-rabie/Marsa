import { afterEach, describe, expect, it } from 'vitest';
import {
  getWhatsAppNumber,
  getWhatsAppUrl,
  isDemoModeEnabledServer,
} from '@/lib/config';

describe('config helpers', () => {
  const origWa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  const origDemo = process.env.ENABLE_DEMO_MODE;

  afterEach(() => {
    if (origWa === undefined) delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
    else process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = origWa;
    if (origDemo === undefined) delete process.env.ENABLE_DEMO_MODE;
    else process.env.ENABLE_DEMO_MODE = origDemo;
  });

  it('sanitizes non-digit characters from WhatsApp phone number', () => {
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = '+20 101-234-5678';
    expect(getWhatsAppNumber()).toBe('201012345678');
    expect(getWhatsAppUrl('Hello RFQ-1001')).toBe(
      'https://wa.me/201012345678?text=Hello%20RFQ-1001'
    );
  });

  it('never emits placeholder number 201000000000 when env var is unset', () => {
    delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
    const url = getWhatsAppUrl('Hi');
    expect(url).not.toContain('201000000000');
    expect(url).toBe('https://wa.me/?text=Hi');
  });

  it('keeps server demo mode disabled unless explicitly enabled', () => {
    delete process.env.ENABLE_DEMO_MODE;
    expect(isDemoModeEnabledServer()).toBe(false);
  });
});
