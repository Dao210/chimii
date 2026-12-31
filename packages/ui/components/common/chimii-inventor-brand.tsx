import * as React from "react";

import { cn } from "../../lib/utils";
import { CHIMII_LOGO_SRC } from "./brand-mark";

interface ChimiiInventorBrandProps extends React.ComponentProps<"span"> {
  inverse?: boolean;
}

/** The book and both names scale together, independent of installed fonts. */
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
        "inline-flex shrink-0 items-center text-[32px] leading-none",
        className,
      )}
      {...props}
    >
      <img
        src={CHIMII_LOGO_SRC}
        alt=""
        draggable={false}
        width={529}
        height={96}
        className={cn(
          "h-[1em] w-auto select-none",
          inverse && "brightness-0 invert",
        )}
      />
    </span>
  );
}
