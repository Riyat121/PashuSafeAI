import {PieChart,Pie,Cell,ResponsiveContainer,Tooltip,Legend} from 'recharts';
const colors=['#4f46e5','#344e79','#e89525','#8566c5','#64748b','#0284c7','#9333ea'];
export default function SpeciesDistribution({data}){
  return <section className="sheet min-w-0"><h2>Species distribution</h2>
    <ResponsiveContainer width="100%" height={200}><PieChart>
      <Pie data={data} dataKey="count" nameKey="name" innerRadius="55%" outerRadius="78%" isAnimationActive={false}>
        {data.map((r,i)=><Cell key={r.name} fill={colors[i]}/>)}
      </Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer></section>;
}
