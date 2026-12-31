import * as React from "react";

import { cn } from "../../lib/utils";
import { CHIMII_BRAND_MARK_SRC } from "./brand-mark";

interface ChimiiInventorBrandProps extends React.ComponentProps<"span"> {
  inverse?: boolean;
}

/** The geometric CHIMII wordmark and its Chinese name share one label. */
export function ChimiiInventorBrand({
  className,
  inverse = false,
  ...props
}: ChimiiInventorBrandProps) {
  return (
    <span
      role="img"
      aria-label="CHIMII 奇觅"
      className={cn(
        "inline-flex shrink-0 items-center gap-[0.23em] text-[32px] leading-none",
        inverse ? "text-white" : "text-[#151515]",
        className,
      )}
      {...props}
    >
      <img
        src={CHIMII_BRAND_MARK_SRC}
        alt=""
        draggable={false}
        className="size-[1em] select-none"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 174 36"
        fill="currentColor"
        className="w-[2.42em]"
      >
        <path d="M33.7 7.9L27.2 12.4A9.9 9.9 0 1 0 27.2 23.6L33.7 28.1A17.8 17.8 0 1 1 33.7 7.9Z M40 1h8.1v13H62V1h8.1v34H62V21.3H48.1V35H40Z M79 1h8.2v34H79Z M96 1h8.5l10.2 17.5L124.9 1h8.5v34h-8V14.3l-10.2 17h-1l-10.2-17V35h-8Z M142.5 1h8.2v34h-8.2Z M160 1h8.2v34H160Z" />
      </svg>
      <span
        aria-hidden="true"
        className="whitespace-nowrap text-[0.565em] font-bold tracking-normal"
      >
        奇觅
      </span>
    </span>
  );
}
