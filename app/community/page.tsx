import { getTranslations } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { param,type Params } from "@/components/directory/catalog-page";
import { DiscussionLink,DiscussionShopLink } from "@/components/directory/discussion";
import { day } from "@/components/directory/display";
import { publicThreads } from "@/lib/directory/community";
import { reviewPageSize } from "@/lib/directory/reviews";
import { PostComposer } from "@/components/community/composer";
import { PostCard } from "@/components/community/post-card";
import { currentMember } from "@/lib/accounts/current";
import { accountEntryHref } from "@/lib/accounts/paths";
import { communityFeed,feedSize } from "@/lib/community/posts";
import { listSites } from "@/lib/directory/read";
import { siteHref } from "@/lib/directory/types";
import { contentVisibility } from "@/lib/geo/request";

export const dynamic="force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {title:t("评论社区"),description:t("浏览山海知序社区帖子和匿名商家评价，分享数字服务的使用体验。"),alternates:{canonical:"/community"}};
}

const views=[{id:"posts",label:"最新帖子"},{id:"reviews",label:"商家评价"},{id:"saved",label:"我的收藏"}] as const;
type View=typeof views[number]["id"];
function pageHref(view:View,page:number) {
  const query=new URLSearchParams();
  if(view!=="posts")query.set("view",view);
  if(page>1)query.set("page",String(page));
  return query.size?`/community?${query}`:"/community";
}

export default async function Community({searchParams}:{searchParams:Promise<Params>}) {
  const t = await getTranslations();
  const params=await searchParams;
  const view=views.find(({id})=>id===param(params.view))?.id??"posts";
  const page=Math.min(10000,Math.max(1,Number.parseInt(param(params.page),10)||1));
  const member=await currentMember(view==="saved");
  if(view==="saved"&&!member)redirect(accountEntryHref("login","/community?view=saved"));
  const login=accountEntryHref("login","/community#compose");
  const visibility=await contentVisibility();
  const posts=view!=="reviews"?communityFeed(page,member?.id,view==="saved"):[];
  const recentPulse=view==="posts"&&page===1?listSites({size:4,lifecycle:"current",sort:"recent",visibility}).rows:[];
  return <div className="frame page narrow directory-page community-page">
    <div className="subpage-hero">
      <div className="subpage-hero-copy">
        <p className="arch-eyebrow">
          <span className="live-dot" aria-hidden="true" />
          <span>{t("用户交流")}</span>
          <span className="arch-eyebrow-sep" aria-hidden="true">/</span>
          <span className="arch-eyebrow-mono">COMMUNITY</span>
        </p>
        <h1>{t("评论社区")}</h1>
        <p>{t("分享数字服务的使用体验，浏览匿名商家评价。")}</p>
      </div>
    </div>
    <nav className="filter-pills social-tabs" aria-label={t("社区栏目")}>{views.map(({id,label})=><Link key={id} href={pageHref(id,1)}
      prefetch={false} aria-current={view===id?"page":undefined}>{t(label)}</Link>)}</nav>
    {!!recentPulse.length&&<section className="community-pulse" aria-label={t("近期目录动态")}>
      <div className="community-pulse-head">
        <span className="live-badge"><span className="live-dot" aria-hidden="true" />{t("近期目录更新 · 点击可查看档案并匿名点评")}</span>
        <Link href="/services" className="text-link" prefetch={false}>{t("全部目录")}</Link>
      </div>
      <div className="community-pulse-grid">
        {recentPulse.map((site) => (
          <Link key={site.id} href={`${siteHref(site.slug)}#reviews`} className="community-pulse-card" prefetch={false}>
            <strong>{site.name}</strong>
            <span>{t(site.category_label)} · {day(site.updated_at)}</span>
          </Link>
        ))}
      </div>
    </section>}
    {view==="reviews"?<ReviewThreads page={page}/>:<>
      {view==="posts"&&<section id="compose" aria-label={t("发表帖子")}>
        {member?<PostComposer username={member.username} loginHref={login}/>:
          <p className="plain-empty boxed-empty"><Link className="text-link" href={login}>{t("登录后发帖")}</Link>{t("，审核通过后公开。也可以点赞、转发、收藏和回复。")}</p>}
      </section>}
      <section className="community-feed" aria-label={view==="saved"?t("已收藏的帖子"):t("公开帖子")}>
        {posts.length===0&&<p className="plain-empty boxed-empty">{view==="saved"?t("暂无收藏。"):t("暂无帖子。")}</p>}
        {posts.slice(0,feedSize).map(post=><PostCard key={`${post.id}-${post.reposter_id??0}`} post={post} viewer={member?.id} reposter={post.reposter}/>)}
      </section>
      <CommunityPagination page={page} more={posts.length>feedSize} view={view}/>
    </>}
  </div>;
}

async function ReviewThreads({page}:{page:number}) {
  const t = await getTranslations();
  const visibility=await contentVisibility();
  const threads=publicThreads(page,undefined,visibility);
  return <>
    <Link className="button secondary" href="/services">{t("去商家目录写评价")}</Link>
    <section className="community-feed" aria-label={t("公开讨论")}>
      {threads.length===0&&<p className="plain-empty">{t("暂无已公开的讨论。商家详情里的评论审核通过后会出现在这里。")}</p>}
      {threads.slice(0,reviewPageSize).map((thread)=><article className="shop-review community-entry" key={thread.id}>
        <h2><DiscussionShopLink slug={thread.slug} name={thread.site_name}/></h2>
        <small>{t("匿名用户")} · {day(thread.submitted_at)}{thread.score!==null&&` · ${thread.score} / 5`}</small>
        <p className="discussion-preview">{visibility.filterText(thread.body)}</p>
        <DiscussionLink thread={thread.id} count={thread.reply_count}/>
      </article>)}
    </section>
    <CommunityPagination page={page} more={threads.length>reviewPageSize} view="reviews"/>
  </>;
}

async function CommunityPagination({page,more,view}:{page:number;more:boolean;view:View}) {
  const t = await getTranslations();
  if(page===1&&!more)return null;
  return <nav className="pagination" aria-label={t("社区分页")}>
    {page>1&&<Link href={pageHref(view,page-1)}>{t("上一页")}</Link>}
    {more&&<Link href={pageHref(view,page+1)}>{t("下一页")}</Link>}
  </nav>;
}
