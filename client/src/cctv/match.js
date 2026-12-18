import {route} from '../utils/distanceUtils.js';
import {distanceMeters} from '../utils/mapUtils.js';

export const road=[[28.5496,77.3274],[28.545,77.336],[28.54,77.345],...route];
const lengths=road.map((p,i)=>i?distanceMeters(road[i-1],p):0);
const offsets=lengths.map((_,i)=>lengths.slice(0,i+1).reduce((a,b)=>a+b,0));
export const end=offsets.at(-1);
export const crossing=offsets[7];
export function simulationPosition(d,now){
  const elapsed=d.start?Math.max(0,now-d.start):0;
  return Math.min(end,Math.max(0,crossing-2500)+d.offset+elapsed*d.speed/3600);
}
const configured=(import.meta.env?.VITE_CCTV_ZONES_M||'').split(',').map(Number);
export const zones=configured.length===5&&configured.every((x,i)=>Number.isFinite(x)&&x>0&&x<=10000&&(!i||x<configured[i-1]))
  ?configured:[3000,2000,1000,500,200];
export function locate(m){
  const i=offsets.findIndex((d,j)=>j>0&&d>=m);
  if(i<0)return road.at(-1);
  return road[i].map((v,k)=>v+(road[i-1][k]-v)*(offsets[i]-m)/lengths[i]);
}
export function project([lat,lng]){
  let best={gap:Infinity};
  for(let i=1;i<road.length;i++){
    const [a,b]=road[i-1];
    const dx=(road[i][1]-b)*Math.cos(lat*Math.PI/180),dy=road[i][0]-a;
    const t=Math.max(0,Math.min(1,((lng-b)*Math.cos(lat*Math.PI/180)*dx+(lat-a)*dy)/(dx*dx+dy*dy)));
    const point=[a+t*dy,b+t*(road[i][1]-b)];
    const gap=distanceMeters([lat,lng],point);
    if(gap<best.gap)best={gap,offset:offsets[i-1]+t*lengths[i],bearing:Math.atan2(dx,dy)*180/Math.PI};
  }
  return best;
}
export function validFix(f,now){
  return !!f&&Number.isFinite(f.latitude)&&Number.isFinite(f.longitude)&&Math.abs(f.latitude)<=90&&Math.abs(f.longitude)<=180&&
    Number.isFinite(f.accuracy)&&f.accuracy>=0&&f.accuracy<=100&&now-f.timestamp>=0&&now-f.timestamp<15000;
}
export function match(h,fix,now,previous){
  if(!validFix(fix,now)||!['pending','verified'].includes(h.status)||!(h.expiresAt>now))return null;
  const from=[fix.latitude,fix.longitude], path=project(from), target=project(h.position);
  const known=h.segment==='NX-98' && target.gap<120;
  const accuracy=fix.accuracy;
  if(known&&path.gap>70+accuracy&&accuracy<=30)return null;
  const reliable=Number.isFinite(fix.heading)&&fix.heading>=0&&fix.heading<360&&fix.speed>=2&&accuracy<=35;
  const dot=Math.cos((fix.heading-path.bearing)*Math.PI/180);
  const movement=previous?path.offset-previous.offset:0;
  const sign=reliable&&Math.abs(dot)>.65?Math.sign(dot):Math.abs(movement)>Math.max(10,accuracy*2)?Math.sign(movement):0;
  const expected=h.direction==='forward'?1:h.direction==='reverse'?-1:0;
  const onRoute=known && path.gap<=55 && accuracy<=35;
  let distance=distanceMeters(from,h.position),approach=false;
  if(onRoute){
    if(expected&&sign&&expected!==sign)return null;
    if(sign||expected){
      distance=(target.offset-path.offset)*(sign||expected);
      if(distance<=0)return null;
    }
    approach=!!sign;
  }else if(previous&&distance>previous.direct+Math.max(10,accuracy*2))return null;
  if(distance>zones[0])return null;
  const zone=approach?zones.filter(v=>distance<=v).length-1:0;
  return {...h,distance,zone,approach,eta:approach&&fix.speed>1?Math.round(distance/fix.speed):null,
    confidence:onRoute&&sign&&expected?'Corridor match':'Reduced confidence · route or heading uncertain'};
}
export const levels=['Monitoring','Preliminary alert','Advisory','Near hazard','Critical proximity'];
export const speechKey=h=>[h.id,h.status,h.zone].join(':');
export function phrase(h,lang){
  const confirmed=h.status==='verified';
  if(lang==='hi-IN'){
    const species={cow:'गाय',dog:'कुत्ता',horse:'घोड़ा',sheep:'भेड़'}[h.animalType]||'जानवर';
    return (confirmed?'पुष्ट सूचना। ':'संभावित खतरा। ')+species+' आगे लगभग '+Math.round(h.distance)+' मीटर दूर। सावधान रहें।';
  }
  const animal=h.animalType==='cow'?'cattle':h.animalType;
  return (confirmed?'Verified hazard. ':'Possible ')+animal+' detected '+
    (h.zone===4?'nearby. Stay alert.':'approximately '+Math.round(h.distance)+' metres ahead.');
}
