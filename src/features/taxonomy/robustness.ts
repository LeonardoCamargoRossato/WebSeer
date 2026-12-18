/** Checkpoint E statistical primitives. No corpus content leaves the browser. */
export type Partition=Record<string,string>;
export interface PartitionComparison {ari:number|null;ami:number|null;vi:number|null;commonNodes:string[];leftCoverage:number;rightCoverage:number;warnings:string[]}
export interface ContingencyResult {rows:string[];columns:string[];table:number[][];expected:number[][];residuals:(number|null)[][];chiSquare:number|null;degreesOfFreedom:number;cramersV:number|null;n:number;warnings:string[]}

const log2=(value:number)=>Math.log(value)/Math.log(2);
const choose2=(n:number)=>n*(n-1)/2;
const logFactorial=(n:number)=>{let value=0;for(let i=2;i<=n;i++)value+=Math.log(i);return value};
const labels=(partition:Partition,nodes:string[])=>nodes.map(node=>partition[node]);
function counts(values:string[]){const out=new Map<string,number>();for(const value of values)out.set(value,(out.get(value)??0)+1);return out}

export function comparePartitions(left:Partition,right:Partition):PartitionComparison{
 const leftNodes=Object.keys(left),rightSet=new Set(Object.keys(right)),commonNodes=leftNodes.filter(node=>rightSet.has(node)).sort();
 const warnings:string[]=[];if(commonNodes.length!==leftNodes.length||commonNodes.length!==Object.keys(right).length)warnings.push('Compared on the common node set; universes differ.');
 if(commonNodes.length<2)return{ari:null,ami:null,vi:null,commonNodes,leftCoverage:leftNodes.length?commonNodes.length/leftNodes.length:0,rightCoverage:Object.keys(right).length?commonNodes.length/Object.keys(right).length:0,warnings:[...warnings,'At least two common nodes are required.']};
 const a=labels(left,commonNodes),b=labels(right,commonNodes),ac=counts(a),bc=counts(b),cells=new Map<string,number>();for(let i=0;i<a.length;i++){const key=`${a[i]}\u0000${b[i]}`;cells.set(key,(cells.get(key)??0)+1)}
 const totalPairs=choose2(a.length),sumCells=[...cells.values()].reduce((sum,n)=>sum+choose2(n),0),sumA=[...ac.values()].reduce((sum,n)=>sum+choose2(n),0),sumB=[...bc.values()].reduce((sum,n)=>sum+choose2(n),0),expected=totalPairs?sumA*sumB/totalPairs:0,denom=(sumA+sumB)/2-expected;
 const ari=denom===0?(a.every((value,index)=>value===a[0])&&b.every(value=>value===b[0])?1:null):(sumCells-expected)/denom;
 const n=a.length;let mi=0;for(const [key,count] of cells){const [la,lb]=key.split('\u0000');mi+=(count/n)*log2((count*n)/((ac.get(la)??0)*(bc.get(lb)??0)))}
 const entropy=(map:Map<string,number>)=>[...map.values()].reduce((sum,count)=>{const p=count/n;return sum-p*log2(p)},0),ha=entropy(ac),hb=entropy(bc),vi=Math.max(0,ha+hb-2*mi);
 let expectedMi=0;for(const ai of ac.values())for(const bj of bc.values()){const low=Math.max(1,ai+bj-n),high=Math.min(ai,bj);for(let nij=low;nij<=high;nij++){const logProbability=logFactorial(ai)+logFactorial(bj)+logFactorial(n-ai)+logFactorial(n-bj)-logFactorial(n)-logFactorial(nij)-logFactorial(ai-nij)-logFactorial(bj-nij)-logFactorial(n-ai-bj+nij);const probability=Math.exp(logProbability);expectedMi+=probability*(nij/n)*log2((nij*n)/(ai*bj))}}
 const amiDenominator=(ha+hb)/2-expectedMi,ami=amiDenominator===0?(vi===0?1:null):(mi-expectedMi)/amiDenominator;
 return{ari:Number.isFinite(ari as number)?ari:null,ami:Number.isFinite(ami as number)?ami:null,vi:Number.isFinite(vi)?vi:null,commonNodes,leftCoverage:commonNodes.length/leftNodes.length,rightCoverage:commonNodes.length/Object.keys(right).length,warnings};
}

export function contingency(pairs:Array<{row:string|null|undefined;column:string|null|undefined}>):ContingencyResult{
 const valid=pairs.filter(pair=>pair.row&&pair.column) as Array<{row:string;column:string}>,rows=[...new Set(valid.map(pair=>pair.row))].sort(),columns=[...new Set(valid.map(pair=>pair.column))].sort(),table=rows.map(()=>columns.map(()=>0));
 for(const pair of valid)table[rows.indexOf(pair.row)][columns.indexOf(pair.column)]++;
 const n=valid.length,rowTotals=table.map(row=>row.reduce((a,b)=>a+b,0)),columnTotals=columns.map((_,j)=>table.reduce((sum,row)=>sum+row[j],0)),expected=table.map((row,i)=>row.map((_,j)=>n?rowTotals[i]*columnTotals[j]/n:0));
 let chi=0;for(let i=0;i<rows.length;i++)for(let j=0;j<columns.length;j++)if(expected[i][j]>0)chi+=(table[i][j]-expected[i][j])**2/expected[i][j];
 const df=Math.max(0,(rows.length-1)*(columns.length-1)),dimension=Math.min(rows.length-1,columns.length-1),warnings:string[]=[];if(pairs.length!==n)warnings.push(`${pairs.length-n} observation(s) with missing values excluded.`);const sparse=expected.flat().filter(value=>value<5).length;if(sparse)warnings.push(`${sparse} expected cell(s) below 5; prefer permutation inference.`);if(rows.length<2||columns.length<2)warnings.push('At least two observed categories per variable are required.');
 const calculable=n>0&&df>0;const residuals=table.map((row,i)=>row.map((value,j)=>{const e=expected[i][j];if(!e)return null;const denominator=Math.sqrt(e*(1-rowTotals[i]/n)*(1-columnTotals[j]/n));return denominator?(value-e)/denominator:null}));
 return{rows,columns,table,expected,residuals,chiSquare:calculable?chi:null,degreesOfFreedom:df,cramersV:calculable&&dimension>0?Math.sqrt(chi/(n*dimension)):null,n,warnings};
}

export function benjaminiHochberg(values:Array<number|null>):Array<number|null>{
 const valid=values.map((value,index)=>({value,index})).filter((item):item is {value:number;index:number}=>item.value!==null&&Number.isFinite(item.value)).sort((a,b)=>a.value-b.value),out:Array<number|null>=values.map(()=>null);let previous=1;for(let rank=valid.length;rank>=1;rank--){const item=valid[rank-1],adjusted=Math.min(previous,item.value*valid.length/rank,1);out[item.index]=adjusted;previous=adjusted}return out;
}

export function seededRandom(seed:number){let state=seed>>>0;return()=>{state=(state+0x6D2B79F5)|0;let value=Math.imul(state^(state>>>15),1|state);value^=value+Math.imul(value^(value>>>7),61|value);return((value^(value>>>14))>>>0)/4294967296}}
export function bootstrapGroups<T>(items:T[],group:(item:T)=>string,seed:number):T[]{const groups=new Map<string,T[]>();for(const item of items){const key=group(item);groups.set(key,[...(groups.get(key)??[]),item])}const keys=[...groups.keys()],random=seededRandom(seed),sample:T[]=[];for(let i=0;i<keys.length;i++)sample.push(...(groups.get(keys[Math.floor(random()*keys.length)])??[]));return sample}
export function permutationPValue(observed:number,values:number[]){if(!values.length)return null;return(values.filter(value=>value>=observed-1e-12).length+1)/(values.length+1)}
export function percentileInterval(values:number[],level=.95):[number,number]|null{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),alpha=(1-level)/2;return[sorted[Math.floor(alpha*(sorted.length-1))],sorted[Math.ceil((1-alpha)*(sorted.length-1))]]}
