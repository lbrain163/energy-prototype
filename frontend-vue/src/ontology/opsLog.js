export const logLimit = 12

export function log(energy, message, kind = '设备操作', now = Date.now()) {
  const time = new Date(now).toLocaleTimeString('zh-CN', { hour12:false })
  energy.logs.unshift({ time, kind, message })
  energy.logs.splice(logLimit)
}
