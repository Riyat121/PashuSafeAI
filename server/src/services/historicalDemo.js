const DAY=86400000;
export const midnight=now=>Math.floor((now+19800000)/DAY)*DAY-19800000;
export const sites=[
  ['Sector 150 crossing',77.474,28.458,'cow',[29,26,24,23,21,18,16,14,12,10,8,7,6,5,4,3,2,1],['fence','village','farmland']],
  ['Knowledge Park turn',77.496,28.438,'dog',[29,25,21,20,19,18,17,16,12,6],['market','waste']],
  ['Sector 142 verge',77.416,28.502,'goat',[28,24,20,17,14,10,7,5,3,1],['grazing','water']],
  ['Sector 125 link',77.334,28.548,'horse',[27,21,12,8,4],['farm']]
];
export function scenario(now){
  return sites.flatMap(([roadName,x,y,animalType,ages],j)=>ages.map((age,i)=>{
    const reportedAt=new Date(midnight(now)-age*DAY+((j%2?18:6)+(i%4===1?1:0))*3600000+i*60000);
    const open=j===0&&age<=4;
    return {_id:'fiction-'+j+'-'+age,roadName,roadId:'demo-'+j,roadDirection:'southbound',animalType,
      location:{type:'Point',coordinates:[x+(i%4)*0.0002,y+(i%3)*0.0002]},reportedAt,
      status:open?'verified':'resolved',isRecurring:i>0&&!open,reportCount:1+i%3,
      expiresAt:new Date(+reportedAt+600000),resolvedAt:open?null:new Date(+reportedAt+(20+i*3)*60000)};
  }));
}
