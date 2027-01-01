
import test from "node:test";import assert from "node:assert/strict";
import {tokenize,rank,claims,evidenceSignals,duplicatePairs,parseImport,toMarkdown,readability} from "../engine.js";
const docs=[
 {id:"a",title:"Uncertainty aware plant disease detection",abstract:"We evaluate a model on a dataset of 1200 images with train test split. Accuracy reached 92% compared with a baseline. Limitations include field lighting. Code available on GitHub.",source:"synthetic sample"},
 {id:"b",title:"Weather forecasting with transformers",abstract:"A transformer forecasts rainfall. Results improve over baseline by 4 percent.",source:"synthetic sample"},
 {id:"c",title:"Uncertainty aware plant disease detection",abstract:"We evaluate a model on a dataset of 1200 images with train test split. Accuracy reached 92% compared with a baseline.",source:"synthetic sample"}];
test("tokenize removes stopwords",()=>assert.deepEqual(tokenize("The model and the data"),["model","data"]));
test("rank puts relevant doc first",()=>assert.equal(rank(docs,"plant disease uncertainty")[0].id,"a"));
test("claims detect numbers/comparators",()=>{const c=claims(docs[0].abstract);assert.ok(c.some(x=>x.hasNumber&&x.hasComparator));});
test("evidence signals stronger for complete abstract",()=>assert.ok(evidenceSignals(docs[0]).score>evidenceSignals(docs[1]).score));
test("duplicate detection",()=>assert.ok(duplicatePairs(docs,0.7).some(p=>p.a==="a"&&p.b==="c")));
test("CSV import quoted",()=>{const d=parseImport('title,abstract\n"Hello, world","Text, with comma"');assert.equal(d[0].title,"Hello, world");assert.match(d[0].abstract,/comma/);});
test("JSON import validates",()=>assert.throws(()=>parseImport('[{"abstract":"x"}]'),/title/));
test("markdown carries honesty warning",()=>assert.match(toMarkdown(rank(docs,"plant"),"plant"),/Not peer review/));
test("readability counts",()=>assert.equal(readability("One sentence. Two sentence.").sentences,2));
test("empty query still ranks by evidence",()=>assert.ok(rank(docs,"")[0].priority>=rank(docs,"").at(-1).priority));

import {parseBibtex,parseRis,extractDoi,mergeDuplicates,screeningSummary,cohensKappa,toScreeningCsv} from "../engine.js";
test("BibTeX import extracts fields and DOI",()=>{const d=parseBibtex("@article{key1,\n title={Uncertainty {Aware} Models},\n author={Zuman, Uzma and Doe, Jane},\n year={2026},\n journal={J. Examples},\n doi={10.1000/XYZ.123},\n abstract={Accuracy 90% on a test split compared with baseline.}\n}");assert.equal(d.length,1);assert.match(d[0].title,/Uncertainty Aware Models/);assert.equal(d[0].doi,"10.1000/xyz.123");assert.equal(d[0].year,"2026");});
test("RIS import extracts title authors year DOI",()=>{const d=parseRis("TY  - JOUR\nTI  - Plant screening study\nAU  - Doe, Jane\nAU  - Roe, Sam\nPY  - 2025\nDO  - 10.2000/abc.9\nAB  - Dataset of 500 images, test split.\nER  - ");assert.equal(d[0].authors,"Doe, Jane; Roe, Sam");assert.equal(d[0].doi,"10.2000/abc.9");});
test("parseImport auto-detects BibTeX and RIS",()=>{assert.equal(parseImport("@misc{k,\n title={T}\n}")[0].title,"T");assert.equal(parseImport("TY  - GEN\nTI  - R\nER  - ")[0].title,"R");});
test("extractDoi trims trailing punctuation",()=>assert.equal(extractDoi("see doi:10.1234/abcd.2026."),"10.1234/abcd.2026"));
test("mergeDuplicates merges same DOI and keeps abstract",()=>{const r=mergeDuplicates([{id:"1",title:"A",abstract:"",doi:"10.1000/x"},{id:"2",title:"A copy",abstract:"full",doi:"10.1000/X"},{id:"3",title:"B",abstract:"y"}]);assert.equal(r.removed,1);assert.equal(r.docs[0].abstract,"full");assert.deepEqual(r.docs[0].mergedFrom,["2"]);});
test("screeningSummary counts flow and reasons",()=>{const s=screeningSummary([{decision:"include"},{decision:"exclude",reason:"wrong population"},{decision:"exclude",reason:"wrong population"},{decision:"maybe"},{}]);assert.equal(s.screened,4);assert.equal(s.exclusionReasons["wrong population"],2);assert.match(s.flow,/Identified 5/);});
test("cohensKappa perfect agreement is 1",()=>{const k=cohensKappa([{decision:"include",decision2:"include"},{decision:"exclude",decision2:"exclude"},{decision:"include",decision2:"include"},{decision:"exclude",decision2:"exclude"}]);assert.equal(k.kappa,1);});
test("cohensKappa chance-level disagreement near or below 0",()=>{const k=cohensKappa([{decision:"include",decision2:"exclude"},{decision:"exclude",decision2:"include"},{decision:"include",decision2:"include"},{decision:"exclude",decision2:"exclude"}]);assert.ok(k.kappa<=0.01);});
test("cohensKappa refuses tiny samples honestly",()=>assert.equal(cohensKappa([{decision:"include",decision2:"include"}]).kappa,null));
test("screening CSV quotes commas and quotes",()=>{const csv=toScreeningCsv([{title:'A, "quoted" title',decision:"include",priority:0.5,relevance:0.4,evidence:{score:0.5}}]);assert.match(csv,/"A, ""quoted"" title"/);assert.match(csv,/decision/);});
test("invalid decision normalises to undecided on import",()=>{const d=parseImport('[{"title":"T","decision":"definitely"}]');assert.equal(d[0].decision,"undecided");});
