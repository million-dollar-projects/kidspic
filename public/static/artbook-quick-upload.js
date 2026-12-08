(() => {
  const handoff = document.querySelector('#iphone-shortcut-setup')
  if (handoff) {
    const code = window.location.hash.slice(1)
    const status = handoff.querySelector('#iphone-shortcut-status')
    if (!/^[a-f0-9]{64}$/.test(code)) {
      status.textContent = '请用 iPhone 相机扫描画册后台生成的安装二维码。'
      return
    }

    handoff.querySelectorAll('[data-iphone-shortcut-install]').forEach((link) => { link.hidden = false })
    let forwarding = false
    let busy = false
    handoff.addEventListener('click', async (event) => {
      const install = event.target.closest('[data-iphone-shortcut-install]')
      if (!install || forwarding) return
      event.preventDefault()
      if (busy) return
      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        status.textContent = '请在 iPhone 上用 Safari 打开安装链接。'
        return
      }
      busy = true
      status.textContent = '正在校验安装凭据…'
      let failure = ''
      const installation = fetch('/api/quick-upload/check-pairing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}))
          failure = data.message || '暂时无法校验安装凭据，请重试。'
          throw new Error(failure)
        }
        const pairingUrl = new URL('/api/quick-upload/pair', window.location.origin).href
        return new Blob([JSON.stringify({ kidspic: 'pair', pairingUrl, code })], { type: 'text/plain' })
      })
      installation.catch(() => {})
      try {
        // Safari requires clipboard.write() to start within the tap, before the validation finishes.
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': installation })])
        status.textContent = install.hasAttribute('download')
          ? '请在 Safari 确认下载。完成后，从下载列表打开该文件，再点「添加快捷指令」。'
          : '请在 iCloud 页面点「获取快捷指令」，再到「快捷指令」App 确认添加。'
        forwarding = true
        install.click()
      } catch {
        status.textContent = failure || '无法准备安装。请在 Safari 中重试。'
      } finally {
        forwarding = false
        busy = false
      }
    })
    return
  }

  const panel = document.querySelector('#quick-upload')
  if (!panel) return

  const connect = panel.querySelector('#quick-upload-connect')
  const revoke = panel.querySelector('#quick-upload-revoke')
  const status = panel.querySelector('#quick-upload-status')
  const qr = panel.querySelector('#quick-upload-qr')
  const nameForm = panel.querySelector('#quick-upload-name-form')
  const nameStatus = nameForm.querySelector('#quick-upload-name-status')
  const nameField = nameForm.elements.namedItem('name')
  const onIphone = /iPhone|iPod|iPad/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  if (onIphone) {
    connect.textContent = '准备快捷指令安装'
    panel.querySelector('#quick-upload-help').textContent = '打开安装页后，只需点一次添加。'
  }

  let active = false
  let busy = false
  let qrTimeout

  const clearQr = () => {
    window.clearTimeout(qrTimeout)
    qr.replaceChildren()
    qr.hidden = true
  }

  const request = async (path, method, body) => {
    const response = await fetch('/admin/api/quick-upload-' + path, {
      method,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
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
  nameForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const save = nameForm.querySelector('button')
    if (save.disabled) return
    save.disabled = nameField.disabled = true
    nameStatus.textContent = '正在保存名称…'
    try {
      const data = await request('name', 'PATCH', { name: nameField.value })
      nameField.value = data.name
      nameStatus.textContent = '名称已保存。'
    } catch (error) {
      nameStatus.textContent = error.message
    } finally {
      save.disabled = nameField.disabled = false
    }
  })
  connect.addEventListener('click', () => run(async () => {
    const { handoffUrl, qrSvg, expiresInMs } = await request('pairing', 'POST')
    if (onIphone) {
      window.location.assign(handoffUrl)
      return
    }

    const image = document.createElement('img')
    image.src = 'data:image/svg+xml,' + encodeURIComponent(qrSvg)
    image.alt = '用 iPhone 相机扫描的画册安装二维码'
    image.width = image.height = 176
    clearQr()
    qr.replaceChildren(image)
    qr.hidden = false
    status.textContent = '请用 iPhone 相机扫码。二维码 5 分钟内有效。'
    qrTimeout = window.setTimeout(() => {
      clearQr()
      status.textContent = '二维码已过期，请重新生成。'
    }, expiresInMs)
  }))
  revoke.addEventListener('click', () => {
    if (!window.confirm('撤销后，已安装的快捷指令将无法上传。继续吗？')) return
    run(async () => {
      await request('token', 'DELETE')
      active = false
      clearQr()
      status.textContent = '快捷上传已撤销。'
    })
  })
  window.addEventListener('pageshow', () => {
    if (panel.open) updateStatus()
  })
})()
