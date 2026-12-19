import { randomBytes } from 'node:crypto';
import { active, interrupt, log, monitor, polygon, rules } from './cctv.js';
import ApiError from '../utils/ApiError.js';

const rooms=new Map();
const idle=30*60*1000;
let channel;
export const demoCamera = {
  id:'NX-14', name:'Sector 98 · Southbound',road:'Noida–Greater Noida Expressway',
  position:[28.5285,77.365],segment:'NX-98',direction:'forward',section:'Sector 98 crossing',
  source:'recording',roi:[[.31,.32],[.69,.32],[.97,.97],[.03,.97]]
};
export function room(code) {
  const r=rooms.get(code);
  if(!r) throw new ApiError(404,'Scenario expired. Create a new room.');
  return r;
}
export function createRoom(){
  if(rooms.size>=32) throw new ApiError(503,'All demonstration rooms are busy.');
  const code=randomBytes(6).toString('hex').toUpperCase();
  const r={code,camera:{...demoCamera},state:monitor(),drive:{speed:90,offset:0},updated:Date.now(),version:0};
  rooms.set(code,r);
  log(r.state,'Simulation created · no database writes');
  return snapshot(r);
}
export function snapshot(r){
  const {camera,state,code,drive,version}=r;
  return {camera,state,code,drive,version,resetId:r.resetId||0,now:Date.now(),rules};
}
export function broadcast(r){
  r.version++;
  r.updated=Date.now();
  channel?.to('cctv:'+r.code).emit('cctv:state',snapshot(r));
}
export function invalidate(){channel?.to('operations').emit('cctv:changed');}
export function command(r,{type,id,speed,roi}){
  const {state:s,drive:d}=r;
  const h=s.hazards.find(x=>x.id===id);
  const now=Date.now();
  if(type==='roi'){
    r.camera.roi=polygon(roi);
    interrupt(s,'Region saved');
    r.epoch=(r.epoch||0)+1;
  } else if(type==='drive'){
    if(![60,90,120,180,240].includes(speed)) throw new ApiError(400,'Choose a demo speed.');
    Object.assign(d,{start:now,session:now,paused:false,speed,offset:0});
    log(s,'Simulated journey started · '+speed+' km/h');
  } else if(type==='pause' && d.start){
    d.offset+=Math.max(0,now-d.start)*d.speed/3600;
    d.start=null;
    d.paused=true;
    log(s,'Journey paused');
  } else if(type==='resume' && d.paused){
    d.start=now;
    d.paused=false;
    log(s,'Journey resumed');
  } else if(type==='end'){
    Object.assign(d,{start:null,paused:false,offset:0});
    log(s,'Simulated journey ended');
  } else if(type==='stop'){
    interrupt(s,'Feed unavailable');
    r.epoch=(r.epoch||0)+1;
  } else if(type==='reset'){
    r.resetId=(r.resetId||0)+1; r.state=monitor();r.drive={speed:90,offset:0};r.epoch=(r.epoch||0)+1;
    log(r.state,'Simulation reset');
  } else if(h && active(h)){
    if(type==='verify' && h.status==='pending'){
      h.status='verified';h.expiresAt=now+600000;
    } else if(type==='reject' && h.status==='pending') h.status='rejected';
    else if(type==='assign' && h.status==='verified') h.assigned=true;
    else if(type==='resolve' && h.status==='verified') h.status='resolved';
    else throw new ApiError(409,'Review the current hazard state.');
    log(s,h.animalType+' · '+(type==='assign'?'Under response · demo patrol':h.status));
  } else throw new ApiError(409,'Review the current scenario.');
  broadcast(r);
  return snapshot(r);
}
export function registerCctv(io){
  channel=io;
  io.on('connection',socket=>{
    socket.on('cctv:watch',(code,ack)=>{
      if(typeof ack!=='function'||!rooms.has(code)) return;
      if(socket.data.cctv) socket.leave('cctv:'+socket.data.cctv);
      socket.data.cctv=code;
      socket.join('cctv:'+code);
      ack(snapshot(rooms.get(code)));
    });
    // Presentation acknowledgement only. It never changes incident status.
    socket.on('cctv:banner',(id,session)=>{
      const r=rooms.get(socket.data.cctv);
      if(!r?.drive.start||session!==r.drive.session)return;
      const h=r.state.hazards.find(item=>item.id===id);
      if(!h||h.bannerSession===session||!active(h))return;
      if(h.status==='pending'?(h.unseen||h.until<=Date.now()):h.expiresAt<=Date.now())return;
      h.bannerSession=session;
      broadcast(r);
    });
    socket.on('cctv:leave',()=>{
      socket.leave('cctv:'+socket.data.cctv);
      delete socket.data.cctv;
    });
  });
  const timer=setInterval(()=>{
    for(const [code,r] of rooms){
      const s=r.state;
      if(Date.now()-r.updated>idle){rooms.delete(code);continue;}
      if(['Monitoring','Animal suspected'].includes(s.health) && Date.now()-s.lastFrame>rules.freshness){
        interrupt(s);broadcast(r);
      }
    }
  },2000).unref();
  return ()=>{clearInterval(timer);if(channel===io)channel=null;};
}
