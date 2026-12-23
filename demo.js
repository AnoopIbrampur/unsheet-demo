'use strict';
const $ = id => document.getElementById(id);
const money = n => '$'+n.toLocaleString('en-US');
const table = (headers, rows) => ({headers,rows});
const append = (name,fn) => t => table([...t.headers,name],t.rows.map(row=>[...row,fn(row)]));
const keep = fn => t => table(t.headers,t.rows.filter(fn));
const rank = t => table(t.headers,[...t.rows].sort((a,b)=>b.at(-1)-a.at(-1)));
const step = (name,detail,apply) => ({name,detail,apply});
const regions = {AX:'East',BY:'West',CZ:'East'};
const examples = [
  {
    label:'Sales report',name:'Quarterly orders',
    description:'Turn individual orders into quarterly sales totals for each region.',
    data:table(['Order','SKU','Quarter','Status','Sales'],[
      [701,'AX','Q1','Open',120],[702,'BY','Q2','Open',85],[703,'CZ','Q1','Open',40],
      [704,'BY','Q1','Closed',600],[705,'AX','Q2','Open',55],[706,'BY','Q1','Open',90],[702,'BY','Q2','Open',85]]),
    lookup:table(['SKU','Region'],Object.entries(regions)),editable:[4],
    steps:[
      step('Look up region','Match each SKU to a territory',append('Region',r=>regions[r[1]])),
      step('Remove duplicates','Keep the first row per order ID',t=>{
        const seen=new Set();
        return keep(r=>!seen.has(r[0]) && seen.add(r[0]))(t);
      }),
      step('Filter orders','Keep open orders only',keep(r=>r[3]==='Open')),
      step('Pivot sales','Sum sales by region and quarter',t=>{
        const groups=new Map();
        for(const [,,quarter,,value,region] of t.rows){
          if(!groups.has(region)) groups.set(region,[region,0,0,0]);
          const row=groups.get(region);
          row[quarter==='Q1'?1:2]+=value;
          row[3]+=value;
        }
        const rows=[...groups.values()];
        rows.push(['Total',...[1,2,3].map(i=>rows.reduce((s,r)=>s+r[i],0))]);
        return table(['Region','Q1','Q2','Total'],rows);
      })
    ],
    summary:rows=>money(rows.at(-1)[3])+' in open sales',
    expected:[['East',160,55,215],['West',90,85,175],['Total',250,140,390]]
  },
  {
    label:'Inventory',name:'Warehouse inventory',
    description:'Find items below their target stock and prioritize the largest shortages.',
    data:table(['Item','Depot','On hand','Target'],[
      ['Canvas tote','East',2,9],['Notebook','West',5,5],['Pen set','North',9,3],
      ['Travel mug','East',0,2],['Desk pad','South',2,2],['Pencil case','West',3,6]]),
    editable:[2,3],
    steps:[
      step('Calculate shortage','Subtract on hand from target',append('Shortage',r=>r[3]-r[2])),
      step('Filter shortages','Keep values greater than zero',keep(r=>r[4]>0)),
      step('Prioritize restocks','Largest shortage first',rank)
    ],
    summary:rows=>rows.reduce((s,r)=>s+r[4],0)+' units to restock',
    expected:[['Canvas tote','East',2,9,7],['Pencil case','West',3,6,3],['Travel mug','East',0,2,2]]
  },
  {
    label:'Pricing tiers',name:'Customer invoices',
    description:'Assign a discount by invoice value, then calculate the savings for each customer.',
    data:table(['Invoice','Customer','Spend'],[
      [801,'Maple',99],[802,'Pine',100],[803,'Elm',250],[804,'Willow',149],[805,'Cedar',320],[806,'Ash',75]]),
    editable:[2],lookup:table(['Minimum','Discount'],[[0,'0%'],[100,'5%'],[250,'10%']]),
    steps:[
      step('Find discount','Use the highest qualifying threshold',append('Discount',r=>[...examples[2].lookup.rows].reverse().find(x=>x[0]<=r[2])[1])),
      step('Calculate savings','Multiply spend by discount',append('Savings',r=>Math.round(r[2]*parseInt(r[3]))/100)),
      step('Calculate balance','Subtract savings from spend',append('Due',r=>Math.round((r[2]-r[4])*100)/100))
    ],
    summary:rows=>money(Math.round(rows.reduce((s,r)=>s+r[4],0)*100)/100)+' saved',
    expected:[[801,'Maple',99,'0%',0,99],[802,'Pine',100,'5%',5,95],[803,'Elm',250,'10%',25,225],
      [804,'Willow',149,'5%',7.45,141.55],[805,'Cedar',320,'10%',32,288],[806,'Ash',75,'0%',0,75]]
  }
];
let active,source,view,depth,displayed,batch;
const currencies=new Set(['Sales','Q1','Q2','Total','Spend','Savings','Due','Minimum']);
function select(index){
  active=examples[index];
  batch=1;
  source=structuredClone(active.data);
  show('Input');
}
function show(next,level=0){
  view=next;
  depth=level;
  const output=view==='Output';
  const edited=JSON.stringify(source.rows)!==JSON.stringify(active.data.rows);
  displayed=view==='Lookup'?active.lookup:active.steps.slice(0,level).reduce((t,s)=>s.apply(t),source);
  const {headers,rows}=displayed;
  $('examples').innerHTML=examples.map((e,i)=>'<button data-example="'+i+'" aria-pressed="'+(e===active)+'">'+e.label+'</button>').join('');
  $('description').textContent=active.description;
  $('steps').innerHTML=active.steps.map((s,i)=>'<li class="'+(i<depth?'done':'')+'"><button data-step="'+(i+1)+'" aria-pressed="'+(view==='Preview'&&i+1===depth)+'"><b>'+(i<depth?'✓':i+1)+'</b><span>'+s.name+'<small>'+s.detail+'</small></span></button></li>').join('');
  const tabs=active.lookup?['Input','Lookup','Output']:['Input','Output'];
  $('views').innerHTML=tabs.map(v=>'<button data-view="'+v+'" aria-pressed="'+(view===v)+'">'+v+'</button>').join('');
  $('name').textContent=view==='Preview'?'Step '+depth+' · '+active.steps[depth-1].name:
    output?'Results · batch '+batch:view==='Lookup'?'Lookup table':active.name+' · batch '+batch;
  $('count').textContent=rows.length+(rows.length===1?' row':' rows');
  const cell=(v,j,i)=>{
    if(view==='Input' && active.editable.includes(j)){
      return '<input type="number" min="0" max="99999" step="1" required data-row="'+i+'" data-col="'+j+'" aria-label="'+headers[j]+' row '+(i+1)+'" value="'+v+'">';
    }
    if(headers[j]==='Status')return '<span class="'+(v==='Open'?'positive':'closed')+'">'+v+'</span>';
    return currencies.has(headers[j])?money(v):v;
  };
  const numeric=j=>typeof rows[0]?.[j]==='number'?'num':'';
  $('grid').innerHTML='<table aria-label="'+view+'"><thead><tr><th>#</th>'+headers.map((h,j)=>'<th class="'+numeric(j)+'">'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map((row,i)=>'<tr class="'+(row[0]==='Total'?'total':'')+'"><td>'+(i+1)+'</td>'+row.map((v,j)=>'<td class="'+numeric(j)+'">'+cell(v,j,i)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
    (rows.length?'':'<p class="empty">No rows meet this condition.</p>');
  $('grid').scrollLeft=view==='Preview' && headers.length>source.headers.length?$('grid').scrollWidth:0;
  $('message').textContent=output?active.summary(rows)+(edited?' · Custom batch':
    JSON.stringify(rows)===JSON.stringify(active.expected)?' · Matches expected result':' · Check result'):
    view==='Preview'?'Previewing '+depth+' of '+active.steps.length+' steps':view==='Lookup'?'Reference values used in step 1':'Edit the green cells to try your own numbers.';
  $('run').innerHTML=(output?'Back to input':'Run workflow')+' <span aria-hidden="true">'+(output?'↩':'→')+'</span>';
}
function reveal(){
  if(window.innerWidth<=830)document.querySelector('.sheet').scrollIntoView({block:'nearest'});
}
function navigate(v){
  show(v,v==='Output'?active.steps.length:0);
}
$('examples').onclick=e=>{
  const i=e.target.dataset.example;
  if(i!==undefined && examples[i]!==active){select(+i);$('examples').children[i].focus({preventScroll:true})}
};
$('steps').onclick=e=>{
  const n=e.target.closest('button')?.dataset.step;
  if(n){show('Preview',+n);$('steps').children[n-1].firstChild.focus({preventScroll:true});reveal()}
};
$('views').onclick=e=>{
  const v=e.target.dataset.view;
  if(v){navigate(v);$('views').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
};
$('run').onclick=()=>{navigate(view==='Output'?'Input':'Output');reveal()};
$('reset').onclick=()=>select(examples.indexOf(active));
$('batch').onclick=()=>{
  batch++;
  source=structuredClone(active.data);
  for(const row of source.rows)for(const j of active.editable) row[j]=Math.floor(Math.random()*(active===examples[1]?18:500));
  show('Input');
};
$('grid').onchange=e=>{
  const input=e.target;
  if(!input.matches('input'))return;
  const {row,col}=input.dataset;
  if(!input.validity.valid){
    input.value=source.rows[row][col];
    $('message').textContent='Previous value restored. Use whole numbers from 0 to 99,999.';
  }else{
    source.rows[row][col]=input.valueAsNumber;
    $('message').textContent='Input updated. Run the workflow to recalculate.';
  }
};
$('download').onclick=()=>{
  const content=[displayed.headers,...displayed.rows].map(row=>row.join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
  a.download='unsheet-'+active.label.toLowerCase().replace(' ','-')+'-'+view.toLowerCase()+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
select(0);
