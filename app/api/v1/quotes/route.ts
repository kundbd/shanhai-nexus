import { consumeQuoteKey, requestsPerMinute } from "@/lib/accounts/quote-keys";
import { directory } from "@/lib/directory/db";
import { queryQuotes, quoteQuery } from "@/lib/directory/quote-api";
import { visibilityForHeaders } from "@/lib/geo/request";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers=new Headers({"Cache-Control":"private, no-store","Vary":"Authorization"});
  const db=directory();
  const access=consumeQuoteKey(db,request.headers.get("Authorization"));
  if (access.status===401) {
    headers.set("WWW-Authenticate",'Bearer realm="quotes"');
    return Response.json({error:"invalid_key"},{status:401,headers});
  }
  headers.set("X-RateLimit-Limit",String(requestsPerMinute));
  headers.set("X-RateLimit-Remaining",String(access.remaining??0));
  if (access.status===429) {
    headers.set("Retry-After",String(access.retry));
    return Response.json({error:"rate_limited"},{status:429,headers});
  }
  let query;
  try { query=quoteQuery(new URL(request.url).searchParams); }
  catch { return Response.json({error:"invalid_parameter"},{status:400,headers}); }
  const visibility=await visibilityForHeaders(request.headers);
  return Response.json(queryQuotes(db,visibility,query,siteUrl()),{headers});
}
