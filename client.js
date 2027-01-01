import {rank,duplicatePairs,parseImport,toMarkdown,mergeDuplicates,screeningSummary,cohensKappa,toScreeningCsv,DECISIONS} from "./engine.js";
const $=id=>document.getElementById(id);
const SAMPLES=[
{id:"s1",title:"[Synthetic sample] Uncertainty-aware leaf disease screening on mobile devices",abstract:"We evaluate a model on a dataset of 2400 images with a held-out test split. Accuracy reached 91% compared with a baseline classifier. Error analysis shows failures under low light, a limitation for field use. Code available in a public repository.",source:"Synthetic sample, not a real paper"},
{id:"s2",title:"[Synthetic sample] Transformer rainfall forecasting",abstract:"A transformer forecasts rainfall and results improve over a baseline by 4 percent. Future work will study other regions.",source:"Synthetic sample, not a real paper"},
{id:"s3",title:"[Synthetic sample] Chatbot satisfaction survey",abstract:"Users liked the chatbot. The study shows high satisfaction and concludes it is useful.",source:"Synthetic sample, not a real paper"}];
let docs=JSON.parse(localStorage.getItem("evidence-desk")||"[]");let rows=[];
function save(){localStorage.setItem("evidence-desk",JSON.stringify(docs));}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function render(){rows=rank(docs,$("query").value);
 $("status").textContent=docs.length?`${docs.length} paper(s) ranked locally.`:"Library empty. Load synthetic samples or add a paper.";
 const sum=screeningSummary(docs);const kap=cohensKappa(docs);
 $("summary").innerHTML=docs.length?`<p><strong>Screening flow:</strong> ${esc(sum.flow)}</p><p>Exclusion reasons: ${Object.entries(sum.exclusionReasons).map(([k,v])=>esc(k)+" ("+v+")").join(", ")||"none recorded"}</p><p>Reviewer agreement: ${kap.kappa===null?esc(kap.note):"kappa "+kap.kappa+" over "+kap.n+" double-decided records ("+Math.round(kap.agreement*100)+"% agreement)"}</p>`:"";
 const dup=duplicatePairs(docs);$("dupes").innerHTML=dup.length?`<p class="banner">Possible duplicates: ${dup.map(d=>esc(d.a)+" / "+esc(d.b)+" ("+d.similarity+")").join(", ")}</p>`:"";
 $("results").innerHTML=rows.map(r=>`<article class="card"><h3>${esc(r.title)}</h3>
 <p><strong>Priority ${r.priority}</strong> · relevance ${r.relevance} · evidence ${r.evidence.score} (${esc(r.evidence.band)})</p>
 <div class="bar" aria-label="priority"><i style="width:${Math.round(r.priority*100)}%"></i></div>
 <p>${r.keywords.map(k=>`<span class="tag">${esc(k.term)}</span>`).join("")}</p>
 <p>${esc([r.authors,r.year,r.doi].filter(Boolean).join(" · "))}</p><p><em>${esc(r.source||"user supplied")}</em> · ${r.readability.words} words · avg sentence ${r.readability.avgSentence}</p>
 <h4>Claims detected</h4>${r.claims.length?`<ul>${r.claims.map(c=>`<li>${esc(c.text)} <small>[number ${c.hasNumber?"yes":"no"}, comparator ${c.hasComparator?"yes":"no"}]</small></li>`).join("")}</ul>`:"<p>None detected by heuristic.</p>"}
 <h4>Evidence signals</h4><ul>${r.evidence.signals.map(s=>`<li class="${s.present?"ok":"miss"}">${s.present?"✓":"Missing:"} ${esc(s.label)}</li>`).join("")}</ul>
 <div class="row"><label>Decision <select data-dec="${esc(r.id)}">${DECISIONS.map(d=>`<option value="${d}"${(r.decision||"undecided")===d?" selected":""}>${d}</option>`).join("")}</select></label>
 <label>Reason <input data-reason="${esc(r.id)}" value="${esc(r.reason||"")}" placeholder="e.g. wrong population"></label>
 <label>Reviewer 2 <select data-dec2="${esc(r.id)}"><option value="">not decided</option>${["include","exclude","maybe"].map(d=>`<option value="${d}"${r.decision2===d?" selected":""}>${d}</option>`).join("")}</select></label>
 <button data-del="${esc(r.id)}" class="ghost">Remove</button></div></article>`).join("");
 document.querySelectorAll("[data-dec]").forEach(el=>el.onchange=()=>{const d=docs.find(x=>x.id===el.dataset.dec);if(d){d.decision=el.value;save();render();}});
 document.querySelectorAll("[data-dec2]").forEach(el=>el.onchange=()=>{const d=docs.find(x=>x.id===el.dataset.dec2);if(d){d.decision2=el.value;save();render();}});
 document.querySelectorAll("[data-reason]").forEach(el=>el.onchange=()=>{const d=docs.find(x=>x.id===el.dataset.reason);if(d){d.reason=el.value.trim();save();render();}});
 document.querySelectorAll("[data-del]").forEach(btn=>btn.onclick=()=>{docs=docs.filter(d=>d.id!==btn.dataset.del);save();render();});}
function download(name,text,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();URL.revokeObjectURL(a.href);}
$("rank").onclick=render;$("query").oninput=render;
$("samples").onclick=()=>{for(const s of SAMPLES)if(!docs.some(d=>d.id===s.id))docs.push(s);save();render();};
$("addBtn").onclick=()=>{const t=$("title").value.trim();if(!t){$("status").textContent="Title required.";$("title").focus();return;}
 docs.push({id:"doc-"+Date.now(),title:t,abstract:$("abstract").value.trim(),source:$("source").value.trim()||"user supplied"});save();$("title").value=$("abstract").value=$("source").value="";render();};
$("clear").onclick=()=>{docs=[];save();render();};
$("file").onchange=async e=>{try{const text=await e.target.files[0].text();docs.push(...parseImport(text));save();render();}catch(err){$("status").textContent="Import failed: "+err.message;}};
$("exportMd").onclick=()=>download("evidence-desk-triage.md",toMarkdown(rows,$("query").value),"text/markdown");
$("merge").onclick=()=>{const r=mergeDuplicates(docs);docs=r.docs;save();render();$("status").textContent=r.removed?`Merged ${r.removed} duplicate record(s) by DOI/title.`:"No exact DOI/title duplicates found.";};
$("exportCsv").onclick=()=>download("evidence-desk-screening-log.csv",toScreeningCsv(rows),"text/csv");
$("exportJson").onclick=()=>download("evidence-desk-triage.json",JSON.stringify(rows,null,2),"application/json");
if(!docs.length)docs=[...SAMPLES];render();
// Server account integration (full-stack mode)
let token=localStorage.getItem("evidence-desk-token")||"";
const acct=m=>{$("accountStatus").textContent=m;};
async function api(path,method="GET",payload){const r=await fetch(path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:payload?JSON.stringify(payload):undefined});
 const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||("Request failed "+r.status));return data;}
$("register").onclick=async()=>{try{await api("/api/auth/register","POST",{email:$("email").value,password:$("password").value});acct("Account created. Now log in.");}catch(e){acct(e.message);}};
$("login").onclick=async()=>{try{const d=await api("/api/auth/login","POST",{email:$("email").value,password:$("password").value});token=d.token;localStorage.setItem("evidence-desk-token",token);acct("Logged in as "+d.email+". Loading server library.");const lib=await api("/api/papers");if(lib.papers.length){docs=lib.papers;save();render();}else acct("Logged in as "+d.email+". Server library empty, use Save library to server.");}catch(e){acct(e.message);}};
$("sync").onclick=async()=>{if(!token)return acct("Log in first.");try{const d=await api("/api/papers/bulk","POST",{papers:docs});acct("Saved "+d.saved+" paper(s) to server database.");}catch(e){acct(e.message);}};
$("loadServer").onclick=async()=>{if(!token)return acct("Log in first.");try{const d=await api("/api/papers");docs=d.papers;save();render();acct("Loaded "+docs.length+" paper(s) from server.");}catch(e){acct(e.message);}};
$("logout").onclick=async()=>{try{if(token)await api("/api/auth/logout","POST",{});}catch{}token="";localStorage.removeItem("evidence-desk-token");acct("Logged out.");};
if(token)acct("Signed-in session restored. Load server library or save current library.");
