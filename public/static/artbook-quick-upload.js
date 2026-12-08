(() => {
  const panel = document.querySelector('#quick-upload')
  if (!panel) return

  const generate = panel.querySelector('#quick-upload-generate')
  const revoke = panel.querySelector('#quick-upload-revoke')
  const copy = panel.querySelector('#quick-upload-copy')
  const status = panel.querySelector('#quick-upload-status')
  const tokenRow = panel.querySelector('#quick-upload-token-row')
  const tokenField = panel.querySelector('#quick-upload-token')

  let active = null
  let busy = false

  const update = async (method, message) => {
    if (busy) return
    busy = true
    generate.disabled = revoke.disabled = true
    status.textContent = '正在处理…'
    try {
      const response = await fetch('/admin/api/quick-upload-token', { method })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || '暂时无法管理上传令牌，请稍后重试。')
      }
      active = data.active
      if (method === 'POST') tokenField.value = JSON.stringify({ url: panel.dataset.uploadUrl, token: data.token })
      if (method !== 'POST') tokenField.value = ''
      tokenRow.hidden = !tokenField.value
      status.textContent = message || (active ? '上传令牌已启用。' : '尚未生成安装配置。')
    } catch (error) {
      status.textContent = error.message
    } finally {
      busy = false
      generate.disabled = revoke.disabled = false
      generate.textContent = active ? '重新生成安装配置' : '生成安装配置'
      revoke.hidden = !active
    }
  }

  panel.addEventListener('toggle', () => {
    if (panel.open) update('GET')
  })
  generate.addEventListener('click', () => {
    if (active !== false && !window.confirm('生成新令牌后，手机里的旧令牌会立即失效。继续吗？')) return
    update('POST', '请先复制配置，再添加快捷指令。')
  })
  revoke.addEventListener('click', () => {
    if (window.confirm('撤销后，已配置的快捷指令将无法上传。继续吗？')) {
      update('DELETE', '令牌已撤销。')
    }
  })
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(tokenField.value)
      status.textContent = '已复制。请在添加快捷指令时粘贴。'
    } catch {
      tokenField.focus()
      tokenField.select()
      status.textContent = '配置已选中，请手动复制。'
    }
  })
  if (panel.open) update('GET')
})()
