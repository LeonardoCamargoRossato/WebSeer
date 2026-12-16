export type Rating = string | number | null | undefined;
export type ReliabilityResult = { value:number|null; reason?:string; n:number };

export function confusionMatrix(a:Rating[],b:Rating[],classes?:string[]):{labels:string[];matrix:number[][];n:number}{
 if(a.length!==b.length)throw new Error('Rater arrays must have equal length.');
 const labels=classes?[...classes]:[...new Set([...a,...b].filter((v):v is string|number=>v!==null&&v!==undefined).map(String))].sort();
 if(new Set(labels).size!==labels.length)throw new Error('Class labels must be unique.');
 const matrix=labels.map(()=>labels.map(()=>0));let n=0;
 for(let i=0;i<a.length;i++){if(a[i]===null||a[i]===undefined||b[i]===null||b[i]===undefined)continue;const x=labels.indexOf(String(a[i])),y=labels.indexOf(String(b[i]));if(x<0||y<0)throw new Error('Rating is not present in the declared class scale.');matrix[x][y]++;n++}
 return {labels,matrix,n};
}
export function observedAgreement(a:Rating[],b:Rating[]):ReliabilityResult{
 const {matrix,n}=confusionMatrix(a,b);if(!n)return {value:null,reason:'No valid paired ratings.',n};
 return {value:matrix.reduce((sum,row,i)=>sum+row[i],0)/n,n};
}
export function cohenKappa(a:Rating[],b:Rating[],classes?:string[]):ReliabilityResult{
 const {matrix,labels,n}=confusionMatrix(a,b,classes);if(!n)return {value:null,reason:'No valid paired ratings.',n};
 const row=matrix.map(r=>r.reduce((s,v)=>s+v,0)),col=labels.map((_,j)=>matrix.reduce((s,r)=>s+r[j],0));
 const po=matrix.reduce((s,r,i)=>s+r[i],0)/n,pe=row.reduce((s,v,i)=>s+(v/n)*(col[i]/n),0);
 return pe===1?{value:null,reason:'Expected agreement is 1; kappa is undefined.',n}:{value:(po-pe)/(1-pe),n};
}
export function weightedKappa(a:Rating[],b:Rating[],classes:string[],weight:'linear'|'quadratic'='linear'):ReliabilityResult{
 const {matrix,labels,n}=confusionMatrix(a,b,classes);if(!n)return {value:null,reason:'No valid paired ratings.',n};if(labels.length<2)return {value:null,reason:'At least two ordered classes are required.',n};
 const row=matrix.map(r=>r.reduce((s,v)=>s+v,0)),col=labels.map((_,j)=>matrix.reduce((s,r)=>s+r[j],0)),den=labels.length-1;
 let observed=0,expected=0;
 for(let i=0;i<labels.length;i++)for(let j=0;j<labels.length;j++){const d=Math.abs(i-j)/den,w=weight==='linear'?d:d*d;observed+=matrix[i][j]*w/n;expected+=(row[i]/n)*(col[j]/n)*w}
 return expected===0?{value:null,reason:'Expected disagreement is 0; weighted kappa is undefined.',n}:{value:1-observed/expected,n};
}
/** Krippendorff nominal alpha using coincidence counts with finite-population expected disagreement. */
export function krippendorffAlpha(ratings:Rating[][]):ReliabilityResult{
 const labels=[...new Set(ratings.flat().filter((v):v is string|number=>v!==null&&v!==undefined).map(String))].sort();
 const counts=new Map<string,number>();let pairs=0;
 for(const unit of ratings){const valid=unit.filter((v):v is string|number=>v!==null&&v!==undefined).map(String);if(valid.length<2)continue; pairs+=valid.length*(valid.length-1);for(const x of valid)for(const y of valid)if(x!==y)counts.set(`${x}\u0000${y}`,(counts.get(`${x}\u0000${y}`)??0)+1)}
 if(!pairs)return {value:null,reason:'No units have at least two valid ratings.',n:0};
 const total=ratings.reduce((sum,unit)=>sum+unit.filter(v=>v!==null&&v!==undefined).length,0),marginal=new Map<string,number>();for(const unit of ratings)for(const value of unit)if(value!==null&&value!==undefined)marginal.set(String(value),(marginal.get(String(value))??0)+1);
 let doNumerator=0;for(const [key,count] of counts){const [x,y]=key.split('\u0000');if(x!==y)doNumerator+=count}
 const observedDisagreement=doNumerator/pairs;let expectedNumerator=0;for(const x of labels)for(const y of labels)if(x!==y)expectedNumerator+=(marginal.get(x)??0)*(marginal.get(y)??0);
 const expectedDisagreement=expectedNumerator/(total*(total-1));return expectedDisagreement===0?{value:null,reason:'Expected disagreement is 0; alpha is undefined.',n:pairs}:{value:1-observedDisagreement/expectedDisagreement,n:pairs};
}
