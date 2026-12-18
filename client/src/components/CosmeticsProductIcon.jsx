import { useId } from 'react';

export function detectCosmeticIconType(product = {}) {
  const text = `${product.name || ''} ${product.variant || ''} ${product.category || ''} ${(
    product.categories || []
  ).join(' ')}`.toLowerCase();

  if (/(lip|gloss|balm|tint|matte\s*stick)/.test(text)) return 'lipstick';
  if (/(nail|polish|manicure|lacquer|cuticle)/.test(text)) return 'nailpolish';
  if (/(mascara|eyeliner|liner|kajal|brow|lash)/.test(text)) return 'mascara';
  if (/(palette|eyeshadow|shadow|blush|compact|powder|highlighter|bronzer|contour)/.test(text))
    return 'palette';
  if (/(foundation|concealer|primer|bb\s*cream|cc\s*cream|base|face)/.test(text))
    return 'foundation';
  if (/(perfume|fragrance|mist|attar|cologne|oud|deo|spray|scent)/.test(text)) return 'perfume';
  if (/(shampoo|conditioner|hair|oil|keratin)/.test(text)) return 'haircare';
  if (/(brush|sponge|blender|tool|comb|mirror|accessor|kit|bridal|set)/.test(text)) return 'brush';
  if (/(serum|cream|lotion|wash|cleanser|toner|sunscreen|spf|moistur|skin|bath|body)/.test(text))
    return 'skincare';

  const cat = (product.category || '').toLowerCase();
  if (cat.includes('lip')) return 'lipstick';
  if (cat.includes('eye')) return 'mascara';
  if (cat.includes('face')) return 'foundation';
  if (cat.includes('nail')) return 'nailpolish';
  if (cat.includes('fragrance')) return 'perfume';
  if (cat.includes('hair')) return 'haircare';
  if (cat.includes('tool') || cat.includes('accessor') || cat.includes('bridal')) return 'brush';
  if (cat.includes('makeup')) return 'palette';
  return 'skincare';
}

export function CosmeticsProductIcon({ product, className = 'h-10 w-10' }) {
  const uid = useId().replace(/:/g, '');
  const type = detectCosmeticIconType(product);

  if (type === 'lipstick') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff1f2" />
            <stop offset="100%" stopColor="#ffe4e6" />
          </linearGradient>
          <linearGradient id={`${uid}-lip`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="50%" stopColor="#e11d48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#a16207" />
          </linearGradient>
          <linearGradient id={`${uid}-base`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="45%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <ellipse cx="32" cy="55" rx="13" ry="3" fill="#be123c" opacity="0.16" />
        {/* Lipstick bullet */}
        <path d="M25 25V13c0-3 3-6 7-7 4-1 7 2 7 6v13H25z" fill={`url(#${uid}-lip)`} />
        <path d="M28 11c1.8-2.2 4.5-3.2 7-2.4" stroke="#fda4af" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <rect x="27" y="14" width="2.5" height="9" rx="1.2" fill="#ffffff" opacity="0.35" />
        {/* Gold collar */}
        <rect x="23" y="25" width="18" height="12" rx="2.5" fill={`url(#${uid}-gold)`} />
        <rect x="26" y="26.5" width="3" height="9" rx="1.5" fill="#ffffff" opacity="0.45" />
        {/* Dark metallic base */}
        <rect x="21" y="36" width="22" height="18" rx="4" fill={`url(#${uid}-base)`} />
        <rect x="24" y="38.5" width="3.5" height="13" rx="1.75" fill="#ffffff" opacity="0.2" />
      </svg>
    );
  }

  if (type === 'foundation') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
          <linearGradient id={`${uid}-bottle`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f5d0a9" />
            <stop offset="50%" stopColor="#d99b66" />
            <stop offset="100%" stopColor="#a6693a" />
          </linearGradient>
          <linearGradient id={`${uid}-cap`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="50%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <ellipse cx="32" cy="56" rx="14" ry="3" fill="#92400e" opacity="0.18" />
        {/* Pump */}
        <path d="M29 12h12c1.2 0 2 .8 2 2v2h-6v4h-8v-8z" fill={`url(#${uid}-cap)`} />
        {/* Gold ring */}
        <rect x="25" y="19" width="14" height="4.5" rx="1.5" fill="#eab308" />
        {/* Glass bottle */}
        <rect x="19" y="23" width="26" height="31" rx="6" fill={`url(#${uid}-bottle)`} />
        <rect x="22" y="26" width="4" height="25" rx="2" fill="#ffffff" opacity="0.4" />
        <rect x="25" y="34" width="14" height="10" rx="2" fill="#fffbeb" opacity="0.85" />
        <rect x="28" y="37.5" width="8" height="2" rx="1" fill="#b45309" />
        <rect x="29.5" y="41" width="5" height="1.5" rx="0.75" fill="#d97706" />
      </svg>
    );
  }

  if (type === 'mascara') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f5f3ff" />
            <stop offset="100%" stopColor="#ede9fe" />
          </linearGradient>
          <linearGradient id={`${uid}-tube`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="45%" stopColor="#1e1b4b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id={`${uid}-rg`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fbcfe8" />
            <stop offset="50%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="#9d174d" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        {/* Tube */}
        <rect x="17" y="14" width="13" height="38" rx="4" fill={`url(#${uid}-tube)`} />
        <rect x="17" y="14" width="13" height="11" rx="3" fill={`url(#${uid}-rg)`} />
        <rect x="19.5" y="17" width="2.2" height="32" rx="1.1" fill="#ffffff" opacity="0.3" />
        {/* Wand */}
        <rect x="37" y="14" width="9" height="14" rx="3" fill={`url(#${uid}-rg)`} />
        <rect x="40.5" y="28" width="2" height="14" fill="#334155" />
        <ellipse cx="41.5" cy="46" rx="4.5" ry="7" fill="#0f172a" />
        <path d="M37 43h9M37 46h9M37 49h9" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === 'palette') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fdf2f8" />
            <stop offset="100%" stopColor="#fce7f3" />
          </linearGradient>
          <linearGradient id={`${uid}-case`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4c1d95" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <rect x="11" y="15" width="42" height="34" rx="7" fill={`url(#${uid}-case)`} />
        <rect x="13" y="17" width="38" height="30" rx="5" fill="#312e81" />
        {/* 4 shimmering pans */}
        <circle cx="23.5" cy="25.5" r="6" fill="#f43f5e" />
        <circle cx="22" cy="24" r="2" fill="#ffffff" opacity="0.45" />
        <circle cx="40.5" cy="25.5" r="6" fill="#fb923c" />
        <circle cx="39" cy="24" r="2" fill="#ffffff" opacity="0.45" />
        <circle cx="23.5" cy="39" r="6" fill="#e879f9" />
        <circle cx="22" cy="37.5" r="2" fill="#ffffff" opacity="0.45" />
        <circle cx="40.5" cy="39" r="6" fill="#fbbf24" />
        <circle cx="39" cy="37.5" r="2" fill="#ffffff" opacity="0.45" />
      </svg>
    );
  }

  if (type === 'perfume') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
          <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="50%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#be185d" />
          </linearGradient>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#a16207" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <ellipse cx="32" cy="56" rx="15" ry="3" fill="#9d174d" opacity="0.16" />
        {/* Cap */}
        <rect x="25" y="10" width="14" height="9" rx="3" fill={`url(#${uid}-gold)`} />
        <rect x="28" y="19" width="8" height="4" fill="#ca8a04" />
        {/* Faceted bottle */}
        <rect x="16" y="23" width="32" height="31" rx="9" fill={`url(#${uid}-glass)`} />
        <rect x="20" y="27" width="5" height="23" rx="2.5" fill="#ffffff" opacity="0.4" />
        <rect x="24" y="33" width="16" height="11" rx="3" fill="#fffbeb" opacity="0.9" />
        <circle cx="32" cy="38.5" r="2.5" fill="#be185d" />
      </svg>
    );
  }

  if (type === 'nailpolish') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fdf4ff" />
            <stop offset="100%" stopColor="#f5d0fe" />
          </linearGradient>
          <linearGradient id={`${uid}-lacquer`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f472b6" />
            <stop offset="50%" stopColor="#db2777" />
            <stop offset="100%" stopColor="#831843" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <ellipse cx="32" cy="56" rx="14" ry="3" fill="#831843" opacity="0.16" />
        {/* Tall glossy cap */}
        <path d="M27 10h10l1.5 18h-13L27 10z" fill="#1e293b" />
        <rect x="29" y="12" width="2" height="14" rx="1" fill="#ffffff" opacity="0.25" />
        {/* Glass bottle */}
        <rect x="18" y="28" width="28" height="26" rx="6" fill={`url(#${uid}-lacquer)`} />
        <rect x="21" y="31" width="4" height="20" rx="2" fill="#ffffff" opacity="0.4" />
      </svg>
    );
  }

  if (type === 'haircare') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ecfdf5" />
            <stop offset="100%" stopColor="#d1fae5" />
          </linearGradient>
          <linearGradient id={`${uid}-bottle`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="50%" stopColor="#059669" />
            <stop offset="100%" stopColor="#065f46" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        <ellipse cx="32" cy="56" rx="13" ry="3" fill="#065f46" opacity="0.16" />
        <rect x="26" y="10" width="12" height="7" rx="2.5" fill="#f59e0b" />
        <path d="M23 17h18l3 9v24a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V26l3-9z" fill={`url(#${uid}-bottle)`} />
        <rect x="23.5" y="24" width="3.5" height="26" rx="1.75" fill="#ffffff" opacity="0.35" />
        <circle cx="33" cy="36" r="5" fill="#fef3c7" opacity="0.9" />
      </svg>
    );
  }

  if (type === 'brush') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#ffedd5" />
          </linearGradient>
          <linearGradient id={`${uid}-bristle`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f472b6" />
            <stop offset="65%" stopColor="#9d174d" />
            <stop offset="100%" stopColor="#4c0519" />
          </linearGradient>
          <linearGradient id={`${uid}-handle`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
        {/* Fluffy bristles */}
        <path d="M19 24c0-9 5.5-15 13-15s13 6 13 15l-4 5H23l-4-5z" fill={`url(#${uid}-bristle)`} />
        <path d="M24 14c1.5-2 4-3 7-3" stroke="#fbcfe8" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {/* Ferrule */}
        <rect x="23" y="28" width="18" height="9" rx="2" fill={`url(#${uid}-handle)`} />
        {/* Handle */}
        <path d="M26 37h12l-2.5 18a3.5 3.5 0 0 1-7 0L26 37z" fill="#1e293b" />
        <rect x="29" y="39" width="2" height="14" rx="1" fill="#ffffff" opacity="0.25" />
      </svg>
    );
  }

  // Default: Skincare serum bottle
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ecfeff" />
          <stop offset="100%" stopColor="#cffafe" />
        </linearGradient>
        <linearGradient id={`${uid}-serum`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#075985" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${uid}-bg)`} />
      <ellipse cx="32" cy="56" rx="14" ry="3" fill="#0369a1" opacity="0.16" />
      {/* Dropper cap */}
      <rect x="28" y="9" width="8" height="9" rx="4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
      <rect x="25" y="17" width="14" height="6" rx="2" fill="#eab308" />
      {/* Bottle */}
      <rect x="19" y="23" width="26" height="31" rx="7" fill={`url(#${uid}-serum)`} />
      <rect x="22.5" y="26.5" width="4" height="24" rx="2" fill="#ffffff" opacity="0.4" />
      <rect x="26" y="34" width="12" height="10" rx="2.5" fill="#ffffff" opacity="0.9" />
      <circle cx="32" cy="39" r="2.5" fill="#0284c7" />
    </svg>
  );
}
