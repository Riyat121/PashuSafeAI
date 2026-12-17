import {mkdir,readFile,writeFile,unlink,readdir,stat} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {Report,setting} from './dedup.service.js';
import {publishIncident} from './incidentEvents.js';
import ApiError from '../utils/ApiError.js';

const directory = () => join(process.env.NODE_ENV==='test'?tmpdir():homedir(),'.pashusafe-evidence',Report.db.name);
const filename = id => join(directory(),id+'.jpg');
const approved = () => (process.env.EVIDENCE_ALLOWED_SHA256 || '').toLowerCase().split(',').map(x=>x.trim());
export function policy() {
  const hours=setting('EVIDENCE_HOURS',24);
  return {enabled:process.env.NODE_ENV !== 'production' && process.env.EVIDENCE_ENABLED==='true' && hours<=168 &&
    approved().some(x=>/^[a-f0-9]{64}$/.test(x)),hours};
}

export async function retain(consent,image,file,detection,reports) {
  if (consent!=='yes' || !approved().includes(image) || !policy().enabled) return;
  for (const {reportId,row} of reports) {
    const best = detection.detections.filter(d=>d.animalType===row.animalType)
      .sort((a,b)=>b.confidence-a.confidence)[0];
    const [left,top,right,bottom]=best.boundingBox;
    const width=right-left,height=bottom-top;
    const input=sharp(file.buffer,{limitInputPixels:25000000});
    const meta=await input.metadata();
    if (!['jpeg','png','webp'].includes(meta.format) || (meta.pages||1)!==1 ||
        (meta.orientation||1)!==1 || meta.width!==detection.imageWidth || meta.height!==detection.imageHeight ||
        width<2 || height<2 || width*height>=meta.width*meta.height*0.9) continue;
    const bytes=await input.extract({left,top,width,height}).resize(480,480,{fit:'inside',withoutEnlargement:true})
      .jpeg({quality:78}).toBuffer();
    const id=randomUUID();
    const expiresAt=new Date(Date.now()+policy().hours*3600000);
    await mkdir(directory(),{recursive:true,mode:0o700});
    await writeFile(filename(id),bytes,{mode:0o600,flag:'wx'});
    try {
      const result=await Report.updateOne({_id:reportId,'evidence.id':{$exists:false}},
        {$set:{evidence:{id,expiresAt}}});
      if (!result.modifiedCount) await unlink(filename(id));
      else publishIncident('updated',row);
    } catch(e) { await unlink(filename(id)).catch(()=>{}); throw e; }
  }
}
export async function readEvidence(incidentId,id) {
  const missing=new ApiError(404,'Evidence unavailable.');
  if (!policy().enabled || !/^[a-f0-9]{24}$/i.test(incidentId) || !/^[a-f0-9-]{36}$/.test(id)) throw missing;
  const row=await Report.findOne({incidentId,'evidence.id':id,'evidence.expiresAt':{$gt:new Date()}}).lean();
  if (!row) throw missing;
  const bytes=await readFile(filename(id)).catch(()=>null);
  if (!bytes || row.evidence.expiresAt<=Date.now()) throw missing;
  return bytes;
}
export async function cleanupEvidence() {
  for await (const r of Report.find({'evidence.expiresAt':{$lte:new Date()}}).lean()) {
    if (!/^[a-f0-9-]{36}$/.test(r.evidence.id)) continue;
    await unlink(filename(r.evidence.id)).catch(e=>{if(e.code!=='ENOENT') throw e;});
    await Report.updateOne({_id:r._id,'evidence.id':r.evidence.id},{$unset:{evidence:1}});
  }
  // Recover files left between writing a crop and attaching it to a report.
  const files=await readdir(directory()).catch(e=>{if(e.code!=='ENOENT') throw e; return [];});
  for (const name of files) {
    if (!/^[a-f0-9-]{36}\.jpg$/.test(name)) continue;
    const path=join(directory(),name);
    if ((await stat(path)).mtimeMs<Date.now()-600000 && !await Report.exists({'evidence.id':name.slice(0,-4)}))
      await unlink(path);
  }
}
