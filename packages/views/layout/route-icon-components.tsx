import {
  Blocks,
  Boxes,
  Images,
  Zap,
  BookOpenText,
  Settings,
  type LucideIcon,
} from "lucide-react";
const icons: Record<string, LucideIcon> = {
  hanzi: BookOpenText,
  build: Blocks,
  circuit: Zap,
  creations: Images,
  block: Boxes,
  settings: Settings,
};
export function routeIconForPath(path: string): LucideIcon {
  return icons[path.split(/[/?#]/)[2] ?? ""] ?? BookOpenText;
}
