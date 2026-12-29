import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { visibleHomeAds } from "@/lib/geo/catalog";
import { visibilityForHeaders } from "@/lib/geo/request";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

// Keep the original logo URLs and apply the same visibility policy as the carousel.
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (name !== "flowercloud.webp" && name !== "liangxin-yun.webp") {
    return new Response(null, { status: 404, headers: noStore });
  }
  const visibility = await visibilityForHeaders(request.headers);
  if (!visibleHomeAds(visibility).some((ad) => ad.logo === `/ad-icons/${name}`)) {
    return new Response(null, { status: 404, headers: noStore });
  }
  const logo = await readFile(join(process.cwd(), "lib/catalog/ad-icons", name));
  return new Response(new Uint8Array(logo), {
    headers: { ...noStore, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}
