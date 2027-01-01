// Evidence Desk backend: Node built-ins only. Scrypt auth, hashed sessions.
// Persistence goes through db.js: a local node:sqlite file by default, or
// Turso over HTTP when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set
// (serverless hosts with no durable filesystem). See docs/hosting-decision.md.
import http from "node:http";import fs from "node:fs";import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {rank,parseImport,toMarkdown,toScreeningCsv,mergeDuplicates,screeningSummary,cohensKappa,DECISIONS} from "./engine.js";
import {createDbFromEnv,createLocalDb} from "./db.js";
const ROOT=path.dirname(fileURLToPath(import.meta.url));
// dbPath may be a local file path (tests, local runs), a ready-made adapter
// object, or omitted, in which case the environment decides the backend.
export function createApp(dbPath){
 const store=(dbPath&&typeof dbPath==="object")?dbPath
  :typeof dbPath==="string"?createLocalDb(dbPath)
  :createDbFromEnv(process.env,process.env.EVIDENCE_DB||path.join(ROOT,"data","evidence-desk.db"));
 let ready=null;
 const ensureReady=()=>{if(!ready)ready=store.init();return ready;};
 if(store.kind==="sqlite")ensureReady();
 const hashPw=pw=>{const salt=crypto.randomBytes(16).toString("hex");const h=crypto.scryptSync(pw,salt,64).toString("hex");return salt+":"+h;};
 const verifyPw=(pw,stored)=>{const[salt,h]=stored.split(":");const c=crypto.scryptSync(pw,salt,64);return crypto.timingSafeEqual(c,Buffer.from(h,"hex"));};
 const tokenHash=t=>crypto.createHash("sha256").update(t).digest("hex");
 async function auth(req){const m=(req.headers.authorization||"").match(/^Bearer (.+)$/);if(!m)return null;
  const{rows}=await store.execute("SELECT user_id,expires_at FROM sessions WHERE token_hash=?",[tokenHash(m[1])]);
  const row=rows[0];if(!row||row.expires_at<Date.now())return null;return row.user_id;}
 function send(res,code,obj,type="application/json"){const body=type==="application/json"?JSON.stringify(obj):obj;
  res.writeHead(code,{"Content-Type":type+"; charset=utf-8","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'"});res.end(body);}
 async function body(req){let s="";for await(const c of req){s+=c;if(s.length>2_000_000)throw Object.assign(new Error("Body too large"),{code:413});}
  if(!s)return{};try{return JSON.parse(s);}catch{throw Object.assign(new Error("Invalid JSON"),{code:400});}}
 const validEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e||"");
 function validatePaper(p){if(!p||typeof p!=="object")return "Paper object required";
  if(!String(p.title||"").trim())return "Title required";if(String(p.title).length>300)return "Title too long";
  if(String(p.abstract||"").length>8000)return "Abstract too long";
  if(p.decision&&!DECISIONS.includes(p.decision))return "Invalid decision";
  if(p.decision2&&!["",...DECISIONS].includes(p.decision2))return "Invalid reviewer 2 decision";return null;}
 const UPSERT_SQL=`INSERT INTO papers(id,user_id,title,abstract,source,authors,year,doi,decision,decision2,reason,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET title=excluded.title,abstract=excluded.abstract,source=excluded.source,authors=excluded.authors,year=excluded.year,doi=excluded.doi,decision=excluded.decision,decision2=excluded.decision2,reason=excluded.reason,updated_at=excluded.updated_at`;
 function upsertStmt(userId,p){const now=new Date().toISOString();const id=String(p.id||("doc-"+crypto.randomUUID())).slice(0,80);
  return{id,sql:UPSERT_SQL,args:[id,userId,String(p.title).trim(),String(p.abstract||""),String(p.source||"user supplied").slice(0,120),String(p.authors||"").slice(0,300),String(p.year||"").slice(0,4),String(p.doi||"").slice(0,120),p.decision||"undecided",p.decision2||"",String(p.reason||"").slice(0,120),now,now]};}
 async function upsert(userId,p){const s=upsertStmt(userId,p);await store.execute(s.sql,s.args);return s.id;}
 async function listPapers(u){const{rows}=await store.execute("SELECT id,title,abstract,source,authors,year,doi,decision,decision2,reason FROM papers WHERE user_id=? ORDER BY created_at",[u]);return rows;}
 const MIME={".html":"text/html",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml",".md":"text/markdown",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".mp4":"video/mp4"};
 const handler=async(req,res)=>{try{
  const url=new URL(req.url,"http://localhost");const p=url.pathname;
  if(p==="/api/health"){await ensureReady();return send(res,200,{ok:true,service:"evidence-desk",database:store.kind==="neon"?"neon-postgres":store.kind==="turso"?"turso-sqlite":"sqlite",time:new Date().toISOString()});}
  if(p.startsWith("/api/"))await ensureReady();
  if(p==="/api/auth/register"&&req.method==="POST"){const b=await body(req);
   if(!validEmail(b.email))return send(res,400,{error:"Valid email required"});
   if(String(b.password||"").length<10)return send(res,400,{error:"Password must be at least 10 characters"});
   try{const r=await store.execute("INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)",[b.email.toLowerCase(),hashPw(b.password),new Date().toISOString()]);
    return send(res,201,{id:Number(r.lastInsertRowid),email:b.email.toLowerCase()});}
   catch(e){if(String(e.message).includes("UNIQUE"))return send(res,409,{error:"Account already exists"});throw e;}}
  if(p==="/api/auth/login"&&req.method==="POST"){const b=await body(req);
   const{rows}=await store.execute("SELECT * FROM users WHERE email=?",[String(b.email||"").toLowerCase()]);
   const u=rows[0];
   if(!u||!verifyPw(String(b.password||""),u.pass_hash))return send(res,401,{error:"Invalid email or password"});
   const token=crypto.randomBytes(32).toString("hex");
   await store.execute("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",[tokenHash(token),u.id,Date.now()+7*864e5]);
   return send(res,200,{token,email:u.email,expiresInDays:7});}
  if(p.startsWith("/api/")){
   const userId=await auth(req);if(!userId)return send(res,401,{error:"Login required"});
   if(p==="/api/auth/logout"&&req.method==="POST"){const t=req.headers.authorization.slice(7);await store.execute("DELETE FROM sessions WHERE token_hash=?",[tokenHash(t)]);return send(res,200,{ok:true});}
   if(p==="/api/papers"&&req.method==="GET")return send(res,200,{papers:await listPapers(userId)});
   if(p==="/api/papers"&&req.method==="POST"){const b=await body(req);const err=validatePaper(b);if(err)return send(res,400,{error:err});
    const id=await upsert(userId,b);return send(res,201,{paper:(await listPapers(userId)).find(x=>x.id===id)});}
   if(p==="/api/papers/bulk"&&req.method==="POST"){const b=await body(req);if(!Array.isArray(b.papers)||b.papers.length>500)return send(res,400,{error:"papers array up to 500 required"});
    for(const paper of b.papers){const err=validatePaper(paper);if(err)return send(res,400,{error:err});}
    await store.batch(b.papers.map(paper=>upsertStmt(userId,paper)));
    return send(res,200,{saved:b.papers.length,papers:await listPapers(userId)});}
   if(p==="/api/import"&&req.method==="POST"){const b=await body(req);if(!String(b.text||"").trim())return send(res,400,{error:"Import text required"});
    let papers;try{papers=parseImport(String(b.text));}catch(e){return send(res,400,{error:e.message});}
    await store.batch(papers.map(paper=>upsertStmt(userId,paper)));
    return send(res,201,{imported:papers.length,papers:await listPapers(userId)});}
   const m=p.match(/^\/api\/papers\/(.+)$/);
   if(m&&req.method==="PATCH"){const b=await body(req);const existing=(await listPapers(userId)).find(x=>x.id===decodeURIComponent(m[1]));
    if(!existing)return send(res,404,{error:"Paper not found"});const merged={...existing,...b,id:existing.id};
    const err=validatePaper(merged);if(err)return send(res,400,{error:err});await upsert(userId,merged);
    return send(res,200,{paper:(await listPapers(userId)).find(x=>x.id===existing.id)});}
   if(m&&req.method==="DELETE"){const r=await store.execute("DELETE FROM papers WHERE user_id=? AND id=?",[userId,decodeURIComponent(m[1])]);
    if(!r.changes)return send(res,404,{error:"Paper not found"});return send(res,200,{ok:true});}
   if(p==="/api/rank"&&req.method==="POST"){const b=await body(req);const papers=await listPapers(userId);const rows=rank(papers,String(b.query||""));
    return send(res,200,{rows,summary:screeningSummary(papers),kappa:cohensKappa(papers)});}
   if(p==="/api/merge-duplicates"&&req.method==="POST"){const papers=await listPapers(userId);const r=mergeDuplicates(papers);
    const keep=new Set(r.docs.map(d=>d.id));
    const statements=papers.filter(paper=>!keep.has(paper.id)).map(paper=>({sql:"DELETE FROM papers WHERE user_id=? AND id=?",args:[userId,paper.id]}));
    for(const paper of r.docs)statements.push(upsertStmt(userId,paper));
    await store.batch(statements);
    return send(res,200,{removed:r.removed,papers:await listPapers(userId)});}
   if(p==="/api/export"&&req.method==="POST"){const b=await body(req);const rows=rank(await listPapers(userId),String(b.query||""));
    if(b.format==="csv")return send(res,200,toScreeningCsv(rows),"text/csv");
    if(b.format==="json")return send(res,200,rows);
    return send(res,200,toMarkdown(rows,String(b.query||"")),"text/markdown");}
   return send(res,404,{error:"Not found"});}
  // static, allowlist only
  const file=p==="/"?"/index.html":p;
  if(!["/index.html","/styles.css","/client.js","/engine.js"].includes(file))return send(res,404,{error:"Not found"});
  const full=path.join(ROOT,file);res.writeHead(200,{"Content-Type":MIME[path.extname(full)]+"; charset=utf-8","X-Content-Type-Options":"nosniff"});res.end(fs.readFileSync(full));
 }catch(e){send(res,e.code||500,{error:e.code?e.message:"Server error"});}};
 const server=http.createServer(handler);
 // db keeps the old shape for local runs and tests (raw DatabaseSync with
 // prepare/close); in Turso mode it is the adapter itself.
 return {server,handler,store,db:store.raw||store};}
if(import.meta.url===`file://${process.argv[1]}`){const port=Number(process.env.PORT||8000);
 const{server}=createApp();server.listen(port,"0.0.0.0",()=>console.log(`Evidence Desk listening on ${port}`));}
