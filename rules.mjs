import {CONFIG as C} from './config.mjs';
export const ANCHOR=Date.UTC(2026,11,11,21,5);
export const periodOf=(now=Date.now())=>Math.floor((now-ANCHOR)/(C.hours*3600000));
export const periodEnd=p=>ANCHOR+(p+1)*C.hours*3600000;
export const compare=(a,b)=>(b.distance??b.cleared*1000)-(a.distance??a.cleared*1000)||b.cleared-a.cleared||b.score-a.score||b.kills-a.kills;
export function rankRows(rows){const sorted=[...rows].sort((a,b)=>compare(a,b)||a.user_id.localeCompare(b.user_id)),out=[];for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&!compare(sorted[i],sorted[j]))j++;const pot=Array.from({length:j-i},(_,n)=>C.prizes[i+n]||0).reduce((a,b)=>a+b,0),base=Math.floor(pot/(j-i));for(let n=i;n<j;n++)out.push({...sorted[n],rank:i+1,reward:base+(n-i<pot%(j-i)?1:0)});i=j}return out}
export function minimumRoundMs(run){if(C.id==='astroexpress')return 1000/(run.mode==='solo'?59+9*Math.log2(run.level+1):90)*1000;if(C.id==='unclasp-slime')return run.mode==='solo'?(60+(run.level-1)*10)*1000:10000;return 700;}
export const validStats=b=>['score','kills'].every(k=>Number.isSafeInteger(b[k])&&b[k]>=0&&b[k]<=10000000);
