import axios from 'axios';
import api from './api.js';

// Credentials are needed only for authority operations.
const portal = axios.create({baseURL:api.defaults.baseURL, timeout:15000, withCredentials:true});
const headers = token => ({headers:{'X-CSRF-Token':token}});
export const authApi = {
  livestock:async(mode,path='',params={},body,token,signal)=>{
    const url='/livestock'+path;
    const options={params:{...params,mode},signal};
    const r=body?await portal.post(url,{...body,mode},{...options,...headers(token)}):await portal.get(url,options);
    if(r.data.demo!==(mode==='demo')) throw Error('Dataset mismatch');
    return r.data.data;
  },
  analytics:async(params,signal,id='',body,token)=>{
    const url='/analytics/'+(id?'hotspots/'+id:'dashboard');
    const response=body?await portal.post(url,{...body,mode:params.mode},{params,signal,...headers(token)}):
      await portal.get(url,{params,signal});
    return response.data.data;
  },
  login: async credentials => (await portal.post('/auth/login',credentials)).data.data,
  me: async () => (await portal.get('/auth/me')).data.data,
  logout: token => portal.post('/auth/logout',{},headers(token)),
  list: async (params,signal) => (await portal.get('/incidents/review',{params,signal})).data.data,
  image: async (incident,id,signal) => (await portal.get('/incidents/'+incident+'/evidence/'+id,{signal,responseType:'blob'})).data,
  detail: async (id,signal) => (await portal.get('/incidents/'+id+'/history',{signal})).data.data,
  change: (id,body,token) => portal.patch('/incidents/'+id+(body.assignedTeam ? '/assignment' : '/status'),body,headers(token)),
};
export const authChannel = typeof window !== 'undefined' && window.BroadcastChannel
  ? new BroadcastChannel('pashusafe-account') : null;
