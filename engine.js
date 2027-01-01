
// Evidence Desk engine: dependency-free, deterministic, local-only.
// Heuristics are triage aids, NOT scientific validation.
export const STOP=new Set("the a an and or of to in for on with is are was were be been by at from as it its this that these those we our their they".split(" "));
export function tokenize(s=""){return (s.toLowerCase().match(/[a-z][a-z0-9-]{1,}/g)||[]).filter(w=>!STOP.has(w));}
export function termFreq(tokens){const m=new Map();for(const t of tokens)m.set(t,(m.get(t)||0)+1);return m;}
export function idf(docs){const df=new Map();for(const d of docs){for(const t of new Set(tokenize(d.title+" "+d.abstract)))df.set(t,(df.get(t)||0)+1);}const N=Math.max(1,docs.length);const out=new Map();for(const [t,c] of df)out.set(t,Math.log((N+1)/(c+1))+1);return out;}
export function vector(text,idfMap){const tf=termFreq(tokenize(text));const v=new Map();let norm=0;for(const [t,c] of tf){const w=(1+Math.log(c))*(idfMap.get(t)??1);v.set(t,w);norm+=w*w;}norm=Math.sqrt(norm)||1;for(const [t,w] of v)v.set(t,w/norm);return v;}
export function cosine(a,b){let s=0;for(const [t,w] of a)if(b.has(t))s+=w*b.get(t);return Math.max(0,Math.min(1,s));}
export function keywords(doc,idfMap,n=8){const v=vector(doc.title+" "+doc.title+" "+doc.abstract,idfMap);return [...v.entries()].sort((x,y)=>y[1]-x[1]).slice(0,n).map(([t,w])=>({term:t,weight:+w.toFixed(4)}));}
export function sentences(s=""){return s.replace(/\s+/g," ").match(/[^.!?]+[.!?]+/g)?.map(x=>x.trim())||[];}
const CLAIM=/\b(show|shows|showed|found|result|accuracy|improv|reduc|increas|outperform|significant|achiev|demonstrat|conclud)/i;
const NUM=/\d+(\.\d+)?\s*(%|percent|samples|participants|images|patients|records)?/i;
export function claims(abstract=""){return sentences(abstract).filter(s=>CLAIM.test(s)).map(s=>({text:s,hasNumber:NUM.test(s),hasComparator:/\b(than|versus|vs\.?|baseline|compared)\b/i.test(s)}));}
export function evidenceSignals(doc){
 const a=(doc.abstract||"").toLowerCase();const sig=[];
 const add=(id,label,present,note)=>sig.push({id,label,present:!!present,note});
 add("sample","Sample / dataset size stated",/\b(n\s*=|dataset of|samples|participants|records|images)\b/.test(a),"Look for exact N and source");
 add("split","Train/test or validation split",/\b(train|test|validation|cross-validation|held-out)\b/.test(a),"Checks leakage risk");
 add("metric","Quantitative metric",/\b(accuracy|f1|auc|precision|recall|rmse|mae|bleu|rouge)\b/.test(a),"Metric without CI is incomplete");
 add("baseline","Baseline / comparator",/\b(baseline|compared|versus|vs\.?|state-of-the-art)\b/.test(a),"Improvement needs a comparator");
 add("limits","Limitations stated",/\b(limitation|however|future work|fails|error analysis)\b/.test(a),"Honest scope");
 add("repro","Code / data availability",/\b(github|code available|data available|open-source|repository)\b/.test(a),"Reproducibility signal");
 const score=sig.filter(s=>s.present).length/sig.length;
 return {signals:sig,score:+score.toFixed(3),band:score>=0.66?"stronger signals":score>=0.33?"mixed signals":"weak signals"};
}
export function readability(text=""){const w=text.trim().split(/\s+/).filter(Boolean);const s=Math.max(1,sentences(text).length);const syl=w.reduce((n,x)=>n+Math.max(1,(x.toLowerCase().match(/[aeiouy]+/g)||[]).length),0);const flesch=w.length?206.835-1.015*(w.length/s)-84.6*(syl/w.length):0;return {words:w.length,sentences:s,avgSentence:+(w.length/s).toFixed(1),flesch:+flesch.toFixed(1)};}
export function duplicatePairs(docs,threshold=0.82){const m=idf(docs);const vs=docs.map(d=>vector(d.title+" "+d.abstract,m));const out=[];for(let i=0;i<docs.length;i++)for(let j=i+1;j<docs.length;j++){const s=cosine(vs[i],vs[j]);if(s>=threshold)out.push({a:docs[i].id,b:docs[j].id,similarity:+s.toFixed(3)});}return out;}
export function rank(docs,query){const m=idf(docs);const q=vector(query,m);return docs.map(d=>{const rel=query.trim()?cosine(q,vector(d.title+" "+d.abstract,m)):0;const ev=evidenceSignals(d);return {...d,relevance:+rel.toFixed(3),evidence:ev,keywords:keywords(d,m),claims:claims(d.abstract),readability:readability(d.abstract),priority:+(0.55*rel+0.45*ev.score).toFixed(3)};}).sort((a,b)=>b.priority-a.priority);}
export function toMarkdown(rows,query){let out=`# Evidence Desk triage\n\nQuery: ${query||"(none)"}\n\n> Local heuristic triage only. Not peer review, not a systematic review, and not proof that a claim is true. Verify every paper at its original source.\n\n`;for(const r of rows){out+=`## ${r.title}\n\n- Priority: ${r.priority} (relevance ${r.relevance}, evidence signals ${r.evidence.score}, ${r.evidence.band})\n- Keywords: ${r.keywords.map(k=>k.term).join(", ")}\n- Source label: ${r.source||"user supplied"}\n\nClaims detected:\n${r.claims.length?r.claims.map(c=>`- ${c.text} [number: ${c.hasNumber?"yes":"no"}, comparator: ${c.hasComparator?"yes":"no"}]`).join("\n"):"- None detected by heuristic"}\n\nMissing signals: ${r.evidence.signals.filter(s=>!s.present).map(s=>s.label).join(", ")||"none"}\n\n`;}return out;}
export function parseImport(text){text=text.trim();if(!text)return[];if(/^@\w+\s*\{/m.test(text))return parseBibtex(text);if(/^TY\s*-/m.test(text))return parseRis(text);if(text.startsWith("[")){const a=JSON.parse(text);if(!Array.isArray(a))throw new Error("JSON must be an array");return a.map((d,i)=>normalise(d,i));}
 // CSV title,abstract with quoted fields (simple RFC4180-ish)
 const rows=[];let row=[],cur="",q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c=='"'&&text[i+1]=='"'){cur+='"';i++;}else if(c=='"')q=false;else cur+=c;}else if(c=='"')q=true;else if(c==","){row.push(cur);cur="";}else if(c=="\n"){row.push(cur);rows.push(row);row=[];cur="";}else if(c!="\r")cur+=c;}row.push(cur);rows.push(row);
 const head=rows[0].map(h=>h.trim().toLowerCase());const ti=head.indexOf("title"),ai=head.indexOf("abstract");if(ti<0||ai<0)throw new Error("CSV needs title,abstract header");
 return rows.slice(1).filter(r=>r[ti]).map((r,i)=>normalise({title:r[ti],abstract:r[ai]||"",source:r[head.indexOf("source")]||"CSV import"},i));}
function normalise(d,i){if(!d.title)throw new Error("Each record needs a title");const dec=DECISIONS.includes(d.decision)?d.decision:"undecided";const dec2=DECISIONS.includes(d.decision2)?d.decision2:"";return{id:d.id||`doc-${Date.now()}-${i}`,title:String(d.title).slice(0,300),abstract:String(d.abstract||"").slice(0,8000),source:String(d.source||"user supplied").slice(0,120),authors:String(d.authors||"").slice(0,300),year:String(d.year||"").slice(0,4),doi:extractDoi(d.doi||d.abstract||""),decision:dec,decision2:dec2,reason:String(d.reason||"").slice(0,120)};}

// ---- v2: screening workflow (Jan 2027 upgrade) ----
export const DECISIONS=["undecided","include","exclude","maybe"];
export function extractDoi(text=""){const m=String(text).match(/10\.\d{4,9}\/[^\s"'<>)\]]+/i);return m?m[0].replace(/[.,;]+$/,"").toLowerCase():"";}
function cleanBib(s=""){return s.replace(/[{}]/g,"").replace(/\\&/g,"&").replace(/\s+/g," ").trim();}
export function parseBibtex(text){
 const entries=[];const re=/@\w+\s*\{\s*([^,]+),([\s\S]*?)\n\}/g;let m;
 while((m=re.exec(text))){const body=m[2];const field=n=>{const f=body.match(new RegExp(n+"\\s*=\\s*\\{([\\s\\S]*?)\\}(?:,|$)","i"))||body.match(new RegExp(n+'\\s*=\\s*"([^"]*)"',"i"));return f?cleanBib(f[1]):"";};
  const title=field("title");if(!title)continue;
  entries.push(normalise({id:"bib-"+m[1].trim(),title,abstract:field("abstract"),authors:field("author"),year:field("year"),doi:field("doi")||extractDoi(body),source:field("journal")||field("booktitle")||"BibTeX import"},entries.length));}
 if(!entries.length)throw new Error("No BibTeX entries with a title found");
 return entries;}
export function parseRis(text){
 const blocks=text.split(/\r?\nER\s*-/).map(b=>b.trim()).filter(Boolean);const out=[];
 for(const b of blocks){const get=tags=>{for(const t of tags){const m=b.match(new RegExp("^"+t+"\\s*-\\s*(.+)$","m"));if(m)return m[1].trim();}return "";};
  const title=get(["TI","T1"]);if(!title)continue;
  const authors=[...b.matchAll(/^AU\s*-\s*(.+)$/gm)].map(x=>x[1].trim()).join("; ");
  out.push(normalise({title,abstract:get(["AB","N2"]),authors,year:(get(["PY","Y1"]).match(/\d{4}/)||[""])[0],doi:get(["DO"])||extractDoi(b),source:get(["JO","JF","T2"])||"RIS import"},out.length));}
 if(!out.length)throw new Error("No RIS records with a title (TI) found");
 return out;}
export function mergeDuplicates(docs){
 const seen=new Map();const kept=[];let removed=0;
 for(const d of docs){const key=(d.doi&&extractDoi(d.doi))||tokenize(d.title).join(" ");
  if(seen.has(key)){removed++;const k=seen.get(key);
   if(!k.abstract&&d.abstract)k.abstract=d.abstract;
   if(!k.doi&&d.doi)k.doi=d.doi;
   k.mergedFrom=[...(k.mergedFrom||[]),d.id];
  }else{const copy={...d};seen.set(key,copy);kept.push(copy);}}
 return {docs:kept,removed};}
export function screeningSummary(docs){
 const counts={undecided:0,include:0,exclude:0,maybe:0};const reasons={};
 for(const d of docs){const dec=DECISIONS.includes(d.decision)?d.decision:"undecided";counts[dec]++;
  if(dec==="exclude"&&d.reason)reasons[d.reason]=(reasons[d.reason]||0)+1;}
 const screened=docs.length-counts.undecided;
 return {total:docs.length,screened,counts,exclusionReasons:reasons,
  flow:`Identified ${docs.length} -> screened ${screened} -> included ${counts.include}, maybe ${counts.maybe}, excluded ${counts.exclude}, awaiting decision ${counts.undecided}`};
}
export function cohensKappa(docs){
 const pairs=docs.filter(d=>["include","exclude"].includes(d.decision)&&["include","exclude"].includes(d.decision2));
 if(pairs.length<2)return {n:pairs.length,kappa:null,note:"Need at least 2 records decided include/exclude by both reviewers"};
 const agree=pairs.filter(d=>d.decision===d.decision2).length;const po=agree/pairs.length;
 const p1=pairs.filter(d=>d.decision==="include").length/pairs.length;
 const p2=pairs.filter(d=>d.decision2==="include").length/pairs.length;
 const pe=p1*p2+(1-p1)*(1-p2);
 const kappa=pe===1?1:(po-pe)/(1-pe);
 return {n:pairs.length,agreement:+po.toFixed(3),kappa:+kappa.toFixed(3),
  note:"Kappa describes reviewer agreement only; it does not validate inclusion decisions"};
}
const csvCell=v=>`"${String(v??"").replace(/"/g,'""')}"`;
export function toScreeningCsv(rows){
 const head=["title","authors","year","doi","source","decision","reason","decision_reviewer2","priority","relevance","evidence_score","source_label"];
 const lines=[head.join(",")];
 for(const r of rows)lines.push([r.title,r.authors||"",r.year||"",r.doi||"",r.source||"",r.decision||"undecided",r.reason||"",r.decision2||"",r.priority??"",r.relevance??"",r.evidence?.score??"",r.source||""].map(csvCell).join(","));
 return lines.join("\n")+"\n";}
