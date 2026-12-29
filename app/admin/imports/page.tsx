import type { Metadata } from "next";
import Link from "next/link";
import { Notice,requireAdmin } from "@/components/directory/admin";
import { param,type Params } from "@/components/directory/catalog-page";
import { all,directory } from "@/lib/directory/db";
import { previewPage } from "@/lib/directory/imports";
import { pipelines,type Pipeline } from "@/lib/directory/taxonomy";
import { importFilters,importPath,importStates } from "@/lib/directory/import-queue";
import { storedShop } from "@/lib/directory/import-storefront";
import { ImportReviewRow,ReviewReturn } from "./review-row";
import { coverageRuns,coverageTotals } from "@/lib/directory/coverage";

export const dynamic = "force-dynamic";
export const metadata:Metadata = {title:"批量导入",robots:{index:false,follow:false}};
const accessLabels={licensed:"开放许可",official:"官网证据",submission:"授权投稿",restricted:"来源审计"};
export default async function Imports({searchParams}:{searchParams:Promise<Params>}) {
  await requireAdmin();
  const input=await searchParams;
  const batch=Number(param(input.batch));
  const id=Number.isSafeInteger(batch)&&batch>0?batch:0;
  const db=directory();
  const requested=param(input.state);
  const search=param(input.q).trim().slice(0,120);
  const state=Object.hasOwn(importStates,requested)?requested:id||requested==="all"||search?"":"ready";
  const {rows,counts,total,matching,page,pages}=previewPage(db,id,state,Number(param(input.page)),search);
  const filters={batch:id,state,page,search};
  const link=(n:number,filter=state)=>importPath(id,filter,n,search);
  const toolsFirst=!id&&!requested&&!search;
  const history=all<{id:number;format:string;created_at:string}>(db,"SELECT * FROM import_batches ORDER BY id DESC LIMIT 30");
  const runs=coverageRuns(db);
  const totals=coverageTotals(runs);
  const pipeline=param(input.pipeline);
  const selected=runs.filter(run=>!pipeline||run.pipeline===pipeline);
  const importTools=<>
    <details className="admin-fold" open={toolsFirst||undefined}><summary>手动导入</summary>
    <form className="admin-form" action="/api/admin/manage" method="post">
      <label>导入格式<select name="format"><option value="urls">逐行 URL</option><option value="csv">CSV</option><option value="json">JSON</option></select></label>
      <label className="wide">导入内容<textarea name="payload" rows={5} required maxLength={8000000}/><small>每批最多 5,000 条、8 MB。CSV 首行含 url，可附 name、summary、category、source_url、source_title、excerpt。JSON 可附获准使用的公开 HTML（html），页面标题和描述供人工核查。文件导入及官网检查可使用命令行。</small></label>
      <div className="form-buttons"><button name="action" value="import" type="submit" className="button primary">生成导入预览</button></div>
    </form></details>
    <details className="admin-fold" open={Boolean(pipeline)||undefined}><summary>采集覆盖统计</summary><div className="admin-fold-body">
    <div className="compare-scroll"><table className="compare-table">
      <thead><tr><th scope="col">管线</th><th scope="col">发现</th><th scope="col">去重后</th><th scope="col">许可受限</th><th scope="col">可发布</th><th scope="col">已发布</th></tr></thead>
      <tbody>{totals.map(row=><tr key={row.pipeline}><th scope="row"><Link href={`/admin/imports?pipeline=${row.pipeline}`}>{pipelines[row.pipeline as Pipeline].label}</Link></th>
        <td>{row.discovered}</td><td>{row.deduplicated}</td><td>{row.restricted}{row.unknown_restricted_sources>0&&` + ${row.unknown_restricted_sources} 个来源未清点`}</td>
        <td>{row.publishable}</td><td>{row.published}</td></tr>)}</tbody>
    </table></div>
    {pipeline&&<Link href="/admin/imports">查看全部来源</Link>}
    {selected.slice(0,30).map(run=><p key={run.id}>{run.source_name} · {accessLabels[run.access]} · {run.discovered} 条{run.advertised!==null&&` · 源站规模 ${run.advertised}`}{run.reason&&` · ${run.reason}`} · <a href={run.evidence_url}>依据</a>{run.batch_id&&<> · <Link href={`/admin/imports?batch=${run.batch_id}`}>查看批次 #{run.batch_id}</Link></>}</p>)}
    </div></details>
    <details className="admin-fold"><summary>按采集管线导入或登记受限来源</summary>
      <form className="admin-form" action="/api/admin/manage" method="post">
        <label>采集管线<select name="pipeline">{Object.entries(pipelines).map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select></label>
        <label>使用依据<select name="access"><option value="licensed">明确允许复用的数据</option><option value="official">逐条查阅官网</option><option value="submission">商家自行提交</option><option value="restricted">受限来源审计</option></select></label>
        <label>来源名称<input name="source_name" maxLength={180} required/></label>
        <label>来源网址<input name="source_url" type="url" maxLength={1500} required/></label>
        <label>许可或核验依据网址<input name="evidence_url" type="url" maxLength={1500} required/></label>
        <label>来源声称规模<input name="advertised" type="number" min="0"/></label>
        <label>确认受限条数<input name="blocked" type="number" min="0"/></label>
        <label>格式<select name="format"><option value="json">JSON</option><option value="csv">CSV</option><option value="urls">逐行 URL</option></select></label>
        <label className="wide">使用范围或限制说明<input name="reason" maxLength={700}/></label>
        <label className="wide">条目内容<textarea name="payload" rows={5} maxLength={8000000}/></label>
        <button name="action" value="coverage-import" className="button primary">保存来源及预览</button>
      </form>
    </details>
    {history.length>0&&<details className="admin-fold"><summary>最近 30 个批次</summary>
      <div className="admin-fold-body child-categories">{history.map(row=><Link key={row.id} href={`/admin/imports?batch=${row.id}`} prefetch={false}
        aria-current={row.id===id?"page":undefined}>批次 #{row.id} · {row.format}</Link>)}</div>
    </details>}
  </>;
  const anySelectable=id>0&&rows.some(row=>(row.display_state==="ready"||row.display_state==="manual")&&!storedShop(row.payload));
  const publishable=id>0&&!search&&(!state||state==="approved")&&counts.some(row=>row.state==="approved")&&
    !(total===1&&rows[0]&&storedShop(rows[0].payload));
  return <div className="frame page admin-page admin-import">
    <div className="catalog-heading"><h1>批量导入</h1></div><Notice input={input}/>
    {id>0&&<Link className="import-back" prefetch={false} href="/admin/imports?state=ready">← 全部批次的审核队列</Link>}
    {!toolsFirst&&!id&&<div className="import-back"><Link href="/admin/imports" prefetch={false}>手动导入与采集工具</Link></div>}
    {toolsFirst&&importTools}
    <div className="import-heading">
      <h2>{id?`批次 #${id} · ${total} 条`:"全部批次"}</h2>
      <form action="/admin/imports" method="get" className="import-search">
        {id>0&&<input type="hidden" name="batch" value={id}/>}
        <input type="hidden" name="state" value="all"/>
        <input name="q" type="search" aria-label="搜索导入项" maxLength={120} defaultValue={search} placeholder={id?"在本批查找店名、网址或条目编号":"店名、网址、条目或批次编号"}/>
        <button type="submit" className="button secondary">查找</button>
        {search&&<Link href={importPath(id,id?"":"ready")}>清除</Link>}
      </form>
    </div>
    <nav className="child-categories import-filters" aria-label="导入状态">
      <Link href={link(1,"")} aria-current={!state?"page":undefined} prefetch={false}>全部 {total}</Link>
      {importFilters.map(key=>{
        const n=counts.find(row=>row.state===key)?.n??0;
        if (!n&&state!==key&&(id||!["ready","manual","deferred","approved"].includes(key))) return null;
        return <Link key={key} href={link(1,key)} aria-current={state===key?"page":undefined} prefetch={false}>{importStates[key]} {n}</Link>;
      })}
    </nav>
    {state==="manual"&&<p className="import-hint">自动审核未取得足够证据。展开条目查看原因，核实资料后可批准或暂缓。</p>}
    {state==="deferred"&&<p className="import-hint">已暂缓的条目保留原始记录。补齐资料后可保存并重新送审。</p>}
    {!matching&&<p className="import-hint">{search?"没有符合搜索条件的记录。":state==="ready"?"当前没有新的待审核导入项。":"当前筛选没有记录。"}</p>}
    {(anySelectable||publishable)&&<div className="admin-action-bar">
      {anySelectable&&<form id="batch-approve" action="/api/admin/manage" method="post">
        <ReviewReturn filters={filters} batch={id}/><button name="action" value="approve-selected" type="submit" className="button secondary">批准所选已核对档案</button>
      </form>}
      {publishable&&<form action="/api/admin/manage" method="post">
        <ReviewReturn filters={filters} batch={id}/><button name="action" value="publish" type="submit" className="button primary">发布全部已批准档案</button>
      </form>}
    </div>}
    {rows.map(row=><ImportReviewRow key={row.id} row={row} db={db} filters={filters} single={rows.length===1}/>)}
    {pages>1&&<nav aria-label="导入分页" className="child-categories import-pages">{page>1&&<Link href={link(page-1)} prefetch={false}>上一页</Link>}<span>第 {page} / {pages} 页</span>{page<pages&&<Link href={link(page+1)} prefetch={false}>下一页</Link>}</nav>}
    {!toolsFirst&&importTools}
  </div>;
}
