// Use record IDs for identity, and plain text for canvas labels and tooltips.
const text = value => String(value ?? '').replace(/[{}\u0000-\u001f<>]/g, ' ').trim().slice(0, 120)
const quantity = value => {
  const raw = String(value ?? '').trim().replace(/,/g, '')
  const n = Number(raw)
  return raw && Number.isFinite(n) && n >= 0 ? n : null
}
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
const total = rows => rows.reduce((sum, r) => sum + r.value, 0)
const types = {
  p105: ['电量', 'kWh', '用电量(kWh)', '电表名称', '#4285ea'],
  p106: ['自来水', 'm³', '用水量(m³)', '水表名称', '#11acca'],
  p107: ['天然气', 'm³', '用气量(m³)', '气表名称', '#1eb195'],
  p108: ['电能', 'kWh', '用电量(kWh)', '支路名称', '#4285ea']
}

function measurements(page, items) {
  const [title, unit, key, device, color] = types[page.id]
  const coal = page.id === 'p108' && (page.tab || page.tabs?.[0]) === '标煤'
  const direct = coal && items.some(row => row['标煤(kgce)'] != null)
  const field = direct ? '标煤(kgce)' : items.some(row => row[key] != null) ? key : null
  // A missing water or gas metric must never be filled with electricity.
  const factor = field && coal && !direct ? 0.1229 : 1
  const suffix = !field ? '条' : coal ? 'kgce' : unit
  const rows = []
  for (const item of items) {
    const amount = field ? quantity(item[field]) : 1
    if (amount === null) continue
    const project = text(item['所属项目'] || item['项目名称'] || item['项目']) || '未分配项目'
    const meter = text(item[device] || item['设备名称'] || item['表计名称']) || '未命名设备'
    rows.push({
      id: text(item.id), project, meter, value: amount * factor,
      state: text(item['运行状态']), time: text(item['时间'] || item['日期']),
      kind: text(item['支路名称'] || item['设备类型']) || meter.replace(/\s+\d+$/, '')
    })
  }
  return {
    rows, color, label: !field ? '记录数' : coal ? '标煤' : title,
    format: value => `${number.format(value)} ${suffix}`,
    hint: factor !== 1 ? '演示折算 0.1229 kgce/kWh' : !field ? '缺少对应计量字段，按记录数展示' : ''
  }
}

function group(rows, key) {
  const result = new Map()
  for (const row of rows) {
    const label = row[key]
    if (!result.has(label)) result.set(label, [])
    result.get(label).push(row)
  }
  return [...result]
}

function tree({ rows, color, label, format }) {
  const projects = group(rows, 'project').map(([name, members], index) => ({
    name, id: 'project-' + index, value: total(members),
    detail: [name, format(total(members)), '共 ' + members.length + ' 条记录'].join('\n'),
    symbol: 'roundRect', symbolSize: [182, 17],
    label: { position: 'inside', width: 174, overflow: 'truncate', color: '#2d547c' },
    itemStyle: { color: '#f1f7ff', borderColor: '#a9cdf9', borderWidth: 1 },
    children: members.map(r => ({
      id: 'record-' + r.id, name: r.meter, value: r.value,
      detail: [name, r.meter, format(r.value), r.time, r.state].filter(Boolean).join('\n'),
      itemStyle: { color: /告警|故障|异常/.test(r.state) ? '#ff8b64' : color, borderColor: '#fff' },
      label: { position: 'right', distance: 9, width: 220, overflow: 'truncate',
        formatter: () => `${r.meter}　${format(r.value)}` }
    }))
  }))
  const root = {
    name: label, value: total(rows), detail: `本页${label}\n${format(total(rows))}`,
    symbol: 'roundRect', symbolSize: [142, 54], itemStyle: { color, borderWidth: 0 },
    label: { position: 'inside', color: 'white', fontSize: 14, lineHeight: 21,
      formatter: () => `${label}\n${format(total(rows))}` },
    children: projects
  }
  return {
    type:'tree', data:[root], left:95, right:255, top:43, bottom:8, orient:'LR',
    roam:true, scaleLimit:{min:.6,max:8}, expandAndCollapse:true,
    initialTreeDepth:rows.length > 12 && projects.length < rows.length ? 1 : 2,
    symbol:'circle', symbolSize:11, lineStyle:{color:'#aecdec', width:1.4, curveness:.48},
    label:{color:'#385574',fontSize:12}, labelLayout:{hideOverlap:true},
    emphasis:{focus:'descendant',lineStyle:{color,width:2.5}}
  }
}

// Keep the total flow intact on longer pages by merging smaller categories.
function buckets(rows, key, other) {
  const all = group(rows, key).sort((a,b) => total(b[1]) - total(a[1]))
  if (all.length <= 10) return all
  return [...all.slice(0,9), [other, all.slice(9).flatMap(([,members]) => members)]]
}

function sankey({ rows, label, format }) {
  const nodes = [], links = []
  const names = new Map()
  const meterIds = new Map()
  function node(id, name, members, depth) {
    const amount = format(total(members))
    names.set(id, name)
    const width = depth === 1 ? 15 : 8
    const caption = name.length > width ? name.slice(0, width) + '…' : name
    nodes.push({
      name:id, depth, detail:`${name}\n${amount}`,
      label:{formatter:() => depth === 1 ? caption : `${caption}　${amount}`}
    })
  }
  function link(source, target, value) {
    links.push({source, target, value,
      detail:`${names.get(source)} → ${names.get(target)}\n${format(value)}`})
  }
  node('s', label, rows, 0)
  buckets(rows,'kind','其他支路').forEach(([name,members], i) => {
    const id = 'd' + i
    node(id, name, members, 2)
    members.forEach(r => meterIds.set(r, id))
  })
  buckets(rows,'project','其他项目').forEach(([name,members], i) => {
    const id = 'p' + i
    node(id, name, members, 1)
    link('s', id, total(members))
    const amounts = new Map()
    for (const r of members) {
      const dest = meterIds.get(r)
      amounts.set(dest, (amounts.get(dest) || 0) + r.value)
    }
    amounts.forEach((value, dest) => link(id, dest, value))
  })
  return {
    type:'sankey', data:nodes, links, left:32, right:225, top:50, bottom:16,
    nodeWidth:12, nodeGap:14, nodeAlign:'justify', draggable:false,
    levels:['#538df5','#24b9b0','#7d8ce9'].map((color,depth) => ({depth,itemStyle:{color}})),
    lineStyle:{color:'gradient',opacity:.28,curveness:.49}, emphasis:{focus:'adjacency',lineStyle:{opacity:.62}},
    label:{position:'right',distance:6,color:'#294663',fontSize:12,
      backgroundColor:'rgba(255,255,255,.82)',padding:[1,4],borderRadius:2}
  }
}

export function energyOptions(page, items) {
  const flow = page.id === 'p108'
  const data = measurements(page, items)
  if (flow) data.rows = data.rows.filter(r => r.value > 0)
  const hasRows = data.rows.length > 0
  const hint = [data.hint, flow ? '悬停查看能源流向' : '点击节点展开或收起，滚轮缩放'].filter(Boolean).join('　')
  return {
    animation:false, backgroundColor:'#fff',
    title:[
      {text:text(page.title),left:12,top:8,textStyle:{fontSize:15,fontWeight:500,color:'#304763'}},
      {text:`本页 ${data.rows.length} 条　${hint}`,right:15,top:11,textStyle:{fontSize:12,fontWeight:400,color:'#7b8da3'}}
    ],
    tooltip:{trigger:'item',renderMode:'richText',confine:true,formatter:params=>params.data?.detail || ''},
    graphic: hasRows ? [] : [{type:'text',left:'center',top:'middle',style:{text:'本页暂无可展示的计量数据',fill:'#8997a9'}}],
    series: hasRows ? [flow ? sankey(data) : tree(data)] : []
  }
}
