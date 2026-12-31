import { describe, it, expect } from "vitest";
import { appVisible } from "@chimii/core/paths/apps";
import { routeIconForPath } from "./route-icon-components";
import { paths } from "@chimii/core/paths";
import { Blocks, Boxes, Images, BookOpenText, Zap } from "lucide-react";
describe("family sidebar", () => {
  it("orders the visible applications and resolves their icons for a family", () => {
    const icons = {
      hanzi: BookOpenText,
      build: Blocks,
      circuit: Zap,
      creations: Images,
      block: Boxes,
    };
    const p = paths.workspace("family");
    const keys = Object.keys(icons) as (keyof typeof icons)[];
    expect(
      keys.filter((k) =>
        appVisible(
          {
            app_config: {
              default_app: "hanzi",
              pinned_apps: ["hanzi", "build"],
            },
          },
          k,
        ),
      ),
    ).toEqual(["hanzi", "build", "creations", "block"]);
    for (const key of keys) expect(routeIconForPath(p[key]())).toBe(icons[key]);
  });
});
