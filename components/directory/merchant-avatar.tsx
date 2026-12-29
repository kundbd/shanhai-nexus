import Image from "next/image";
import { officialAiProduct } from "@/lib/directory/ai-product";
import type { Site } from "@/lib/directory/types";
import { AiProductIcon } from "./ai-product-icon";

export function MerchantAvatar({site,size=36}:{site:Pick<Site,"name"|"category_slug"|"slug"|"avatar_digest">;size?:number}) {
  const image=site.avatar_digest?`/api/merchant-avatar/${site.slug}/${site.avatar_digest}`:null;
  const brand=site.category_slug==="ai-subscriptions"?officialAiProduct(site.slug):undefined;
  if (!image && !brand) {
    const letters=(site.name.match(/[\p{L}\p{N}]/gu)??[]).slice(0,2).join("").toUpperCase() || "·";
    const hue=Array.from(site.slug).reduce((value,char)=>(value*31+char.charCodeAt(0))%360,0);
    return <span className="merchant-avatar" aria-hidden="true" data-avatar="initials" style={{
      width:size,height:size,fontSize:Math.round(size*.38),fontWeight:700,lineHeight:1,
      backgroundColor:`hsl(${hue} 48% 93%)`,color:`hsl(${hue} 52% 29%)`,
    }}>{letters}</span>;
  }
  return <span className="merchant-avatar" style={{width:size,height:size}} aria-hidden="true" data-avatar={image?"image":"brand"}>
    {image?<Image className="merchant-avatar-image" src={image} alt="" width={size} height={size} unoptimized loading={size>36?"eager":"lazy"}/>
      :<AiProductIcon product={brand??""}/>}
  </span>;
}
