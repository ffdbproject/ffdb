import { normalizeImageSex } from '../utils/imageSex';

/**
 * Plain monochrome SVG icon for specimen sex ('male' | 'female' | 'both').
 * Uses currentColor so it renders cleanly in black or white.
 */
export default function SexIcon({ sex, size = 14 }) {
  const normalized = normalizeImageSex(sex);
  if (!normalized) return null;

  if (normalized === 'male') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="10" cy="14" r="5" />
        <path d="M19 5l-5.4 5.4" />
        <path d="M15 5h4v4" />
      </svg>
    );
  }

  if (normalized === 'female') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="9" r="5" />
        <path d="M12 14v7" />
        <path d="M9 18h6" />
      </svg>
    );
  }

  // 'both'
  return (
    <svg
      width={Math.round(size * 1.45)}
      height={size}
      viewBox="0 0 34 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Male */}
      <circle cx="9.5" cy="14" r="4.5" />
      <path d="M16.5 6.5l-3.8 3.8" />
      <path d="M13 6.5h3.5V10" />
      {/* Female */}
      <circle cx="24.5" cy="9.5" r="4.5" />
      <path d="M24.5 14v6" />
      <path d="M22 17.5h5" />
    </svg>
  );
}
