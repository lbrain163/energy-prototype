const pictures = import.meta.glob('./equipment/*.webp', { eager:true, query:'?url', import:'default' })
const byType = {
  StorageCabinet:'storage', PvStation:'inverter', DieselGen:'generator',
  BackupPower:'backup', ChargePile:'charger', SwapCabinet:'swap'
}

export function equipmentImage(device) {
  // 样例中的阵列和逆变器共用 PvStation 对象类型。
  const name = device.id === 'PV-0092' ? 'solar' : byType[device.type]
  return pictures['./equipment/' + name + '.webp']
}
