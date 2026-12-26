import assert from 'node:assert/strict'
import test from 'node:test'
import { projectList, projectSnapshot, projectAnswer } from '../src/ontology/projects.js'

const [hospital, office, grid] = projectList
const sum = values => values.reduce((a, b) => a + b, 0)
const format = value => value.toLocaleString('zh-CN')
const ask = (project, question, period = 'day') => projectAnswer(project, period, question).text

test('三个项目的区域、节点问题与告警相互对应', () => {
  assert.deepEqual(projectList.map(p => p.id), ['hospital', 'office', 'grid'])
  for (const project of projectList) {
    const names = project.nodes.map(node => node.name)
    for (const node of project.nodes) {
      const reply = ask(project, node.question)
      assert.ok(reply.includes(node.name) && reply.includes(node.value), reply)
    }
    const alerts = ask(project, '有哪些告警？')
    for (const { area, title } of project.alerts) {
      assert.ok(names.includes(area))
      assert.ok(alerts.includes(title))
    }
    const online = ask(project, '设备在线率是多少？')
    assert.ok(online.includes((100 * project.online / project.total).toFixed(1) + '%'))
  }
})

for (const project of projectList) {
  for (const [period, scope, count] of [['day', '今日', 24], ['month', '本月', 30], ['year', '本年', 12]]) {
    test(project.name + scope + '的指标、趋势、排名和问答数值一致', () => {
      const snapshot = projectSnapshot(project, period)
      const { metrics, series, labels, ranking, prompts } = snapshot
      assert.equal(metrics.length, 4)
      assert.match(metrics[3].note, /当前/)
      assert.ok(ask(project, '当前' + metrics[3].label + '是多少？', period).includes(metrics[3].value + '%'))
      assert.equal(series.length, 3)
      assert.equal(new Set(labels).size, count)
      for (const [i, row] of series.entries()) {
        assert.equal(row.label, metrics[i].label)
        assert.equal(row.unit, metrics[i].unit)
        assert.equal(format(sum(row.values)), metrics[i].value)
        for (const values of [row.values, row.previous]) {
          assert.equal(values.length, labels.length)
          assert.ok(values.every(v => Number.isFinite(v) && v >= 0))
        }
        assert.notDeepEqual(row.values, row.previous)
        const reply = ask(project, scope + row.label + '比上期如何？')
        assert.ok(reply.includes(scope) && reply.includes(metrics[i].value + ' ' + row.unit), reply)
        assert.ok(reply.includes(format(sum(row.previous))), reply)
      }
      const total = sum(series[0].values)
      assert.equal(sum(ranking.map(row => row.value)), total)
      for (const [i, row] of ranking.entries()) {
        if (i) assert.ok(row.value <= ranking[i - 1].value)
        const kind = project === grid ? '供电量' : '用电量'
        const reply = ask(project, row.name + scope + '的' + kind + '和占比是多少？')
        assert.ok(reply.includes(format(row.value) + ' kWh'), reply)
        assert.ok(reply.includes((100 * row.value / total).toFixed(1) + '%'), reply)
      }
      assert.equal(prompts.length, 3)
      for (const prompt of prompts) {
        const { text, followups } = projectAnswer(project, period, prompt)
        assert.ok(text.includes(project.name))
        assert.doesNotMatch(text, /未提供|切换/)
        assert.ok(followups.length && !followups.includes(prompt))
      }
    })
  }
}

test('微电网供电来源与累计电量相符，当前放电为正且功率平衡', () => {
  const power = Object.fromEntries(grid.nodes.map(node => [node.id, parseFloat(node.value)]))
  assert.ok(power.storage > 0)
  assert.equal(power.line + power.solar + power.storage + power.diesel, power.load)
  const reply = ask(grid, '当前供电和负荷平衡吗？', 'year')
  for (const { value } of grid.nodes) assert.ok(reply.includes(value))
  assert.match(reply, /平衡/)
  for (const period of ['day', 'month', 'year']) {
    const { series, ranking } = projectSnapshot(grid, period)
    assert.equal(ranking.find(x => x.name === '光伏').value, sum(series[1].values))
    assert.equal(ranking.find(x => x.name === '储能').value, sum(series[2].values))
  }
})

test('已知期间优先于看板选择，分区、费用、保障和发电可直接查询', () => {
  const { metrics, series, ranking } = projectSnapshot(office, 'month')
  assert.ok(ask(office, '本月哪个楼层用电最高？').includes(ranking[0].name))
  assert.ok(ask(office, '本月哪一层用电最多？').includes(ranking[0].name))
  assert.ok(ask(office, '本月6楼的用电量？').includes(format(ranking[0].value)))
  assert.ok(ask(office, '这个月电费多少？', 'year').includes(metrics[1].value + ' 元'))
  assert.ok(ask(office, '上个月用了多少电？').includes(format(sum(series[0].previous))))
  assert.ok(ask(hospital, '医院供电保障情况怎么样？').includes('备用电源'))
  assert.ok(ask(hospital, '哪个分区用电最多？').includes(projectSnapshot(hospital, 'day').ranking[0].name))
  for (const project of [hospital, grid]) {
    const solar = projectSnapshot(project, 'day').series[1]
    for (const values of [solar.values, solar.previous]) {
      assert.equal(values[0], 0)
      assert.ok(values[12] > 0)
      assert.equal(values[23], 0)
    }
  }
})

test('区分累计放电、储能余量、分项占比和分时用电峰值', () => {
  const { metrics } = projectSnapshot(grid, 'day')
  assert.ok(ask(grid, '储能电量是多少？').includes(metrics[3].value + '%'))
  assert.ok(ask(grid, '今日储能放电量是多少？').includes(metrics[2].value + ' kWh'))
  const { series, labels } = projectSnapshot(office, 'day')
  const { values } = series[0]
  const peak = Math.max(...values)
  const answer = ask(office, '哪个时段用电最高？')
  assert.ok(answer.includes(labels[values.indexOf(peak)]) && answer.includes(format(peak) + ' kWh'))
  assert.ok(ask(office, '空调用电量占比多少？').includes((100 * sum(series[2].values) / sum(values)).toFixed(1) + '%'))
})

test('仅改变期间的追问沿用同一项目的查询主题，可连续追问', () => {
  const question = '今日电费比上期如何？'
  const month = projectAnswer(office, 'day', '那本月呢？', question)
  assert.ok(month.text.includes(projectSnapshot(office, 'month').metrics[1].value + ' 元'))
  const year = projectAnswer(office, 'day', '那本年呢', month.contextQuestion)
  assert.ok(year.text.includes(projectSnapshot(office, 'year').metrics[1].value + ' 元'))
  for (const [short, period] of [['上个月呢', 'month'], ['昨天呢？', 'day']]) {
    const previous = sum(projectSnapshot(office, period).series[1].previous)
    assert.ok(projectAnswer(office, 'year', short, year.contextQuestion).text.includes(format(previous) + ' 元'))
  }
  assert.match(projectAnswer(hospital, 'day', '那本月呢', month.contextQuestion).text, /切换|未提供/)
  assert.match(projectAnswer(office, 'day', '那本月呢', '五莲县医院用电量').text, /切换|未提供/)
  assert.match(ask(office, '那本月呢'), /未提供/)
})

test('未提供的分项数据不能用项目总量或其他节点读数代替', () => {
  for (const [project, question] of [
    [office, '7楼的用电量'], [office, '屋顶光伏发电量'], [office, '四楼当前功率'],
    [hospital, '备用电源今日发电量'], [grid, '今日储能充电电量']
  ]) assert.match(ask(project, question), /未提供/)
  assert.doesNotMatch(ask(office, '四层办公区有哪些告警'), /六层办公区|照明超时/)
})

test('项目隔离，未提供的日期、主题和控制操作不返回模拟读数', () => {
  assert.match(ask(hospital, '南岸分公司今日用电量'), /切换.*南岸分公司能源管控/)
  assert.match(ask(office, '雅下的储能如何？'), /切换.*雅下微电网/)
  assert.match(ask(grid, '五莲县医院的电费？'), /切换.*五莲县医院/)
  for (const question of ['下周用电趋势', '2020年电费', '天气如何', '启动油机', '天气最高温度', '光伏设备厂家是谁']) {
    assert.match(ask(grid, question), /未提供|不支持/)
  }
  assert.match(ask(office, '本月用电量同比如何？'), /未提供/)
  assert.match(ask(hospital, '昨天的告警'), /未提供/)
})
