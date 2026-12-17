import {registry,hotspotLivestock} from '../services/livestock.service.js';
import {dashboard,filters} from '../services/analytics.service.js';
import {investigate} from '../services/investigation.service.js';
import ApiError from '../utils/ApiError.js';

export async function analytics(req,res){
  const f=filters(req.query);
  const result=await dashboard(f);
  if(req.params.id){
    const site=result.hotspots.find(h=>h.id===req.params.id);
    if(!site) throw new ApiError(409,'Hotspot changed. Refresh the dashboard.');
    if(req.method==='POST'&&(!req.body?.action||req.body.mode!==(f.demo?'demo':'real')))
      throw new ApiError(400,'Check the dataset and action.');
    const actor=String(req.officer._id);
    const detail=await investigate(site,f,actor,req.method==='POST'?req.body:null);
    detail.livestock=await hotspotLivestock(registry(f.demo?'demo':'real',actor),site.ids).catch(()=>null);
    return res.json({success:true,data:detail});
  }
  const key=req.path.slice(1);
  res.json({success:true,demo:f.demo,data:key==='dashboard'?result:result[key]});
}
