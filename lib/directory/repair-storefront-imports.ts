import type { DatabaseSync } from "node:sqlite";
import { all,one,transaction } from "./db";
import { pendingShops,registeredShop } from "./import-storefront";
import { storefrontIdentity } from "./storefront-identity";
import { websiteUrl } from "./validation";
import { audit } from "./write";

type RepairRow={
  id:number;batch_id:number;state:"duplicate"|"approved"|"ready";payload:string;message:string;
  domain:string;discovery_key:string|null;submitted:string;evidence:string;fingerprint:string;
};

// Limit repairs to accepted, unpublished submissions whose stored URL was reduced to
// the platform origin. Require independent agreement from the submission and the run.
export function planStorefrontRepairs(db:DatabaseSync) {
  const rows=all<RepairRow>(db,`SELECT i.id,i.batch_id,i.state,i.payload,i.domain,i.message,i.discovery_key,
    s.url submitted,c.evidence_url evidence,c.fingerprint FROM import_items i
    JOIN coverage_runs c ON c.batch_id=i.batch_id AND c.access='submission'
    JOIN submissions s ON s.intake_run=c.id AND s.kind='site' AND s.publication_consent=1
    WHERE i.state IN ('duplicate','approved','ready') AND i.site_id IS NULL AND s.site_id IS NULL
      AND s.moderation='accepted' AND NOT EXISTS (SELECT 1 FROM import_item_reviews r WHERE r.item_id=i.id)
      AND json_extract(i.payload,'$.basis')='basic' ORDER BY i.id`);
  const pending=pendingShops(db);
  const seen=new Set<string>();
  return rows.flatMap(row=>{
    const data=JSON.parse(row.payload);
    if (!row.submitted||!data.url||!data.discovery_name||row.fingerprint!==data.approval_key||
        data.source_url!==row.evidence||data.publication_evidence!==row.evidence) return [];
    const shop=storefrontIdentity(row.submitted);
    if (!shop||row.domain!==shop.host||shop.key!==storefrontIdentity(row.evidence)?.key||
        data.url!==new URL(websiteUrl(row.submitted).url).origin+"/"||
        row.discovery_key!==JSON.stringify([data.discovery_name,row.domain])) return [];
    const key=JSON.stringify([data.discovery_name,shop.key]);
    const other=pending.get(shop.key);
    if (seen.has(shop.key)||registeredShop(db,shop)||(other&&other.id!==row.id)||
        one(db,"SELECT 1 FROM import_items WHERE discovery_key=? AND id<>?",key,row.id)) return [];
    seen.add(shop.key);
    const before={state:row.state,message:row.message,payload:data,discovery_key:row.discovery_key};
    const after={...before,state:row.state==="duplicate"?"ready":row.state,
      message:row.state==="duplicate"?"":row.message,payload:{...data,url:shop.url},discovery_key:key};
    return [{id:row.id,batch:row.batch_id,before,after}];
  });
}

export function repairStorefrontImports(db:DatabaseSync,ids:number[],actor:string) {
  return transaction(db,()=>{
    const plan=planStorefrontRepairs(db).filter(item=>ids.includes(item.id));
    if (!ids.length||ids.length!==plan.length) throw new Error("待修复记录已变化，请重新预览。");
    for (const {id,before,after} of plan) {
      const saved=db.prepare("UPDATE import_items SET payload=?,discovery_key=?,state=?,message=? WHERE id=? AND state=? AND site_id IS NULL")
        .run(JSON.stringify(after.payload),after.discovery_key,after.state,after.message,id,before.state);
      if (saved.changes!==1) throw new Error("修复未能写入，已取消本轮变更。");
      audit(db,actor,"restore_storefront_link","import_items",id,before,after);
    }
    return plan;
  });
}
