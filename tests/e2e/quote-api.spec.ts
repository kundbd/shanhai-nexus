import { test, expect } from "@playwright/test";
import { registerMember } from "./member-fixture";

test("public docs, free member key, real quote query and immediate revocation",async({page})=>{
  test.skip(!process.env.E2E_MANAGE_LOCAL,"Uses the isolated account provider");
  const visitor=await page.context().browser()!.newContext({baseURL:"http://127.0.0.1:3100"});
  try {
    const publicDocs=await visitor.request.get("/docs/quotes-api");
    expect(await publicDocs.text()).toContain("SHANHAI_QUOTE_KEY");
  } finally { await visitor.close(); }
  await page.goto("/docs/quotes-api");
  await expect(page.getByRole("heading",{name:"报价 API",exact:true})).toBeVisible();
  const api=page.request;
  expect((await api.get("/api/v1/quotes")).status()).toBe(401);
  await page.goto("/login");
  await registerMember(page);
  await page.goto("/account");
  await page.getByRole("button",{name:"免费申请 Key"}).click();
  const raw=await page.locator("#quote-api [role=status] code").innerText();
  const authorized={headers:{Authorization:"Bearer "+raw}};
  const response=await api.get("/api/v1/quotes?limit=1",authorized);
  expect(response.status()).toBe(200);
  const result=await response.json();
  expect(result.total).toBeGreaterThan(0);expect(result.data).toHaveLength(1);
  expect((await api.get("/api/v1/quotes?limit=101",authorized)).status()).toBe(400);
  await page.reload();
  await expect(page.locator("#quote-api code")).toHaveText("snq_••••"+raw.slice(-6));
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"撤销 Key"}).click();
  await expect(page.getByRole("button",{name:"免费申请 Key"})).toBeVisible();
  expect((await api.get("/api/v1/quotes",authorized)).status()).toBe(401);
});
