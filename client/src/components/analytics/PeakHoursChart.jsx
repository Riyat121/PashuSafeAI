import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts';
export default function PeakHoursChart({data,title='Sightings by hour · IST'}){
  return <section className="sheet min-w-0"><h2>{title}</h2>
    <ResponsiveContainer width="100%" height={200}><BarChart data={data}>
      <XAxis dataKey="name" fontSize={12}/><YAxis width={28} allowDecimals={false} fontSize={12}/><Tooltip/>
      <Bar dataKey="count" name="Incidents" maxBarSize={60} fill="#344e79" radius={[4,4,0,0]} isAnimationActive={false}/>
    </BarChart></ResponsiveContainer></section>;
}
