import { apiFetch } from './events.js'

const sites = [
 ['光伏',62778,48629,3483,10666],['备电',53872,15106,6841,31925],['发电',22359,17012,2965,2382],
 ['换电',6482,6262,71,149],['汽车充电',4512,4000,60,452],['低速充电',2811,2149,21,641],['灯联网',1649,1649,0,0],
 ['能耗',171,40,1,130],['照明节能',22,4,0,18],['综合用电',21,0,0,21],['视联类',19,0,0,19],['储能',5,0,0,5]
]
const devices = [
 ['合计',988339,669581,139607,179148],['光伏适配器',220219,181644,14786,23789],['灯具',115235,82911,31013,1311],
 ['单灯控制器',111706,82536,27876,1293],['灯杆',109249,79540,24491,5217],['电池（BMS）',89301,60,156,89085],
 ['光伏汇流箱',55391,46205,4454,4732],['直流智能电表',55267,46507,3496,5264],['汽车充电枪',34226,28358,808,5060],['低速充电插座',31958,30841,711,406]
]
const summary=(pairs,cls='')=>pairs.map(([title,value,icon=''])=>'<button data-link="'+(cls?'p210':'p4')+'"><i>'+icon+'</i><span>'+title+'</span><strong>'+value+'</strong></button>').join('')
const cells=(items,tag='td')=>items.map(s=>'<'+tag+'>'+s+'</'+tag+'>').join('')
const frame=(title,body,cls)=>'<article class="hm-'+cls+'">'+(title?'<header>'+title+'</header>':'')+body+'</article>'
export function mountHome(el,{navigate}){
 el.innerHTML='<div class="hm-grid">'+
 frame('','<div class="hm-tabs"><button class="active">待办</button><button>已办</button><button data-more>更多</button></div><div class="hm-todo"><aside><button class="active">账单 <small>0</small></button><button>工单<small>159519</small></button></aside><section>暂无数据</section></div>','pending')+
 frame('告警统计','<div class="hm-alarm"><aside>'+summary([['今日告警数量',0,'▤'],['处理中告警数量',18846,'☄'],['算法告警数量',1300,'▣']],1)+'</aside><div class="hm-plot"></div></div>','alarms')+
 frame('点位概况','<div class="hm-stats">'+summary([['点位总数（个）',154701],['在线',94851],['离线',13442],['未连接/未绑定',46408]])+'</div><div class="hm-scroll"><table>'+sites.map(row=>'<tr data-link="p4">'+cells(row)+'</tr>').join('')+'</table></div>','sites')+
 frame('设备概况','<div class="hm-scroll"><table>'+['<div>设备</div>状态','总数(个)','在线(个)','离线(个)','从未连接(个)'].map((label,i)=>'<tr data-link="p5"><td>'+label+'</td>'+cells(devices.map(d=>d[i]))+'</tr>').join('')+'</table></div>','devices')+
 frame('工单管理','<div class="hm-orders"><table><thead><tr>'+cells(['点位名称','省份','地市','区县','工单编码','工单状态'],'th')+'</tr></thead><tbody></tbody></table><div class="hm-pages"></div></div>','orders-box')+
 frame('','<div class="hm-tabs"><button class="active">通知公告</button><button data-link="p264">更多</button></div><ol>'+['05-29','05-15','04-25','04-10'].map(day=>'<li><button data-link="p264">2025'+day.replace('-','')+'铁塔能源管家平台升级说明</button><br>发布时间: 2025-'+day+' 14:12:41</li>').join('')+'</ol>','news')+'</div>'
 const $=sel=>el.querySelector(sel), chart=window.echarts.init($('.hm-plot'))
 chart.setOption({
   color:['#f66','#ff9f59','#ffd100','#219bd8'],animation:false,
   title:{text:'近7日告警数量',top:4,left:10,textStyle:{fontWeight:400,fontSize:12}},
   legend:{right:0,top:0,textStyle:{fontFamily:'PingFang SC'}},tooltip:{trigger:'axis'},grid:{left:34,right:23,top:60,bottom:22},
   xAxis:{type:'category',data:[10,11,12,13,14,15,16].map(n=>'12月'+n+'日')},yAxis:{type:'value',max:210,interval:30},
   series:['一级告警','二级告警','三级告警','四级告警'].map((name,i)=>({name,type:'bar',stack:'all',barWidth:23,data:[[0,0,0,0,2,12,1],[0,0,0,0,13,78,16],[0,0,0,0,8,69,13],[0,1,0,0,2,26,8]][i]}))
 })
 chart.on('click',()=>navigate('p210'))
 const ro=new ResizeObserver(()=>chart.resize());ro.observe($('.hm-plot'))
 let completed=false,work=false,records=[]
 function page(n) {
   $('.hm-orders tbody').replaceChildren(...records.slice(3*n,3*n+3).map(row=>{
     const tr=document.createElement('tr')
     tr.dataset.link='p213'
     for(const key of ['点位名称','省份','地市','区县','工单编码','工单状态']){
       const td=tr.insertCell();td.textContent=row[key]||'—';td.title=td.textContent
     }
     return tr
   }))
   $('.hm-pages').innerHTML=Array.from({length:Math.ceil(records.length/3)},(_,i)=>'<button data-page="'+i+'" class="'+(i===n?'active':'')+'">'+(i+1)+'</button>').join('')
 }
 apiFetch('records/p213?size=24').then(r=>r.json()).then(data=>{records=data.items||[];page(0)}).catch(()=>{$('.hm-pages').textContent='工单加载失败'})
 el.onclick=event=>{
   const link=event.target.closest('[data-link]'),button=event.target.closest('button')
   if(link)return navigate(link.dataset.link)
   if(!button)return
   if(button.hasAttribute('data-page'))return page(+button.dataset.page)
   if(button.hasAttribute('data-more'))return navigate(work?'p213':'p60')
   if(!button.closest('.hm-pending'))return
   for(const item of button.parentElement.children)item.classList.toggle('active',item===button)
   if(button.closest('.hm-tabs'))completed=button.innerText==='已办'
   else work=button.innerText.startsWith('工单')
   const slot=$('.hm-todo section')
   slot.replaceChildren()
   if(!work)slot.textContent='暂无数据'
   else records.filter(r=>(r.工单状态==='归档')===completed).slice(0,5).forEach(r=>{
      const btn=document.createElement('button');btn.dataset.link='p213';btn.textContent=r.工单编码+' · '+r.工单状态;slot.append(btn)
   })
 }
 return ()=>{el.onclick=null;ro.disconnect();chart.dispose()}
}
