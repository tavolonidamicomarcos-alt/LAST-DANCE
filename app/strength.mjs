export const groups={
 Pecho:['Press de banca','Press inclinado con mancuernas','Aperturas','Flexiones','Fondos en paralelas'],
 Espalda:['Dominadas','Remo con mancuerna','Jalón al pecho','Remo con barra','Remo con banda'],
 Hombros:['Press militar','Elevaciones laterales','Pájaros con mancuernas','Elevaciones frontales'],
 Bíceps:['Curl con mancuernas','Curl martillo','Curl con barra','Curl concentrado'],
 Tríceps:['Extensión en polea','Press francés','Extensión sobre la cabeza','Fondos en banco'],
 Piernas:['Sentadilla','Prensa','Zancadas','Peso muerto rumano','Extensión de cuádriceps','Curl femoral','Elevación de gemelos'],
 Glúteos:['Empuje de cadera','Puente de glúteos','Sentadilla búlgara','Patada de glúteo','Abducción de cadera'],
 Abdomen:['Encogimientos','Elevación de piernas','Rueda abdominal','Giros rusos']
}
export const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:2})
export const stamp=(month,offset=0)=>new Date(+month.slice(0,4),+month.slice(5,7)-1+offset,1).toLocaleDateString('sv-SE').slice(0,7)
export const volume=r=>r.sets.reduce((s,x)=>s+x.kg*x.reps,0)
export const best=sets=>Math.max(0,...sets.map(x=>x.kg))
export const topReps=sets=>Math.max(0,...sets.map(x=>x.reps))
export function monthly(rows,m){
 const sets=month=>rows.filter(r=>r.date.startsWith(month)).flatMap(r=>r.sets)
 const a=sets(m),b=sets(stamp(m,-1))
 if(!a.length||!b.length)return {text:!a.length?'Sin series este mes':'Falta el mes anterior'}
 let before,after,unit
 if(!best(a)&&!best(b)){
  before=topReps(b);after=topReps(a);unit='reps sin carga'
 }else{
  const match=[...new Set(b.filter(x=>x.kg>0).map(x=>x.reps))].map(reps=>({reps,old:best(b.filter(x=>x.reps===reps)),now:best(a.filter(x=>x.reps===reps))})).filter(x=>x.now>0).sort((x,y)=>y.old-x.old||y.reps-x.reps)[0]
  if(!match)return {text:'Sin series comparables'}
  before=match.old;after=match.now;unit='kg × '+match.reps+' reps'
 }
 const change=Math.round((after/before-1)*1000)/10
 return {pct:(change>0?'+':'')+fmt(change)+' %',text:fmt(before)+' → '+fmt(after)+' '+unit}
}
export function advice(rows){
 const [r,prev]=rows
 if(!r)return ['Empieza con una carga cómoda','Registra las series efectivas y deja fuera el calentamiento.']
 const {sets,feel,low,high}=r,kg=sets[0].kg
 if(feel==='Dolor')return ['Pausa el ejercicio','Evita repetirlo con dolor. Si persiste, consulta a un profesional.']
 if(feel==='Técnica inestable'||sets.some(x=>x.reps<low))return ['No subas la carga','Reduce la dificultad si lo necesitas para completar las repeticiones con control.']
 if(sets.some(x=>x.kg!==kg))return ['Mantén las cargas','Para sugerir una subida necesito series de trabajo con el mismo peso.']
 if(!kg)return ['Progresa con control',sets.every(x=>x.reps>=high)?'Valora una variante un poco más difícil, sin añadir peso automáticamente.':'Intenta sumar una repetición sin perder técnica.']
 const ready=s=>s.feel==='Con margen'&&s.sets.length>=2&&s.sets.every(x=>x.kg===kg&&x.reps>=high)
 if(ready(r)&&prev&&prev.date!==r.date&&prev.low===low&&prev.high===high&&prev.sets.length===sets.length&&ready(prev)){
  const next=Math.round(kg*1.025*100)/100
  if(next>kg&&next<=1.05*kg)return ['Prueba con '+fmt(next)+' kg','Dos sesiones completas con margen. Vuelve a '+low+' repeticiones. Si tu material exige un salto superior al 5 %, mantén la carga.']
 }
 return ['Mantén '+fmt(kg)+' kg',ready(r)?'Repite el resultado otro día con las mismas series y buena técnica.':feel==='Al límite'?'Busca terminar con margen antes de subir.':'Completa al menos dos series de '+high+' repeticiones con margen en dos días seguidos de este ejercicio.']
}
