import { DatabaseSync } from "node:sqlite";
import { planStorefrontRepairs,repairStorefrontImports } from "../lib/directory/repair-storefront-imports";
import { recordId } from "../lib/directory/validation";

const [mode,...args]=process.argv.slice(2);
if (!process.env.DB_PATH||!(mode==="--preview"&&!args.length||mode==="--apply"&&args.length)) {
  throw new Error("请指定 DB_PATH，并使用 --preview 或 --apply 后跟已逐条核对的导入项编号。");
}
const db=new DatabaseSync(process.env.DB_PATH,{readOnly:mode==="--preview"});
try {
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000");
  const plan=mode==="--preview"?planStorefrontRepairs(db):repairStorefrontImports(db,args.map(id=>recordId(id)),"storefront-import-repair");
  console.log(JSON.stringify({mode,items:plan.map(({id,batch,before,after})=>({id,batch,from:before.state,to:after.state}))}));
} finally { db.close(); }
