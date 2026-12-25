export const CUSTOMERS = [
  { id: 'C0042', name: '示例投资集团', type: 'Customer', industry: '城投运营' },
  { id: 'C0031', name: '示例工业园', type: 'Customer', industry: '工业园区' }
]

export const PROJECTS = [
  { id: 'PR012', name: '智慧能源一期', type: 'Project', status: '运营', customerId: 'C0042' },
  { id: 'PR019', name: '物流园光储充一体化', type: 'Project', status: '运营', customerId: 'C0031' }
]

export const SITES = [
  { id: 'P0088', name: '苏州工业园区光储站', type: 'Site', businessType: '发电', status: '在线', area: '苏州', projectId: 'PR012' },
  { id: 'P0021', name: '南京江宁备电点', type: 'Site', businessType: '备电', status: '在线', area: '南京', projectId: 'PR012' },
  { id: 'P0102', name: '无锡物流园充电站', type: 'Site', businessType: '发电', status: '在线', area: '无锡', projectId: 'PR019' },
  { id: 'P0115', name: '常州换电站', type: 'Site', businessType: '备电', status: '在线', area: '常州', projectId: 'PR019' }
]

export const DEVICES = [
  {
    id: 'ESS-02',
    name: '储能柜 ESS-02',
    type: 'StorageCabinet',
    typeName: '储能柜',
    siteId: 'P0088',
    protocol: 'Modbus TCP',
    pointNo: 'P0088-ESS2',
    online: true,
    metrics: { capacityKwh: 215, soc: 72, powerKw: 45, tempC: 41.5 },
    history: [
      { time: '08:40', soc: 68, tempC: 36.2, powerKw: 12 },
      { time: '08:50', soc: 70, tempC: 39.1, powerKw: 28 },
      { time: '08:55', soc: 72, tempC: 41.5, powerKw: 45 }
    ],
    connection: { host: '192.0.2.88', port: 502, addr: '2' }
  },
  {
    id: 'PV-0088',
    name: '光伏逆变器 PV-0088',
    type: 'PvStation',
    typeName: '光伏站点',
    siteId: 'P0088',
    protocol: 'IEC 104',
    pointNo: 'P0088-PV1',
    online: true,
    metrics: { capacityKw: 1200, powerKw: 860, irr: 742 },
    history: [
      { time: '08:40', powerKw: 790, irr: 701 },
      { time: '08:50', powerKw: 832, irr: 728 },
      { time: '08:55', powerKw: 860, irr: 742 }
    ],
    connection: { host: '192.0.2.89', port: 2404, addr: '1' }
  },
  {
    id: 'PV-0092',
    name: '苏州园区光伏阵列',
    type: 'PvStation',
    typeName: '光伏站点',
    siteId: 'P0088',
    protocol: 'Modbus TCP',
    pointNo: 'P0088-PV2',
    online: true,
    metrics: { capacityKw: 860, powerKw: 610, irr: 742 },
    history: [
      { time: '08:40', powerKw: 540, irr: 701 },
      { time: '08:50', powerKw: 582, irr: 728 },
      { time: '08:55', powerKw: 610, irr: 742 }
    ],
    connection: { host: '192.0.2.90', port: 502, addr: '1' }
  },
  {
    id: 'ESS-03',
    name: '储能柜 ESS-03',
    type: 'StorageCabinet',
    typeName: '储能柜',
    siteId: 'P0088',
    protocol: 'Modbus TCP',
    pointNo: 'P0088-ESS3',
    online: true,
    metrics: { capacityKwh: 180, soc: 64, powerKw: 22, tempC: 33.8 },
    history: [
      { time: '08:40', soc: 62, tempC: 32.4, powerKw: 10 },
      { time: '08:50', soc: 63, tempC: 33.1, powerKw: 16 },
      { time: '08:55', soc: 64, tempC: 33.8, powerKw: 22 }
    ],
    connection: { host: '192.0.2.91', port: 502, addr: '3' }
  },
  {
    id: 'DG003',
    name: '云控油机 DG003',
    type: 'DieselGen',
    typeName: '油机',
    siteId: 'P0021',
    protocol: 'Modbus RTU',
    pointNo: '',
    online: true,
    metrics: { powerKw: 32, outputKw: 18 },
    history: [
      { time: '08:40', outputKw: 12 },
      { time: '08:50', outputKw: 15 },
      { time: '08:55', outputKw: 18 }
    ],
    connection: { host: '192.0.2.21', port: 502, addr: '1' }
  },
  {
    id: 'DG004',
    name: '备用油机 DG004',
    type: 'DieselGen',
    typeName: '油机',
    siteId: 'P0021',
    protocol: 'Modbus RTU',
    pointNo: 'P0021-DG4',
    online: true,
    metrics: { powerKw: 30, outputKw: 12 },
    history: [{ time: '08:55', outputKw: 12 }],
    connection: { host: '192.0.2.22', port: 502, addr: '2' }
  },
  {
    id: 'BP-01',
    name: '备电设备 BP-01',
    type: 'BackupPower',
    typeName: '备电',
    siteId: 'P0021',
    protocol: 'Modbus TCP',
    pointNo: 'P0021-BP1',
    online: false,
    metrics: { powerKw: 0 },
    history: [{ time: '08:40', powerKw: 0 }],
    connection: { host: '192.0.2.23', port: 502, addr: '3' }
  },
  {
    id: 'CP-01',
    name: '充电桩 CP-01',
    type: 'ChargePile',
    typeName: '充电桩',
    siteId: 'P0102',
    protocol: 'Modbus TCP',
    pointNo: 'P0102-CP1',
    online: true,
    metrics: { powerKw: 86 },
    history: [{ time: '08:55', powerKw: 86 }],
    connection: { host: '192.0.2.102', port: 502, addr: '1' }
  },
  {
    id: 'SC-01',
    name: '换电柜 SC-01',
    type: 'SwapCabinet',
    typeName: '换电柜',
    siteId: 'P0115',
    protocol: 'MQTT',
    pointNo: 'P0115-SC1',
    online: true,
    metrics: { slotCount: 12, powerKw: 18 },
    history: [{ time: '08:55', powerKw: 18 }],
    connection: { host: '192.0.2.115', port: 1883, addr: '1' }
  }
]

export const ALARMS = [
  { id: 'A-2290', name: '储能柜过温告警', type: 'Alarm', severity: '重要', alarmType: '越限', occurTime: '2026-12-12 08:55:00', deviceCode: 'ESS-02', variable: '柜温', value: '41.5℃', status: '待处理' },
  { id: 'A-2307', name: '散热风扇转速异常', type: 'Alarm', severity: '严重', alarmType: '故障', occurTime: '2026-12-12 09:40:00', deviceCode: 'PV-0088', variable: '风扇转速', value: '异常', status: '已确认' },
  { id: 'A-2298', name: '油机输出功率低', type: 'Alarm', severity: '重要', alarmType: '越限', occurTime: '2026-12-12 09:12:00', deviceCode: 'DG003', variable: '输出功率', value: '18kW', status: '已恢复' }
]

export const WORK_ORDERS = [
  { id: 'WO2290', name: '储能柜过温处置单', type: 'WorkOrder', source: 'Alarm', alarmId: 'A-2290', assignee: '工程师乙', priority: '高', status: '待处理' },
  { id: 'WO2291', name: '逆变器过温处置单', type: 'WorkOrder', source: 'Alarm', alarmId: 'A-2307', assignee: '工程师甲', priority: '高', status: '处理中' }
]

export const PRICE_PLANS = [
  { id: 'PP-2026-12', name: '分时电价 2026-12', type: 'PricePlan', month: '2026-12', siteId: 'P0088', valley: '00:00-08:00', peak: '18:00-21:00' },
  { id: 'PP-2026-12-B', name: '分时电价备选 2026-12', type: 'PricePlan', month: '2026-12', siteId: 'P0088', valley: '00:00-08:00', peak: '18:00-21:00' }
]

export const RELATIONS = [
  { from: 'PR012', to: 'C0042', key: 'serve', name: '服务于' },
  { from: 'PR019', to: 'C0031', key: 'serve', name: '服务于' },
  { from: 'PR012', to: 'P0088', key: 'organize', name: '组织为' },
  { from: 'PR012', to: 'P0021', key: 'organize', name: '组织为' },
  { from: 'PR019', to: 'P0102', key: 'organize', name: '组织为' },
  { from: 'PR019', to: 'P0115', key: 'organize', name: '组织为' },
  { from: 'P0088', to: 'PV-0088', key: 'mount', name: '挂载于' },
  { from: 'P0088', to: 'ESS-02', key: 'mount', name: '挂载于' },
  { from: 'P0088', to: 'PV-0092', key: 'mount', name: '挂载于' },
  { from: 'P0088', to: 'ESS-03', key: 'mount', name: '挂载于' },
  { from: 'P0021', to: 'DG003', key: 'mount', name: '挂载于' },
  { from: 'P0021', to: 'DG004', key: 'mount', name: '挂载于' },
  { from: 'P0021', to: 'BP-01', key: 'mount', name: '挂载于' },
  { from: 'P0102', to: 'CP-01', key: 'mount', name: '挂载于' },
  { from: 'P0115', to: 'SC-01', key: 'mount', name: '挂载于' },
  { from: 'ESS-02', to: 'A-2290', key: 'generate_alarm', name: '产生告警' },
  { from: 'PV-0088', to: 'A-2307', key: 'generate_alarm', name: '产生告警' },
  { from: 'DG003', to: 'A-2298', key: 'generate_alarm', name: '产生告警' },
  { from: 'A-2290', to: 'WO2290', key: 'drive_workorder', name: '驱动工单' },
  { from: 'A-2307', to: 'WO2291', key: 'drive_workorder', name: '驱动工单' },
  { from: 'P0088', to: 'PP-2026-12', key: 'link_price', name: '关联电价' }
]

export const QUALITY_ISSUES = [
  {
    id: 'QI-P0088-PRICE',
    rule: '电价方案唯一性',
    target: 'P0088',
    desc: '点位 P0088 存在 2 个生效方案',
    level: '高',
    status: '处理中'
  }
]

export const NAMEPLATES = {
  'ESS-02': `设备名称：储能柜 ESS-02
设备编码：ESS-02
额定容量：215 kWh
通信协议：Modbus TCP
所属站点：苏州工业园区光储站
对象类型：StorageCabinet`,
  'PV-0088': `设备名称：光伏逆变器 PV-0088
设备编码：PV-0088
额定功率：1200 kW
通信协议：IEC 104
所属站点：苏州工业园区光储站
对象类型：PvStation`,
  'DG003': `设备名称：云控油机 DG003
设备编码：DG003
额定功率：32 kW
通信协议：Modbus RTU
所属站点：南京江宁备电点
对象类型：DieselGen`
}

export const APIS = [
  { key: 'HTTP', title: 'HTTP / REST', desc: '以 REST 方式查询设备、告警、工单、电价与看板结果。本次演示只展示说明，不真实开放连接。' },
  { key: 'WebSocket', title: 'WebSocket', desc: '向工作台推送接入进度、处置过程和看板刷新消息。本次演示只展示说明，不真实开放连接。' },
  { key: 'MQTT', title: 'MQTT', desc: '订阅储能柜、光伏逆变器和油机的接入事件、告警推送与联动回执。本次演示只展示说明，不真实开放连接。' },
  { key: 'MCP', title: 'MCP', desc: '把接入、查询、告警研判和看板生成封装成可供其他智能体调用的工具。本次演示只展示说明，不真实开放连接。' },
  { key: 'CLI', title: 'CLI', desc: '在运维终端执行接入检查、样例追踪和接口探测。本次演示只展示说明，不真实开放连接。' }
]

export const API_GROUPS = {
  HTTP: [
    { name: '认证 Auth', items: ['POST /api/auth/token', 'GET /api/auth/session'] },
    { name: '接入实例 Instances', items: ['GET /api/instances', 'POST /api/instances/onboard'] },
    { name: '变量 Variables', items: ['GET /api/variables/{id}', 'GET /api/variables/{id}/history'] },
    { name: '一键接入 Wizard', items: ['POST /api/wizard/start', 'GET /api/wizard/{id}'] }
  ],
  WebSocket: [
    { name: '实时推送', items: ['WS /ws/runtime', 'WS /ws/alarms'] },
    { name: '会话事件', items: ['WS /ws/chat'] }
  ],
  MQTT: [
    { name: '订阅', items: ['hubport/instances/+/telemetry', 'hubport/alarms/#'] },
    { name: '发布', items: ['hubport/commands/{deviceId}'] }
  ],
  MCP: [
    { name: '工具', items: ['onboard_device', 'query_points', 'create_dashboard'] },
    { name: '资源', items: ['ontology://P0088', 'ontology://ESS-02'] }
  ],
  CLI: [
    { name: '受控命令', items: ['hp instances list', 'hp variables read ESS-02', 'hp wizard start'] }
  ]
}

export const DEVICE_GROUPS = [
  {
    id: 'g-pr012',
    name: '智慧能源一期',
    children: [
      { id: 'g-p0088', name: '苏州工业园区光储站', siteId: 'P0088', deviceIds: ['ESS-02', 'PV-0088', 'PV-0092', 'ESS-03'] },
      { id: 'g-p0021', name: '南京江宁备电点', siteId: 'P0021', deviceIds: ['DG003', 'DG004', 'BP-01'] }
    ]
  },
  {
    id: 'g-pr019',
    name: '物流园光储充一体化',
    children: [
      { id: 'g-p0102', name: '无锡物流园充电站', siteId: 'P0102', deviceIds: ['CP-01'] },
      { id: 'g-p0115', name: '常州换电站', siteId: 'P0115', deviceIds: ['SC-01'] }
    ]
  }
]

export const DRIVER_LIBRARY = [
  { id: 'ess-modbus', brand: '储能柜', model: 'ESS-02', protocol: 'Modbus TCP', category: '电力与能源', hint: '以太网保持寄存器，读取 SOC、柜温和功率' },
  { id: 'pv-iec104', brand: '光伏逆变器', model: 'PV-0088', protocol: 'IEC 104', category: '电力与能源', hint: '电力远动规约，读取有功功率和辐照度' },
  { id: 'pv-modbus', brand: '光伏阵列', model: 'PV-0092', protocol: 'Modbus TCP', category: '电力与能源', hint: '阵列汇流箱与逆变器采集' },
  { id: 'dg-rtu', brand: '云控油机', model: 'DG003', protocol: 'Modbus RTU', category: '电力与能源', hint: '串口总线，读取输出功率' },
  { id: 'siemens-plc', brand: '西门子', model: 'SIMATIC PLC', protocol: 'S7', category: 'PLC 与 IO', hint: '产线 PLC 常见驱动' },
  { id: 'inovance', brand: '汇川', model: 'H5U', protocol: 'Modbus TCP', category: 'PLC 与 IO', hint: '小型 PLC，支持以太网接入' },
  { id: 'modbus-generic', brand: '通用协议', model: 'Modbus TCP', protocol: 'Modbus TCP', category: '通用协议', hint: '无需手配点位，按文档自适配' },
  { id: 'opcua-generic', brand: '通用协议', model: 'OPC UA', protocol: 'OPC UA', category: '通用协议', hint: '站控节点浏览与订阅' },
  { id: 'mqtt-generic', brand: '边缘网关', model: 'MQTT', protocol: 'MQTT', category: '通用协议', hint: '网关上报与告警推送' }
]

export const PROTOCOL_LIBRARY = [
  { id: 'modbus-tcp', name: 'Modbus TCP', kind: 'OT', hint: '以太网保持寄存器，常见于储能柜和光伏阵列' },
  { id: 'modbus-rtu', name: 'Modbus RTU', kind: 'OT', hint: '串口总线，常见于油机和备电设备' },
  { id: 'iec104', name: 'IEC 104', kind: 'OT', hint: '电力远动规约，常见于光伏逆变器' },
  { id: 'opcua', name: 'OPC UA', kind: 'OT', hint: '统一架构节点浏览，适合站控汇聚' },
  { id: 'mqtt', name: 'MQTT', kind: 'IT', hint: '消息订阅，适合接入事件和告警推送' }
]

export const TECH_DOCS = {
  'ESS-02': `技术文档：储能柜 ESS-02 接入说明
设备编码：ESS-02
接口说明：以太网口，通信协议 Modbus TCP，端口 502
采集点：SOC、柜温、充放电功率
所属站点：苏州工业园区光储站
对象类型：StorageCabinet`,
  'PV-0088': `技术文档：光伏逆变器 PV-0088 接口说明
设备编码：PV-0088
接口说明：远动通道，通信协议 IEC 104
采集点：有功功率、辐照度
所属站点：苏州工业园区光储站
对象类型：PvStation`,
  'DG003': `技术文档：云控油机 DG003 接口说明
设备编码：DG003
接口说明：串口总线，通信协议 Modbus RTU
采集点：输出功率
所属站点：南京江宁备电点
对象类型：DieselGen`
}

export const DEFAULT_SKILLS = [
  { id: 'onboard-parse', name: '接入解析', enabled: true, target: 'StorageCabinet' },
  { id: 'alarm-judge', name: '告警研判', enabled: true, target: 'ESS-02' }
]

export const SAMPLE_SOP = `储能柜过温处置规范：柜温超过 40℃ 时生成过温告警，并驱动处置工单。巡检周期为每日一次。处置完成后回写工单状态。`

export const DEVICE_COMMANDS = {
  StorageCabinet: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动储能柜采集驱动' },
    { id: 'refresh-points', name: '刷新点位', desc: '本地模拟刷新 SOC、柜温和功率' }
  ],
  PvStation: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动光伏采集驱动' },
    { id: 'refresh-points', name: '刷新点位', desc: '本地模拟刷新功率和辐照度' }
  ],
  DieselGen: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动油机采集驱动' }
  ],
  ChargePile: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动充电桩采集驱动' }
  ],
  SwapCabinet: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动换电柜采集驱动' }
  ],
  BackupPower: [
    { id: 'start-driver', name: '启动驱动', desc: '本地模拟启动备电采集驱动' }
  ]
}

export const TYPE_ATTRS = {
  StorageCabinet: ['code', 'name', 'capacityKwh', 'soc', 'pointNo'],
  PvStation: ['code', 'name', 'capacityKw', 'pointNo'],
  DieselGen: ['code', 'name', 'powerKw', 'pointNo'],
  ChargePile: ['code', 'name', 'powerKw', 'pointNo'],
  SwapCabinet: ['code', 'name', 'slotCount', 'pointNo'],
  BackupPower: ['code', 'name', 'powerKw', 'pointNo'],
  Site: ['code', 'name', 'businessType', 'status'],
  Alarm: ['alarmId', 'severity', 'deviceCode'],
  WorkOrder: ['woId', 'priority', 'status']
}
