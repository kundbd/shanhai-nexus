import { currentMember } from "@/lib/accounts/current";
import { issueQuoteKey, revokeQuoteKey } from "@/lib/accounts/quote-keys";
import { directory } from "@/lib/directory/db";
import { sameOriginBrowserRequest } from "@/lib/site-request";

const json = (body: object,status: number) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function manage(request: Request, revoke: boolean) {
  if (!sameOriginBrowserRequest(request)) return json({error:"invalid_origin"},403);
  const member = await currentMember(true);
  if (!member) return json({error:"login_required"},401);
  if (revoke) {
    const suffix=request.headers.get("X-Key-Suffix") ?? "";
    if (!revokeQuoteKey(directory(),member.id,suffix)) return json({error:"key_changed"},409);
    return json({revoked:true},200);
  }
  const key=issueQuoteKey(directory(),member.id);
  return key ? json({key},201) : json({error:"key_exists"},409);
}
export const POST = (request: Request) => manage(request,false);
export const DELETE = (request: Request) => manage(request,true);
