(() => {
  const panel = document.querySelector('#quick-upload')
  if (!panel) return

  const connect = panel.querySelector('#quick-upload-connect')
  const open = panel.querySelector('#quick-upload-open')
  const revoke = panel.querySelector('#quick-upload-revoke')
  const status = panel.querySelector('#quick-upload-status')

  let active = false
  let busy = false

  const request = async (path, method) => {
    const response = await fetch('/admin/api/quick-upload-' + path, { method })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || '暂时无法连接画册，请稍后再试。')
    return data
  }

  const run = async (work) => {
    if (busy) return
    busy = true
    connect.disabled = revoke.disabled = true
    status.textContent = '正在处理…'
    try {
      await work()
    } catch (error) {
      status.textContent = error.message
    } finally {
      busy = false
      connect.disabled = revoke.disabled = false
      revoke.hidden = !active
    }
  }

  const updateStatus = () => run(async () => {
    const data = await request('token', 'GET')
    active = data.active
    status.textContent = active ? '快捷上传已启用。' : '尚未连接快捷指令。'
  })

  panel.addEventListener('toggle', () => {
    if (panel.open) updateStatus()
  })
  connect.addEventListener('click', () => run(async () => {
    const { pairingUrl, code } = await request('pairing', 'POST')
    const link = new URL('shortcuts://run-shortcut')
    link.searchParams.set('name', '画册快捷上传')
    link.searchParams.set('input', 'text')
    link.searchParams.set('text', JSON.stringify({ pairingUrl, code }))
    open.href = link.href
    open.hidden = false
    status.textContent = '如果没有自动打开，请点「打开快捷指令」。'
    open.click()
  }))
  revoke.addEventListener('click', () => {
    if (!window.confirm('撤销后，已连接的快捷指令将无法上传。继续吗？')) return
    run(async () => {
      await request('token', 'DELETE')
      active = false
      open.hidden = true
      open.removeAttribute('href')
      status.textContent = '快捷上传已撤销。'
    })
  })
  window.addEventListener('pageshow', () => {
    if (panel.open) updateStatus()
  })
})()
