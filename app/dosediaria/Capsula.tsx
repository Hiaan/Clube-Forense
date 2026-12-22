/** A cápsula do selo, usada como marcador de lista. */
export default function Capsula() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="mt-0.5 h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <g transform="rotate(35 12 12)">
        <path d="M7.5 12V7a4.5 4.5 0 0 1 9 0v5Z" />
        <path d="M7.5 12v5a4.5 4.5 0 0 0 9 0v-5Z" fill="#c4203a" />
      </g>
    </svg>
  );
}
