import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { CustomBrandLogo } from '../types/cadence';

type BrandSize = 'xs' | 'sm' | 'md' | 'lg';
type BrandKind = 'auto' | 'bank' | 'card' | 'platform' | 'project';

interface BrandLogoProps {
  name: string;
  url?: string;
  category?: string;
  kind?: BrandKind;
  size?: BrandSize;
  logoDataUrl?: string;
  accentColor?: string;
  shortLabel?: string;
  className?: string;
}

interface BuiltInBrand {
  id: string;
  match: RegExp;
  bg: string;
  border: string;
  fg: string;
  render: () => React.ReactNode;
}

const SIZE_CLASSES: Record<BrandSize, string> = {
  xs: 'h-6 w-6 rounded-md text-[10px]',
  sm: 'h-8 w-8 rounded-lg text-[11px]',
  md: 'h-10 w-10 rounded-xl text-[13px]',
  lg: 'h-12 w-12 rounded-2xl text-[15px]',
};

const ICON_SCALE: Record<BrandSize, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4.5 w-4.5',
  md: 'h-5.5 w-5.5',
  lg: 'h-6.5 w-6.5',
};

const BUILTIN_BRANDS: BuiltInBrand[] = [
  // --- PLATFORMS & CREDENTIALS ---
  {
    id: 'amazon-prime',
    match: /\b(amazon\s*prime|prime\s*video|amazon|aws)\b/i,
    bg: 'bg-[#00A8E1]',
    border: 'border-[#0284C7]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <text
          x="12"
          y="13"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11.5"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          a
        </text>
        <path
          d="M5.2 16C9 19 15 19 18.8 16"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M17 15.1L19.4 15.8L18.5 18.1"
          stroke="#FDE047"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'netflix',
    match: /\bnetflix\b/i,
    bg: 'bg-[#141414]',
    border: 'border-[#2B2B2B]',
    fg: '#E50914',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path d="M6.5 4.5H9.6V19.5H6.5V4.5Z" fill="#B20710" />
        <path d="M14.4 4.5H17.5V19.5H14.4V4.5Z" fill="#B20710" />
        <path d="M6.5 4.5H9.7L17.5 19.5H14.3L6.5 4.5Z" fill="#E50914" />
      </svg>
    ),
  },
  {
    id: 'wordpress',
    match: /\b(wordpress|wp-admin|wp)\b/i,
    bg: 'bg-[#21759B]',
    border: 'border-[#1B6080]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <circle cx="12" cy="12" r="8.5" stroke="#FFFFFF" strokeWidth="1.6" />
        <path
          d="M6.6 9.2L9.7 17.5L12 11.2L14.3 17.5L17.4 9.2"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'google',
    match: /\b(google|gmail|gcal|workspace|youtube|gemini)\b/i,
    bg: 'bg-white',
    border: 'border-[#E5E7EB]',
    fg: '#111827',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full">
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        />
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
      </svg>
    ),
  },
  {
    id: 'expertcivil',
    match: /\bexpertcivil\b/i,
    bg: 'bg-[#0F766E]',
    border: 'border-[#0D9488]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path
          d="M12 4L5 19H8.2L12 10.5L15.8 19H19L12 4Z"
          fill="#FFFFFF"
        />
        <path
          d="M6.5 14.8H17.5"
          stroke="#99F6E4"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="12" cy="4.5" r="1.4" fill="#99F6E4" />
      </svg>
    ),
  },
  {
    id: 'readymadefiles',
    match: /\breadymadefiles\b/i,
    bg: 'bg-[#4F46E5]',
    border: 'border-[#4338CA]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect
          x="5.5"
          y="4.5"
          width="10"
          height="12"
          rx="2"
          fill="#C7D2FE"
          opacity="0.7"
        />
        <rect x="8.5" y="7.5" width="10" height="12" rx="2" fill="#FFFFFF" />
        <path
          d="M11 11.5H16M11 14.5H14.5"
          stroke="#4F46E5"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'livfloor',
    match: /\blivfloor\b/i,
    bg: 'bg-[#D97706]',
    border: 'border-[#B45309]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect
          x="4.5"
          y="4.5"
          width="15"
          height="15"
          rx="2.5"
          stroke="#FFFFFF"
          strokeWidth="1.8"
        />
        <path
          d="M4.5 12H13.5M13.5 4.5V19.5"
          stroke="#FDE68A"
          strokeWidth="1.6"
        />
      </svg>
    ),
  },
  {
    id: 'cloudflare',
    match: /\b(cloudflare|namecheap|godaddy|hostinger)\b/i,
    bg: 'bg-[#FFF7ED]',
    border: 'border-[#FED7AA]',
    fg: '#EA580C',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path
          d="M17.2 17H7.5C5.5 17 4 15.6 4 13.7C4 12 5.2 10.6 6.9 10.4C7.5 7.9 9.7 6.2 12.4 6.2C15.5 6.2 18 8.6 18.1 11.7C19.3 12.1 20 13.2 20 14.5C20 15.9 18.8 17 17.2 17Z"
          fill="#F97316"
        />
      </svg>
    ),
  },
  {
    id: 'razorpay',
    match: /\b(razorpay|stripe|paypal)\b/i,
    bg: 'bg-[#072654]',
    border: 'border-[#1E3A8A]',
    fg: '#3395FF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path d="M13.5 4.5L9.5 19.5H6L10 8.5L13.5 4.5Z" fill="#3395FF" />
        <path d="M18 4.5L12.5 19.5H15.8L20 7.5L18 4.5Z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'github',
    match: /\bgithub\b/i,
    bg: 'bg-[#18191B]',
    border: 'border-[#27272A]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="#FFFFFF">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12c0 4.2 2.72 7.76 6.5 9.02.48.09.65-.21.65-.46 0-.23-.01-.83-.01-1.63-2.64.57-3.2-1.27-3.2-1.27-.43-1.1-1.06-1.39-1.06-1.39-.86-.59.07-.58.07-.58.95.07 1.46.98 1.46.98.85 1.45 2.23 1.03 2.77.79.09-.62.33-1.03.6-1.27-2.11-.24-4.33-1.06-4.33-4.7 0-1.04.37-1.89.98-2.55-.1-.24-.42-1.21.09-2.52 0 0 .8-.26 2.61.97a9.1 9.1 0 014.76 0c1.81-1.23 2.61-.97 2.61-.97.51 1.31.19 2.28.09 2.52.61.66.98 1.51.98 2.55 0 3.65-2.22 4.46-4.34 4.69.34.29.65.87.65 1.76 0 1.27-.01 2.29-.01 2.6 0 .25.17.56.66.46A9.5 9.5 0 0021.5 12c0-5.25-4.25-9.5-9.5-9.5z"
        />
      </svg>
    ),
  },
  {
    id: 'notion',
    match: /\bnotion\b/i,
    bg: 'bg-white',
    border: 'border-[#E5E7EB]',
    fg: '#111827',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect
          x="4.5"
          y="4.5"
          width="15"
          height="15"
          rx="2.5"
          stroke="#111827"
          strokeWidth="1.8"
        />
        <path
          d="M8.5 16V8L15.5 16V8"
          stroke="#111827"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'spotify',
    match: /\bspotify\b/i,
    bg: 'bg-[#1DB954]',
    border: 'border-[#16A34A]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path
          d="M6.5 9.5C10.2 8.4 14.5 8.7 17.8 10.5M7.5 12.8C10.6 11.9 14.1 12.2 16.8 13.7M8.5 16C11 15.3 13.8 15.5 15.8 16.7"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'figma',
    match: /\bfigma\b/i,
    bg: 'bg-[#1E1E1E]',
    border: 'border-[#333333]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect x="7" y="4" width="5" height="5" rx="2.5" fill="#F24E1E" />
        <rect x="12" y="4" width="5" height="5" rx="2.5" fill="#FF7262" />
        <rect x="7" y="9.5" width="5" height="5" rx="2.5" fill="#A259FF" />
        <circle cx="14.5" cy="12" r="2.5" fill="#1ABCFE" />
        <path d="M7 17.5a2.5 2.5 0 012.5-2.5H12v2.5a2.5 2.5 0 01-5 0z" fill="#0ACF83" />
      </svg>
    ),
  },
  {
    id: 'apple',
    match: /\b(apple|icloud)\b/i,
    bg: 'bg-[#111827]',
    border: 'border-[#1F2937]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="#FFFFFF">
        <path d="M16.2 12.6c0-2 1.6-3 1.7-3-.9-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.4 0-2.6.8-3.3 2-.1.2-1.4 2.5-.4 5.9.5 1.4 1.2 2.9 2.2 2.9.9 0 1.2-.6 2.3-.6s1.4.6 2.3.6c1 0 1.6-1.4 2.2-2.8.7-1.4 1-2.8 1-2.9 0 0-1.5-.6-1.5-2.5zM14.1 6.7c.5-.6.9-1.5.8-2.4-.8 0-1.7.5-2.2 1.1-.5.5-.9 1.4-.8 2.3.8.1 1.7-.4 2.2-1z" />
      </svg>
    ),
  },

  // --- BANKS & FINANCE ---
  {
    id: 'hdfc',
    match: /\bhdfc\b/i,
    bg: 'bg-[#004C8F]',
    border: 'border-[#003A70]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect x="4" y="4" width="16" height="16" rx="1.5" fill="#ED232A" />
        <rect x="7.5" y="7.5" width="9" height="9" fill="#FFFFFF" />
        <rect x="10" y="10" width="4" height="4" fill="#004C8F" />
        <rect x="11.2" y="4" width="1.6" height="3.5" fill="#FFFFFF" />
        <rect x="11.2" y="16.5" width="1.6" height="3.5" fill="#FFFFFF" />
        <rect x="4" y="11.2" width="3.5" height="1.6" fill="#FFFFFF" />
        <rect x="16.5" y="11.2" width="3.5" height="1.6" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'sbi',
    match: /\b(sbi|state\s*bank)\b/i,
    bg: 'bg-[#1C4E9C]',
    border: 'border-[#163D7A]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <circle cx="12" cy="12" r="8" fill="#00B5EF" />
        <circle cx="12" cy="10.2" r="2.3" fill="#1C4E9C" />
        <rect x="11" y="12" width="2" height="8" fill="#1C4E9C" />
      </svg>
    ),
  },
  {
    id: 'icici',
    match: /\bicici\b/i,
    bg: 'bg-[#F37E20]',
    border: 'border-[#D96912]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect x="4" y="4" width="16" height="16" rx="4" fill="#971B2F" />
        <circle cx="12" cy="7.8" r="1.4" fill="#FFFFFF" />
        <path
          d="M12 10.8V17.2"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'kotak',
    match: /\bkotak\b/i,
    bg: 'bg-[#ED1C24]',
    border: 'border-[#C81018]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path
          d="M7.5 16.5C5.6 16.5 4.2 15.1 4.2 13.2C4.2 11.3 5.6 9.9 7.5 9.9C9.8 9.9 11.4 13.5 12 14.5C12.6 13.5 14.2 9.9 16.5 9.9C18.4 9.9 19.8 11.3 19.8 13.2C19.8 15.1 18.4 16.5 16.5 16.5C14.7 16.5 13.4 14.9 12 12.6C10.6 14.9 9.3 16.5 7.5 16.5Z"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'axis',
    match: /\baxis\b/i,
    bg: 'bg-[#97144D]',
    border: 'border-[#7A103E]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path d="M12 4.5L5.5 18.5H9.2L12 12L14.8 18.5H18.5L12 4.5Z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'idfc',
    match: /\bidfc\b/i,
    bg: 'bg-[#9D1D27]',
    border: 'border-[#7E161E]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <rect x="6" y="6" width="5" height="5" fill="#FFFFFF" />
        <rect x="13" y="6" width="5" height="5" fill="#FCA5A5" />
        <rect x="6" y="13" width="5" height="5" fill="#FCA5A5" />
        <rect x="13" y="13" width="5" height="5" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'groww',
    match: /\b(groww|zerodha|kite)\b/i,
    bg: 'bg-[#00D09C]',
    border: 'border-[#059669]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <circle cx="12" cy="12" r="7.5" fill="#FFFFFF" />
        <path d="M12 4.5A7.5 7.5 0 0119.5 12H12V4.5Z" fill="#5367FF" />
      </svg>
    ),
  },
  {
    id: 'upi',
    match: /\b(upi|gpay|phonepe|paytm)\b/i,
    bg: 'bg-[#ECFEFF]',
    border: 'border-[#A5F3FC]',
    fg: '#0E7490',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <path d="M7 5L14 12L7 19V5Z" fill="#059669" />
        <path d="M11 5L18 12L11 19V5Z" fill="#EA580C" />
      </svg>
    ),
  },
  {
    id: 'amex',
    match: /\b(amex|american\s*express)\b/i,
    bg: 'bg-[#006FCF]',
    border: 'border-[#0058A8]',
    fg: '#FFFFFF',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="none">
        <text
          x="12"
          y="14.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="7.5"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          AMEX
        </text>
      </svg>
    ),
  },
];

const FALLBACK_PALETTES = [
  { bg: 'bg-[#EEF2FF]', border: 'border-[#C7D2FE]', text: 'text-[#4338CA]' },
  { bg: 'bg-[#ECFDF5]', border: 'border-[#A7F3D0]', text: 'text-[#047857]' },
  { bg: 'bg-[#F5F3FF]', border: 'border-[#DDD6FE]', text: 'text-[#6D28D9]' },
  { bg: 'bg-[#FFF7ED]', border: 'border-[#FED7AA]', text: 'text-[#C2410C]' },
  { bg: 'bg-[#EFF6FF]', border: 'border-[#BFDBFE]', text: 'text-[#1D4ED8]' },
  { bg: 'bg-[#FFF1F2]', border: 'border-[#FECDD3]', text: 'text-[#BE123C]' },
];

function extractDomain(name: string, url?: string): string | null {
  const candidates = [url, name];
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      if (/^https?:\/\//i.test(trimmed)) {
        const host = new URL(trimmed).hostname.replace(/^www\./, '');
        if (host.includes('.')) return host;
      }
    } catch {
      // ignore invalid URL
    }
    const domainMatch = trimmed.match(/\b([a-z0-9-]+\.(?:com|in|io|org|net|co|ai|app|dev|uk|org\.in|co\.in))\b/i);
    if (domainMatch) {
      return domainMatch[1].toLowerCase();
    }
  }
  return null;
}

function getInitials(label: string): string {
  const words = label
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '•';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function matchCustomBrand(
  brands: CustomBrandLogo[],
  name: string,
  url?: string
): CustomBrandLogo | null {
  const hay = `${name} ${url ?? ''}`.toLowerCase();
  if (!hay.trim()) return null;
  for (const b of brands) {
    const bName = b.name.trim().toLowerCase();
    if (bName && hay.includes(bName)) return b;
    const keys = b.keywords
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (keys.some((k) => hay.includes(k))) return b;
    if (b.websiteUrl) {
      const host = extractDomain(b.websiteUrl);
      if (host && hay.includes(host)) return b;
    }
  }
  return null;
}

export function BrandLogo({
  name,
  url,
  category,
  kind = 'auto',
  size = 'md',
  logoDataUrl,
  accentColor,
  shortLabel,
  className = '',
}: BrandLogoProps) {
  const { state } = useCadence();
  const [faviconFailed, setFaviconFailed] = useState(false);

  const customMatch = useMemo(
    () => matchCustomBrand(state.customBrands ?? [], name, url),
    [state.customBrands, name, url]
  );

  const effectiveLogoData = logoDataUrl ?? customMatch?.logoDataUrl;
  const effectiveUrl = url || customMatch?.websiteUrl;
  const effectiveAccent = accentColor ?? customMatch?.accentColor;
  const effectiveShort = shortLabel ?? customMatch?.shortLabel;

  const builtIn = useMemo(() => {
    const haystack = `${name} ${effectiveUrl ?? ''} ${customMatch?.name ?? ''} ${customMatch?.keywords ?? ''}`.trim();
    return BUILTIN_BRANDS.find((b) => b.match.test(haystack)) ?? null;
  }, [name, effectiveUrl, customMatch]);

  const domain = useMemo(
    () => extractDomain(name, effectiveUrl),
    [name, effectiveUrl]
  );

  const palette = useMemo(() => {
    const str = (name || category || 'brand').toLowerCase();
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
  }, [name, category]);

  const boxCls = SIZE_CLASSES[size];
  const innerCls = ICON_SCALE[size];

  if (effectiveLogoData) {
    return (
      <span
        title={name}
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white shadow-2xs ${boxCls} ${className}`}
      >
        <img
          src={effectiveLogoData}
          alt=""
          className="h-full w-full object-contain p-0.5"
        />
      </span>
    );
  }

  if (builtIn) {
    return (
      <span
        title={name}
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center border shadow-2xs ${builtIn.bg} ${builtIn.border} ${boxCls} ${className}`}
      >
        <span className={innerCls}>{builtIn.render()}</span>
      </span>
    );
  }

  // Future unknown websites/platforms: use domain favicon with automatic monogram fallback
  if (domain && !faviconFailed && kind !== 'bank') {
    return (
      <span
        title={name}
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white shadow-2xs ${boxCls} ${className}`}
      >
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt=""
          onError={() => setFaviconFailed(true)}
          className={`${innerCls} rounded-sm object-contain`}
        />
      </span>
    );
  }

  // Custom brand from Settings without SVG/image -> crisp accent tile
  if (effectiveAccent) {
    return (
      <span
        title={name}
        aria-hidden="true"
        style={{ backgroundColor: effectiveAccent }}
        className={`inline-flex shrink-0 items-center justify-center border border-black/10 font-bold tracking-tight text-white shadow-2xs ${boxCls} ${className}`}
      >
        <span>{(effectiveShort || getInitials(name)).slice(0, 3)}</span>
      </span>
    );
  }

  // Bank or Card generic vector badge when unknown bank name
  if (kind === 'bank' || category === 'Banking') {
    const initials = getInitials(name);
    return (
      <span
        title={name}
        aria-hidden="true"
        className={`inline-flex shrink-0 flex-col items-center justify-center border font-bold tracking-tight ${palette.bg} ${palette.border} ${palette.text} ${boxCls} ${className}`}
      >
        <span>{initials}</span>
      </span>
    );
  }

  if (kind === 'card') {
    return (
      <span
        title={name}
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center border border-[#CBD5E1] bg-[#1E293B] text-white ${boxCls} ${className}`}
      >
        <svg viewBox="0 0 24 24" className={innerCls} fill="none">
          <rect x="3" y="6" width="18" height="12" rx="2" stroke="#FFFFFF" strokeWidth="1.7" />
          <path d="M3 10.5H21" stroke="#FBBF24" strokeWidth="2" />
        </svg>
      </span>
    );
  }

  return (
    <span
      title={name}
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border font-semibold tracking-tight ${palette.bg} ${palette.border} ${palette.text} ${boxCls} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
