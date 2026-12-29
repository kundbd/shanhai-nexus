import { type NextRequest } from "next/server";
import { adminActor,mutationOrigin,sessionCookie } from "@/lib/directory/auth";
import { formFields,returnTo,safeError } from "@/lib/directory/admin-request";
import { directory,one } from "@/lib/directory/db";
import { importPath } from "@/lib/directory/import-queue";
import { approveItems,assistDraft,createImport,holdCandidate,publishBatch,reviseItem } from "@/lib/directory/imports";
import { mergeSites } from "@/lib/directory/site-merge";
import { intakeSubmission,recordCoverage } from "@/lib/directory/coverage";
import { queueDiscovery,retryDiscovery,saveDiscoverySource } from "@/lib/directory/discovery";
import { controlMerchantCampaign,createMerchantCampaign } from "@/lib/directory/merchant-campaign";
import { rejectMerchantCandidates,stageMerchantCampaign } from "@/lib/directory/merchant-verification";
import { choice,recordId } from "@/lib/directory/validation";
import { entities,writeEntity } from "@/lib/directory/write";
import { moderateReview,setReviewBlockedWords } from "@/lib/directory/reviews";
import { removeCommunityPost } from "@/lib/community/posts";
import { discardCommunityFiles } from "@/lib/community/media";
import { approvePendingPost,moderateWithAi } from "@/lib/moderation/admin";
import { saveVisibility } from "@/lib/geo/admin";

export async function POST(request: NextRequest) {
  const actor = adminActor(request.cookies.get(sessionCookie)?.value);
  if (!actor) return new Response("请登录",{status:401});
  if (!mutationOrigin(request)) return new Response("禁止跨来源请求",{status:403});
  let path = "/admin";
  try {
    const form = await formFields(request,24_100_000);
    const db = directory();
    if (form.action==="region-visibility") {
      path="/admin/visibility";
      const key=saveVisibility(db,form,actor);
      return returnTo(request,`${path}?${new URLSearchParams({kind:form.kind,key})}`,"已保存地区可见性。",true);
    }
    if(form.action==="ai-moderation-check"||form.action==="ai-moderation-approve") {
      path="/admin/moderation";
      const id=recordId(form.id);
      if(form.action==="ai-moderation-approve") {
        const fieldPrefix="reviewed_media_";
        const reviewedMedia=Object.keys(form).filter(key=>key.startsWith(fieldPrefix)&&form[key]==="yes").map(key=>key.slice(fieldPrefix.length));
        approvePendingPost(db,id,actor,reviewedMedia);
        return returnTo(request,path,"已公开帖子。",true);
      }
      const surface=choice(form.surface,["post","review"] as const,"内容类型");
      return returnTo(request,path,await moderateWithAi(db,surface,id,actor),true);
    }
    if(form.action==="community-hide") {
      path=form.scope==="moderation"?"/admin/moderation":"/admin/community";
      const removed=removeCommunityPost(db,recordId(form.id),undefined,actor);
      await discardCommunityFiles(removed.files);
      return returnTo(request,path,form.scope==="moderation"?"已拒绝发布并移除附件。":"已隐藏帖子。",true);
    }
    if (form.action==="review-words" || form.action==="review-moderate") {
      path=form.action==="review-words"&&form.scope==="community"?"/admin/community":"/admin/reviews";
      if (form.action==="review-words") {
        const hidden=setReviewBlockedWords(db,form.words,actor);
        return returnTo(request,path,hidden?`已保存屏蔽词。${hidden} 条评价已转回待审核。`:"已保存屏蔽词。",true);
      }
      const state=choice(form.state,["pending","accepted","rejected"],"审核状态");
      path=form.scope==="moderation"?"/admin/moderation":`${path}?state=${state}`;
      moderateReview(db,recordId(form.id),form.decision,actor);
      return returnTo(request,path,"评价审核已保存。",true);
    }
    if (["campaign-create","campaign-resume","campaign-pause","campaign-stage","campaign-reject"].includes(form.action)) {
      path="/admin/campaigns";
      if (form.action==="campaign-create") {
        const row=createMerchantCampaign(db,form.name??"",Math.round(Number(form.budget)*1000),actor);
        return returnTo(request,`${path}?id=${row.id}`,"已创建采集任务。",true);
      }
      const id=recordId(form.id);
      path+=`?id=${id}`;
      if (form.action==="campaign-stage") {
        const batches=stageMerchantCampaign(db,id,actor);
        return returnTo(request,path,`已生成 ${batches.length} 个审核批次。`,true);
      }
      if (form.action==="campaign-reject") {
        const n=rejectMerchantCandidates(db,id,(form.ids??"").split(/[,，\s]+/).filter(Boolean).map(recordId),form.reason??"",actor);
        return returnTo(request,path,`已拒绝 ${n} 条。`,true);
      }
      const state=form.action==="campaign-resume"?"running":"paused";
      controlMerchantCampaign(db,id,state,actor);
      return returnTo(request,path,state==="running"?"已启用。采集工作进程可继续领取任务。":"已暂停领取新任务。",true);
    }
    if (["discovery-save","discovery-queue","discovery-retry"].includes(form.action)) {
      path="/admin/discovery";
      if (form.action==="discovery-save") {
        const source=saveDiscoverySource(db,form,actor);
        return returnTo(request,`${path}?source=${source.id}`,"来源已保存。",true);
      }
      const job=form.action==="discovery-queue"?queueDiscovery(db,recordId(form.id),actor):retryDiscovery(db,recordId(form.id),actor);
      return returnTo(request,`${path}?job=${job}`,"已加入任务队列，由发现进程执行。",true);
    }
    if (form.action==="merchant-intake") {
      path="/admin/submissions";
      const run=intakeSubmission(db,recordId(form.id),form.source_url??"",actor);
      return returnTo(request,`/admin/imports?batch=${run.batch_id}`,"商家投稿已转入候选审核。",true);
    }
    if (form.action==="coverage-import") {
      path="/admin/imports";
      const run=recordCoverage(db,{pipeline:form.pipeline,source_name:form.source_name,source_url:form.source_url,evidence_url:form.evidence_url,
        access:form.access,advertised:form.advertised,blocked:form.blocked,reason:form.reason},form.payload??"",
        choice(form.format,["csv","json","urls"],"导入格式"),actor);
      return returnTo(request,run.batch_id?`${path}?batch=${run.batch_id}`:path,"已保存来源审计。",true);
    }
    if (form.action === "merge") {
      path="/admin/sites";
      const into=recordId(form.into);
      mergeSites(db,recordId(form.from),into,actor);
      return returnTo(request,`${path}?id=${into}`,"档案已合并，旧详情链接保留跳转。",true);
    }
    if (["import","approve","approve-selected","retry","publish","publish-one","ai","hold"].includes(form.action)) {
      path = "/admin/imports";
      if (form.action === "import") {
        const id = createImport(db,form.payload ?? "",choice(form.format,["csv","json","urls"],"导入格式"),actor);
        return returnTo(request,`${path}?batch=${id}`,"已生成导入预览。",true);
      }
      const batch = recordId(form.batch);
      path=importPath(form.queue==="1"?0:batch,form.return_state??"",Number(form.return_page),form.return_q??"");
      if (form.action === "approve-selected") {
        const selected=Object.keys(form).filter(key=>/^select_\d+$/.test(key)).map(key=>recordId(key.slice(7)));
        if (!selected.length) throw new Error("请选择需要批准的档案。");
        const result=approveItems(db,batch,selected,actor);
        const remaining=result.flags.length?`，${result.flags.length} 条需补资料。 ${result.flags[0]}`:"。";
        return returnTo(request,path,`已批准 ${result.count} 条${remaining}`,result.count>0);
      }
      if (form.action === "publish"||form.action==="publish-one") {
        const selected=form.action==="publish-one"?[recordId(form.row)]:undefined;
        const before=one<{n:number}>(db,`SELECT count(*) n FROM import_items i WHERE i.batch_id=? AND i.state='approved'
          AND (? IS NULL OR i.id=?) AND NOT EXISTS (SELECT 1 FROM import_item_reviews r WHERE r.item_id=i.id AND r.state='archived')`,
          batch,selected?.[0]??null,selected?.[0]??null)!.n;
        if (!before) throw new Error("没有可发布的已批准档案，请刷新后检查。");
        const count=publishBatch(db,batch,actor,selected);
        if (count<before) {
          const problem=one<{id:number;message:string}>(db,`SELECT id,message FROM import_items WHERE batch_id=?
            AND (? IS NULL OR id=?) AND state IN ('approved','failed','duplicate') AND message<>'' ORDER BY state='approved' DESC,id DESC LIMIT 1`,
            batch,selected?.[0]??null,selected?.[0]??null);
          return returnTo(request,path,`已发布 ${count} 条，另有 ${before-count} 条未发布。${problem?` #${problem.id} ${problem.message}`:""}`);
        }
        return returnTo(request,path,`发布完成，共 ${count} 条。`,true);
      }
      const id = recordId(form.row);
      if (!one(db,"SELECT 1 FROM import_items WHERE id=? AND batch_id=?",id,batch)) throw new Error("条目不属于该批次。");
      if (form.action === "hold") {
        holdCandidate(db,id,form.reason??"",actor);
        return returnTo(request,path,`已暂缓 #${id}，可在「已暂缓」中继续审核。`,true);
      }
      if (form.action === "ai") {
        await assistDraft(db,id,actor);
        return returnTo(request,path,`已为 #${id} 生成摘要草稿，需人工核对。`,true);
      }
      reviseItem(db,id,form.payload??"",actor,form.action==="approve",false,{
        plan:form.shop_plan,price:form.shop_price,period:form.shop_period,confirmed:form.shop_confirm==="1",
      });
      const saved=one<{state:string;message:string}>(db,"SELECT state,message FROM import_items WHERE id=?",id)!;
      if (saved.state==="duplicate") return returnTo(request,path,`#${id} 重复，未批准。${saved.message}`);
      return returnTo(request,path,saved.state==="approved"?
        `已批准 #${id}，尚未发布。请在「已批准」中发布。`:`已保存 #${id}，等待审核。`,true);
    }
    const entity = choice(form.entity,entities,"管理类型");
    const action=choice(form.action,["save","delete"],"操作");
    const query=new URLSearchParams();
    if (form.return_q) query.set("q",form.return_q.slice(0,100));
    if (/^\d{1,5}$/.test(form.return_page??"")&&Number(form.return_page)>1) query.set("page",form.return_page);
    if (entity==="submissions"&&["all","pending","accepted","rejected"].includes(form.return_state)) query.set("state",form.return_state);
    const destination=()=>query.size?`/admin/${entity}?${query}`:`/admin/${entity}`;
    if (form.id) query.set("id",form.id);
    else if (action==="save") query.set("new","1");
    path=destination();
    const saved=writeEntity(db,entity,form,actor,action);
    query.delete("new");
    if (action==="delete") query.delete("id");
    else query.set("id",String(saved));
    return returnTo(request,destination(),"已保存。",true);
  } catch (error) {
    return returnTo(request,path,safeError(error));
  }
}
