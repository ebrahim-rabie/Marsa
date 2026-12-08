/**
 * Centralized public/runtime configuration and feature flags for Marsa.
 */

export function isDemoModeEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

export function isDemoModeEnabledServer(): boolean {
  return (
    process.env.ENABLE_DEMO_MODE === 'true' &&
    process.env.NODE_ENV !== 'production'
  );
}

export function arePortalsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_PORTALS === 'true';
}

export function getWhatsAppNumber(): string {
  return (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
}

/**
 * Builds a WhatsApp Business deep-link using NEXT_PUBLIC_WHATSAPP_NUMBER.
 * Avoids hardcoding placeholder phone numbers if the env var is not yet set.
 */
export function getWhatsAppUrl(message?: string): string {
  const digits = getWhatsAppNumber();
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  if (!message) {
    return digits ? base : 'https://wa.me/?text=Marsa%20B2B%20Sourcing';
  }
  return `${base}?text=${encodeURIComponent(message)}`;
}
