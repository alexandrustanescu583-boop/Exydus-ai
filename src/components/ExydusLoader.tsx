interface ExydusLoaderProps {
  /**
   * "ripple" — FADE CIRCLES (concentric orbital pulses) for main panels/pages
   * "dots" — 3 minimal monochrome wave dots for AI typing & compact states
   * "orbit" — thin dual-arc orbital ring for buttons & compact slots
   */
  variant?: "ripple" | "dots" | "orbit";
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

export function ExydusLoader({
  variant = "ripple",
  size = "md",
  label,
  className = "",
}: ExydusLoaderProps) {
  if (variant === "dots") {
    const dotSize = size === "lg" ? "h-2.5 w-2.5" : size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";
    const gap = size === "lg" ? "gap-1.5" : "gap-1";
    return (
      <span
        role="status"
        aria-label={label || "Se încarcă"}
        className={`inline-flex items-center ${gap} ${className}`}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{ animationDelay: `${i * 150}ms` }}
            className={`exydus-loader-dot rounded-full bg-current ${dotSize}`}
          />
        ))}
        {label && <span className="sr-only">{label}</span>}
      </span>
    );
  }

  if (variant === "orbit") {
    const box = size === "lg" ? "h-10 w-10" : size === "sm" ? "h-4 w-4" : "h-6 w-6";
    return (
      <span
        role="status"
        aria-label={label || "Se încarcă"}
        className={`relative inline-flex shrink-0 items-center justify-center ${box} ${className}`}
      >
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <circle
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="2.4"
          />
          <circle
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="24 64"
            className="exydus-loader-orbit origin-center"
          />
        </svg>
        {label && <span className="sr-only">{label}</span>}
      </span>
    );
  }

  // Default: FADE CIRCLES (concentric orbital ripples matching row 3 of figma.create pack)
  const dim = size === "lg" ? "h-20 w-20" : size === "sm" ? "h-10 w-10" : "h-14 w-14";
  const core = size === "lg" ? "h-2.5 w-2.5" : size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";

  return (
    <span
      role="status"
      aria-label={label || "Se încarcă"}
      className={`relative inline-flex shrink-0 items-center justify-center ${dim} ${className}`}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{ animationDelay: `${i * 620}ms` }}
          className="exydus-loader-ripple absolute inset-0 rounded-full border border-current"
        />
      ))}
      <span className={`exydus-loader-core relative rounded-full bg-current ${core}`} />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
