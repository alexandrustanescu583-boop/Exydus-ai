interface ExydusMarkProps {
  className?: string;
  festive?: boolean;
}

export function ExydusMark({ className = "h-6 w-6", festive = false }: ExydusMarkProps) {
  return (
    <svg
      viewBox={festive ? "0 -5 34 38" : "0 0 32 32"}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="11.5" stroke="currentColor" strokeWidth="1.5" />
      <ellipse
        cx="16"
        cy="16"
        rx="14"
        ry="5.2"
        transform="rotate(-32 16 16)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="16" cy="16" r="3.4" fill="currentColor" />

      {festive && (
        <g transform="rotate(14 16 7)">
          {/* Minimal tailored Santa hat */}
          <path
            d="M8.5 7.5 C10.5 -0.8, 19.5 -2.2, 24.5 2.5 C23.2 4.4, 21.5 5.4, 20.8 7.5 Z"
            fill="#dc2626"
          />
          <rect x="7.5" y="6.2" width="15.5" height="3.2" rx="1.6" fill="#f4f4f5" />
          <circle cx="25.2" cy="3.1" r="2.1" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}
