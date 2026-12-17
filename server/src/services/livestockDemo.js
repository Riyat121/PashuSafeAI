import {scenario,midnight,sites} from './historicalDemo.js';
import {DAY} from './analytics.service.js';
import {hash} from './dedup.service.js';
const sessions=new Map();

export function demoRegistry(actor,now=Date.now()){
  const key=actor+':'+midnight(now);
  if(sessions.has(key)) return sessions.get(key);
  const incidents=scenario(now);
  const at=new Date(midnight(now)-60*DAY);
  const owners=['Mira','Arun','Kiran','Tara','Dev'].map((name,i)=>({
    _id:'fiction-owner-'+i,ownerId:'DEMO-O'+(i+1),name:name+' (fictional)',contactNumber:'DEMO-000'+i,
    village:'Demo village '+(i+1),district:'Demo district',state:'Demo state',verificationStatus:'verified',createdBy:'Simulation'
  }));
  const animals=Array.from({length:10},(_,i)=>{
    const j=[0,2,0,3,2,0,3,2,0,2][i];
    const [name,x,y,species]=sites[j];
    const owner=i<8?owners[i%5]._id:null;
    const id='PS-DEMO-'+(101+i);
    const row={animalId:id,qrRef:hash(id).slice(0,32),species,breed:'Local mix',colour:i%2?'Brown':'White and brown',
      gender:i%2?'male':'female',approximateAge:2+i%5,distinguishingFeatures:i%2?'White forehead':'Dark left ear',
      registeredLocality:'Demo pasture near '+name,localityPoint:[x+.004,y+.003],
      earTagId:owner?'TAG-'+(101+i):undefined,createdBy:'Simulation',registrationDate:at,__v:0,
      registrationStatus:owner?'registered':'unidentified',ownershipStatus:owner?'confirmed':'unknown',currentOwner:owner,
      decisions:[],ownershipHistory:[],followUps:[]};
    if(owner) row.ownershipHistory.push({owner,effectiveAt:at,actor:'Simulation',at,notes:'Fictional registration'});
    if(i===0){
      const transfer=new Date(midnight(now)-13*DAY);
      row.ownershipHistory.push({owner:owners[1]._id,effectiveAt:transfer,actor:'Simulation',at:transfer,notes:'Fictional transfer'});
      row.currentOwner=owners[1]._id;
      row.registrationStatus='transferred';
    }
    const indices=[[0,4,8,13,16],[1,3],[2],[0],[5],[6],[2],[7],[9],[8]][i];
    for(const index of indices){
      const r=incidents.filter(c=>c.roadId==='demo-'+j)[index];
      row.decisions.push({incidentId:r._id,action:'confirm',method:owner?'ear_tag':'field_inspection',
        actor:'Simulation',notes:'Fictional officer identification',at:new Date(+r.reportedAt+60000)});
    }
    if(i===1||i===2){
      row.followUps.push({incidentId:row.decisions[0].incidentId,owner,actor:'Simulation',at:new Date(now-DAY),
        status:i===1?'disputed':'animal_reclaimed',notes:'Fictional welfare follow-up'});
      if(i===1) row.ownershipStatus='disputed';
    }
    return row;
  });
  const data={animals,owners,incidents};
  if(sessions.size>=40) sessions.delete(sessions.keys().next().value);
  sessions.set(key,data);
  return data;
}
