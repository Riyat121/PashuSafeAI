import { randomUUID } from 'node:crypto';
import ApiError from '../utils/ApiError.js';

function setting(name, fallback, min, max) {
  const value = Number(process.env['CCTV_'+name]);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}
export const rules = {
  confidence:setting('CONFIDENCE_PERCENT',65,50,100)/100,
  stable:setting('STABLE_FRAMES',2,2,8),
  absent:setting('ABSENT_FRAMES',4,2,20),
  ttl:setting('PROVISIONAL_SECONDS',120,15,600)*1000,
  freshness:12000,
};

export function polygon(points) {
  const valid = Array.isArray(points) && points.length>=3 && points.length<=24 &&
    points.every(p=>Array.isArray(p) && p.length===2 && p.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
  if (!valid) throw new ApiError(400,'Choose 3–24 points on the road.');
  const area = points.reduce((sum,[x,y],i)=>{
    const [a,b]=points[(i+1)%points.length];
    return sum+x*b-y*a;
  },0);
  if (Math.abs(area)<0.01) throw new ApiError(400,'Draw a larger road area.');
  return points;
}

export function classify([x,y],points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[j], [c,d]=points[i], dx=c-a,dy=d-b;
    const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(x-a-t*dx,y-b-t*dy)<=0.02) return 'Boundary';
    if((b>y)!==(d>y) && x<a+(y-b)*dx/dy) inside=!inside;
  }
  return inside?'Inside':'Outside';
}

export function monitor() {
  return {health:'Idle', hazards:[],history:[],tracks:{},boxes:[],frames:0};
}
export function log(s,text,at=Date.now()){
  s.history=[{at,text},...s.history].slice(0,36);
}
export function interrupt(s,reason='Feed unavailable'){
  if(s.health!==reason) log(s,reason);
  s.health=reason;
  s.tracks={};
  for(const h of s.hazards) h.misses=0;
}
export function active(h){
  return ['pending','verified'].includes(h.status);
}
export function visible(h,now,allow){
  return h.status==='verified'? h.expiresAt>now :
    allow && h.status==='pending' && !h.unseen && h.until>now;
}
export function observe(s, camera, result, now=Date.now(), config=rules){
  if(s.lastFrame && (now<=s.lastFrame || now-s.lastFrame>config.freshness)) interrupt(s);
  s.lastFrame=now;
  s.health='Monitoring';
  s.frames++;
  const {imageWidth:w,imageHeight:h,detections}=result;
  s.boxes=detections.slice(0,60).map(d=>{
    const [x,y,r,b]=d.boundingBox;
    const point=[(x+r)/(2*w),b/h];
    const zone=classify(point,camera.roi);
    return {animalType:d.animalType,confidence:d.confidence,point,zone,
      box:[x/w,y/h,(r-x)/w,(b-y)/h],qualifies:zone==='Inside' && d.confidence>=config.confidence};
  });
  if(s.boxes.length) s.lastDetection=now;
  const next={},created=[];
  for(const species of new Set(s.boxes.filter(b=>b.qualifies).map(b=>b.animalType))){
    const group=s.boxes.filter(b=>b.qualifies && b.animalType===species);
    const old=s.tracks[species]||[];
    const matches=group.map(({point})=>{
      const previous=old.find(t=>Math.hypot(point[0]-t.point[0],point[1]-t.point[1])<=0.12);
      return {point,n:(previous?.n||0)+1,first:previous?.first||now};
    });
    next[species]=matches;
    const stable=matches.find(t=>t.n>=config.stable);
    let hazard=s.hazards.find(h=>h.animalType===species);
    if(!stable && (!hazard || hazard.unseen || !active(hazard))){
      s.health='Animal suspected';
      continue;
    }
    if(hazard && !active(hazard) && !hazard.rearmed) continue;
    const confidence=Math.max(...group.map(b=>b.confidence));
    if(!hazard || !active(hazard)){
      hazard={id:randomUUID(),cameraId:camera.id,segment:camera.segment,direction:camera.direction,
        position:camera.position,road:camera.road,section:camera.section,animalType:species,
        first:stable.first,created:now,status:'pending',reports:1,observations:stable.n-1};
      s.hazards=[hazard,...s.hazards.filter(h=>h.animalType!==species)];
      created.push(hazard);
      log(s,'Provisional hazard · '+species,now);
    }
    if(hazard.unseen) log(s,'Observed again · '+species,now);
    Object.assign(hazard,{last:now,confidence,count:group.length,until:now+config.ttl,
      observations:hazard.observations+1,unseen:false,rearmed:false,misses:0});
  }
  s.tracks=next;
  for(const h of s.hazards){
    if(next[h.animalType]) {h.misses=0;continue;}
    if(++h.misses>=config.absent && !h.unseen){
      h.unseen=true;
      h.rearmed=true;
      log(s,'No longer observed · '+h.animalType+' · confirm on site',now);
    }
  }
  return created;
}
