import {LineChart,Line,XAxis,YAxis,CartesianGrid,Tooltip,ResponsiveContainer} from 'recharts';
export default function IncidentTrendChart({data}){
  return <section className="sheet min-w-0"><h2>Confirmed by day</h2>
    <ResponsiveContainer width="100%" height={200}><LineChart data={data}>
      <CartesianGrid vertical={false} stroke="#d7deee"/><XAxis dataKey="name" tickFormatter={s=>s.slice(5)} fontSize={12} minTickGap={18}/>
      <YAxis allowDecimals={false} width={28} fontSize={12}/><Tooltip/>
      <Line dataKey="count" name="Incidents" stroke="#4f46e5" strokeWidth={3} dot={data.length<12} isAnimationActive={false}/>
    </LineChart></ResponsiveContainer></section>;
}
