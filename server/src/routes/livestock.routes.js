import {Router} from 'express';
import {officerOnly,csrf} from '../middleware/auth.middleware.js';
import * as service from '../services/livestock.service.js';
import ApiError from '../utils/ApiError.js';
const router=Router();
router.use(...officerOnly);
const handle=fn=>async(req,res)=>{
  const ctx=service.registry(req.query.mode,String(req.officer._id));
  if(req.method==='POST'&&(!req.body||req.body.mode!==req.query.mode)) throw new ApiError(400,'Confirm registry mode.');
  const {mode,...body}=req.body||{};
  try{
    const data=await fn(ctx,req,body);
    res.json({success:true,demo:!!ctx.demo,data});
  }catch(e){
    if(e.code===11000) throw new ApiError(409,'Registration conflicts with an existing identifier. Check the ear tag.');
    if(e.name==='VersionError') throw new ApiError(409,'Record changed. Please refresh.');
    if(e instanceof ApiError) throw e;
    throw new ApiError(500,'Registry operation unavailable.');
  }
};
router.get('/',handle((c,r)=>service.list(c,r.query)));
router.get('/lookup',handle((c,r)=>service.lookup(c,r.query)));
router.get('/incident/:id',handle((c,r)=>service.associationList(c,r.params.id)));
router.post('/owners',csrf,handle((c,r,b)=>service.registerOwner(c,b)));
router.post('/owners/:id/verify',csrf,handle((c,r)=>service.verifyOwner(c,r.params.id)));
router.post('/',csrf,handle((c,r,b)=>service.register(c,b)));
router.get('/:id',handle((c,r)=>service.profile(c,r.params.id)));
router.post('/:id/actions',csrf,handle((c,r,b)=>service.update(c,r.params.id,b)));
export default router;
