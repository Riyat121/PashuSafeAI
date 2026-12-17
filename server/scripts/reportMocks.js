import mongoose from 'mongoose';
import Incident from '../src/models/incident.model.js';
import { repository } from '../src/services/dedup.service.js';
// HTTP unit suites stub persistence. Real transaction coverage is in verify-module10.
repository.prepare = repository.lock = async()=>{};
repository.record = async(data,session)=>({row:await new Incident(data).save({session}),event:'created'});
mongoose.startSession = async()=>({withTransaction:fn=>fn(),endSession:async()=>{}});
