'use client'
import {useEffect,useState,useRef} from 'react'
import {Dumbbell,Plus,ChevronLeft,ChevronRight,Copy,Trash2,X,ChartNoAxesCombined,Trophy,Lightbulb,Pencil,Check,CalendarDays,Info} from 'lucide-react'
import {groups,monthly,advice,fmt,stamp,volume,best,topReps} from './strength.mjs'
const nice=s=>new Date(s+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'})
const monthName=m=>new Date(m+'-01T12:00:00').toLocaleDateString('es-ES',{month:'long',year:'numeric'})
const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const blank=()=>({kg:'',reps:''})
const summarize=r=>r.sets.map(s=>(s.kg?fmt(s.kg)+' kg × ':'')+s.reps+(!s.kg?' reps':'')).join(' · ')
const names=(g,logs)=>[...new Set([...logs.filter(x=>x.group===g).map(x=>x.name),...groups[g]])]
export default function Gym({gym,logs,today,save,busy,error,clear}){
 const all=[...logs].sort((a,b)=>b.date.localeCompare(a.date)),now=today.slice(0,7)
 const [creating,C]=useState(false)
 const [group,G]=useState(all[0]?.group||'Pecho'),[name,N]=useState(all[0]?.name||groups.Pecho[0]),[m,M]=useState(now),[draft,D]=useState(null),[remove,R]=useState(false),[msg,S]=useState(''),dialog=useRef()
 const list=names(group,all),rows=all.filter(r=>r.group===group&&r.name===name),last=rows[0],change=monthly(rows,m),[title,reason]=advice(rows),sets=rows.flatMap(r=>r.sets),thisMonth=rows.filter(r=>r.date.startsWith(m)),record=best(sets),days=new Set(all.filter(r=>r.date.startsWith(m)).map(x=>x.date)).size
 const choose=g=>{G(g);N(names(g,all)[0])}
 const launch=(entry,custom=false)=>{
 clear();S('');R(false);C(custom)
 D(entry||{date:today,group,name:custom?'':name,low:custom?8:last?.low||8,high:custom?12:last?.high||12,feel:'Sin indicar',note:'',sets:[blank()]})
 }
 useEffect(()=>{gym.current=()=>launch();return ()=>{gym.current=null}})
 useEffect(()=>{if(draft)dialog.current?.showModal();else dialog.current?.close()},[!!draft])
 const patch=changes=>{S('');D({...draft,...changes})}
 const history=draft?all.find(r=>r.id!==draft.id&&r.group===draft.group&&norm(r.name)===norm(draft.name)&&r.date<draft.date):null
 async function submit(e){
 e.preventDefault()
 let updated=logs.filter(x=>x.id!==draft.id)
 if(remove){if(await save({gym:updated})){D(null);N(names(group,updated)[0])}return}
 const clean=draft.name.trim().replace(/\s+/g,' '),exercise=names(draft.group,all).find(n=>norm(n)===norm(clean))||clean
 if(!exercise)return S('Escribe el nombre del ejercicio.')
 if(+draft.high<+draft.low)return S('El máximo debe ser igual o superior al mínimo.')
 if(updated.some(x=>x.date===draft.date&&x.group===draft.group&&x.name===exercise))return S('Ya lo registraste ese día. Abre esa entrada en el historial para añadir series.')
 const work=draft.sets.map(x=>({kg:Number(String(x.kg).replace(',','.')),reps:+x.reps}))
 if(work.some(x=>!Number.isFinite(x.kg)||x.kg<0||x.kg>2000||!Number.isInteger(x.reps)||x.reps<1))return S('Revisa los pesos y las repeticiones.')
 const row={...draft,id:draft.id||crypto.randomUUID(),low:+draft.low,high:+draft.high,sets:work,name:exercise}
 if(await save({gym:[row,...updated]})){G(row.group);N(exercise);M(row.date.slice(0,7));D(null)}
 }
 return <div className="gym">
 <div className="line gh"><h1>Gimnasio</h1><div className="dates"><button aria-label="Mes anterior" onClick={()=>M(stamp(m,-1))}><ChevronLeft/></button>{monthName(m)}<button aria-label="Mes siguiente" disabled={m===now} onClick={()=>M(stamp(m,1))}><ChevronRight/></button></div></div>
 <div className="muscles" aria-label="Grupos musculares">{Object.keys(groups).map(g=><button key={g} aria-pressed={g===group} onClick={()=>choose(g)}>{g}</button>)}</div>
 <div className="gymgrid"><section className="library"><div className="line"><h3>{group}</h3><button aria-label="Crear ejercicio" onClick={()=>launch(null,true)}><Plus/></button></div>
 <select aria-label="Ejercicio seleccionado" value={name} onChange={e=>N(e.target.value)}>{list.map(n=><option key={n}>{n}</option>)}</select>
 <div className="exlist">{list.map(n=>{const es=all.filter(r=>r.group===group&&r.name===n),delta=monthly(es,m)
 return <button key={n} className={n===name?'on':''} onClick={()=>N(n)}><span>{n}<small>{es.length?nice(es[0].date):'Sin registros'}</small></span>{delta.pct?<b>{delta.pct}</b>:<ChevronRight size={17}/>}</button>})}</div>
 <button className="link" onClick={()=>launch(null,true)}><Plus/>Nuevo ejercicio</button></section>
 <div className="rightGym"><section><div className="line exhead"><h2>{name}</h2><button className="primary" onClick={()=>launch(last?.date===today?last:null)}><Plus/>{last?.date===today?'Editar series':'Añadir series'}</button></div>
 <div className="gstats">{[[ChartNoAxesCombined,'Mejora mensual',change.pct||'—',change.text],[Trophy,'Récord personal',record?fmt(record)+' kg':sets.length?topReps(sets)+' reps':'—',record?topReps(sets.filter(s=>s.kg===record))+' reps con ese peso':'Sin carga añadida'],[CalendarDays,'Este mes',thisMonth.reduce((v,r)=>v+r.sets.length,0)+' series',fmt(thisMonth.reduce((v,r)=>v+volume(r),0))+' kg de volumen']].map(([Icon,label,num,detail])=><div key={label}><small><Icon size={18}/>{label}</small><b>{num}</b><small>{detail}</small></div>)}</div>
 <details><summary>Cómo se calcula la mejora</summary><p>Comparamos la mejor carga de {monthName(m)} con la de {monthName(stamp(m,-1))} para las mismas repeticiones. Si coinciden varios números de repeticiones, usamos el de mayor carga del mes anterior. Sin carga externa, comparamos el máximo de repeticiones por serie. El porcentaje mide el cambio en este ejercicio y puede ser negativo.</p><p>El volumen suma kilos por repeticiones de cada serie. Este mes has registrado {days} días de gimnasio entre todos los grupos.</p></details>
 <div className="tip"><Lightbulb/><div><small>Próximo entrenamiento</small><h3>{title}</h3><p>{reason}</p>{last&&<small>Objetivo de {last.low} a {last.high} reps por serie · Último registro del {nice(last.date)}</small>}</div></div>
 {last&&<details><summary>Criterios para subir de peso</summary><p>La sugerencia es orientativa. Para proponer un 2,5 % más se necesitan dos días consecutivos de este ejercicio con el mismo peso, rango y número de series (mínimo dos). Alcanza el máximo de repeticiones en todas con técnica estable y margen para dos más. Si el salto disponible es excesivo, mantén el peso.</p></details>}</section>
 <section><h3>Historial del ejercicio</h3>{!rows.length&&<p>Tu primera sesión aparecerá aquí. Podrás copiarla la próxima vez.</p>}{rows.map(r=><button key={r.id} className="glog" onClick={()=>launch(r)}><div><b>{nice(r.date)}</b><small>{r.sets.length} {r.sets.length===1?'serie':'series'} · {r.feel}</small><div>{summarize(r)}</div>{r.note&&<small>{r.note}</small>}</div><Pencil size={18}/></button>)}</section></div></div>
 <dialog ref={dialog} onCancel={()=>D(null)}>{draft&&<><div className="line"><h2>{remove?'Eliminar registro':draft.id?'Editar ejercicio':'Registrar ejercicio'}</h2><button aria-label="Cerrar" onClick={()=>D(null)}><X/></button></div>
 <form onSubmit={submit}>{remove?<p>¿Eliminar las series de {draft.name} del {nice(draft.date)}? Esta acción es permanente.</p>:<>
 <div className="two"><label>Fecha<input type="date" min="2000-01-01" max={today} required value={draft.date} onChange={e=>patch({date:e.target.value})}/></label>
 <label>Grupo muscular<select value={draft.group} onChange={e=>{C(true);patch({group:e.target.value,name:''})}}>{Object.keys(groups).map(g=><option key={g}>{g}</option>)}</select></label></div>
 <label>Ejercicio<select value={creating?'':draft.name} onChange={e=>{C(!e.target.value);let old=all.find(r=>r.group===draft.group&&r.name===e.target.value);patch({name:e.target.value,low:old?.low||8,high:old?.high||12})}}><option value="">Crear uno nuevo…</option>{names(draft.group,all).map(n=><option key={n}>{n}</option>)}</select></label>
 {creating&&<label>Nombre del ejercicio<input type="text" required maxLength={70} value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>}
 {history&&<div className="previous"><small>{nice(history.date)} · {summarize(history)}</small><button type="button" className="link" onClick={()=>patch({sets:history.sets.map(s=>({...s}))})}><Copy size={16}/>Copiar series anteriores</button></div>}
 <div className="two">{['low','high'].map((k,i)=><label key={k}>{i?'Máximo de reps':'Mínimo de reps'}<input type="number" inputMode="numeric" min="1" max="999" required value={draft[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}</div>
 <small>Solo series de trabajo. Usa 0 kg sin carga añadida. Con mancuernas, anota siempre el peso por mano.</small>
 <div className="series"><div>Serie</div><div>Peso (kg)</div><div>Reps</div><span/></div>
 {draft.sets.map((s,i)=><div className="series" key={i}><b>{i+1}</b>{['kg','reps'].map(k=><input key={k} aria-label={(k==='kg'?'Peso':'Repeticiones')+' serie '+(i+1)} required {...(k==='kg'?{type:'text',inputMode:'decimal',pattern:'[0-9]+([.,][0-9]{1,2})?',title:'Usa un número con hasta dos decimales'}:{type:'number',inputMode:'numeric',min:1,max:999})} value={s[k]} onChange={e=>patch({sets:draft.sets.map((x,j)=>i===j?{...x,[k]:e.target.value}:x)})}/>)}<button type="button" disabled={draft.sets.length===1} aria-label={'Quitar serie '+(i+1)} onClick={()=>patch({sets:draft.sets.filter((_,j)=>i!==j)})}><X size={17}/></button></div>)}
 <button type="button" className="on" onClick={()=>patch({sets:[...draft.sets,{...draft.sets.at(-1)}]})}><Plus/>Añadir otra serie</button>
 <label>¿Cómo terminaste?<select value={draft.feel} onChange={e=>patch({feel:e.target.value})}>{['Sin indicar','Con margen','Al límite','Técnica inestable','Dolor'].map(f=><option key={f} value={f}>{f==='Con margen'?'Con margen (2 reps más y buena técnica)':f}</option>)}</select></label>
 <label>Notas<input type="text" maxLength="400" value={draft.note} placeholder="Ajuste del banco, material…" onChange={e=>patch({note:e.target.value})}/></label></>}
 {(msg||error)&&<div role="alert">{msg||error}</div>}<div className="line">{draft.id&&<button type="button" aria-label={remove?'Cancelar':'Eliminar registro'} className="danger" onClick={()=>R(!remove)}>{remove?<X/>:<Trash2/>}</button>}<button disabled={busy} className={remove?'dark':'primary'}>{busy?'Guardando…':remove?'Confirmar eliminación':'Guardar ejercicio'}</button></div></form></>}</dialog></div>
}
