import type { DatabaseSync } from "node:sqlite";
import { all } from "./db";
import type { ImportItem } from "./types";

export const importStates={
  ready:"待审核",manual:"待人工复核",deferred:"已暂缓",approved:"已批准",failed:"失败",
  duplicate:"重复",published:"已发布",archived:"已归档",
};
export type ImportState=keyof typeof importStates;
export const importFilters=Object.keys(importStates) as ImportState[];
export type ImportPreview=ImportItem&{display_state:ImportState;review_note:string|null};

// The dashboard and the batch view must classify each import exactly once.
export const displayState=`CASE
  WHEN r.state='archived' THEN 'archived'
  WHEN i.state<>'ready' THEN i.state
  WHEN r.state IN ('queued','checking','retry') THEN 'ready'
  WHEN i.message LIKE '暂缓审核：%' THEN 'deferred'
  WHEN r.state='held' THEN 'manual'
  ELSE 'ready' END`;
const from="FROM import_items i LEFT JOIN import_item_reviews r ON r.item_id=i.id";

export function importCounts(db:DatabaseSync,batch=0,search="") {
  const filter=importScope(batch,search);
  return all<{state:ImportState;n:number}>(db,`SELECT ${displayState} state,count(*) n
    ${from} ${filter.where} GROUP BY ${displayState}`,...filter.args);
}

function importScope(batch:number,search:string) {
  const args:(number|string)[]=[];
  const clauses:string[]=[];
  if (batch) {clauses.push("i.batch_id=?");args.push(batch);}
  const q=search.trim().slice(0,120);
  if (/^#\d{1,12}$/.test(q)) {
    clauses.push("i.id=?");
    args.push(Number(q.slice(1)));
  } else if (q) {
    clauses.push(`(i.id=? OR i.batch_id=? OR instr(lower(coalesce(i.domain,'') || ' ' ||
      coalesce(json_extract(i.payload,'$.name'),'') || ' ' || coalesce(json_extract(i.payload,'$.url'),'')),lower(?))>0)`);
    const num=/^\d{1,12}$/.test(q)?Number(q):-1;
    args.push(num,num,q);
  }
  return {where:clauses.length?"WHERE "+clauses.join(" AND "):"WHERE 1",args};
}

export function previewPage(db:DatabaseSync,batch:number,state:string,requestedPage:number,search="") {
  const size=40;
  const filter=importScope(batch,search);
  const counts=importCounts(db,batch,search);
  const total=counts.reduce((sum,row)=>sum+row.n,0);
  const matching=state?counts.find(row=>row.state===state)?.n??0:total;
  const pages=Math.ceil(matching/size);
  const page=Math.max(1,Math.min(pages,Math.trunc(requestedPage)||1));
  const rows=all<ImportPreview>(db,`SELECT i.*, ${displayState} display_state,CASE WHEN r.state<>'superseded' THEN r.note END review_note
    ${from} ${filter.where} AND (?='' OR (${displayState})=?)
    ORDER BY i.id ${batch?"ASC":"DESC"} LIMIT ? OFFSET ?`,...filter.args,state,state,size,(page-1)*size);
  return {counts,rows,size,total,matching,page,pages};
}

export function importPath(batch:number,state:string,page=1,search="") {
  const params=new URLSearchParams();
  if (Number.isSafeInteger(batch)&&batch>0) params.set("batch",String(batch));
  if (Object.hasOwn(importStates,state)) params.set("state",state);
  else if (!batch) params.set("state","all");
  if (Number.isSafeInteger(page)&&page>1) params.set("page",String(page));
  if (search.trim()) params.set("q",search.trim().slice(0,120));
  return "/admin/imports"+(params.size?"?"+params:"");
}
