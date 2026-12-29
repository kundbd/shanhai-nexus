import type { DatabaseSync } from "node:sqlite";
import Link from "next/link";
import { conflicts,duplicateTarget,sourceEvidence } from "@/lib/directory/imports";
import { importPath,importStates,type ImportPreview } from "@/lib/directory/import-queue";
import { storedShop,type CheckedOffer } from "@/lib/directory/import-storefront";
import { reachabilityLabels } from "@/lib/directory/taxonomy";

type Filters={batch:number;state:string;page:number;search:string};

export function ReviewReturn({filters,batch,row}:{filters:Filters;batch:number;row?:number}) {
  return <>
    <input type="hidden" name="batch" value={batch}/>
    {row&&<input type="hidden" name="row" value={row}/>}
    <input type="hidden" name="queue" value={filters.batch?"0":"1"}/>
    <input type="hidden" name="return_state" value={filters.state}/>
    <input type="hidden" name="return_page" value={filters.page}/>
    <input type="hidden" name="return_q" value={filters.search}/>
  </>;
}

export function ImportReviewRow({row,db,filters,single}:{row:ImportPreview;db:DatabaseSync;filters:Filters;single:boolean}) {
  const payload=JSON.parse(row.payload);
  const name=typeof payload?.name==="string"&&payload.name!==row.domain?payload.name:"";
  const shop=storedShop(row.payload);
  const offer:CheckedOffer|undefined=shop&&payload?.storefront_offer?.key===shop.key?payload.storefront_offer:undefined;
  const target=duplicateTarget(db,row);
  const canEdit=row.display_state!=="published"&&row.display_state!=="archived";
  const canPick=filters.batch>0&&!shop&&(row.display_state==="ready"||row.display_state==="manual");
  const note=row.message||row.review_note;
  const back=<ReviewReturn batch={row.batch_id} row={row.id} filters={filters}/>;
  const editor=<label className="wide">审核资料 #{row.id}<textarea name="payload" rows={10} defaultValue={JSON.stringify(payload,null,2)} required/></label>;
  return <article className="admin-import-row" id={`import-${row.id}`}>
    <div className="import-row-meta">
      {!filters.batch&&<Link href={importPath(row.batch_id,"")} prefetch={false}>批次 #{row.batch_id}</Link>}
      {canPick&&<label className="import-pick"><input type="checkbox" form="batch-approve" name={`select_${row.id}`} value="1"/> 选择 #{row.id}</label>}
      {target&&("site_id" in target?
        <Link href={`/admin/sites?id=${target.site_id}`} prefetch={false}>查看档案 #{target.site_id} →</Link>:
        <Link href={importPath(target.batch_id,"",1,"#"+target.id)} prefetch={false}>查看原条目 #{target.id} · {importStates[target.state]} →</Link>)}
    </div>
    <details open={single||undefined}>
      <summary>
        <strong>#{row.id}{name?` · ${name}`:""} · {shop?shop.url.replace(/^https?:\/\//,""):row.domain||"无效网址"}</strong>
        <span className="admin-state" data-state={row.display_state}>{importStates[row.display_state]}</span>
        {note&&<small>{note}</small>}
      </summary>
      <div className="import-row-body">
        {row.review_note&&row.message&&<p>{row.review_note}</p>}
        {shop&&<a className="import-shop-link" href={shop.url} target="_blank" rel="noopener noreferrer">打开店铺核对商品 ↗</a>}
        {row.display_state==="approved"&&shop&&!offer&&<p className="import-hint">此店铺已批准。发布前还需核实公开商品及人民币标价。</p>}
        {row.display_state==="approved"&&(!shop||offer)&&<form action="/api/admin/manage" method="post" className="admin-action-bar">
          {back}{offer&&<span>{offer.plan} · ¥{(offer.cnyMinor/100).toFixed(2)} · {offer.period}</span>}
          <button name="action" value="publish-one" className="button primary">仅发布 #{row.id}</button>
        </form>}
        <p>{reachabilityLabels[row.reachability]}{row.checked_at&&` · ${row.checked_at.slice(0,10)}`}{row.check_detail&&` · ${row.check_detail}`}</p>
        {row.final_url&&<p>检查终点为 {row.final_url}</p>}
        {sourceEvidence(db,row.id).map(source=><p key={source.source_url}>{source.acquired_at} · <a href={source.source_url} target="_blank" rel="noopener noreferrer">{source.source_name}</a>{source.license_url&&<> · <a href={source.license_url} rel="noopener noreferrer">数据许可</a></>}</p>)}
        {conflicts(db,row).map(conflict=><p key={`${conflict.domain}:${conflict.site_id}`}>请确认是否同一商家 · {conflict.name} · {conflict.domain}{conflict.site_id&&<> · <Link href={`/admin/sites?id=${conflict.site_id}`}>已登记档案 #{conflict.site_id}</Link></>}</p>)}
        {row.display_state==="published"&&<Link href={`/admin/sites?id=${row.site_id}`}>已建立服务商档案 #{row.site_id}</Link>}
        {canEdit&&<form className="admin-form" action="/api/admin/manage" method="post">
          {back}
          {shop?<details className="wide admin-fold"><summary>编辑完整资料</summary><div className="admin-fold-body">{editor}</div></details>:editor}
          {shop&&!target?<><label className="wide">公开商品名称<input name="shop_plan" required maxLength={150} defaultValue={offer?.plan} placeholder="按店铺公开页面填写"/></label>
            <label>人民币标价（元）<input name="shop_price" required type="number" min="0.01" max="1000000" step="0.01" inputMode="decimal" placeholder="0.00" defaultValue={offer?(offer.cnyMinor/100).toFixed(2):""}/></label>
            <label>计费周期<input name="shop_period" required maxLength={45} placeholder="如 1 个月、一次性" defaultValue={offer?.period}/></label>
            <label className="wide admin-confirm"><input name="shop_confirm" required type="checkbox" value="1"/>我已在这家店的公开页面核对商品和标价</label>
          </>:!shop&&<p className="wide">请核对简介与来源摘录。摘要草稿须人工复核后才能写入简介。</p>}
          {(row.state==="ready"||row.state==="approved")&&<label className="wide">暂缓理由（选填）<input name="reason" maxLength={250}/></label>}
          <div className="form-buttons wide">
            {!target&&<button name="action" value="approve" type="submit" className="button primary">{offer?"更新批准资料":"确认并批准"}</button>}
            <button name="action" value="retry" type="submit" formNoValidate className="button secondary">{row.display_state==="deferred"?"恢复待审核":shop?"仅保存资料并重试":"保存并重试"}</button>
            {(row.state==="ready"||row.state==="approved")&&<button name="action" value="hold" type="submit" formNoValidate className="button secondary">暂缓审核</button>}
            {process.env.EDITOR_AI_ENDPOINT&&!shop&&!target&&<button name="action" value="ai" type="submit" className="button secondary">生成摘要草稿</button>}
          </div>
        </form>}
      </div>
    </details>
  </article>;
}
