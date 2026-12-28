<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import AgentAvatar from './AgentAvatar.vue'
import { agents as mockAgents } from './catalog.js'
import { integrated, platform } from './openPlatform.js'
import { automaticBase, bases, categories, docKey, libraryPending, saveAgent, selectableDocs, symbols } from './personalAgents.js'

const emit = defineEmits(['saved'])
const dialog = ref(null)
const draft = ref(null)
const warning = ref('')
const showFiles = ref(false)
const query = ref('')
const selected = computed(() => draft.value[docKey.value])
const files = computed(() => selectableDocs.value.filter(d => d.name.toLowerCase().includes(query.value.trim().toLowerCase())))
const missing = computed(() => selected.value.filter(id => !selectableDocs.value.some(d => d.id === id)))
const source = computed(() => integrated.value ? (draft.value.sourceId ?
  bases.value.find(a => a.id === draft.value.sourceId) : automaticBase.value) :
  mockAgents.find(a => a.id === draft.value.mockBase))

async function open(item = {}) {
  const { base } = item
  const mockBase = !integrated.value && base ? base.id : item.mockBase || 'knowledge'
  const recommended = integrated.value && item.matchBase && bases.value.find(a => item.matchBase.test(a.name))
  const sourceId = integrated.value && base ? base.id : item.sourceId || recommended?.id || 0
  draft.value = {
    id:item.personal ? item.id : null, name:item.name || '', icon:item.icon || 'bot', enabled:item.enabled ?? true,
    category:item.category || (categories.includes(base?.category) ? base.category : '通用'),
    description:item.description || '', instructions:item.instructions || '',
    mockBase, sourceId, starters:item.starters?.length ? [...item.starters] : [''],
    mockDocs:[...(item.mockDocs || [])], openDocs:[...(item.openDocs || [])]
  }
  showFiles.value = !libraryPending.value && !!missing.value.length
  warning.value = query.value = ''
  await nextTick()
  dialog.value.showModal()
  dialog.value.querySelector('form').scrollTop = 0
}
function submit() {
  try {
    const saved = saveAgent(draft.value)
    dialog.value.close()
    emit('saved',saved)
  } catch (e) {
    warning.value = e.message
  }
}
defineExpose({open})
</script>

<template>
  <dialog ref="dialog" aria-labelledby="editor-title" @close="draft=null">
    <template v-if="draft">
      <header>
        <h2 id="editor-title">{{ draft.id ? '编辑智能体' : '新建智能体' }}</h2>
        <button type="button" aria-label="关闭智能体配置" @click="dialog.close()"><Icon name="close" :size="20"/></button>
      </header>
      <form id="agent-config" @submit.prevent="submit">
        <div class="fields">
          <div class="pair">
            <label>智能体名称 <em>*</em>
              <input autofocus required maxlength="24" v-model="draft.name" aria-label="智能体名称" placeholder="例如，储能巡检助手">
            </label>
            <label>业务类别
              <select v-model="draft.category" aria-label="业务类别"><option v-for="c in categories" :key="c">{{ c }}</option></select>
            </label>
          </div>
          <label>简介
            <input v-model="draft.description" maxlength="100" aria-label="简介" placeholder="一句话说明它能帮你做什么">
          </label>
          <div class="foundation">
            <label>基础智能体
              <select v-if="integrated" v-model="draft.sourceId" aria-label="基础智能体">
                <option :value="0">自动匹配{{ automaticBase ? ' · ' + automaticBase.name : '' }}</option>
                <option v-if="draft.sourceId && !source" disabled :value="draft.sourceId">当前基础智能体不可用</option>
                <option v-for="a in bases" :key="a.id" :value="a.id">{{ a.name }}</option>
              </select>
              <select v-else v-model="draft.mockBase" aria-label="基础智能体">
                <option v-for="a in mockAgents" :key="a.id" :value="a.id">{{ a.name }}</option>
              </select>
            </label>
            <small v-if="integrated">{{ source ? '沿用基础智能体的模型和权限，个人配置不会发布到本体平台。' : '可先保存配置。连接平台并匹配基础智能体后即可对话。' }}</small>
            <small v-else>模拟问答按示例规则回答。切换到集成问答后，角色指令随问题发送。</small>
          </div>
          <label>角色指令 <em>*</em> <span class="counter">{{ draft.instructions.length }} / 1500</span>
            <textarea v-model="draft.instructions" required aria-label="角色指令" maxlength="1500" rows="4"
              placeholder="描述角色、处理任务的步骤和回答格式。例如，按优先级汇总告警，列出关联设备与负责人。"></textarea>
          </label>

          <div>
            <div class="line">
              <strong>知识文件 <small>{{ selected.length }} / 3</small></strong>
              <button type="button" class="link" :aria-expanded="showFiles" @click="showFiles=!showFiles">
                <Icon name="book" :size="15"/>{{ showFiles ? '收起文件列表' : '关联知识文件' }}
              </button>
            </div>
            <div class="chips" v-if="selected.length">
              <button type="button" v-for="(id,i) in selected" :key="id" :class="{invalid:!libraryPending && missing.includes(id)}"
                :title="'移除文件关联'" @click="selected.splice(i,1)">
                {{ selectableDocs.find(d=>d.id===id)?.name || (libraryPending ? '待同步文件 '+(i+1) : '文件不可用') }} <Icon name="close" :size="14"/>
              </button>
            </div>
            <small v-if="showFiles && libraryPending">{{ platform.busy ? '正在加载知识文件…' : '暂时无法读取知识文件，已有的关联会保留。' }}</small>
            <div v-else-if="showFiles" class="files">
              <input type="search" v-model="query" aria-label="搜索可用知识文件" placeholder="搜索可用知识文件">
              <div class="choices">
                <label v-for="d in files" :key="d.id">
                  <input type="checkbox" v-model="draft[docKey]" :value="d.id" :disabled="selected.length>=3 && !selected.includes(d.id)">
                  {{ d.name }}<small v-if="d.sample">示例</small>
                </label>
                <small v-if="!files.length">没有匹配的可用文件</small>
              </div>
            </div>
            <small v-if="showFiles || selected.length">仅关联当前问答模式下可检索的文件。{{ integrated ? '每轮发送所选文件的摘要。' : '模拟资料不会带入集成问答。' }}</small>
          </div>

          <div>
            <div class="line">
              <strong>推荐问题 <small>最多 3 个</small></strong>
              <button type="button" class="link" v-if="draft.starters.length<3" @click="draft.starters.push('')"><Icon name="plus" :size="15"/>添加问题</button>
            </div>
            <div v-for="(_,i) in draft.starters" :key="i" class="starter">
              <input :aria-label="'推荐问题 '+(i+1)" v-model="draft.starters[i]" maxlength="80" placeholder="例如，今天有哪些待处理告警？">
              <button type="button" v-if="draft.starters.length>1" :aria-label="'移除问题 '+(i+1)" @click="draft.starters.splice(i,1)"><Icon name="close" :size="16"/></button>
            </div>
          </div>
        </div>

        <aside>
          <strong>对话预览</strong>
          <div class="preview">
            <AgentAvatar :icon="draft.icon"/>
            <h3>{{ draft.name.trim() || '我的智能体' }}</h3>
            <p>{{ draft.description.trim() || '填写简介后，这里会展示它的用途。' }}</p>
            <div v-for="(q,i) in draft.starters.filter(q=>q.trim())" :key="i">{{ q }}<Icon name="arrowRight" :size="14"/></div>
          </div>
          <strong>智能体图标</strong>
          <div class="symbols" role="group" aria-label="智能体图标">
            <button type="button" v-for="(icon,i) in symbols" :key="icon" :aria-pressed="draft.icon===icon"
              :aria-label="['机器人','诊断','工单','趋势','知识','充电','光伏','储能'][i]" @click="draft.icon=icon"><Icon :name="icon" :size="19"/></button>
          </div>
          <small class="mode"><Icon name="model" :size="16"/>{{ integrated ? source?.model || '平台模型' : '模拟问答' }}</small>
          <small>个人配置仅保存在当前浏览器。集成问答时，角色指令会随问题发送到本体平台并写入会话记录，请勿填写敏感信息。</small>
        </aside>
      </form>
      <footer>
        <span v-if="warning" role="alert">{{ warning }}</span>
        <button type="button" class="cancel" @click="dialog.close()">取消</button>
        <button type="submit" form="agent-config" class="save">{{ draft.id ? '保存修改' : '创建智能体' }}</button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
dialog { border:0; padding:0; margin:auto; border-radius:18px; width:min(920px,96vw); color:var(--ink); max-width:96vw; max-height:94dvh; box-shadow:0 22px 85px #10213d33; overflow:hidden }
dialog[open] { display:flex; flex-direction:column }
dialog::backdrop { background:#17243d62 }
header,footer,.line,.chips,.chips button,.starter,.link,.mode,.choices label,.preview div { display:flex; align-items:center; gap:8px }
header,footer { padding:16px 24px; flex:none }
header { justify-content:space-between; border-bottom:1px solid var(--line) }
h2,h3,p { margin:0 }
h2 { font-size:18px }
button { color:#5f6d88; font-size:13px }
button:hover,.link { color:var(--accent) }
form { display:grid; grid-template-columns:minmax(0,1fr) 300px; overflow:auto; overscroll-behavior:contain; min-height:0; font-size:13px; background:linear-gradient(to left,#f7f9fe 300px,white 300px) }
.fields { padding:21px 25px; display:grid; gap:15px; grid-template-columns:minmax(0,1fr) }
.pair { display:grid; grid-template-columns:minmax(0,2fr) minmax(116px,1fr); gap:14px }
label,strong { font-weight:550; min-width:0 }
em { font-style:normal; color:var(--danger) }
.counter { float:right; font-size:12px; color:var(--muted); font-weight:400 }
input:not([type=checkbox]),select,textarea { margin-top:6px; display:block; padding:8px 11px; width:100%; min-width:0; font-size:13px; font-weight:400; line-height:1.55; border:1px solid #dce2ee; border-radius:8px; background:white }
input::placeholder,textarea::placeholder { color:#8591a9 }
input:not([type=checkbox]):focus,select:focus,textarea:focus { border-color:var(--accent); outline:none; box-shadow:0 0 0 3px var(--wash) }
textarea { resize:vertical; min-height:84px; max-height:35vh }
small { font-size:12px; font-weight:400; line-height:1.6; color:#6d7b95 }
strong small { margin-left:6px }
.foundation small,.files+small,.chips+small { display:block; margin-top:5px }
.line { justify-content:space-between; flex-wrap:wrap }
.chips { flex-wrap:wrap; gap:5px; margin-top:8px }
.chips button { padding:4px 8px; gap:6px; color:var(--accent); background:var(--wash); border-radius:6px; font-size:12px; max-width:100%; overflow-wrap:anywhere }
.invalid,[role=alert],.chips .invalid { color:var(--danger) }
.files { border:1px solid var(--line); border-radius:9px; margin-top:10px; padding:4px 10px 10px }
.choices { margin-top:6px; max-height:145px; overflow:auto }
.choices label { cursor:pointer; padding:5px; font-weight:400; overflow-wrap:anywhere }
.choices label:hover { background:#f7f9fd }
.choices input { flex:none; accent-color:var(--accent) }
aside { padding:22px; overflow-wrap:anywhere; border-left:1px solid var(--line); min-width:0 }
.preview { margin:12px 0 20px; background:white; border:1px solid var(--line); border-radius:14px; text-align:center; padding:20px 14px }
h3 { margin:10px 0 5px; font-size:16px }
.preview p { color:#6a7791; font-size:12px; line-height:1.6 }
.preview div { margin-top:10px; text-align:left; justify-content:space-between; padding:8px 10px; background:#f4f6fc; border-radius:7px; color:#465676; font-size:12px }
.preview svg,.mode svg { color:var(--accent) }
.symbols { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin:8px 0 20px }
.symbols button { padding:8px 3px; background:white; border-radius:8px; border:1px solid var(--line) }
.symbols [aria-pressed=true] { border-color:var(--accent); background:var(--wash); color:var(--accent) }
.mode { color:#3f5170; margin-bottom:7px }
footer { justify-content:flex-end; border-top:1px solid var(--line); flex-wrap:wrap; gap:10px }
footer button { border:1px solid var(--line); border-radius:8px; padding:8px 16px }
footer .save { background:var(--accent); border-color:var(--accent); color:white; font-weight:500 }
.save:hover { background:#4344c9 }
footer span { margin-right:auto; font-size:13px }
@media(max-width:760px) {
  form { grid-template-columns:minmax(0,1fr); background:white }
  .fields,aside { padding:15px }
  aside { border-left:0; background:#f7f9fe }
  .preview { padding:14px }
  .pair { grid-template-columns:minmax(0,1fr) }
  header,footer { padding:13px 15px }
  .symbols { max-width:380px }
}
</style>
